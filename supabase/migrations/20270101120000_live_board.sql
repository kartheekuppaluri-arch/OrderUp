-- The live board: everyone is told that something changed, work is offered before it is someone's,
-- and people are told what concerns them.

-- ------------------------------------------------------------------ Offers

alter table public.orders add column is_offered boolean not null default false;
grant insert (is_offered), update (is_offered) on public.orders to authenticated;

create or replace function private.check_order() returns trigger
language plpgsql set search_path = '' as $$
declare
  me uuid := private.my_member(new.club_id);
  organiser boolean;
begin
  -- Served means nothing is in its way, and a reopened order must not revive an old blocker
  if new.status = 'served' or (tg_op = 'UPDATE' and old.status = 'served') then
    new.is_blocked := false;
  end if;
  if not new.is_blocked then
    new.blocked_reason := null; new.blocked_note := null; new.blocked_at := null;
  elsif tg_op = 'INSERT' or not old.is_blocked then
    new.blocked_at := coalesce(new.blocked_at, now());
  end if;

  -- Work given to someone with an account is an offer until they take it. Taking a free order, or
  -- starting on one, needs no second yes.
  if new.assignee_id is null or new.status <> 'todo' then
    new.is_offered := false;
  elsif tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id then
    new.is_offered := new.assignee_id is distinct from me and exists (
      select 1 from public.members m where m.id = new.assignee_id and m.user_id is not null);
  elsif new.assignee_id is distinct from me or not old.is_offered then
    new.is_offered := old.is_offered;
  end if;

  if current_user <> 'authenticated' then return new; end if;

  organiser := private.is_admin(new.club_id) or private.leads(new.project_id);
  if exists (select 1 from public.projects p where p.id = new.project_id and p.deleted_at is not null) then
    perform private.refuse('That project has been deleted.');
  end if;

  if tg_op = 'INSERT' then
    new.created_by := me;
    if new.assignee_id is not null and new.assignee_id <> me and not organiser then
      perform private.refuse('Only an organiser or event lead can give an order to someone else.');
    end if;
  else
    if new.project_id <> old.project_id and not private.is_admin(new.club_id)
       and not (private.leads(old.project_id) and private.leads(new.project_id)) then
      perform private.refuse('Only an organiser can move an order to another project.');
    end if;
    if not organiser then
      if new.deleted_at is distinct from old.deleted_at then
        perform private.refuse('Only an organiser or event lead can delete an order.');
      end if;
      if new.assignee_id is distinct from old.assignee_id
         and not (old.assignee_id is null and new.assignee_id = me)
         and not (old.assignee_id = me and new.assignee_id is null) then
        perform private.refuse('You can take a free order or give back your own. An organiser or event lead assigns the rest.');
      end if;
      if (new.priority, new.due_date) is distinct from (old.priority, old.due_date)
         and old.created_by is distinct from me then
        perform private.refuse('Only an organiser, the event lead or whoever wrote this order can change its deadline or priority.');
      end if;
      if old.assignee_id is null and new.assignee_id is null and old.created_by is distinct from me then
        perform private.refuse('Take this order first, then you can change it.');
      end if;
    end if;
  end if;

  if new.assignee_id is not null and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id)
     and not exists (select 1 from public.members m where m.id = new.assignee_id and m.status = 'active') then
    perform private.refuse('That person is not in the crew any more.');
  end if;
  return new;
end $$;

create or replace function private.log_order() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  ticket text := 'ORD-' || new.number;
  who text := (select name from public.members where id = new.assignee_id);
  diff jsonb;
  logged boolean := false;
