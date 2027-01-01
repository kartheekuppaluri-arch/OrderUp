-- Service day, part one: what happens when, where it happens, and what was borrowed for it.
-- Nothing here is about guests. Every member sees these; the people who run an event change them.

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null,
  project_id uuid not null,
  title text not null check (length(btrim(title)) between 1 and 120),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  place text not null default '' check (length(place) <= 120),
  lead_id uuid,
  notes text not null default '' check (length(notes) <= 1000),
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint ends_after_it_starts check (ends_at > starts_at and ends_at <= starts_at + interval '3 days'),
  foreign key (club_id, project_id) references public.projects (club_id, id),
  foreign key (club_id, lead_id) references public.members (club_id, id)
);
create index sessions_by_project on public.sessions (project_id, starts_at);

-- A place someone asked for. Finding it on a map books nothing: only an answer makes it confirmed
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null,
  project_id uuid not null,
  place text not null check (length(btrim(place)) between 1 and 120),
  stage text not null default 'idea' check (stage in ('idea', 'asked', 'confirmed', 'declined')),
  starts_at timestamptz,
  ends_at timestamptz,
  capacity integer check (capacity between 1 and 100000),
  access text not null default '' check (length(access) <= 300),
  proof text not null default '' check (length(proof) <= 300),
  next_step text not null default '' check (length(next_step) <= 200),
  follow_up_on date,
  owner_id uuid,
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint both_times_or_none check ((starts_at is null) = (ends_at is null) and (starts_at is null or ends_at > starts_at)),
  constraint confirmed_says_when_and_by_whom check (stage <> 'confirmed' or (starts_at is not null and btrim(proof) <> '')),
  foreign key (club_id, project_id) references public.projects (club_id, id),
  foreign key (club_id, owner_id) references public.members (club_id, id)
);
create index bookings_by_project on public.bookings (project_id);

create table public.loans (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs on delete cascade,
  project_id uuid,
  item text not null check (length(btrim(item)) between 1 and 120),
  quantity integer not null default 1 check (quantity between 1 and 10000),
  lender text not null check (length(btrim(lender)) between 1 and 120),
  condition text not null default '' check (length(condition) <= 300),
  holder_id uuid,
  due_on date not null,
  returned integer not null default 0,
  returned_on date,
  outcome text not null default '' check (length(outcome) <= 300),
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint no_more_back_than_borrowed check (returned between 0 and quantity),
  -- Closing it with something missing needs a word about what happened
  constraint missing_is_explained check (returned_on is null or returned = quantity or btrim(outcome) <> ''),
  foreign key (club_id, project_id) references public.projects (club_id, id),
  foreign key (club_id, holder_id) references public.members (club_id, id)
);
create index loans_by_club on public.loans (club_id, due_on) where deleted_at is null;

-- -------------------------------------------------------------------------------------------- Rules

