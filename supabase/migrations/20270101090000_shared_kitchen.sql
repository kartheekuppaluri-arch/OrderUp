-- The shared kitchen: clubs, people, permissions, orders and their history.
--
-- Rules every table follows:
--   * it carries club_id, and links use (club_id, id) so a record can never point into another club;
--   * row level security decides who may see or change a row; screens only hide buttons;
--   * visitors who are not signed in (role anon) get no table at all;
--   * columns the server owns (ticket numbers, authors, times) cannot be written by a client;
--   * work is never erased by a client: it is marked deleted, and people leave.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ------------------------------------------------------------------ Tables

create table public.clubs (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 3 and 40),
  name text not null check (length(btrim(name)) between 2 and 80),
  description text not null default '' check (length(description) <= 240),
  timezone text not null default 'Asia/Kolkata' check (length(timezone) <= 64),
  holiday_country text check (holiday_country ~ '^[A-Z]{2}$'),
  holiday_region text check (holiday_region ~ '^[A-Z]{2}-[A-Z0-9]{1,3}$'),
  closed_dates jsonb not null default '[]'
    check (jsonb_typeof(closed_dates) = 'array' and pg_column_size(closed_dates) < 65536),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A member is a person in the crew. user_id is empty until that person has an account.
create table public.members (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs on delete cascade,
  user_id uuid references auth.users on delete set null,
  name text not null check (length(btrim(name)) between 1 and 80),
  title text not null default '' check (length(title) <= 80),
  specialty text not null default '' check (length(specialty) <= 120),
  skills text[] not null default '{}' check (cardinality(skills) <= 50),
  description text not null default '' check (length(description) <= 1000),
  is_available boolean not null default true,
  unavailability_reason text check (length(unavailability_reason) <= 200),
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  status text not null default 'active' check (status in ('active', 'pending', 'suspended', 'left')),
  import_id uuid,
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (club_id, id),
  unique (club_id, user_id),
  check (role = 'member' or user_id is not null or status = 'left')
);
create unique index one_owner_per_club on public.members (club_id) where role = 'owner';
create index members_by_user on public.members (user_id);

-- Keys open what a role alone does not: money, sponsors and guest details.
create table public.member_keys (
  club_id uuid not null,
  member_id uuid not null,
  key text not null check (key in ('till', 'sponsors', 'guest_list')),
  created_at timestamptz not null default now(),
  primary key (member_id, key),
  foreign key (club_id, member_id) references public.members (club_id, id) on delete cascade
);
create index member_keys_by_club on public.member_keys (club_id);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs on delete cascade,
  kind text not null default 'event' check (kind in ('event', 'ongoing')),
  name text not null check (length(btrim(name)) between 1 and 80),
  description text not null default '' check (length(description) <= 2000),
  category text not null default '' check (length(category) <= 80),
  status text not null default 'active' check (status in ('planning', 'active', 'completed', 'archived')),
  start_date date not null,
  deadline date not null,
  location text check (length(location) <= 200),
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  venue jsonb check (pg_column_size(venue) < 4096),
  registration jsonb check (
    registration is null or (registration ->> 'url' ~* '^https?://' and pg_column_size(registration) < 4096)
  ),
  is_outdoor_event boolean not null default false,
  import_id uuid,
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (club_id, id),
  check (deadline >= start_date)
);

create table public.project_leads (
  club_id uuid not null,
  project_id uuid not null,
  member_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (project_id, member_id),
  foreign key (club_id, project_id) references public.projects (club_id, id) on delete cascade,
  foreign key (club_id, member_id) references public.members (club_id, id) on delete cascade
);
create index project_leads_by_member on public.project_leads (member_id);
create index project_leads_by_club on public.project_leads (club_id);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs on delete cascade,
  number integer not null check (number > 0),
  title text not null check (length(btrim(title)) between 1 and 200),
  description text not null default '' check (length(description) <= 4000),
  project_id uuid not null,
  assignee_id uuid,
  status text not null default 'todo' check (status in ('todo', 'in-progress', 'served')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  due_date date,
  is_blocked boolean not null default false,
  blocked_reason text check (length(blocked_reason) <= 80),
  blocked_note text check (length(blocked_note) <= 600),
  blocked_at timestamptz,
  created_by uuid,
  source_ticket text,
  import_id uuid,
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (club_id, number),
  unique (club_id, id),
  foreign key (club_id, project_id) references public.projects (club_id, id),
  foreign key (club_id, assignee_id) references public.members (club_id, id) on delete set null (assignee_id),
  foreign key (club_id, created_by) references public.members (club_id, id) on delete set null (created_by)
);
create index orders_by_project on public.orders (project_id);
create index orders_by_assignee on public.orders (assignee_id);