begin
  if current_setting('orderup.quiet', true) = 'on' then return null; end if;
  if tg_op = 'INSERT' then
    perform private.log(new.club_id, 'order_created', 'order', new.id::text,
      format('Created %s (%s)%s.', ticket, new.title, coalesce(' assigned to ' || who, '')));
    return null;
  end if;
  diff := private.difference(to_jsonb(old), to_jsonb(new));
  if diff is null then return null; end if;

  if new.deleted_at is not null and old.deleted_at is null then
    perform private.log(new.club_id, 'order_deleted', 'order', new.id::text,
      format('Deleted %s (%s).', ticket, new.title), diff);
    return null;
  end if;
  if new.status <> old.status then
    perform private.log(new.club_id, 'order_moved', 'order', new.id::text,
      format('Moved %s to %s.', new.title,
        case new.status when 'todo' then 'To Do' when 'in-progress' then 'In Progress' else 'Served' end), diff);
    logged := true;
  end if;
  if new.assignee_id is distinct from old.assignee_id then
    perform private.log(new.club_id,
      case when new.assignee_id is null then 'order_unassigned' else 'order_assigned' end,
      'order', new.id::text,
      case when new.assignee_id is null then format('Unassigned %s.', new.title)
        when new.assignee_id = private.my_member(new.club_id) then format('%s took %s.', who, new.title)
        when new.is_offered then format('Offered %s to %s.', new.title, who)
        else format('%s was assigned %s.', who, new.title) end, diff);
    logged := true;
  elsif old.is_offered and not new.is_offered and new.assignee_id = private.my_member(new.club_id) then
    perform private.log(new.club_id, 'order_taken', 'order', new.id::text, format('%s took %s.', who, new.title), diff);
    logged := true;
  end if;
  if new.is_blocked <> old.is_blocked and new.status <> 'served' then
    perform private.log(new.club_id,
      case when new.is_blocked then 'order_blocked' else 'order_unblocked' end, 'order', new.id::text,
      case when new.is_blocked then format('86''d %s (%s): %s.', ticket, new.title, coalesce(new.blocked_reason, 'Other'))
        else format('Unblocked %s (%s).', ticket, new.title) end, diff);
    logged := true;
  end if;
  if new.priority <> old.priority then
    perform private.log(new.club_id, 'priority_changed', 'order', new.id::text,
      format('Changed %s priority to %s.', new.title, new.priority), diff);
    logged := true;
  end if;
  if new.due_date is distinct from old.due_date then
    perform private.log(new.club_id, 'deadline_changed', 'order', new.id::text,
      format('Updated deadline for %s.', new.title), diff);
    logged := true;
  end if;
  if not logged then
    perform private.log(new.club_id, 'order_edited', 'order', new.id::text, format('Edited %s.', new.title), diff);
  end if;
  return null;
end $$;

-- ------------------------------------------------------------------ What a person may change

-- One place that says which details of which record the app may send. Row level security and the
-- checks above still decide who.
create function private.changeable(p_entity text, out tbl text, out columns text[])
language sql immutable set search_path = '' as $$
  select v.tbl, v.columns::text[] from (values
    ('order', 'orders', '{title,description,project_id,assignee_id,is_offered,status,priority,due_date,is_blocked,blocked_reason,blocked_note}'),
    ('project', 'projects', '{kind,name,description,category,status,start_date,deadline,location,latitude,longitude,venue,registration,is_outdoor_event}'),
    ('member', 'members', '{name,title,specialty,skills,description,is_available,unavailability_reason}'),
    ('template', 'templates', '{name,description,category,orders}'),
    ('club', 'clubs', '{name,description,timezone,holiday_country,holiday_region,closed_dates}')
  ) v (entity, tbl, columns) where v.entity = p_entity
$$;
revoke all on function private.changeable from public, anon;
grant execute on function private.changeable to authenticated;

create or replace function public.apply_changes(p_club uuid, p_request uuid, p_changes jsonb) returns void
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
    select c.tbl, c.columns into tbl, allowed from private.changeable(change ->> 'entity') c;
    if tbl is null then raise sqlstate 'PT400' using message = 'Unknown kind of record.'; end if;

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

-- ------------------------------------------------------------------ Notices

-- Something one person should know. It points at records and never repeats what is in them, so
-- whoever reads it sees only what they may see anyway.
create table public.notices (
  id bigint generated always as identity primary key,
  club_id uuid not null,
  member_id uuid not null,
  kind text not null check (kind in ('order_offered', 'order_declined', 'order_moved_on', 'asked_to_join', 'now_leads')),
  actor_id uuid,
  order_id uuid,
  project_id uuid,
  about_id uuid,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  foreign key (club_id, member_id) references public.members (club_id, id) on delete cascade,
  foreign key (club_id, actor_id) references public.members (club_id, id) on delete set null (actor_id),
  foreign key (club_id, order_id) references public.orders (club_id, id) on delete cascade,
  foreign key (club_id, project_id) references public.projects (club_id, id) on delete cascade,
  foreign key (club_id, about_id) references public.members (club_id, id) on delete cascade
);
create index notices_unread on public.notices (member_id, id desc) where read_at is null;
create index notices_by_club on public.notices (club_id);
create index notices_by_order on public.notices (order_id);
alter table public.notices enable row level security;
revoke all on public.notices from anon, authenticated, public;
grant select on public.notices to authenticated;
create policy "people see their own notices" on public.notices for select to authenticated
  using (member_id = (select private.my_member(club_id)));

