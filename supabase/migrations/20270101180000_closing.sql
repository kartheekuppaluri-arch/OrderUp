-- Closing the kitchen: what an event leaves behind, starting again from it, and handing over.

-- ------------------------------------------------------------------------------------ The Recipe Book

-- One recipe for each closed event. `facts` is the record as it was on closing: no screen can change it, and
-- starting a new event from it copies and never touches it. Amounts of money are not in it, because
-- everyone in the club reads the Recipe Book.
create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null,
  project_id uuid not null unique,
  facts jsonb not null,
  serves integer check (serves between 0 and 1000000),
  went_well text not null default '' check (length(went_well) <= 4000),
  went_badly text not null default '' check (length(went_badly) <= 4000),
  next_time text not null default '' check (length(next_time) <= 4000),
  closed_by uuid,
  closed_at timestamptz not null default now(),
  reopened_at timestamptz,
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (club_id, id),
  foreign key (club_id, project_id) references public.projects (club_id, id) on delete cascade,
  foreign key (club_id, closed_by) references public.members (club_id, id)
);
create index recipes_by_club on public.recipes (club_id, closed_at desc);

alter table public.projects add column made_from uuid,
  add foreign key (club_id, made_from) references public.recipes (club_id, id) on delete set null (made_from);
create index projects_made_from on public.projects (made_from) where made_from is not null;

create function private.event_facts(p_project uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'name', p.name, 'category', p.category, 'description', p.description, 'start_date', p.start_date, 'deadline', p.deadline,
    'location', p.location, 'is_outdoor', p.is_outdoor_event, 'made_from', p.made_from,
    'leads', (select coalesce(jsonb_agg(m.name order by m.name), '[]') from public.project_leads l join public.members m on m.id = l.member_id where l.project_id = p.id),
    'scrapped', (select count(*) from public.orders o where o.project_id = p.id and o.deleted_at is not null),
    'orders', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', o.id, 'number', o.number, 'title', o.title, 'description', o.description, 'priority', o.priority,
        'due_in', o.due_date - p.start_date, 'needs_check', o.needs_check, 'by', m.name,
        'station_id', o.station_id, 'station', s.name, 'excused', o.excused,
        'served_in', (served.at at time zone c.timezone)::date - p.start_date,
        'checks', (select coalesce(jsonb_agg(k.text order by k.created_at, k.id), '[]') from public.order_checks k where k.order_id = o.id and k.deleted_at is null),
        'waits_for', (select coalesce(jsonb_agg(w.waits_for), '[]') from public.order_links w join public.orders b on b.id = w.waits_for
          where w.order_id = o.id and w.deleted_at is null and b.project_id = p.id and b.deleted_at is null)
      ) order by o.due_date nulls last, o.number), '[]')
      from public.orders o left join public.members m on m.id = o.assignee_id left join public.stations s on s.id = o.station_id
      left join lateral (select max(a.created_at) as at from public.activity a where a.club_id = o.club_id and a.entity_id = o.id::text
        and a.action = 'order_moved' and a.changes ? 'status') served on true
      where o.project_id = p.id and o.deleted_at is null),
    'sessions', (select coalesce(jsonb_agg(jsonb_build_object('title', s.title, 'day', (s.starts_at at time zone c.timezone)::date - p.start_date,
        'from', to_char(s.starts_at at time zone c.timezone, 'HH24:MI'), 'minutes', round(extract(epoch from s.ends_at - s.starts_at) / 60),
        'place', s.place, 'notes', s.notes) order by s.starts_at, s.id), '[]') from public.sessions s where s.project_id = p.id and s.deleted_at is null),
    'places', (select coalesce(jsonb_agg(jsonb_build_object('place', b.place, 'stage', b.stage, 'capacity', b.capacity, 'access', b.access) order by b.created_at, b.id), '[]')
      from public.bookings b where b.project_id = p.id and b.deleted_at is null),
    'borrowed', (select coalesce(jsonb_agg(jsonb_build_object('item', l.item, 'quantity', l.quantity, 'lender', l.lender) order by l.created_at, l.id), '[]')
      from public.loans l where l.project_id = p.id and l.deleted_at is null))
  from public.projects p join public.clubs c on c.id = p.club_id where p.id = p_project
$$;