create table public.templates (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  description text not null default '' check (length(description) <= 2000),
  category text not null default '' check (length(category) <= 80),
  is_starter boolean not null default false,
  orders jsonb not null default '[]'
    check (jsonb_typeof(orders) = 'array' and pg_column_size(orders) < 262144),
  import_id uuid,
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index templates_by_club on public.templates (club_id);

-- Only a fingerprint of the link is kept, so a copy of this table cannot be used to join.
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs on delete cascade,
  token_hash bytea not null unique,
  role text not null default 'member' check (role in ('admin', 'member')),
  email text check (email = lower(email) and length(email) <= 254),
  member_id uuid,
  needs_approval boolean not null default false,
  max_uses integer not null default 1 check (max_uses between 1 and 200),
  uses integer not null default 0,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  check (uses <= max_uses),
  foreign key (club_id, member_id) references public.members (club_id, id) on delete cascade,
  foreign key (club_id, created_by) references public.members (club_id, id) on delete set null (created_by)
);
create index invitations_by_club on public.invitations (club_id);

-- One permanent log for the feed, each record's history and the audit. visibility says who may read it.
create table public.activity (
  id bigint generated always as identity primary key,
  club_id uuid not null references public.clubs on delete cascade,
  actor_id uuid,
  action text not null,
  entity_type text not null check (entity_type in ('order', 'project', 'crew', 'workspace')),
  entity_id text not null,
  summary text not null,
  changes jsonb,
  visibility text not null default 'club'
    check (visibility in ('club', 'admins', 'till', 'sponsors', 'guest_list')),
  import_id uuid,
  created_at timestamptz not null default now(),
  foreign key (club_id, actor_id) references public.members (club_id, id) on delete set null (actor_id)
);
create index activity_newest on public.activity (club_id, created_at desc, id desc);

create table public.imports (
  id uuid primary key,
  club_id uuid not null references public.clubs on delete cascade,
  created_by uuid,
  counts jsonb not null,
  closed_date_ids jsonb not null default '[]',
  created_at timestamptz not null default now(),
  undone_at timestamptz,
  foreign key (club_id, created_by) references public.members (club_id, id) on delete set null (created_by)
);
create index imports_by_club on public.imports (club_id);

create table private.ticket_counters (
  club_id uuid primary key references public.clubs on delete cascade,
  next_number integer not null default 1
);

-- Changes already applied, so a retry after a lost reply is recognised instead of repeated.
create table private.applied_requests (
  club_id uuid not null references public.clubs on delete cascade,
  request_id uuid not null,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (club_id, request_id)
);

-- ------------------------------------------------------------------ Who is asking