-- Only people who can sign in and read it, and never about what they did themselves
create function private.notify(p_club uuid, p_member uuid, p_kind text, p_order uuid default null,
  p_project uuid default null, p_about uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.my_member(p_club);
begin
  if current_setting('orderup.quiet', true) = 'on' or p_member is null or p_member = me then return; end if;
  if not exists (select 1 from public.members where id = p_member and user_id is not null and status = 'active') then return; end if;
  delete from public.notices where member_id = p_member and read_at < now() - interval '30 days';
  insert into public.notices (club_id, member_id, kind, actor_id, order_id, project_id, about_id)
    values (p_club, p_member, p_kind, me, p_order, p_project, p_about);
end $$;

create function private.notice_order() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.my_member(new.club_id);
  offered_by uuid;
begin
  if tg_op = 'UPDATE' and (new.assignee_id, new.is_offered, new.deleted_at, new.status)
     is not distinct from (old.assignee_id, old.is_offered, old.deleted_at, old.status) then return null; end if;

  if tg_op = 'UPDATE' and old.is_offered and not (new.is_offered and new.assignee_id = old.assignee_id and new.deleted_at is null) then
    select actor_id into offered_by from public.notices
      where order_id = new.id and member_id = old.assignee_id and kind = 'order_offered' order by id desc limit 1;
    -- Answered, or withdrawn: nobody needs to answer it any more
    update public.notices set read_at = now() where order_id = new.id and kind = 'order_offered' and read_at is null;
  end if;
  if new.deleted_at is not null then return null; end if;

  if new.is_offered and (tg_op = 'INSERT' or not old.is_offered or new.assignee_id is distinct from old.assignee_id) then
    perform private.notify(new.club_id, new.assignee_id, 'order_offered', p_order => new.id);
  end if;
  if tg_op = 'UPDATE' and new.assignee_id is distinct from old.assignee_id and old.assignee_id is not null then
    if old.assignee_id = me then
      if old.is_offered then perform private.notify(new.club_id, offered_by, 'order_declined', p_order => new.id); end if;
    elsif not old.is_offered and new.status <> 'served' then
      perform private.notify(new.club_id, old.assignee_id, 'order_moved_on', p_order => new.id);
    end if;
  end if;
  return null;
end $$;
create trigger notice_order after insert or update on public.orders for each row execute function private.notice_order();

create function private.notice_member() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'pending' and (tg_op = 'INSERT' or old.status <> 'pending') then
    perform private.notify(new.club_id, m.id, 'asked_to_join', p_about => new.id)
      from public.members m where m.club_id = new.club_id and m.role in ('owner', 'admin') and m.status = 'active';
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status <> 'pending' then
    update public.notices set read_at = now() where about_id = new.id and kind = 'asked_to_join' and read_at is null;
  end if;
  return null;
end $$;
create trigger notice_member after insert or update on public.members for each row execute function private.notice_member();

create function private.notice_lead() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify(new.club_id, new.member_id, 'now_leads', p_project => new.project_id);
  return null;
end $$;
create trigger notice_lead after insert on public.project_leads for each row execute function private.notice_lead();

create function public.read_notices(p_club uuid, p_notices bigint[]) returns void
language sql security definer set search_path = '' as $$
  update public.notices set read_at = now()
  where id = any (p_notices) and club_id = p_club and read_at is null and member_id = private.my_member(p_club)
$$;
revoke all on function public.read_notices from public, anon;
grant execute on function public.read_notices to authenticated;

create or replace function public.get_kitchen(p_slug text) returns jsonb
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
    'notices', (select coalesce(jsonb_agg(to_jsonb(n) order by n.id desc), '[]') from (
      select * from public.notices where club_id = c.id and member_id = me.id and read_at is null order by id desc limit 30) n),
    'activity', (select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc, a.id desc), '[]') from (
      select * from public.activity where club_id = c.id order by created_at desc, id desc limit 60) a));
end $$;

-- ------------------------------------------------------------------ Live signals

-- "Something changed in this club", once per transaction and nothing more. Everyone then reads it
-- with their own rights. An open connection can outlive a membership for up to an hour, so a signal
-- must never say what changed.
create function private.tell() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  row_now jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  club text := coalesce(row_now ->> 'club_id', row_now ->> 'id');
begin
  if current_setting('orderup.told', true) = club then return null; end if;
  perform set_config('orderup.told', club, true);
  begin
    perform realtime.send('{}'::jsonb, 'changed', 'club:' || club, true);
  exception when others then
    -- Saving someone's work matters more than telling others at once. They look again by themselves
    raise warning 'No live signal: %', sqlerrm;
  end;
  return null;
end $$;
revoke all on function private.tell, private.notify, private.notice_order, private.notice_member, private.notice_lead
  from public, anon, authenticated;

create trigger tell_clubs after update on public.clubs for each row execute function private.tell();
create trigger tell_members after insert or update on public.members for each row execute function private.tell();
create trigger tell_keys after insert or delete on public.member_keys for each row execute function private.tell();
create trigger tell_leads after insert or delete on public.project_leads for each row execute function private.tell();
create trigger tell_projects after insert or update on public.projects for each row execute function private.tell();
create trigger tell_orders after insert or update or delete on public.orders for each row execute function private.tell();
create trigger tell_templates after insert or update on public.templates for each row execute function private.tell();

-- Members may listen to their own club, and nobody may send: there is no insert policy
create function private.may_listen(p_topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when p_topic ~ '^club:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    then private.is_member(substr(p_topic, 6)::uuid) else false end
$$;
revoke all on function private.may_listen from public, anon;
grant execute on function private.may_listen to authenticated;
create policy "members hear their own club" on realtime.messages for select to authenticated
  using (extension = 'broadcast' and private.may_listen((select realtime.topic())));
