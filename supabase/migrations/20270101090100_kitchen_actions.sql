-- What the app can ask the database to do. Each function is one transaction: all of it happens, or
-- none of it. "security invoker" functions act with the caller's own rights, so row level security
-- still decides. "security definer" functions do what a client may not, and check first.
--
-- Errors the app understands: PT400 not valid, PT403 not allowed, PT404 not found, PT409 changed by
-- someone else, PT410 no longer available. They arrive as the matching HTTP status.

create function private.need_account() returns uuid
language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null then raise sqlstate 'PT401' using message = 'Sign in first.'; end if;
  return auth.uid();
end $$;

create function private.need_admin(p_club uuid) returns uuid
language plpgsql stable set search_path = '' as $$
begin
  if not private.is_admin(p_club) then perform private.refuse('Only an organiser can do that.'); end if;
  return private.my_member(p_club);
end $$;

-- ------------------------------------------------------------------ Clubs

create function public.my_clubs() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'slug', c.slug, 'name', c.name,
    'role', m.role, 'status', m.status) order by c.name), '[]')
  from public.members m join public.clubs c on c.id = m.club_id
  where m.user_id = (select auth.uid()) and m.status in ('active', 'pending', 'suspended')
$$;

create function public.create_club(p_name text, p_slug text, p_your_name text, p_description text default '', p_templates jsonb default '[]')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  who uuid := private.need_account();
  new_club uuid;
begin
  if (select count(*) from public.members where user_id = who and role = 'owner') >= 10 then
    raise sqlstate 'PT403' using message = 'You already run ten clubs. Hand one over before starting another.';
  end if;
  if p_slug in ('new', 'app', 'admin', 'api', 'join', 'sign-in', 'settings', 'help', 'support') then
    raise sqlstate 'PT409' using message = 'That address is reserved.';
  end if;
  begin
    insert into public.clubs (name, slug, description)
      values (btrim(p_name), p_slug, btrim(p_description)) returning id into new_club;
  exception when unique_violation then
    raise sqlstate 'PT409' using message = 'Another club already uses that address.';
  end;
  insert into private.ticket_counters (club_id) values (new_club);
  insert into public.members (club_id, user_id, name, role) values (new_club, who, btrim(p_your_name), 'owner');
  perform set_config('orderup.quiet', 'on', true);
  insert into public.templates (club_id, name, description, category, orders, is_starter)
    select new_club, t ->> 'name', t ->> 'description', t ->> 'category', t -> 'orders', true
    from jsonb_array_elements(p_templates) t limit 10;
  perform set_config('orderup.quiet', 'off', true);
  return jsonb_build_object('id', new_club, 'slug', p_slug);
end $$;

-- Everything the screens need, read in one go so it always fits together
create function public.get_kitchen(p_slug text) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  c public.clubs;
  me public.members;
begin
  select * into c from public.clubs where slug = p_slug;
  if not found then raise sqlstate 'PT404' using message = 'There is no club here that you can open.'; end if;
  select * into me from public.members where club_id = c.id and user_id = auth.uid();
  return jsonb_build_object(
    'club', to_jsonb(c),
    'me', jsonb_build_object('id', me.id, 'role', me.role,
      'keys', (select coalesce(jsonb_agg(k), '[]') from unnest(array['till', 'sponsors', 'guest_list']) k
        where private.has_key(c.id, k)),
      'leads', (select coalesce(jsonb_agg(l.project_id), '[]') from public.project_leads l where l.member_id = me.id)),
    'members', (select coalesce(jsonb_agg(to_jsonb(m) order by m.created_at, m.id), '[]') from public.members m where m.club_id = c.id),
    'keys', (select coalesce(jsonb_agg(jsonb_build_object('member_id', k.member_id, 'key', k.key)), '[]') from public.member_keys k where k.club_id = c.id),
    'leads', (select coalesce(jsonb_agg(jsonb_build_object('member_id', l.member_id, 'project_id', l.project_id)), '[]') from public.project_leads l where l.club_id = c.id),
    'projects', (select coalesce(jsonb_agg(to_jsonb(p) order by p.created_at, p.id), '[]') from public.projects p where p.club_id = c.id and p.deleted_at is null),
    'orders', (select coalesce(jsonb_agg(to_jsonb(o) order by o.number desc), '[]') from public.orders o where o.club_id = c.id and o.deleted_at is null),
    'templates', (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at, t.id), '[]') from public.templates t where t.club_id = c.id and t.deleted_at is null),
    'activity', (select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc, a.id desc), '[]') from (
      select * from public.activity where club_id = c.id order by created_at desc, id desc limit 60) a));