create function private.my_member(p_club uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.members
  where club_id = p_club and user_id = (select auth.uid()) and status = 'active'
$$;

create function private.is_member(p_club uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members
    where club_id = p_club and user_id = (select auth.uid()) and status = 'active')
$$;

create function private.is_admin(p_club uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members
    where club_id = p_club and user_id = (select auth.uid()) and status = 'active'
      and role in ('owner', 'admin'))
$$;

create function private.is_owner(p_club uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members
    where club_id = p_club and user_id = (select auth.uid()) and status = 'active' and role = 'owner')
$$;

create function private.leads(p_project uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.project_leads l
    join public.members m on m.id = l.member_id
    where l.project_id = p_project and m.user_id = (select auth.uid()) and m.status = 'active')
$$;

create function private.leads_something(p_club uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.project_leads l
    join public.members m on m.id = l.member_id
    where l.club_id = p_club and m.user_id = (select auth.uid()) and m.status = 'active')
$$;

-- Owners hold every key. Everyone else holds only what an owner handed them.
create function private.has_key(p_club uuid, p_key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    where m.club_id = p_club and m.user_id = (select auth.uid()) and m.status = 'active'
      and (m.role = 'owner'
        or exists (select 1 from public.member_keys k where k.member_id = m.id and k.key = p_key)))
$$;

-- ------------------------------------------------------------------ Server-owned columns and rules

create function private.touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if tg_table_name <> 'clubs' then new.revision := old.revision + 1; end if;
  return new;
end $$;

create function private.refuse(p_message text) returns void
language plpgsql set search_path = '' as $$
begin
  raise sqlstate 'PT403' using message = p_message;
end $$;

create function private.number_order() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.number is null then
    update private.ticket_counters set next_number = next_number + 1
      where club_id = new.club_id returning next_number - 1 into new.number;
  end if;
  return new;
end $$;

-- The checks below bind people using the app directly. The server's own functions, which run as
-- their owner, have already made their own checks.
create function private.check_order() returns trigger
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

create function private.check_project() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and new.deleted_at is distinct from old.deleted_at
     and not private.is_admin(new.club_id) then
    perform private.refuse('Only an organiser can delete a project.');
  end if;
  return new;
end $$;

create function private.check_member() returns trigger
language plpgsql set search_path = '' as $$
declare
  mine boolean;
begin
  if current_user <> 'authenticated' then return new; end if;
  if tg_op = 'INSERT' then
    if new.user_id is not null or new.role <> 'member' or new.status <> 'active' then
      perform private.refuse('People with an account join through an invitation.');
    end if;
    return new;
  end if;

  mine := old.user_id is not null and old.user_id = auth.uid();
  if new.role is distinct from old.role then
    if not private.is_owner(new.club_id) or old.role = 'owner' or new.role = 'owner' then
      perform private.refuse('Only the owner can change roles, and ownership is handed over separately.');
    end if;
    if new.role = 'admin' and (new.user_id is null or new.status <> 'active') then
      perform private.refuse('Only an active member with an account can be an admin.');
    end if;
  end if;
  if new.status is distinct from old.status then
    if old.role = 'owner' then
      perform private.refuse('Hand over ownership before the owner leaves.');
    end if;
    if old.role = 'admin' and not mine and not private.is_owner(new.club_id) then
      perform private.refuse('Only the owner can remove or suspend an admin.');
    end if;
    if old.status = 'pending' or new.status = 'pending' then
      perform private.refuse('Requests to join are approved or declined, not edited.');
    end if;
    if not private.is_admin(new.club_id) and not (mine and new.status = 'left') then
      perform private.refuse('Only an organiser can do that.');
    end if;
  end if;
  if new.title is distinct from old.title and not private.is_admin(new.club_id) then
    perform private.refuse('Ask an organiser to change your role in the crew.');
  end if;
  return new;
end $$;

-- Leaving gives back unfinished work, keys, rank and events. Finished work keeps its name.
create function private.member_left() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('left', 'suspended') and old.status = 'active' then
    delete from public.member_keys where member_id = new.id;
    if new.status = 'left' then
      update public.orders set assignee_id = null
        where assignee_id = new.id and status <> 'served' and deleted_at is null;
      delete from public.project_leads where member_id = new.id;
      update public.members set role = 'member' where id = new.id and role <> 'member';
    end if;
  end if;
  return null;
end $$;

create function private.project_deleted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    update public.orders set deleted_at = new.deleted_at
      where project_id = new.id and deleted_at is null;
  end if;
  return null;
end $$;

-- ------------------------------------------------------------------ The log

create function private.log(
  p_club uuid, p_action text, p_type text, p_entity text, p_summary text,
  p_changes jsonb default null, p_visibility text default 'club'
) returns void
language sql security definer set search_path = '' as $$
  insert into public.activity (club_id, actor_id, action, entity_type, entity_id, summary, changes, visibility)
  select p_club,
    (select id from public.members where club_id = p_club and user_id = (select auth.uid())),
    p_action, p_type, p_entity, p_summary, p_changes, p_visibility
$$;

-- What changed between two versions of a row, leaving out bookkeeping
create function private.difference(p_old jsonb, p_new jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_object_agg(n.key, jsonb_build_object('from', p_old -> n.key, 'to', n.value))
  from jsonb_each(p_new) n
  where n.value is distinct from p_old -> n.key
    and n.key not in ('updated_at', 'revision', 'created_at', 'blocked_at')
$$;

create function private.log_order() returns trigger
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
        else format('%s was assigned %s.', who, new.title) end, diff);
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

create function private.log_project() returns trigger
language plpgsql security definer set search_path = '' as $$
declare diff jsonb;
begin
  if current_setting('orderup.quiet', true) = 'on' then return null; end if;
  if tg_op = 'INSERT' then
    perform private.log(new.club_id, 'project_created', 'project', new.id::text, format('Created project %s.', new.name));
    return null;
  end if;
  diff := private.difference(to_jsonb(old), to_jsonb(new));
  if diff is null then return null; end if;
  if new.deleted_at is not null and old.deleted_at is null then
    perform private.log(new.club_id, 'project_deleted', 'project', new.id::text, format('Deleted project %s.', new.name), diff);
  else
    perform private.log(new.club_id, 'project_updated', 'project', new.id::text,
      case when diff ? 'venue' and new.venue is not null then format('Set the venue for %s: %s.', new.name, new.venue ->> 'name')
        when diff ? 'registration' then format('Updated registration for %s.', new.name)
        else format('Updated project %s.', new.name) end, diff);
  end if;
  return null;
end $$;

create function private.log_member() returns trigger
language plpgsql security definer set search_path = '' as $$
declare diff jsonb;
begin
  if current_setting('orderup.quiet', true) = 'on' then return null; end if;
  if tg_op = 'INSERT' then
    if new.status = 'pending' then
      perform private.log(new.club_id, 'join_requested', 'crew', new.id::text, format('%s asked to join.', new.name), null, 'admins');
    else
      perform private.log(new.club_id, 'crew_added', 'crew', new.id::text,
        case when new.user_id is null then format('Added %s to the crew.', new.name) else format('%s joined the crew.', new.name) end);
    end if;
    return null;
  end if;
  diff := private.difference(to_jsonb(old) - 'user_id', to_jsonb(new) - 'user_id');
  if new.user_id is not null and old.user_id is null then
    perform private.log(new.club_id, 'crew_joined', 'crew', new.id::text, format('%s joined with their own account.', new.name));
  end if;
  if diff is null then return null; end if;
  if new.status <> old.status then
    perform private.log(new.club_id,
      case when new.status = 'left' then 'crew_removed' else 'access_changed' end, 'crew', new.id::text,
      case new.status when 'left' then format('%s left the crew.', new.name)
        when 'suspended' then format('Paused access for %s.', new.name)
        else case when old.status = 'pending' then format('%s joined the crew.', new.name)
          else format('%s is back in the crew.', new.name) end end, diff,
      case when new.status = 'suspended' or old.status = 'suspended' then 'admins' else 'club' end);
  elsif new.role <> old.role then
    perform private.log(new.club_id, 'access_changed', 'crew', new.id::text, format('%s is now %s.', new.name,
      case new.role when 'owner' then 'the owner' when 'admin' then 'an admin' else 'a member' end), diff);
  elsif new.is_available <> old.is_available then
    -- The reason can be personal, so it stays on the profile and out of the permanent log
    perform private.log(new.club_id, 'crew_availability_changed', 'crew', new.id::text,
      case when new.is_available then format('%s is back on the line (available).', new.name)
        else format('Marked %s as unavailable.', new.name) end);
  else
    perform private.log(new.club_id, 'crew_updated', 'crew', new.id::text,
      format('Updated crew profile for %s.', new.name), diff - 'unavailability_reason');
  end if;
  return null;
end $$;

create function private.log_club() returns trigger
language plpgsql security definer set search_path = '' as $$
declare diff jsonb := private.difference(to_jsonb(old), to_jsonb(new));
begin
  if diff is null or current_setting('orderup.quiet', true) = 'on' then return null; end if;
  perform private.log(new.id, 'workspace_updated', 'workspace', new.id::text,
    case when diff ? 'closed_dates' then 'Updated the closed dates.'
      else format('Updated workspace details for %s.', new.name) end, diff);
  return null;
end $$;

create function private.log_template() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('orderup.quiet', true) = 'on' then return null; end if;
  perform private.log(new.club_id, 'template_changed', 'workspace', new.id::text, format(
    case when tg_op = 'INSERT' then 'Saved the Chef''s Special %s.'
      when new.deleted_at is not null then 'Deleted the Chef''s Special %s.'
      else 'Edited the Chef''s Special %s.' end, new.name));
  return null;
end $$;

create function private.log_key() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  k public.member_keys := case when tg_op = 'DELETE' then old else new end;
  who text := (select name from public.members where id = k.member_id);
  label text := case k.key when 'till' then 'Till' when 'sponsors' then 'Sponsors' else 'Guest List' end;
begin
  if who is null then return null; end if;
  perform private.log(k.club_id, 'access_changed', 'crew', k.member_id::text,
    format(case when tg_op = 'DELETE' then '%s no longer holds the %s key.' else '%s now holds the %s key.' end, who, label));
  return null;
end $$;

create function private.log_lead() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  l public.project_leads := case when tg_op = 'DELETE' then old else new end;
  who text := (select name from public.members where id = l.member_id);
  event text := (select name from public.projects where id = l.project_id);
begin
  if who is null or event is null then return null; end if;
  perform private.log(l.club_id, 'access_changed', 'project', l.project_id::text,
    format(case when tg_op = 'DELETE' then '%s no longer leads %s.' else '%s now leads %s.' end, who, event));
  return null;
end $$;

create trigger number_order before insert on public.orders for each row execute function private.number_order();
create trigger check_order before insert or update on public.orders for each row execute function private.check_order();
create trigger touch_order before update on public.orders for each row execute function private.touch();
create trigger log_order after insert or update on public.orders for each row execute function private.log_order();
create trigger check_project before update on public.projects for each row execute function private.check_project();
create trigger touch_project before update on public.projects for each row execute function private.touch();
create trigger log_project after insert or update on public.projects for each row execute function private.log_project();
create trigger project_deleted after update on public.projects for each row execute function private.project_deleted();
create trigger check_member before insert or update on public.members for each row execute function private.check_member();
create trigger touch_member before update on public.members for each row execute function private.touch();
create trigger log_member after insert or update on public.members for each row execute function private.log_member();
create trigger member_left after update on public.members for each row execute function private.member_left();
create trigger touch_club before update on public.clubs for each row execute function private.touch();
create trigger log_club after update on public.clubs for each row execute function private.log_club();
create trigger touch_template before update on public.templates for each row execute function private.touch();
create trigger log_template after insert or update on public.templates for each row execute function private.log_template();
create trigger log_key after insert or delete on public.member_keys for each row execute function private.log_key();
create trigger log_lead after insert or delete on public.project_leads for each row execute function private.log_lead();

-- ------------------------------------------------------------------ Who may see and change what

alter table public.clubs enable row level security;
alter table public.members enable row level security;
alter table public.member_keys enable row level security;
alter table public.projects enable row level security;
alter table public.project_leads enable row level security;
alter table public.orders enable row level security;
alter table public.templates enable row level security;
alter table public.invitations enable row level security;
alter table public.activity enable row level security;
alter table public.imports enable row level security;
alter table private.ticket_counters enable row level security;
alter table private.applied_requests enable row level security;

create policy "members see their club" on public.clubs for select to authenticated
  using (private.is_member(id));
create policy "organisers edit their club" on public.clubs for update to authenticated
  using (private.is_admin(id)) with check (private.is_admin(id));

create policy "members see the crew" on public.members for select to authenticated
  using (user_id = (select auth.uid())
    or (status <> 'pending' and private.is_member(club_id)) or private.is_admin(club_id));
create policy "organisers add chefs" on public.members for insert to authenticated
  with check (private.is_admin(club_id));
create policy "organisers and the person edit a profile" on public.members for update to authenticated
  using (private.is_admin(club_id) or id = private.my_member(club_id))
  with check (private.is_admin(club_id) or user_id = (select auth.uid()));

create policy "members see who holds keys" on public.member_keys for select to authenticated
  using (private.is_member(club_id));
create policy "the owner hands out keys" on public.member_keys for insert to authenticated
  with check (private.is_owner(club_id));
create policy "the owner takes keys back" on public.member_keys for delete to authenticated
  using (private.is_owner(club_id));

create policy "members see projects" on public.projects for select to authenticated
  using (private.is_member(club_id));
create policy "organisers create projects" on public.projects for insert to authenticated
  with check (private.is_admin(club_id));
create policy "organisers and leads edit projects" on public.projects for update to authenticated
  using (private.is_admin(club_id) or private.leads(id))
  with check (private.is_admin(club_id) or private.leads(id));

create policy "members see event leads" on public.project_leads for select to authenticated
  using (private.is_member(club_id));
create policy "organisers choose event leads" on public.project_leads for insert to authenticated
  with check (private.is_admin(club_id));
create policy "organisers release event leads" on public.project_leads for delete to authenticated
  using (private.is_admin(club_id));

create policy "members see orders" on public.orders for select to authenticated
  using (private.is_member(club_id));
create policy "members write orders" on public.orders for insert to authenticated
  with check (private.is_member(club_id));
-- Which fields each of them may change is decided in private.check_order
create policy "organisers, leads, chefs and authors change orders" on public.orders for update to authenticated
  using (private.is_admin(club_id) or private.leads(project_id)
    or (private.is_member(club_id) and (assignee_id is null
      or assignee_id = private.my_member(club_id) or created_by = private.my_member(club_id))))
  with check (private.is_member(club_id));

create policy "members see templates" on public.templates for select to authenticated
  using (private.is_member(club_id));
create policy "organisers and leads add templates" on public.templates for insert to authenticated
  with check (private.is_admin(club_id) or private.leads_something(club_id));
create policy "organisers and leads edit templates" on public.templates for update to authenticated
  using (private.is_admin(club_id) or private.leads_something(club_id))
  with check (private.is_admin(club_id) or private.leads_something(club_id));

create policy "organisers see invitations" on public.invitations for select to authenticated
  using (private.is_admin(club_id));
create policy "organisers see imports" on public.imports for select to authenticated
  using (private.is_admin(club_id));

create policy "people see the activity meant for them" on public.activity for select to authenticated
  using (case visibility
    when 'club' then private.is_member(club_id)
    when 'admins' then private.is_admin(club_id)
    else private.has_key(club_id, visibility) end);

-- Supabase grants everything on new tables by default. Take it all back, then list what is allowed.
revoke all on all tables in schema public from anon, authenticated, public;
revoke all on all sequences in schema public from anon, authenticated, public;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated, public;
alter default privileges revoke execute on functions from public;

grant select on public.clubs, public.members, public.member_keys, public.projects, public.project_leads,
  public.orders, public.templates, public.activity, public.imports to authenticated;
grant select (id, club_id, role, email, member_id, needs_approval, max_uses, uses, expires_at, revoked_at,
  created_by, created_at) on public.invitations to authenticated;

grant update (name, description, timezone, holiday_country, holiday_region, closed_dates)
  on public.clubs to authenticated;
grant insert (id, club_id, name, title, specialty, skills, description, is_available, unavailability_reason)
  on public.members to authenticated;
grant update (name, title, specialty, skills, description, is_available, unavailability_reason, role, status)
  on public.members to authenticated;
grant insert (club_id, member_id, key), delete on public.member_keys to authenticated;
grant insert (id, club_id, kind, name, description, category, status, start_date, deadline, location, latitude,
  longitude, venue, registration, is_outdoor_event) on public.projects to authenticated;
grant update (kind, name, description, category, status, start_date, deadline, location, latitude, longitude,
  venue, registration, is_outdoor_event, deleted_at) on public.projects to authenticated;
grant insert (club_id, project_id, member_id), delete on public.project_leads to authenticated;
grant insert (id, club_id, title, description, project_id, assignee_id, status, priority, due_date, is_blocked,
  blocked_reason, blocked_note) on public.orders to authenticated;
grant update (title, description, project_id, assignee_id, status, priority, due_date, is_blocked,
  blocked_reason, blocked_note, deleted_at) on public.orders to authenticated;
grant insert (id, club_id, name, description, category, orders) on public.templates to authenticated;
grant update (name, description, category, orders, deleted_at) on public.templates to authenticated;

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_member, private.is_member, private.is_admin, private.is_owner,
  private.leads, private.leads_something, private.has_key, private.refuse to authenticated;
