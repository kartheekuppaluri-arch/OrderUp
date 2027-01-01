-- Running an event: stations, checklists, orders that wait for others, comments, and The Pass.

create function private.today(p_club uuid) returns date
language plpgsql stable security definer set search_path = '' as $$
begin
  return (select (now() at time zone timezone)::date from public.clubs where id = p_club);
exception when invalid_parameter_value then
  return (now() at time zone 'UTC')::date; -- A timezone this database does not know
end $$;

-- The same people who may change an order may change its checklist and what it waits for
create function private.may_work(p_order uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.orders o where o.id = p_order and o.deleted_at is null and private.is_member(o.club_id)
    and (private.is_admin(o.club_id) or private.leads(o.project_id)
      or private.my_member(o.club_id) in (o.assignee_id, o.created_by)))
$$;

-- ------------------------------------------------------------------ Tables

create table public.stations (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision integer not null default 1,
  deleted_at timestamptz,
  unique (club_id, id)
);

alter table public.orders
  add column station_id uuid,
  add column needs_check boolean not null default false,
  add column at_pass boolean not null default false,
  add column excused boolean not null default false,
  add column promise text check (length(btrim(promise)) between 1 and 120),
  add foreign key (club_id, station_id) references public.stations (club_id, id) on delete set null (station_id);
create index orders_by_station on public.orders (station_id);
grant insert (station_id, needs_check, at_pass), update (station_id, needs_check, at_pass, promise) on public.orders to authenticated;

-- "If this burns, I'll bring the speaker back myself." Off unless an organiser turns it on, made only by
-- the person who has the order, dropped without a reason, never about money, never logged or counted.
alter table public.clubs add column promises_on boolean not null default false;
grant update (promises_on) on public.clubs to authenticated;

create table public.order_checks (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null,
  order_id uuid not null,
  text text not null check (length(btrim(text)) between 1 and 200),
  done boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision integer not null default 1,
  deleted_at timestamptz,
  foreign key (club_id, order_id) references public.orders (club_id, id) on delete cascade
);
create index order_checks_by_order on public.order_checks (order_id);
create index order_checks_by_club on public.order_checks (club_id) where deleted_at is null;

create table public.order_links (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null,
  order_id uuid not null,
  waits_for uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision integer not null default 1,
  deleted_at timestamptz,
  check (order_id <> waits_for),
  foreign key (club_id, order_id) references public.orders (club_id, id) on delete cascade,
  foreign key (club_id, waits_for) references public.orders (club_id, id) on delete cascade
);
create unique index order_links_once on public.order_links (order_id, waits_for) where deleted_at is null;
create index order_links_waiting on public.order_links (waits_for) where deleted_at is null;
create index order_links_by_club on public.order_links (club_id) where deleted_at is null;

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null,
  order_id uuid not null,
  author_id uuid,
  body text not null check (length(body) <= 2000 and (deleted_at is not null or length(btrim(body)) > 0)),
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (club_id, order_id) references public.orders (club_id, id) on delete cascade,
  foreign key (club_id, author_id) references public.members (club_id, id) on delete set null (author_id)
);
create index comments_by_order on public.comments (order_id, created_at);
create index comments_by_club on public.comments (club_id);

-- ------------------------------------------------------------------ Rules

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

  -- The Pass: finished, and waiting for a second look. Only for orders that ask for one.
  if not new.needs_check or new.status <> 'in-progress' then new.at_pass := false; end if;

  -- 86'd before its deadline: whatever was missing was said in time, so it never counts as burnt.
  -- A new deadline starts afresh.
  if tg_op = 'UPDATE' and new.due_date is distinct from old.due_date then new.excused := false; end if;
  if new.is_blocked and new.due_date >= private.today(new.club_id) then new.excused := true; end if;

  if tg_op = 'UPDATE' and new.assignee_id is distinct from old.assignee_id then new.promise := null; end if;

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
    if old.needs_check and not new.needs_check and not organiser then
      perform private.refuse('Only an organiser or event lead can skip the second look.');
    end if;
    if old.needs_check and new.status = 'served' and old.status <> 'served' and not organiser then
      perform private.refuse('This one goes to The Pass first. An organiser or event lead serves it.');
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

  if tg_op = 'UPDATE' and new.promise is not null and new.promise is distinct from old.promise then
    if new.assignee_id is distinct from me or new.is_offered then
      perform private.refuse('Only the person who has an order can promise something for it.');
    end if;
    if not (select c.promises_on from public.clubs c where c.id = new.club_id) then
      perform private.refuse('Promises are switched off in this club.');
    end if;
    if new.promise ~* '(₹|\$|€|£|\m(rs|inr|rupees?|money|cash|pay|paying|treat|buy|upi|fine)\M)' then
      perform private.refuse('A promise never involves money. Choose something you would do, not something you would pay for.');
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
  diff := private.difference(to_jsonb(old) - 'promise', to_jsonb(new) - 'promise');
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
  if new.at_pass <> old.at_pass and new.status = old.status then
    perform private.log(new.club_id, 'order_moved', 'order', new.id::text,
      format(case when new.at_pass then 'Put %s on The Pass.' else 'Took %s back from The Pass.' end, new.title), diff);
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