create function private.runs(p_club uuid, p_project uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin(p_club) or coalesce(private.leads(p_project), false)
$$;

create function private.check_service_row() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.project_id is not null and exists (select 1 from public.projects where id = new.project_id and deleted_at is not null) then
    perform private.refuse('That event has been deleted.');
  end if;
  return new;
end $$;
create trigger check_session before insert or update on public.sessions for each row execute function private.check_service_row();
create trigger check_booking before insert or update on public.bookings for each row execute function private.check_service_row();

create trigger touch_sessions before update on public.sessions for each row execute function private.touch();
create trigger touch_bookings before update on public.bookings for each row execute function private.touch();
create trigger touch_loans before update on public.loans for each row execute function private.touch();

create function private.log_service_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  now_is jsonb := to_jsonb(new);
  was jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end;
  verb text := case when tg_op = 'INSERT' then 'Added' when now_is ->> 'deleted_at' is not null and was ->> 'deleted_at' is null then 'Removed' else 'Changed' end;
  said text;
begin
  -- Moving the rest of the day is one sentence, written by the function that does it
  if current_setting('orderup.shifting', true) = 'yes' then return null; end if;
  said := case tg_table_name
    when 'sessions' then format('%s "%s" in the run of show.', verb, now_is ->> 'title')
    when 'bookings' then case when verb = 'Changed' and was ->> 'stage' <> now_is ->> 'stage'
      then format('%s is now %s.', now_is ->> 'place', case now_is ->> 'stage' when 'confirmed' then 'booked' when 'declined' then 'not available' when 'asked' then 'asked for' else 'only an idea' end)
      else format('%s %s as a place.', verb, now_is ->> 'place') end
    else case when now_is ->> 'returned_on' is not null and was ->> 'returned_on' is null
        then format('Gave back %s of %s %s to %s.', now_is ->> 'returned', now_is ->> 'quantity', now_is ->> 'item', now_is ->> 'lender')
      when was ->> 'returned_on' is not null and now_is ->> 'returned_on' is null then format('%s from %s is not back after all.', now_is ->> 'item', now_is ->> 'lender')
      when verb = 'Added' then format('Borrowed %s %s from %s.', now_is ->> 'quantity', now_is ->> 'item', now_is ->> 'lender')
      else format('%s %s, borrowed from %s.', verb, now_is ->> 'item', now_is ->> 'lender') end end;
  perform private.log(new.club_id, case when new.project_id is null then 'workspace_updated' else 'project_updated' end, case when new.project_id is null then 'workspace' else 'project' end,
    coalesce(new.project_id, new.club_id)::text, said,
    case when tg_op = 'UPDATE' then private.difference(was - 'updated_at' - 'revision', now_is - 'updated_at' - 'revision') end);
  return null;
end $$;

do $$
declare name text;
begin
  foreach name in array array['sessions', 'bookings', 'loans'] loop
    execute format('create trigger log_%1$s after insert or update on public.%1$I for each row execute function private.log_service_row()', name);
    execute format('create trigger tell_%1$s after insert or update on public.%1$I for each row execute function private.tell()', name);
    execute format('alter table public.%I enable row level security', name);
    execute format('revoke all on public.%I from anon, authenticated, public', name);
    execute format('grant select on public.%I to authenticated', name);
    execute format('create policy "members see it" on public.%I for select to authenticated using (private.is_member(club_id))', name);
  end loop;
  foreach name in array array['sessions', 'bookings'] loop
    execute format('create policy "whoever runs the event adds" on public.%I for insert to authenticated with check (private.runs(club_id, project_id))', name);
    execute format('create policy "whoever runs the event changes" on public.%I for update to authenticated
      using (private.runs(club_id, project_id)) with check (private.runs(club_id, project_id))', name);
  end loop;
end $$;
-- Whoever fetches the projector writes it down. After that it is theirs, or the event's, to change
create policy "members write down what they fetched" on public.loans for insert to authenticated
  with check (private.is_member(club_id) and (holder_id = private.my_member(club_id) or private.runs(club_id, project_id)));
create policy "the holder and whoever runs the event change it" on public.loans for update to authenticated
  using (private.is_member(club_id) and (holder_id = private.my_member(club_id) or private.runs(club_id, project_id)))
  with check (private.is_member(club_id));

grant insert (id, club_id, project_id, title, starts_at, ends_at, place, lead_id, notes),
  update (title, starts_at, ends_at, place, lead_id, notes, deleted_at) on public.sessions to authenticated;
grant insert (id, club_id, project_id, place, stage, starts_at, ends_at, capacity, access, proof, next_step, follow_up_on, owner_id),
  update (place, stage, starts_at, ends_at, capacity, access, proof, next_step, follow_up_on, owner_id, deleted_at) on public.bookings to authenticated;
grant insert (id, club_id, project_id, item, quantity, lender, condition, holder_id, due_on),
  update (item, quantity, lender, condition, holder_id, due_on, returned, returned_on, outcome, deleted_at) on public.loans to authenticated;

-- ------------------------------------------------------------------------------------------ Actions

-- Running late moves this session and everything after it, or nothing at all. p_was is the start the
-- person saw: two people pressing at once move the day once
create function public.shift_sessions(p_session uuid, p_was timestamptz, p_minutes integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  first public.sessions;
  moved integer;
begin
  select * into first from public.sessions where id = p_session and deleted_at is null;
  if first.id is null or not private.is_member(first.club_id) then
    raise sqlstate 'PT404' using message = 'This is not in the run of show any more.';
  end if;
  if not private.runs(first.club_id, first.project_id) then perform private.refuse('Only an organiser or event lead can move the day.'); end if;
  if p_minutes not between -240 and 240 or p_minutes = 0 then perform private.refuse('Move it by at most four hours.'); end if;
  perform 1 from public.projects where id = first.project_id for update;
  select * into first from public.sessions where id = p_session and deleted_at is null;
  if first.id is null or first.starts_at <> p_was then
    raise sqlstate 'PT409' using message = 'Somebody moved it a moment ago. It now shows the new time.';
  end if;
  perform set_config('orderup.shifting', 'yes', true);
  update public.sessions set starts_at = starts_at + make_interval(mins => p_minutes), ends_at = ends_at + make_interval(mins => p_minutes)
    where project_id = first.project_id and deleted_at is null and starts_at >= first.starts_at
      -- Only this day: tomorrow morning does not start late because tonight did
      and starts_at < first.starts_at + interval '16 hours';
  get diagnostics moved = row_count;
  perform set_config('orderup.shifting', '', true);
  perform private.log(first.club_id, 'project_updated', 'project', first.project_id::text,
    format('Moved "%s" and what follows by %s minutes.', first.title, p_minutes));
  return moved;
end $$;

create function public.get_service(p_club uuid) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not private.is_member(p_club) then raise sqlstate 'PT404' using message = 'There is no club here that you can open.'; end if;
  return jsonb_build_object(
    'sessions', (select coalesce(jsonb_agg(to_jsonb(s) order by s.starts_at, s.ends_at, s.id), '[]') from public.sessions s where s.club_id = p_club and s.deleted_at is null),
    'bookings', (select coalesce(jsonb_agg(to_jsonb(b) order by b.created_at, b.id), '[]') from public.bookings b where b.club_id = p_club and b.deleted_at is null),
    'loans', (select coalesce(jsonb_agg(to_jsonb(l) order by l.due_on, l.created_at, l.id), '[]') from public.loans l where l.club_id = p_club and l.deleted_at is null));
end $$;

revoke all on function private.runs, private.check_service_row, private.log_service_row from public, anon, authenticated;
grant execute on function private.runs to authenticated;
revoke all on function public.shift_sessions, public.get_service from public, anon;
grant execute on function public.shift_sessions, public.get_service to authenticated;