end $$;

-- ------------------------------------------------------------------ Changing things

-- True the first time a request is seen. A second copy waits for the first, then learns it is done.
create function private.first_time(p_club uuid, p_request uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_member(p_club) then
    raise sqlstate 'PT404' using message = 'There is no club here that you can open.';
  end if;
  insert into private.applied_requests (club_id, request_id, user_id)
    values (p_club, p_request, auth.uid()) on conflict do nothing;
  return found;
end $$;

-- Applies a list of changes together:
--   {entity, id, op: create | update | remove, set: {column: value}, was: {column: value}}
-- "was" is what the person was looking at. If a column holds something else by now, nothing at all is
-- saved and the differences come back, so nobody's work is overwritten without them knowing.
create function public.apply_changes(p_club uuid, p_request uuid, p_changes jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  change jsonb;
  tbl text;
  allowed text[];
  columns text[];
  target uuid;
  now_there jsonb;
  clashes jsonb := '[]';
  found_clash jsonb;
  touched integer;
begin
  if jsonb_typeof(p_changes) <> 'array' or jsonb_array_length(p_changes) > 500 then
    raise sqlstate 'PT400' using message = 'Too many changes at once.';
  end if;
  if not private.first_time(p_club, p_request) then return; end if;

  for change in select * from jsonb_array_elements(p_changes) loop
    target := (change ->> 'id')::uuid;
    case change ->> 'entity'
      when 'order' then tbl := 'orders';
        allowed := '{title,description,project_id,assignee_id,status,priority,due_date,is_blocked,blocked_reason,blocked_note}';
      when 'project' then tbl := 'projects';
        allowed := '{kind,name,description,category,status,start_date,deadline,location,latitude,longitude,venue,registration,is_outdoor_event}';
      when 'member' then tbl := 'members';
        allowed := '{name,title,specialty,skills,description,is_available,unavailability_reason}';
      when 'template' then tbl := 'templates';
        allowed := '{name,description,category,orders}';
      when 'club' then tbl := 'clubs';
        allowed := '{name,description,timezone,holiday_country,holiday_region,closed_dates}';
      else raise sqlstate 'PT400' using message = 'Unknown kind of record.';
    end case;

    if change ->> 'op' = 'create' then
      if tbl = 'clubs' then raise sqlstate 'PT400' using message = 'Unknown change.'; end if;
      select array_agg(k) into columns from jsonb_object_keys(change -> 'set') k;
      if not columns <@ allowed then raise sqlstate 'PT400' using message = 'Unknown detail.'; end if;
      execute format('insert into public.%I (id, club_id, %s) select $1, $2, %s from jsonb_populate_record(null::public.%I, $3) r',
        tbl, (select string_agg(quote_ident(k), ', ') from unnest(columns) k),
        (select string_agg('r.' || quote_ident(k), ', ') from unnest(columns) k), tbl)
        using target, p_club, change -> 'set';
      continue;
    end if;

    -- Locking shows only rows this person may change; a plain read shows the ones they may see
    execute format('select to_jsonb(t) from public.%I t where t.id = $1 and %s = $2 for update', tbl,
      case when tbl = 'clubs' then 't.id' else 't.club_id' end) into now_there using target, p_club;
    if now_there is null then
      execute format('select count(*) from public.%I t where t.id = $1 and %s = $2', tbl,
        case when tbl = 'clubs' then 't.id' else 't.club_id' end) into touched using target, p_club;
      if touched = 0 then
        raise sqlstate 'PT404' using message = 'That is not here any more.';
      end if;
      perform private.refuse(case when tbl = 'orders'
        then 'This order belongs to someone else. Ask them, the event lead or an organiser.'
        else 'You are not allowed to change that. Ask an organiser.' end);
    end if;

    if change ->> 'op' = 'remove' then
      if tbl = 'members' then
        update public.members set status = 'left' where id = target and club_id = p_club and status <> 'left';
      elsif tbl <> 'clubs' and now_there ->> 'deleted_at' is null then
        execute format('update public.%I set deleted_at = now() where id = $1 and club_id = $2', tbl) using target, p_club;
      end if;
      continue;
    end if;

    if change ->> 'op' is distinct from 'update' then
      raise sqlstate 'PT400' using message = 'Unknown change.';
    end if;
    if now_there ->> 'deleted_at' is not null then
      clashes := clashes || jsonb_build_object('entity', change ->> 'entity', 'id', target, 'deleted', true);
      continue;
    end if;
    select array_agg(k) into columns from jsonb_object_keys(change -> 'set') k;
    if columns is null or not columns <@ allowed then
      raise sqlstate 'PT400' using message = 'Unknown detail.';
    end if;
    select jsonb_agg(jsonb_build_object('entity', change ->> 'entity', 'id', target, 'column', k,
        'theirs', now_there -> k, 'yours', change -> 'set' -> k)) into found_clash
      from unnest(columns) k
      where now_there -> k is distinct from coalesce(change -> 'was' -> k, 'null')
        and now_there -> k is distinct from change -> 'set' -> k;
    if found_clash is not null then
      clashes := clashes || found_clash;
      continue;
    end if;
    execute format('update public.%I t set %s from jsonb_populate_record(null::public.%I, $3) r where t.id = $1 and %s = $2',
      tbl, (select string_agg(format('%1$I = r.%1$I', k), ', ') from unnest(columns) k), tbl,
      case when tbl = 'clubs' then 't.id' else 't.club_id' end)
      using target, p_club, change -> 'set';
    get diagnostics touched = row_count;
    if touched <> 1 then perform private.refuse('You are not allowed to change that. Ask an organiser.'); end if;
  end loop;

  if jsonb_array_length(clashes) > 0 then
    raise sqlstate 'PT409' using message = 'Someone else changed this first.', detail = clashes::text;
  end if;
end $$;

-- ------------------------------------------------------------------ Invitations

create function public.create_invitation(p_club uuid, p_role text default 'member', p_email text default null,
  p_member uuid default null, p_max_uses integer default 1, p_days integer default 7, p_needs_approval boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.need_admin(p_club);
  token text := translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
  invitation uuid;
  address text := nullif(lower(btrim(p_email)), '');
begin
  if p_role not in ('admin', 'member') then raise sqlstate 'PT400' using message = 'Unknown role.'; end if;
  if p_role = 'admin' and not private.is_owner(p_club) then
    perform private.refuse('Only the owner can invite an admin.');
  end if;
  if p_days not between 1 and 30 then raise sqlstate 'PT400' using message = 'An invitation lasts 1 to 30 days.'; end if;
  if address is not null and address !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise sqlstate 'PT400' using message = 'That email address does not look right.';
  end if;
  -- A link for many people travels through group chats, so someone always checks who came in
  if p_max_uses > 1 and (p_role <> 'member' or p_member is not null or address is not null or not p_needs_approval) then
    raise sqlstate 'PT400' using message = 'A link for several people is for members only, and each needs approval.';
  end if;
  if p_member is not null and not exists (select 1 from public.members
      where id = p_member and club_id = p_club and user_id is null and status = 'active') then
    raise sqlstate 'PT409' using message = 'That name already belongs to an account.';
  end if;
  insert into public.invitations (club_id, token_hash, role, email, member_id, max_uses, needs_approval, expires_at, created_by)
    values (p_club, sha256(convert_to(token, 'UTF8')), p_role, address, p_member, p_max_uses,
      p_needs_approval and p_member is null, now() + make_interval(days => p_days), me)
    returning id into invitation;
  perform private.log(p_club, 'invitation_created', 'crew', invitation::text,
    case when p_max_uses > 1 then format('Made a group link for up to %s people.', p_max_uses)
      else format('Made an invitation for %s.', case when p_role = 'admin' then 'an admin' else 'a member' end) end, null, 'admins');
  return jsonb_build_object('id', invitation, 'token', token);
end $$;

create function public.revoke_invitation(p_invitation uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare club uuid;
begin
  select club_id into club from public.invitations where id = p_invitation;
  if club is null or not private.is_admin(club) then raise sqlstate 'PT404' using message = 'There is no such invitation.'; end if;
  update public.invitations set revoked_at = now() where id = p_invitation and revoked_at is null;
  if found then
    perform private.log(club, 'invitation_revoked', 'crew', p_invitation::text, 'Cancelled an invitation.', null, 'admins');
  end if;
end $$;

create function private.invitation_state(i public.invitations) returns text
language sql stable set search_path = '' as $$
  select case when i.revoked_at is not null then 'revoked' when i.expires_at <= now() then 'expired'
    when i.uses >= i.max_uses then 'used'
    when i.member_id is not null and exists (select 1 from public.members m
      where m.id = i.member_id and (m.user_id is not null or m.status <> 'active')) then 'used'
    else 'open' end
$$;

-- Shown before signing in. Knowing the link is the proof; it reveals only what it opens.
create function public.peek_invitation(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare i public.invitations;
begin
  select * into i from public.invitations where token_hash = sha256(convert_to(p_token, 'UTF8'));
  if not found then return jsonb_build_object('state', 'unknown'); end if;
  return jsonb_build_object('state', private.invitation_state(i),
    'club', (select name from public.clubs where id = i.club_id), 'role', i.role,
    'chef', (select name from public.members where id = i.member_id),
    'for_one_email', i.email is not null, 'needs_approval', i.needs_approval);
end $$;

create function public.accept_invitation(p_token text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := private.need_account();
  i public.invitations;
  mine public.members;
  address text;
  outcome text;
  place text;
begin
  -- The lock makes two people with one single-use link take turns
  select * into i from public.invitations where token_hash = sha256(convert_to(p_token, 'UTF8')) for update;
  if not found then raise sqlstate 'PT404' using message = 'This invitation does not exist.'; end if;
  select slug into place from public.clubs where id = i.club_id;
  select * into mine from public.members where club_id = i.club_id and user_id = who for update;
  if mine.status in ('active', 'pending') then
    return jsonb_build_object('slug', place, 'status', mine.status);
  end if;
  if mine.status = 'suspended' then
    perform private.refuse('Your access to this club is paused. Ask an organiser.');
  end if;
  if private.invitation_state(i) <> 'open' then
    raise sqlstate 'PT410' using message = case private.invitation_state(i)
      when 'revoked' then 'This invitation was cancelled.' when 'expired' then 'This invitation has expired.'
      else 'This invitation has already been used.' end;
  end if;
  if i.email is not null then
    select lower(email) into address from auth.users where id = who and email_confirmed_at is not null;
    if address is distinct from i.email then
      perform private.refuse('This invitation is for a different email address.');
    end if;
  end if;

  outcome := case when i.needs_approval then 'pending' else 'active' end;
  if i.member_id is not null then
    -- Someone who was here before keeps their old record under their old name, without the account
    update public.members set user_id = null where id = mine.id;
    update public.members set user_id = who, role = i.role where id = i.member_id;
  elsif mine.id is not null then
    update public.members set status = outcome, role = i.role where id = mine.id;
  else
    insert into public.members (club_id, user_id, name, role, status)
      values (i.club_id, who, left(btrim(p_name), 80), i.role, outcome);
  end if;
  update public.invitations set uses = uses + 1 where id = i.id;
  return jsonb_build_object('slug', place, 'status', outcome);
end $$;

-- p_as joins the newcomer to a name already in the crew, with its orders
create function public.decide_request(p_member uuid, p_approve boolean, p_as uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.members;
begin
  select * into m from public.members where id = p_member for update;
  if not found or not private.is_admin(m.club_id) then
    raise sqlstate 'PT404' using message = 'There is no such request.';
  end if;
  if m.status <> 'pending' then
    raise sqlstate 'PT409' using message = 'Another organiser already answered this request.';
  end if;
  if not p_approve then
    perform private.log(m.club_id, 'join_declined', 'crew', m.id::text, format('Declined %s''s request to join.', m.name), null, 'admins');
    update public.members set status = 'left', user_id = null where id = m.id;
  elsif p_as is null then
    update public.members set status = 'active' where id = m.id;
  else
    perform 1 from public.members where id = p_as and club_id = m.club_id and user_id is null and status = 'active' for update;
    if not found then raise sqlstate 'PT409' using message = 'That name already belongs to an account.'; end if;
    delete from public.members where id = m.id;
    update public.members set user_id = m.user_id where id = p_as;
  end if;
end $$;

create function public.hand_over_club(p_club uuid, p_to uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_owner(p_club) then perform private.refuse('Only the owner can hand over the club.'); end if;
  if not exists (select 1 from public.members where id = p_to and club_id = p_club and status = 'active'
      and user_id is not null and role <> 'owner') then
    raise sqlstate 'PT400' using message = 'Choose an active member with their own account.';
  end if;
  update public.members set role = 'admin' where club_id = p_club and role = 'owner';
  update public.members set role = 'owner' where id = p_to;
end $$;

-- ------------------------------------------------------------------ Moving in from a browser

-- The same kitchen always gets the same ids inside one club, so importing twice adds nothing
create function private.import_id_for(p_club uuid, p_kind text, p_local text) returns uuid
language sql immutable set search_path = '' as $$
  select md5(p_club::text || ':' || p_kind || ':' || p_local)::uuid
$$;

create function public.import_kitchen(p_club uuid, p_import uuid, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.need_admin(p_club);
  counts jsonb;
  empty_board boolean;
  n_projects integer; n_members integer; n_orders integer; n_templates integer; n_activity integer;
  dates jsonb;
  top integer;
begin
  select i.counts into counts from public.imports i where i.id = p_import and i.club_id = p_club;
  if found then return counts; end if;
  if pg_column_size(p_data) > 8000000 then raise sqlstate 'PT400' using message = 'That kitchen is too large to import at once.'; end if;

  perform set_config('orderup.quiet', 'on', true);
  -- Held until the end, so nobody can take a ticket number in the middle
  perform 1 from private.ticket_counters where club_id = p_club for update;
  empty_board := not exists (select 1 from public.orders where club_id = p_club);

  insert into public.members (id, club_id, name, title, specialty, skills, description, is_available, unavailability_reason, import_id, created_at)
    select private.import_id_for(p_club, 'crew', c ->> 'id'), p_club, c ->> 'name', c ->> 'role', c ->> 'specialty',
      array(select jsonb_array_elements_text(c -> 'skills')), c ->> 'description',
      coalesce((c ->> 'isAvailable')::boolean, true), c ->> 'unavailabilityReason', p_import, (c ->> 'createdAt')::timestamptz
    from jsonb_array_elements(p_data -> 'crew') c on conflict (id) do nothing;
  get diagnostics n_members = row_count;

  insert into public.projects (id, club_id, name, description, category, status, start_date, deadline, location, latitude,
      longitude, venue, registration, is_outdoor_event, import_id, created_at)
    select private.import_id_for(p_club, 'project', p ->> 'id'), p_club, p ->> 'name', p ->> 'description', p ->> 'category',
      p ->> 'status', (p ->> 'startDate')::date, (p ->> 'deadline')::date, p ->> 'location', (p ->> 'latitude')::float8,
      (p ->> 'longitude')::float8, p -> 'venue', p -> 'registration', (p ->> 'isOutdoorEvent')::boolean, p_import, (p ->> 'createdAt')::timestamptz
    from jsonb_array_elements(p_data -> 'projects') p on conflict (id) do nothing;
  get diagnostics n_projects = row_count;

  with incoming as (
    select o, private.import_id_for(p_club, 'order', o ->> 'id') as id, row_number() over (order by place) as place,
      (substring(o ->> 'ticketNumber' from '^ORD-(\d{1,8})$'))::integer as old_number,
      row_number() over (partition by o ->> 'ticketNumber' order by place) as copy
    from jsonb_array_elements(p_data -> 'orders') with ordinality as list (o, place)
  ), fresh as (
    select *, (empty_board and coalesce(old_number, 0) > 0 and copy = 1) as keeps from incoming i
    where not exists (select 1 from public.orders x where x.id = i.id)
  ), base as (
    select greatest((select next_number from private.ticket_counters where club_id = p_club),
      coalesce((select max(old_number) from fresh where keeps), 0) + 1) as first_free
  )
  insert into public.orders (id, club_id, number, source_ticket, title, description, project_id, assignee_id, status, priority,
      due_date, is_blocked, blocked_reason, blocked_note, blocked_at, import_id, created_at)
    select id, p_club,
      case when keeps then old_number
        else (select first_free from base) + (row_number() over (partition by keeps order by old_number nulls last, place))::integer - 1 end,
      o ->> 'ticketNumber', o ->> 'title', o ->> 'description',
      private.import_id_for(p_club, 'project', o ->> 'projectId'),
      private.import_id_for(p_club, 'crew', o ->> 'assigneeId'),
      o ->> 'status', o ->> 'priority', (o ->> 'dueDate')::date, coalesce((o ->> 'isBlocked')::boolean, false),
      o ->> 'blockedReason', o ->> 'blockedNote', (o ->> 'blockedAt')::timestamptz, p_import, (o ->> 'createdAt')::timestamptz
    from fresh;
  get diagnostics n_orders = row_count;

  select coalesce(max(number), 0) + 1 into top from public.orders where club_id = p_club;
  update private.ticket_counters set next_number = greatest(next_number, top,
    case when empty_board then coalesce((p_data ->> 'nextTicketNumber')::integer, 1) else 1 end) where club_id = p_club;

  insert into public.templates (id, club_id, name, description, category, orders, import_id, created_at)
    select private.import_id_for(p_club, 'template', t ->> 'id'), p_club, t ->> 'name', t ->> 'description', t ->> 'category',
      t -> 'orders', p_import, (t ->> 'createdAt')::timestamptz
    from jsonb_array_elements(coalesce(p_data -> 'templates', '[]')) t
    where not coalesce((t ->> 'isStarter')::boolean, false) on conflict (id) do nothing;
  get diagnostics n_templates = row_count;

  select coalesce(jsonb_agg(d), '[]') into dates from jsonb_array_elements(coalesce(p_data -> 'workspace' -> 'closedDates', '[]')) d
    where not exists (select 1 from public.clubs c, jsonb_array_elements(c.closed_dates) have
      where c.id = p_club and have ->> 'id' = d ->> 'id');
  if jsonb_array_length(dates) > 0 then
    update public.clubs set closed_dates = closed_dates || dates where id = p_club;
  end if;

  -- Old entries have no author. They say so instead of being given one.
  n_activity := 0;
  if n_projects + n_members + n_orders + n_templates > 0 then
    insert into public.activity (club_id, action, entity_type, entity_id, summary, import_id, created_at)
      select p_club, a ->> 'actionType', a ->> 'entityType', a ->> 'entityId', a ->> 'description', p_import, (a ->> 'timestamp')::timestamptz
      from jsonb_array_elements(coalesce(p_data -> 'activity', '[]')) a;
    get diagnostics n_activity = row_count;
  end if;

  counts := jsonb_build_object('projects', n_projects, 'crew', n_members, 'orders', n_orders,
    'templates', n_templates, 'closedDates', jsonb_array_length(dates), 'activity', n_activity);
  insert into public.imports (id, club_id, created_by, counts, closed_date_ids)
    values (p_import, p_club, me, counts, (select coalesce(jsonb_agg(d -> 'id'), '[]') from jsonb_array_elements(dates) d));
  perform set_config('orderup.quiet', 'off', true);
  perform private.log(p_club, 'kitchen_imported', 'workspace', p_import::text,
    format('Imported a kitchen: %s projects, %s orders, %s chefs.', n_projects, n_orders, n_members));
  return counts;
end $$;

-- Takes an import back out, but only while nobody has worked on any of it
create function public.undo_import(p_import uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.imports;
begin
  select * into i from public.imports where id = p_import for update;
  if not found or not private.is_admin(i.club_id) then raise sqlstate 'PT404' using message = 'There is no such import.'; end if;
  if i.undone_at is not null then return; end if;
  perform 1 from private.ticket_counters where club_id = i.club_id for update;
  perform 1 from public.projects where import_id = p_import for update;
  perform 1 from public.members where import_id = p_import for update;
  perform 1 from public.orders where import_id = p_import for update;
  if exists (select 1 from public.projects where import_id = p_import and revision > 1)
    or exists (select 1 from public.orders where import_id = p_import and revision > 1)
    or exists (select 1 from public.members where import_id = p_import and revision > 1)
    or exists (select 1 from public.templates where import_id = p_import and revision > 1)
    or exists (select 1 from public.orders o where o.club_id = i.club_id and o.import_id is distinct from p_import
      and (o.project_id in (select id from public.projects where import_id = p_import)
        or o.assignee_id in (select id from public.members where import_id = p_import)))
    or exists (select 1 from public.project_leads l where l.project_id in (select id from public.projects where import_id = p_import)
        or l.member_id in (select id from public.members where import_id = p_import))
  then
    raise sqlstate 'PT409' using message = 'Someone has already worked on what was imported, so it can no longer be taken out in one go.';
  end if;
  perform set_config('orderup.quiet', 'on', true);
  delete from public.orders where import_id = p_import;
  delete from public.projects where import_id = p_import;
  delete from public.members where import_id = p_import;
  delete from public.templates where import_id = p_import;
  delete from public.activity where import_id = p_import;
  update public.clubs c set closed_dates = (select coalesce(jsonb_agg(d), '[]') from jsonb_array_elements(c.closed_dates) d
      where not i.closed_date_ids ? (d ->> 'id')) where c.id = i.club_id;
  update public.imports set undone_at = now() where id = p_import;
  perform set_config('orderup.quiet', 'off', true);
  perform private.log(i.club_id, 'import_undone', 'workspace', p_import::text, 'Took an imported kitchen back out.');
end $$;

-- ------------------------------------------------------------------ Who may call what

revoke all on all functions in schema private from public, anon;
grant execute on function private.first_time to authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function public.my_clubs, public.create_club, public.get_kitchen, public.apply_changes,
  public.create_invitation, public.revoke_invitation, public.accept_invitation, public.decide_request,
  public.hand_over_club, public.import_kitchen, public.undo_import, public.peek_invitation to authenticated;
grant execute on function public.peek_invitation to anon;

-- A typed name proves nothing, so whoever approves a request also sees the address behind it
create function public.join_requests(p_club uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_admin(p_club);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'email', u.email) order by m.created_at), '[]')
    from public.members m join auth.users u on u.id = m.user_id where m.club_id = p_club and m.status = 'pending');
end $$;
revoke all on function public.join_requests from public, anon;
grant execute on function public.join_requests to authenticated;