create trigger touch_recipes before update on public.recipes for each row execute function private.touch();
create trigger tell_recipes after insert or update on public.recipes for each row execute function private.tell();

-- A closed event stays closed until somebody opens it on purpose
create function private.keep_closed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.deleted_at is not null or new.status = 'served' then return new; end if;
  if tg_op = 'UPDATE' and (new.project_id, new.status, new.deleted_at) is not distinct from (old.project_id, old.status, old.deleted_at) then return new; end if;
  -- Waits for somebody who is closing the event right now, and then sees that it is closed
  perform 1 from public.projects where id = new.project_id for key share;
  if exists (select 1 from public.recipes where project_id = new.project_id and reopened_at is null) then
    perform private.refuse('That event is closed. Open it again first, or choose another one.');
  end if;
  return new;
end $$;
create trigger keep_closed before insert or update on public.orders for each row execute function private.keep_closed();

create function private.opened_again() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.recipes set reopened_at = now() where project_id = new.id and reopened_at is null;
  return null;
end $$;
create trigger opened_again after update on public.projects for each row
  when (old.status in ('completed', 'archived') and new.status not in ('completed', 'archived')) execute function private.opened_again();

-- Last orders: every ticket is served, moved or scrapped before the event closes
create function public.close_event(p_project uuid, p_serves integer, p_well text, p_badly text, p_next text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  p public.projects;
  r public.recipes;
  left_open integer;
begin
  select * into p from public.projects where id = p_project and deleted_at is null;
  if p.id is null or not private.is_member(p.club_id) then raise sqlstate 'PT404' using message = 'That event is not here any more.'; end if;
  if not private.runs(p.club_id, p.id) then perform private.refuse('Only an organiser or event lead can close an event.'); end if;
  -- Orders point at this row, so none can arrive between the counting and the closing
  select * into p from public.projects where id = p_project for update;
  if p.deleted_at is not null then raise sqlstate 'PT404' using message = 'That event is not here any more.'; end if;
  select * into r from public.recipes where project_id = p.id;
  if r.id is not null and r.reopened_at is null then return r.id; end if;
  select count(*) into left_open from public.orders where project_id = p.id and deleted_at is null and status <> 'served';
  if left_open > 0 then
    raise sqlstate 'PT409' using message = format('%s still open. Serve, move or scrap each one first.', case left_open when 1 then 'One order is' else left_open || ' orders are' end);
  end if;
  insert into public.recipes (club_id, project_id, facts, serves, went_well, went_badly, next_time, closed_by)
    values (p.club_id, p.id, private.event_facts(p.id), p_serves, btrim(p_well), btrim(p_badly), btrim(p_next), private.my_member(p.club_id))
    on conflict (project_id) do update set facts = excluded.facts, serves = excluded.serves, went_well = excluded.went_well,
      went_badly = excluded.went_badly, next_time = excluded.next_time, closed_by = excluded.closed_by, closed_at = now(), reopened_at = null
    returning * into r;
  update public.projects set status = 'completed' where id = p.id and status <> 'completed';
  perform private.log(p.club_id, 'project_updated', 'project', p.id::text, format('Closed %s and wrote its recipe.', p.name));
  return r.id;
end $$;

-- A new event with the same work, moved to the new date. The client chooses p_id, so sending it twice
-- makes one event. The plan for the money comes along only for somebody who may see it
create function public.start_from_recipe(p_recipe uuid, p_id uuid, p_name text, p_start date, p_parts text[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.recipes;
  f jsonb;
  zone text;
begin
  select * into r from public.recipes where id = p_recipe;
  if r.id is null or not private.is_member(r.club_id) then raise sqlstate 'PT404' using message = 'That recipe is not here any more.'; end if;
  if not private.is_admin(r.club_id) then perform private.refuse('Only an organiser can start an event.'); end if;
  if length(btrim(coalesce(p_name, ''))) not between 1 and 80 or p_start is null then raise sqlstate 'PT400' using message = 'Write a name and a first day.'; end if;
  f := r.facts;
  select timezone into zone from public.clubs where id = r.club_id;
  insert into public.projects (id, club_id, name, description, category, status, start_date, deadline, location, is_outdoor_event, made_from)
    values (p_id, r.club_id, btrim(p_name), f ->> 'description', f ->> 'category', 'planning', p_start,
      p_start + ((f ->> 'deadline')::date - (f ->> 'start_date')::date), f ->> 'location', (f ->> 'is_outdoor')::boolean, r.id)
    on conflict (id) do nothing;
  if not found then
    if exists (select 1 from public.projects where id = p_id and made_from = r.id) then return p_id; end if;
    raise sqlstate 'PT400' using message = 'Please try again.';
  end if;

  -- One line in the activity for the whole event, not one for each order
  perform set_config('orderup.quiet', 'on', true), set_config('orderup.shifting', 'yes', true);
  if 'orders' = any (p_parts) then
    create temporary table copied on commit drop as
      select gen_random_uuid() as id, (o ->> 'id')::uuid as was, o, at from jsonb_array_elements(f -> 'orders') with ordinality x (o, at);
    insert into public.orders (id, club_id, title, description, project_id, priority, due_date, needs_check, station_id, created_by)
      select n.id, r.club_id, o ->> 'title', o ->> 'description', p_id, o ->> 'priority', p_start + (o ->> 'due_in')::integer, (o ->> 'needs_check')::boolean,
        (select s.id from public.stations s where s.club_id = r.club_id and s.id = (o ->> 'station_id')::uuid and s.deleted_at is null), private.my_member(r.club_id)
      from copied n order by at;
    insert into public.order_checks (club_id, order_id, text, created_at)
      select r.club_id, n.id, k, now() + make_interval(secs => place / 1000.0) from copied n, jsonb_array_elements_text(o -> 'checks') with ordinality c (k, place);
    insert into public.order_links (club_id, order_id, waits_for)
      select r.club_id, n.id, b.id from copied n, jsonb_array_elements_text(o -> 'waits_for') w join copied b on b.was = w::uuid;
    drop table copied;
  end if;
  if 'schedule' = any (p_parts) then
    insert into public.sessions (club_id, project_id, title, starts_at, ends_at, place, notes)
      select r.club_id, p_id, s ->> 'title', t, t + make_interval(mins => (s ->> 'minutes')::integer), s ->> 'place', s ->> 'notes'
      from jsonb_array_elements(f -> 'sessions') s, lateral (select (p_start + (s ->> 'day')::integer + (s ->> 'from')::time) at time zone zone as t) x;
  end if;
  if 'places' = any (p_parts) then
    -- Last year's booking books nothing this year
    insert into public.bookings (club_id, project_id, place, capacity, access)
      select r.club_id, p_id, b ->> 'place', (b ->> 'capacity')::integer, b ->> 'access' from jsonb_array_elements(f -> 'places') b where b ->> 'stage' <> 'declined';
  end if;
  if 'budget' = any (p_parts) and private.has_key(r.club_id, 'till') then
    insert into public.budget_lines (club_id, project_id, name, planned_paise)
      select club_id, p_id, name, planned_paise from public.budget_lines where project_id = r.project_id order by created_at;
  end if;
  perform set_config('orderup.quiet', '', true), set_config('orderup.shifting', '', true);
  perform private.log(r.club_id, 'project_updated', 'project', p_id::text, format('Started %s from the recipe of %s.', btrim(p_name), f ->> 'name'));
  return p_id;
end $$;

-- -------------------------------------------------------------------------------------------- Handover

-- One person passes on what they look after. Each thing is a key on their ring: offered to somebody by
-- name, and theirs only once they accept it.
create table public.handovers (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null,
  from_id uuid not null,
  note text not null default '' check (length(note) <= 4000),
  started_by uuid,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  finished_by uuid,
  cancelled_at timestamptz,
  unique (club_id, id),
  foreign key (club_id, from_id) references public.members (club_id, id),
  foreign key (club_id, started_by) references public.members (club_id, id),
  foreign key (club_id, finished_by) references public.members (club_id, id)
);
create unique index one_handover_at_a_time on public.handovers (from_id) where finished_at is null and cancelled_at is null;
create index handovers_by_club on public.handovers (club_id, started_at desc);

create table public.handover_keys (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null,
  handover_id uuid not null,
  kind text not null check (kind in ('ownership', 'admin', 'till', 'sponsors', 'guest_list', 'event', 'orders', 'places', 'borrowed', 'companies')),
  project_id uuid,
  to_id uuid not null,
  offered_by uuid not null,
  offered_at timestamptz not null default now(),
  accepted_at timestamptz,
  closed_at timestamptz,
  moved integer,
  check ((kind in ('event', 'orders')) = (project_id is not null)),
  foreign key (club_id, handover_id) references public.handovers (club_id, id) on delete cascade,
  foreign key (club_id, project_id) references public.projects (club_id, id),
  foreign key (club_id, to_id) references public.members (club_id, id),
  foreign key (club_id, offered_by) references public.members (club_id, id)
);
create unique index one_offer_for_each_key on public.handover_keys (handover_id, kind, coalesce(project_id, handover_id)) where accepted_at is null and closed_at is null;
create index handover_keys_by_handover on public.handover_keys (handover_id);

do $$
declare name text;
begin
  foreach name in array array['recipes', 'handovers', 'handover_keys'] loop
    execute format('alter table public.%I enable row level security', name);
    execute format('revoke all on public.%I from anon, authenticated, public', name);
  end loop;
  foreach name in array array['handovers', 'handover_keys'] loop
    execute format('create trigger tell_%1$s after insert or update on public.%1$I for each row execute function private.tell()', name);
  end loop;
end $$;
grant select on public.recipes to authenticated;
create policy "members read the recipe book" on public.recipes for select to authenticated using ((select private.is_member(club_id)));
create policy "whoever runs the event writes its review" on public.recipes for update to authenticated
  using (private.runs(club_id, project_id)) with check (private.runs(club_id, project_id));
grant update (serves, went_well, went_badly, next_time) on public.recipes to authenticated;

-- What somebody looks after right now. Counted from the records themselves, so nothing can be forgotten.
-- Numbers only: whoever reads this may not hold the key to what is counted
create function private.ring_of(p_member uuid) returns table (kind text, project_id uuid, how_many integer)
language sql stable security definer set search_path = '' as $$
  select case m.role when 'owner' then 'ownership' else 'admin' end, null::uuid, 1 from public.members m where m.id = p_member and m.role <> 'member'
  union all select k.key, null, 1 from public.member_keys k where k.member_id = p_member
  union all select 'event', p.id, 1 from public.project_leads l join public.projects p on p.id = l.project_id
    where l.member_id = p_member and p.deleted_at is null and p.status not in ('completed', 'archived')
  union all select 'orders', o.project_id, count(*)::integer from public.orders o where o.assignee_id = p_member and o.deleted_at is null and o.status <> 'served' group by o.project_id
  union all select 'places', null, count(*)::integer from public.bookings b join public.projects p on p.id = b.project_id
    where b.owner_id = p_member and b.deleted_at is null and p.deleted_at is null and p.status not in ('completed', 'archived') having count(*) > 0
  union all select 'borrowed', null, count(*)::integer from public.loans l where l.holder_id = p_member and l.deleted_at is null and l.returned_on is null having count(*) > 0
  union all select 'companies', null, count(*)::integer from public.sponsorships s
    where s.owner_id = p_member and s.deleted_at is null and s.stage <> 'declined' having count(*) > 0
$$;

-- What nobody looks after, in the whole club, once this person is gone
create function private.without_owner(p_club uuid, p_leaving uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'orders', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'title', o.title, 'offered', o.is_offered) order by o.number), '[]') from public.orders o
      left join public.members m on m.id = o.assignee_id
      where o.club_id = p_club and o.deleted_at is null and o.status <> 'served' and (o.assignee_id is null or o.is_offered or m.status <> 'active')),
    'debts', case when exists (select 1 from private.keyholders(p_club) k (id) where k.id <> p_leaving) then 0
      else (select count(*) from public.expenses e where e.club_id = p_club and (e.status = 'submitted' or (e.status = 'approved' and private.still_owed(e) > 0))) end,
    'promises', (select count(*) from public.sponsorships s left join public.members m on m.id = s.owner_id
      where s.club_id = p_club and s.deleted_at is null and s.stage = 'pledged' and (m.id is null or m.status <> 'active' or m.id = p_leaving)
        and exists (select 1 from public.promises p join public.orders o on o.id = p.order_id
          where p.sponsorship_id = s.id and p.deleted_at is null and (o.status <> 'served' or o.deleted_at is not null))))