-- Switched off means gone for everyone, not kept for later
create function private.drop_promises() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.orders set promise = null where club_id = new.id and promise is not null;
  return null;
end $$;
create trigger drop_promises after update on public.clubs for each row
  when (old.promises_on and not new.promises_on) execute function private.drop_promises();

-- Two orders must never wait for each other, however long the way round
create function private.check_link() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.deleted_at is not null then return new; end if;
  -- One at a time per club, or two people could each add half of a circle
  perform pg_advisory_xact_lock(hashtextextended('links:' || new.club_id, 0));
  if exists (
    with recursive ahead (id) as (
      select new.waits_for
      union
      select l.waits_for from ahead join public.order_links l on l.order_id = ahead.id and l.deleted_at is null
    ) select 1 from ahead where id = new.order_id
  ) then
    raise sqlstate 'PT400' using message = 'Those two would wait for each other, so neither could start.';
  end if;
  return new;
end $$;
create trigger check_link before insert or update on public.order_links for each row execute function private.check_link();

create function private.check_comment() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.author_id := private.my_member(new.club_id);
  elsif new.deleted_at is not null then
    new.body := ''; -- Deleted means gone, not hidden
  end if;
  return new;
end $$;
create trigger check_comment before insert or update on public.comments for each row execute function private.check_comment();

create trigger touch_station before update on public.stations for each row execute function private.touch();
create trigger touch_check before update on public.order_checks for each row execute function private.touch();
create trigger touch_link before update on public.order_links for each row execute function private.touch();

-- ------------------------------------------------------------------ Who may see and do what

alter table public.stations enable row level security;
alter table public.order_checks enable row level security;
alter table public.order_links enable row level security;
alter table public.comments enable row level security;
revoke all on public.stations, public.order_checks, public.order_links, public.comments from anon, authenticated, public;
grant select on public.stations, public.order_checks, public.order_links, public.comments to authenticated;
grant insert (id, club_id, name), update (name, deleted_at) on public.stations to authenticated;
grant insert (id, club_id, order_id, text, done), update (text, done, deleted_at) on public.order_checks to authenticated;
grant insert (id, club_id, order_id, waits_for), update (deleted_at) on public.order_links to authenticated;
grant insert (id, club_id, order_id, body), update (deleted_at) on public.comments to authenticated;

create policy "members see stations" on public.stations for select to authenticated using ((select private.is_member(club_id)));
create policy "organisers add stations" on public.stations for insert to authenticated with check ((select private.is_admin(club_id)));
create policy "organisers change stations" on public.stations for update to authenticated
  using ((select private.is_admin(club_id))) with check ((select private.is_admin(club_id)));

create policy "members see checklists" on public.order_checks for select to authenticated using ((select private.is_member(club_id)));
create policy "whoever works an order adds to its checklist" on public.order_checks for insert to authenticated
  with check (private.may_work(order_id));
create policy "whoever works an order ticks its checklist" on public.order_checks for update to authenticated
  using (private.may_work(order_id)) with check (private.may_work(order_id));

create policy "members see what waits" on public.order_links for select to authenticated using ((select private.is_member(club_id)));
create policy "whoever works an order says what it waits for" on public.order_links for insert to authenticated
  with check (private.may_work(order_id));
create policy "whoever works an order changes what it waits for" on public.order_links for update to authenticated
  using (private.may_work(order_id)) with check (private.may_work(order_id));

create policy "members read comments" on public.comments for select to authenticated using ((select private.is_member(club_id)));
create policy "members comment" on public.comments for insert to authenticated with check (private.is_member(club_id));
create policy "authors and organisers delete comments" on public.comments for update to authenticated
  using (author_id = private.my_member(club_id) or private.is_admin(club_id))
  with check (author_id = private.my_member(club_id) or private.is_admin(club_id));