$$;

create function private.open_handover(p_handover uuid) returns public.handovers
language plpgsql security definer set search_path = '' as $$
declare h public.handovers;
begin
  select * into h from public.handovers where id = p_handover for update;
  if h.id is null or not private.is_member(h.club_id) then raise sqlstate 'PT404' using message = 'That handover is not here any more.'; end if;
  if h.finished_at is not null or h.cancelled_at is not null then raise sqlstate 'PT409' using message = 'This handover is over already.'; end if;
  return h;
end $$;

-- Roles and keys are the owner's to give. Everything else an organiser may pass on
create function private.may_pass(p_club uuid, p_member uuid, p_kind text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where id = p_member and club_id = p_club and status = 'active'
    and (role = 'owner' or (role = 'admin' and p_kind not in ('ownership', 'admin', 'till', 'sponsors', 'guest_list'))))
$$;

create function public.start_handover(p_club uuid, p_from uuid, p_id uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare who text;
begin
  if not private.is_member(p_club) then raise sqlstate 'PT404' using message = 'There is no club here that you can open.'; end if;
  if not private.is_admin(p_club) then perform private.refuse('Only an organiser can start a handover.'); end if;
  select name into who from public.members where id = p_from and club_id = p_club and status = 'active';
  if who is null then raise sqlstate 'PT404' using message = 'That person is not in the crew any more.'; end if;
  insert into public.handovers (id, club_id, from_id, note, started_by) values (p_id, p_club, p_from, btrim(p_note), private.my_member(p_club)) on conflict do nothing;
  if not found then
    if exists (select 1 from public.handovers where id = p_id and club_id = p_club) then return; end if;
    raise sqlstate 'PT409' using message = format('%s is handing over already.', who);
  end if;
  perform private.log(p_club, 'crew_updated', 'crew', p_from::text, format('%s started handing over.', who));
end $$;

create function public.offer_key(p_handover uuid, p_kind text, p_project uuid, p_to uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  h public.handovers := private.open_handover(p_handover);
  me uuid := private.my_member(h.club_id);
  t public.members;
  takes_part boolean;
begin
  if not private.may_pass(h.club_id, me, p_kind) then
    perform private.refuse(case when private.is_admin(h.club_id) then 'Only the owner can pass on roles and keys.' else 'Only an organiser can do that.' end);
  end if;
  if not exists (select 1 from private.ring_of(h.from_id) r where r.kind = p_kind and r.project_id is not distinct from p_project) then
    raise sqlstate 'PT409' using message = 'That has been passed on already.';
  end if;
  select * into t from public.members where id = p_to and club_id = h.club_id and status = 'active';
  if t.id is null or t.id = h.from_id then raise sqlstate 'PT400' using message = 'Choose somebody else in the crew.'; end if;
  takes_part := t.user_id is not null;
  if not takes_part then perform private.refuse(format('%s has no account yet, so they cannot accept it. Invite them first.', t.name)); end if;
  if p_kind = 'companies' and t.role <> 'owner' and not exists (select 1 from public.member_keys where member_id = t.id and key = 'sponsors') then
    perform private.refuse(format('%s needs the Sponsors key first.', t.name));
  end if;
  update public.handover_keys set closed_at = now() where handover_id = h.id and kind = p_kind and project_id is not distinct from p_project and accepted_at is null and closed_at is null;
  insert into public.handover_keys (club_id, handover_id, kind, project_id, to_id, offered_by) values (h.club_id, h.id, p_kind, p_project, p_to, me);
  perform private.notify(h.club_id, p_to, 'key_offered', null, p_project, h.from_id);
end $$;

create function public.answer_key(p_key uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  k public.handover_keys;
  h public.handovers;
  me uuid;
  who text;
  what text;
  n integer := 1;
begin
  select * into k from public.handover_keys where id = p_key;
  if k.id is null or private.my_member(k.club_id) is distinct from k.to_id then raise sqlstate 'PT404' using message = 'That is not waiting for you any more.'; end if;
  h := private.open_handover(k.handover_id);
  select * into k from public.handover_keys where id = p_key for update;
  me := k.to_id;
  if k.accepted_at is not null and p_accept then return; end if;
  if k.accepted_at is not null or k.closed_at is not null then raise sqlstate 'PT409' using message = 'That is not waiting for you any more.'; end if;
  if not p_accept then
    update public.handover_keys set closed_at = now() where id = k.id;
    perform private.notify(h.club_id, k.offered_by, 'key_declined', null, k.project_id, h.from_id);
    return;
  end if;
  -- Asked again now: whoever offered it may have lost the right, or the person may not hold it any more
  if not private.may_pass(h.club_id, k.offered_by, k.kind) then perform private.refuse('Whoever offered this may not pass it on any more. Ask the owner.'); end if;
  if not exists (select 1 from private.ring_of(h.from_id) r where r.kind = k.kind and r.project_id is not distinct from k.project_id) then
    raise sqlstate 'PT409' using message = 'That has been passed on already.';
  end if;
  select name into who from public.members where id = me;

  case k.kind
    when 'ownership' then
      update public.members set role = 'admin' where id = h.from_id and role = 'owner';
      update public.members set role = 'owner' where id = me;
    when 'admin' then
      update public.members set role = 'member' where id = h.from_id and role = 'admin';
      update public.members set role = 'admin' where id = me and role = 'member';
    when 'till', 'sponsors', 'guest_list' then
      insert into public.member_keys (club_id, member_id, key) values (h.club_id, me, k.kind) on conflict do nothing;
      delete from public.member_keys where member_id = h.from_id and key = k.kind;
    when 'event' then
      insert into public.project_leads (club_id, project_id, member_id) values (h.club_id, k.project_id, me) on conflict do nothing;
      delete from public.project_leads where project_id = k.project_id and member_id = h.from_id;
    when 'orders' then
      update public.orders set assignee_id = me where assignee_id = h.from_id and project_id = k.project_id and deleted_at is null and status <> 'served';
      get diagnostics n = row_count;
    when 'places' then
      update public.bookings set owner_id = me where owner_id = h.from_id and club_id = h.club_id and deleted_at is null;
      get diagnostics n = row_count;
    when 'borrowed' then
      update public.loans set holder_id = me where holder_id = h.from_id and club_id = h.club_id and deleted_at is null and returned_on is null;
      get diagnostics n = row_count;
    when 'companies' then
      if not private.has_key(h.club_id, 'sponsors') then perform private.refuse('You need the Sponsors key first.'); end if;
      update public.sponsorships set owner_id = me where owner_id = h.from_id and club_id = h.club_id and deleted_at is null and stage <> 'declined';
      get diagnostics n = row_count;
  end case;
  update public.handover_keys set accepted_at = now(), moved = n where id = k.id;
  what := case k.kind when 'ownership' then 'the club' when 'admin' then 'the organiser role' when 'till' then 'the Till key' when 'sponsors' then 'the Sponsors key'
    when 'guest_list' then 'the Guest list key' when 'event' then 'the lead of ' || (select name from public.projects where id = k.project_id)
    when 'orders' then format('%s open order(s) in %s', n, (select name from public.projects where id = k.project_id))
    when 'places' then 'the place bookings' when 'borrowed' then 'the borrowed items' else 'the sponsors they looked after' end;
  perform private.log(h.club_id, 'crew_updated', 'crew', h.from_id::text,
    format('%s took over %s from %s.', who, what, (select name from public.members where id = h.from_id)));
end $$;

-- Roles and keys left on the ring end here. Work does not: it has to be somebody's first
create function public.finish_handover(p_handover uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  h public.handovers := private.open_handover(p_handover);
  me uuid := private.my_member(h.club_id);
  missing jsonb;
  who text;
begin
  if not private.is_admin(h.club_id) then perform private.refuse('Only an organiser can finish a handover.'); end if;
  -- New orders take their number from this row, so none can slip in while we look
  perform 1 from private.ticket_counters where club_id = h.club_id for update;
  if exists (select 1 from private.ring_of(h.from_id) r where r.kind not in ('admin', 'till', 'sponsors', 'guest_list')) then
    raise sqlstate 'PT409' using message = 'Something is still on the ring. Pass on each one first.';
  end if;
  if exists (select 1 from private.ring_of(h.from_id) r) and not private.is_owner(h.club_id) then
    perform private.refuse('Roles and keys end with this, so the owner has to finish it.');
  end if;
  missing := private.without_owner(h.club_id, h.from_id);
  if jsonb_array_length(missing -> 'orders') > 0 or (missing ->> 'debts')::integer > 0 or (missing ->> 'promises')::integer > 0 then
    raise sqlstate 'PT409' using message = 'Something in the club has nobody who looks after it. See the list.';
  end if;
  delete from public.member_keys where member_id = h.from_id;
  update public.members set role = 'member' where id = h.from_id and role = 'admin';
  update public.handover_keys set closed_at = now() where handover_id = h.id and accepted_at is null and closed_at is null;
  update public.handovers set finished_at = now(), finished_by = me where id = h.id;
  select name into who from public.members where id = h.from_id;
  perform private.log(h.club_id, 'crew_updated', 'crew', h.from_id::text, format('%s has handed over everything.', who));
end $$;

create function public.cancel_handover(p_handover uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare h public.handovers := private.open_handover(p_handover);
begin
  if not private.is_admin(h.club_id) then perform private.refuse('Only an organiser can stop a handover.'); end if;
  update public.handover_keys set closed_at = now() where handover_id = h.id and accepted_at is null and closed_at is null;
  update public.handovers set cancelled_at = now() where id = h.id;
end $$;

create function public.edit_handover_note(p_handover uuid, p_was text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare h public.handovers := private.open_handover(p_handover);
begin
  if not private.is_admin(h.club_id) and private.my_member(h.club_id) <> h.from_id then perform private.refuse('Only an organiser or the person handing over can write this.'); end if;
  if h.note <> p_was then raise sqlstate 'PT409' using message = 'Somebody changed this note meanwhile. It now shows their version.'; end if;
  update public.handovers set note = btrim(p_note) where id = h.id;
end $$;

-- Organisers see all of them. Everyone else sees their own, and what is offered to them
create function public.get_handovers(p_club uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := private.my_member(p_club);
  organiser boolean := private.is_admin(p_club);
begin
  if me is null or not private.is_member(p_club) then raise sqlstate 'PT404' using message = 'There is no club here that you can open.'; end if;
  return jsonb_build_object(
    'handovers', (select coalesce(jsonb_agg(to_jsonb(h) || jsonb_build_object(
        'ring', case when h.finished_at is null and h.cancelled_at is null then (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from private.ring_of(h.from_id) r) else '[]' end,
        'missing', case when organiser and h.finished_at is null and h.cancelled_at is null then private.without_owner(p_club, h.from_id) end,
        'keys', (select coalesce(jsonb_agg(to_jsonb(k) order by k.offered_at, k.id), '[]') from public.handover_keys k where k.handover_id = h.id and k.closed_at is null)
      ) order by h.started_at desc), '[]')
      from public.handovers h where h.club_id = p_club and (organiser or h.from_id = me)),
    'for_me', (select coalesce(jsonb_agg(to_jsonb(k) || jsonb_build_object('from_id', h.from_id, 'note', h.note,
        'how_many', (select r.how_many from private.ring_of(h.from_id) r where r.kind = k.kind and r.project_id is not distinct from k.project_id)) order by k.offered_at), '[]')
      from public.handover_keys k join public.handovers h on h.id = k.handover_id
      where k.club_id = p_club and k.to_id = me and k.accepted_at is null and k.closed_at is null and h.finished_at is null and h.cancelled_at is null));
end $$;

alter table public.notices drop constraint notices_kind_check, add constraint notices_kind_check check (kind in
  ('order_offered', 'order_declined', 'order_moved_on', 'asked_to_join', 'now_leads', 'at_pass', 'sent_back', 'order_released', 'commented',
   'expense_submitted', 'expense_approved', 'expense_rejected', 'expense_repaid', 'key_offered', 'key_declined'));

revoke all on function private.event_facts, private.keep_closed, private.opened_again, private.ring_of, private.without_owner, private.open_handover, private.may_pass from public, anon, authenticated;
revoke all on function public.close_event, public.start_from_recipe, public.start_handover, public.offer_key, public.answer_key, public.finish_handover,
  public.cancel_handover, public.edit_handover_note, public.get_handovers from public, anon;
grant execute on function public.close_event, public.start_from_recipe, public.start_handover, public.offer_key, public.answer_key, public.finish_handover,
  public.cancel_handover, public.edit_handover_note, public.get_handovers to authenticated;