create or replace function private.changeable(p_entity text, out tbl text, out columns text[])
language sql immutable set search_path = '' as $$
  select v.tbl, v.columns::text[] from (values
    ('order', 'orders', '{title,description,project_id,assignee_id,is_offered,station_id,needs_check,at_pass,promise,status,priority,due_date,is_blocked,blocked_reason,blocked_note}'),
    ('project', 'projects', '{kind,name,description,category,status,start_date,deadline,location,latitude,longitude,venue,registration,is_outdoor_event}'),
    ('member', 'members', '{name,title,specialty,skills,description,is_available,unavailability_reason}'),
    ('template', 'templates', '{name,description,category,orders}'),
    ('station', 'stations', '{name}'),
    ('check', 'order_checks', '{order_id,text,done}'),
    ('link', 'order_links', '{order_id,waits_for}'),
    ('club', 'clubs', '{name,description,timezone,holiday_country,holiday_region,closed_dates,promises_on}')
  ) v (entity, tbl, columns) where v.entity = p_entity
$$;

-- ------------------------------------------------------------------ Notices and signals

alter table public.notices drop constraint notices_kind_check, add constraint notices_kind_check check (kind in
  ('order_offered', 'order_declined', 'order_moved_on', 'asked_to_join', 'now_leads',
   'at_pass', 'sent_back', 'order_released', 'commented'));

create or replace function private.notice_order() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.my_member(new.club_id);
  offered_by uuid;
begin
  if tg_op = 'UPDATE' and (new.assignee_id, new.is_offered, new.deleted_at, new.status, new.at_pass)
     is not distinct from (old.assignee_id, old.is_offered, old.deleted_at, old.status, old.at_pass) then return null; end if;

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
  if tg_op = 'UPDATE' and new.at_pass <> old.at_pass and new.status <> 'served' then
    if new.at_pass then
      -- The event's leads look first. Without one, the organisers do
      perform private.notify(new.club_id, m.id, 'at_pass', p_order => new.id) from public.members m
        where m.club_id = new.club_id and m.status = 'active' and case
          when exists (select 1 from public.project_leads l where l.project_id = new.project_id)
          then exists (select 1 from public.project_leads l where l.project_id = new.project_id and l.member_id = m.id)
          else m.role in ('owner', 'admin') end;
    else
      perform private.notify(new.club_id, new.assignee_id, 'sent_back', p_order => new.id);
    end if;
  end if;
  if tg_op = 'UPDATE' and old.at_pass and not new.at_pass then
    update public.notices set read_at = now() where order_id = new.id and kind = 'at_pass' and read_at is null;
  end if;

  -- Serving this may be all that someone else was waiting for
  if tg_op = 'UPDATE' and new.status = 'served' and old.status <> 'served' then
    perform private.notify(new.club_id, w.assignee_id, 'order_released', p_order => w.id)
      from public.order_links l join public.orders w on w.id = l.order_id
      where l.waits_for = new.id and l.deleted_at is null and w.deleted_at is null and w.status <> 'served'
        and not exists (select 1 from public.order_links other join public.orders o on o.id = other.waits_for
          where other.order_id = w.id and other.deleted_at is null and o.deleted_at is null and o.status <> 'served');
  end if;
  return null;
end $$;

-- Whoever has the order, wrote it, or already said something about it. One notice per order is enough
create function private.notice_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.notices where order_id = new.order_id and kind = 'commented' and read_at is null and member_id <> new.author_id;
  perform private.notify(new.club_id, who, 'commented', p_order => new.order_id) from (
    select assignee_id from public.orders where id = new.order_id
    union select created_by from public.orders where id = new.order_id
    union select author_id from public.comments where order_id = new.order_id and deleted_at is null) as involved (who);
  return null;
end $$;
create trigger notice_comment after insert on public.comments for each row execute function private.notice_comment();

create trigger tell_stations after insert or update on public.stations for each row execute function private.tell();
create trigger tell_checks after insert or update on public.order_checks for each row execute function private.tell();
create trigger tell_links after insert or update on public.order_links for each row execute function private.tell();
create trigger tell_comments after insert or update on public.comments for each row execute function private.tell();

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
    'stations', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name) order by s.created_at, s.id), '[]')
      from public.stations s where s.club_id = c.id and s.deleted_at is null),
    'checks', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'order_id', k.order_id, 'text', k.text, 'done', k.done) order by k.created_at, k.id), '[]')
      from public.order_checks k where k.club_id = c.id and k.deleted_at is null),
    'links', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'order_id', l.order_id, 'waits_for', l.waits_for)), '[]')
      from public.order_links l where l.club_id = c.id and l.deleted_at is null),
    'notices', (select coalesce(jsonb_agg(to_jsonb(n) order by n.id desc), '[]') from (
      select * from public.notices where club_id = c.id and member_id = me.id and read_at is null order by id desc limit 30) n),
    'activity', (select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc, a.id desc), '[]') from (
      select * from public.activity where club_id = c.id order by created_at desc, id desc limit 60) a));
end $$;

revoke all on function private.today, private.may_work, private.check_link, private.check_comment, private.notice_comment, private.drop_promises
  from public, anon, authenticated;
grant execute on function private.today, private.may_work to authenticated;
