-- Service day, part two: guests. People outside the club, so as little as possible is kept, for as
-- short as possible, and nobody sees it without the Guest list key. A door pass shows a name at most.
--
-- Everything that touches a guest is switched off until whoever runs this installation switches it on:
--   update private.switches set is_on = true where name = 'guests';
-- Do that only after legal advice on guests under 18. See docs/SETUP.md.

create table private.switches (
  name text primary key,
  is_on boolean not null default false
);
alter table private.switches enable row level security;
insert into private.switches (name) values ('guests');

create function private.guests_on() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select is_on from private.switches where name = 'guests'), false)
$$;

create function private.secret(p_bytes integer default 24) returns text
language sql volatile set search_path = '' as $$
  select rtrim(translate(encode(extensions.gen_random_bytes(p_bytes), 'base64'), '+/', '-_'), '=')
$$;
create function private.hash(p_text text) returns bytea
language sql immutable set search_path = '' as $$ select sha256(convert_to(p_text, 'UTF8')) $$;
-- The QR code holds this and nothing else. It opens the door, but not the page where a guest can cancel
create function private.ticket_code(p_token text) returns text
language sql immutable set search_path = '' as $$
  select rtrim(translate(encode(substr(private.hash('ticket:' || p_token), 1, 18), 'base64'), '+/', '-_'), '=')
$$;

-- -------------------------------------------------------------------------------------------- Tables

create table public.guest_forms (
  project_id uuid primary key,
  club_id uuid not null,
  address text not null unique default private.secret(9),
  is_open boolean not null default false,
  capacity integer not null check (capacity between 1 and 5000),
  keeps_waiting_list boolean not null default true,
  closes_at timestamptz,
  intro text not null default '' check (length(intro) <= 1000),
  questions jsonb not null default '[]',
  -- Who a guest can ask about their details, and how long those are kept after the event
  contact text not null check (length(btrim(contact)) between 3 and 200),
  keep_days integer not null default 30 check (keep_days between 1 and 90),
  next_number integer not null default 1,
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (club_id, project_id) references public.projects (club_id, id) on delete cascade
);

create table public.guests (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null,
  project_id uuid not null references public.guest_forms on delete cascade,
  number integer not null,
  name text not null check (length(name) between 1 and 120),
  email text not null check (length(email) <= 200),
  answers jsonb not null default '{}',
  state text not null check (state in ('going', 'waiting', 'cancelled')),
  token_hash bytea not null unique,
  code_hash bytea not null unique,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  unique (project_id, number)
);
create unique index one_place_per_address on public.guests (project_id, email) where state <> 'cancelled';
create index guests_waiting on public.guests (project_id, state, number);

-- A link for someone who stands at the door for a few hours and is not in the club
create table public.door_passes (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null,
  project_id uuid not null references public.guest_forms on delete cascade,
  label text not null check (length(btrim(label)) between 1 and 80),
  token_hash bytea not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  made_by uuid,
  created_at timestamptz not null default now(),
  foreign key (club_id, made_by) references public.members (club_id, id)
);
create index door_passes_by_project on public.door_passes (project_id);

create table public.check_ins (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null,
  guest_id uuid not null references public.guests on delete cascade,
  session_id uuid references public.sessions,
  pass_id uuid not null references public.door_passes,
  -- Chosen by the phone: asking again after a lost answer is the same scan, not a second one
  request uuid not null unique,
  by_hand boolean not null default false,
  at timestamptz not null default now(),
  undone_at timestamptz
);
-- One guest gets in once. This index decides it, however many phones scan at the same moment
create unique index in_once on public.check_ins (guest_id, coalesce(session_id, '00000000-0000-0000-0000-000000000000')) where undone_at is null;

-- What remains when the details are gone
create table public.guest_counts (
  project_id uuid primary key,
  club_id uuid not null,
  signed_up integer not null,
  came integer not null,
  cancelled integer not null,
  forgotten_at timestamptz not null default now(),
  foreign key (club_id, project_id) references public.projects (club_id, id) on delete cascade
);

-- -------------------------------------------------------------------------------------------- Places

-- Gives free places to whoever waits longest. The caller holds the lock on the form
create function private.fill_places(p_project uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  free integer;
  moved integer;
begin
  select f.capacity - (select count(*) from public.guests g where g.project_id = p_project and g.state = 'going')
    into free from public.guest_forms f where f.project_id = p_project;
  if free <= 0 then return 0; end if;
  update public.guests set state = 'going' where id in (
    select id from public.guests where project_id = p_project and state = 'waiting' order by number limit free);
  get diagnostics moved = row_count;
  return moved;
end $$;

create function private.check_guest_form() returns trigger
language plpgsql security definer set search_path = '' as $$
declare question jsonb;
begin
  if exists (select 1 from public.projects where id = new.project_id and deleted_at is not null) then perform private.refuse('That event has been deleted.'); end if;
  if new.is_open and not private.guests_on() then
    perform private.refuse('Sign-ups are switched off here until there is legal advice on guests under 18.');
  end if;
  if jsonb_typeof(new.questions) <> 'array' or jsonb_array_length(new.questions) > 8 or pg_column_size(new.questions) > 8000 then
    perform private.refuse('Ask at most eight questions.');
  end if;
  for question in select * from jsonb_array_elements(new.questions) loop
    if coalesce(question ->> 'id', '') !~ '^[a-z0-9-]{1,40}$' or length(btrim(coalesce(question ->> 'label', ''))) not between 1 and 200
      or coalesce(question ->> 'kind', '') not in ('text', 'choice')
      or (question ->> 'kind' = 'choice' and (jsonb_typeof(question -> 'options') is distinct from 'array' or jsonb_array_length(question -> 'options') not between 2 and 12)) then
      perform private.refuse('One of the questions is not complete.');
    end if;
  end loop;
  return new;
end $$;
create trigger check_guest_form before insert or update on public.guest_forms for each row execute function private.check_guest_form();
create trigger touch_guest_form before update on public.guest_forms for each row execute function private.touch();

create function private.after_guest_form() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.capacity > old.capacity then perform private.fill_places(new.project_id); end if;
  if tg_op = 'INSERT' or (new.is_open, new.capacity, new.questions, new.keep_days) is distinct from (old.is_open, old.capacity, old.questions, old.keep_days) then
    perform private.log(new.club_id, 'project_updated', 'project', new.project_id::text,
      case when new.is_open and (tg_op = 'INSERT' or not old.is_open) then 'Opened the sign-up.'
        when tg_op = 'UPDATE' and old.is_open and not new.is_open then 'Closed the sign-up.' else 'Changed the sign-up form.' end);
  end if;
  return null;
end $$;
create trigger after_guest_form after insert or update on public.guest_forms for each row execute function private.after_guest_form();
create trigger tell_guest_forms after insert or update on public.guest_forms for each row execute function private.tell();

-- ------------------------------------------------------------------------------- For the guest, no login

create function private.form_state(f public.guest_forms) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when not private.guests_on() or not f.is_open then 'closed'
    when (select p.deleted_at is not null or p.deadline < private.today(f.club_id) from public.projects p where p.id = f.project_id) then 'over'
    when f.closes_at is not null and f.closes_at <= now() then 'over'
    when (select count(*) from public.guests g where g.project_id = f.project_id and g.state = 'going') < f.capacity then 'open'
    when f.keeps_waiting_list then 'waiting'
    else 'full' end
$$;

create function private.about_event(f public.guest_forms) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('event', p.name, 'club', c.name, 'date', p.deadline, 'place', coalesce(p.venue ->> 'name', p.location),
    'contact', f.contact, 'keep_days', f.keep_days)
  from public.projects p join public.clubs c on c.id = p.club_id where p.id = f.project_id
$$;

create function public.look_at_sign_up(p_address text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare f public.guest_forms;
begin
  select * into f from public.guest_forms where address = p_address;
  -- A form that was never opened says no more than a made-up address
  if f.project_id is null or not f.is_open or not private.guests_on() then return jsonb_build_object('state', 'closed'); end if;
  return private.about_event(f) || jsonb_build_object('state', private.form_state(f), 'intro', f.intro, 'questions', f.questions);
end $$;

create function public.sign_up(p_address text, p_name text, p_email text, p_answers jsonb, p_is_adult boolean, p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  f public.guest_forms;
  now_is text;
  question jsonb;
  given text;
  kept jsonb := '{}';
  known public.guests;
  who text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  mail text := lower(btrim(coalesce(p_email, '')));
begin
  -- The phone chooses the secret, so sending again after a lost answer finds the same place
  if coalesce(p_token, '') !~ '^[A-Za-z0-9_-]{32,64}$' then raise sqlstate 'PT400' using message = 'Reload the page and try again.'; end if;
  -- People who sign up in the same second take turns here. That is what keeps the last places honest
  select * into f from public.guest_forms where address = p_address for update;
  if f.project_id is null or not private.guests_on() then raise sqlstate 'PT404' using message = 'This sign-up is closed.'; end if;
  select * into known from public.guests where token_hash = private.hash(p_token);
  if known.id is not null then return jsonb_build_object('state', known.state); end if;

  now_is := private.form_state(f);
  if now_is in ('closed', 'over') then perform private.refuse('This sign-up is closed.'); end if;
  if now_is = 'full' then perform private.refuse('Every place is taken.'); end if;
  if p_is_adult is distinct from true then perform private.refuse('This form is for people who are 18 or older. Please ask the club directly.'); end if;
  if length(who) not between 1 and 120 then perform private.refuse('Write your name.'); end if;
  if length(mail) > 200 or mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then perform private.refuse('That email address does not look right.'); end if;
  for question in select * from jsonb_array_elements(f.questions) loop
    given := btrim(coalesce(p_answers ->> (question ->> 'id'), ''));
    if given = '' then
      if coalesce((question ->> 'required')::boolean, false) then perform private.refuse(format('Please answer: %s', question ->> 'label')); end if;
      continue;
    end if;
    if length(given) > 500 or (question ->> 'kind' = 'choice' and not question -> 'options' ? given) then perform private.refuse(format('Please look at your answer again: %s', question ->> 'label')); end if;
    kept := kept || jsonb_build_object(question ->> 'id', given);
  end loop;
  if exists (select 1 from public.guests where project_id = f.project_id and email = mail and state <> 'cancelled') then
    raise sqlstate 'PT409' using message = 'This email address has signed up already. Use the ticket link you saved then, or ask the club.';
  end if;
  if (select count(*) from public.guests where project_id = f.project_id and created_at > now() - interval '10 minutes') >= 500 then
    perform private.refuse('Too many people are signing up at once. Try again in a few minutes.');
  end if;
  insert into public.guests (club_id, project_id, number, name, email, answers, state, token_hash, code_hash)
    values (f.club_id, f.project_id, f.next_number, who, mail, kept, case when now_is = 'open' then 'going' else 'waiting' end,
      private.hash(p_token), private.hash(private.ticket_code(p_token)));
  update public.guest_forms set next_number = next_number + 1 where project_id = f.project_id;
  return jsonb_build_object('state', case when now_is = 'open' then 'going' else 'waiting' end);
end $$;

create function public.my_ticket(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  g public.guests;
  f public.guest_forms;
begin
  select * into g from public.guests where token_hash = private.hash(p_token);
  if g.id is null or not private.guests_on() then return jsonb_build_object('state', 'unknown'); end if;
  select * into f from public.guest_forms where project_id = g.project_id;
  return private.about_event(f) || jsonb_build_object('state', g.state, 'name', g.name, 'number', g.number,
    'code', case when g.state = 'going' then private.ticket_code(p_token) end,
    'ahead', case when g.state = 'waiting' then (select count(*) from public.guests w where w.project_id = g.project_id and w.state = 'waiting' and w.number < g.number) end,
    'sessions', (select coalesce(jsonb_agg(jsonb_build_object('title', s.title, 'starts_at', s.starts_at, 'place', s.place) order by s.starts_at), '[]')
      from public.sessions s where s.project_id = g.project_id and s.deleted_at is null));
end $$;

-- Cancelling erases the details at once. Only the number stays, so the count is right
create function private.let_go(p_guest uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare project uuid := (select project_id from public.guests where id = p_guest);
begin
  perform 1 from public.guest_forms where project_id = project for update;
  update public.guests set state = 'cancelled', cancelled_at = now(), name = 'Cancelled', email = '', answers = '{}' where id = p_guest and state <> 'cancelled';
  if found then perform private.fill_places(project); end if;
end $$;

create function public.cancel_ticket(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare g public.guests;
begin
  select * into g from public.guests where token_hash = private.hash(p_token);
  if g.id is null then raise sqlstate 'PT404' using message = 'There is no such ticket.'; end if;
  if exists (select 1 from public.check_ins where guest_id = g.id and undone_at is null) then perform private.refuse('You are already inside, so this ticket cannot be cancelled any more.'); end if;
  perform private.let_go(g.id);
end $$;

-- ------------------------------------------------------------------------------------------ The door

create function private.open_pass(p_pass text) returns public.door_passes
language plpgsql stable security definer set search_path = '' as $$
declare d public.door_passes;
begin
  select * into d from public.door_passes where token_hash = private.hash(p_pass);
  if d.id is null or not private.guests_on() or d.revoked_at is not null or d.expires_at <= now() then
    raise sqlstate 'PT404' using message = 'This door pass does not work any more. Ask the club for a new one.';
  end if;
  return d;
end $$;

create function private.inside(p_project uuid, p_session uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.check_ins c join public.guests g on g.id = c.guest_id
  where g.project_id = p_project and c.undone_at is null and c.session_id is not distinct from p_session
$$;

create function public.door_look(p_pass text, p_session uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d public.door_passes := private.open_pass(p_pass);
begin
  return jsonb_build_object('event', (select name from public.projects where id = d.project_id), 'label', d.label, 'expires_at', d.expires_at,
    'inside', private.inside(d.project_id, p_session),
    'expected', (select count(*) from public.guests where project_id = d.project_id and state = 'going'),
    'sessions', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'starts_at', s.starts_at) order by s.starts_at), '[]')
      from public.sessions s where s.project_id = d.project_id and s.deleted_at is null));
end $$;

create function private.admit(d public.door_passes, g public.guests, p_session uuid, p_request uuid, p_by_hand boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c public.check_ins;
  answer text := 'in';
begin
  if p_session is not null and not exists (select 1 from public.sessions where id = p_session and project_id = d.project_id and deleted_at is null) then
    perform private.refuse('That part of the day is not there any more.');
  end if;
  -- The lock lets a cancellation and a scan of the same ticket take turns
  select * into g from public.guests where id = g.id for update;
  if g.state <> 'going' then return jsonb_build_object('result', g.state); end if;
  insert into public.check_ins (club_id, guest_id, session_id, pass_id, request, by_hand)
    values (g.club_id, g.id, p_session, d.id, p_request, p_by_hand) on conflict do nothing returning * into c;
  if c.id is null then
    select * into c from public.check_ins where guest_id = g.id and session_id is not distinct from p_session and undone_at is null;
    if c.request is distinct from p_request then answer := 'already'; end if;
  end if;
  return jsonb_build_object('result', answer, 'name', g.name, 'number', g.number, 'at', c.at, 'check_in', case when answer = 'in' then c.id end,
    'inside', private.inside(d.project_id, p_session));
end $$;

create function public.door_scan(p_pass text, p_code text, p_request uuid, p_session uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  d public.door_passes := private.open_pass(p_pass);
  g public.guests;
begin
  select * into g from public.guests where code_hash = private.hash(p_code);
  -- A ticket for something else says only that: not whose it is, or for what
  if g.id is null or g.project_id <> d.project_id then return jsonb_build_object('result', 'unknown'); end if;
  return private.admit(d, g, p_session, p_request, false);
end $$;

create function public.door_find(p_pass text, p_text text, p_session uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  d public.door_passes := private.open_pass(p_pass);
  wanted text := lower(btrim(p_text));
begin
  -- Three letters at least, and eight answers at most: enough to find one person, not to read the list
  if wanted !~ '^#?\d+$' and length(wanted) < 3 then return '[]'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'number', x.number,
      'inside', exists (select 1 from public.check_ins c where c.guest_id = x.id and c.undone_at is null and c.session_id is not distinct from p_session)) order by x.name), '[]')
    from (select * from public.guests g where g.project_id = d.project_id and g.state = 'going'
      and (position(wanted in lower(g.name)) > 0 or g.number::text = ltrim(wanted, '#')) order by g.name limit 8) x);
end $$;

create function public.door_admit(p_pass text, p_guest uuid, p_request uuid, p_session uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  d public.door_passes := private.open_pass(p_pass);
  g public.guests;
begin
  select * into g from public.guests where id = p_guest and project_id = d.project_id;
  if g.id is null then return jsonb_build_object('result', 'unknown'); end if;
  return private.admit(d, g, p_session, p_request, true);
end $$;

-- For the wrong tap. The entry stays, marked as undone
create function public.door_undo(p_pass text, p_check_in uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.door_passes := private.open_pass(p_pass);
begin
  update public.check_ins set undone_at = now() where id = p_check_in and pass_id = d.id and undone_at is null and at > now() - interval '15 minutes';
  if not found then perform private.refuse('That can only be undone at this door, within fifteen minutes.'); end if;
end $$;

-- -------------------------------------------------------------------------------------- For the club

create function private.need_guest_key(p_project uuid) returns public.guest_forms
language plpgsql stable security definer set search_path = '' as $$
declare f public.guest_forms;
begin
  select * into f from public.guest_forms where project_id = p_project;
  if f.project_id is null or not private.is_member(f.club_id) then raise sqlstate 'PT404' using message = 'There is no sign-up here.'; end if;
  if not private.has_key(f.club_id, 'guest_list') then perform private.refuse('You need the Guest list key for that.'); end if;
  return f;
end $$;

create function public.make_door_pass(p_project uuid, p_label text, p_hours integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  f public.guest_forms := private.need_guest_key(p_project);
  token text := private.secret();
  made uuid;
begin
  if not private.guests_on() then perform private.refuse('The door is switched off here until there is legal advice on guests under 18.'); end if;
  if p_hours not between 1 and 72 then perform private.refuse('A door pass lasts 1 to 72 hours.'); end if;
  insert into public.door_passes (club_id, project_id, label, token_hash, expires_at, made_by)
    values (f.club_id, p_project, btrim(p_label), private.hash(token), now() + make_interval(hours => p_hours), private.my_member(f.club_id)) returning id into made;
  perform private.log(f.club_id, 'project_updated', 'project', p_project::text, format('Made a door pass for %s.', btrim(p_label)), null, 'guest_list');
  return jsonb_build_object('id', made, 'token', token);
end $$;

create function public.end_door_pass(p_pass uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.door_passes;
begin
  select * into d from public.door_passes where id = p_pass;
  perform private.need_guest_key(d.project_id);
  update public.door_passes set revoked_at = now() where id = p_pass and revoked_at is null;
  if found then perform private.log(d.club_id, 'project_updated', 'project', d.project_id::text, format('Ended the door pass for %s.', d.label), null, 'guest_list'); end if;
end $$;

create function public.remove_guest(p_guest uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare g public.guests;
begin
  select * into g from public.guests where id = p_guest;
  perform private.need_guest_key(g.project_id);
  perform private.let_go(g.id);
  perform private.log(g.club_id, 'project_updated', 'project', g.project_id::text, format('Removed guest number %s and erased their details.', g.number), null, 'guest_list');
end $$;

create function public.get_guests(p_project uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare f public.guest_forms := private.need_guest_key(p_project);
begin
  return jsonb_build_object(
    'guests', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'number', g.number, 'name', g.name, 'email', g.email, 'answers', g.answers, 'state', g.state,
        'signed_up_at', g.created_at, 'in_at', (select min(c.at) from public.check_ins c where c.guest_id = g.id and c.undone_at is null)) order by g.number), '[]')
      from public.guests g where g.project_id = p_project and g.state <> 'cancelled'),
    'cancelled', (select count(*) from public.guests where project_id = p_project and state = 'cancelled'),
    'passes', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'label', d.label, 'expires_at', d.expires_at, 'ended', d.revoked_at is not null or d.expires_at <= now(),
        'scans', (select count(*) from public.check_ins c where c.pass_id = d.id and c.undone_at is null)) order by d.created_at desc), '[]')
      from public.door_passes d where d.project_id = p_project));
end $$;

-- Numbers without names, for every member: the form itself, and how full it is
create function public.get_sign_ups(p_club uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_member(p_club) then raise sqlstate 'PT404' using message = 'There is no club here that you can open.'; end if;
  return jsonb_build_object('on', private.guests_on(),
    'forms', (select coalesce(jsonb_agg(to_jsonb(f) - 'next_number' || jsonb_build_object('state', private.form_state(f),
        'going', (select count(*) from public.guests g where g.project_id = f.project_id and g.state = 'going'),
        'waiting', (select count(*) from public.guests g where g.project_id = f.project_id and g.state = 'waiting'),
        'inside', private.inside(f.project_id, null))), '[]') from public.guest_forms f where f.club_id = p_club),
    'past', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from public.guest_counts c where c.club_id = p_club));
end $$;

-- ---------------------------------------------------------------------------------------- Forgetting

create function private.forget_guests(p_project uuid default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  f public.guest_forms;
  done integer := 0;
begin
  for f in select g.* from public.guest_forms g join public.projects p on p.id = g.project_id
    where g.project_id = p_project or (p_project is null and (p.deleted_at is not null or p.deadline + g.keep_days < private.today(g.club_id)))
    for update of g
  loop
    if exists (select 1 from public.guests where project_id = f.project_id) then
      insert into public.guest_counts (project_id, club_id, signed_up, came, cancelled)
        select f.project_id, f.club_id, count(*), count(*) filter (where exists (select 1 from public.check_ins c where c.guest_id = g.id and c.undone_at is null)),
          count(*) filter (where g.state = 'cancelled') from public.guests g where g.project_id = f.project_id
        on conflict (project_id) do update set signed_up = public.guest_counts.signed_up + excluded.signed_up, came = public.guest_counts.came + excluded.came,
          cancelled = public.guest_counts.cancelled + excluded.cancelled, forgotten_at = now();
    end if;
    delete from public.guests where project_id = f.project_id;
    delete from public.door_passes where project_id = f.project_id;
    update public.guest_forms set is_open = false where project_id = f.project_id and is_open;
    done := done + 1;
  end loop;
  return done;
end $$;

create function private.forget_with_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.guests where project_id = new.id;
  delete from public.guest_forms where project_id = new.id;
  return null;
end $$;
create trigger forget_guests_with_event after update of deleted_at on public.projects for each row
  when (new.deleted_at is not null and old.deleted_at is null) execute function private.forget_with_event();

-- Every night, by the database itself
create extension if not exists pg_cron;
select cron.schedule('forget-guests', '17 20 * * *', 'select private.forget_guests()');

-- -------------------------------------------------------------------------- Who sees and changes what

do $$
declare name text;
begin
  foreach name in array array['guest_forms', 'guests', 'door_passes', 'check_ins', 'guest_counts'] loop
    execute format('alter table public.%I enable row level security', name);
    execute format('revoke all on public.%I from anon, authenticated, public', name);
  end loop;
end $$;
-- Guests, passes and check-ins are reached only through the functions above: there is no grant and no policy
create policy "members see the form" on public.guest_forms for select to authenticated using (private.is_member(club_id));
create policy "whoever runs the event makes the form" on public.guest_forms for insert to authenticated with check (private.runs(club_id, project_id));
create policy "whoever runs the event changes the form" on public.guest_forms for update to authenticated
  using (private.runs(club_id, project_id)) with check (private.runs(club_id, project_id));
grant select on public.guest_forms to authenticated;
grant insert (project_id, club_id, is_open, capacity, keeps_waiting_list, closes_at, intro, questions, contact, keep_days),
  update (is_open, capacity, keeps_waiting_list, closes_at, intro, questions, contact, keep_days) on public.guest_forms to authenticated;
create policy "members see the counts" on public.guest_counts for select to authenticated using (private.is_member(club_id));
grant select on public.guest_counts to authenticated;

revoke all on all functions in schema private from public, anon;
revoke all on function private.guests_on, private.secret, private.hash, private.ticket_code, private.fill_places, private.check_guest_form, private.after_guest_form,
  private.form_state, private.about_event, private.let_go, private.open_pass, private.inside, private.admit, private.need_guest_key, private.forget_guests, private.forget_with_event from authenticated;
-- Making a form picks its address
grant execute on function private.secret to authenticated;
revoke all on function public.look_at_sign_up, public.sign_up, public.my_ticket, public.cancel_ticket, public.door_look, public.door_scan, public.door_find, public.door_admit, public.door_undo,
  public.make_door_pass, public.end_door_pass, public.remove_guest, public.get_guests, public.get_sign_ups from public, anon, authenticated;
grant execute on function public.look_at_sign_up, public.sign_up, public.my_ticket, public.cancel_ticket, public.door_look, public.door_scan, public.door_find, public.door_admit, public.door_undo
  to anon, authenticated;
grant execute on function public.make_door_pass, public.end_door_pass, public.remove_guest, public.get_guests, public.get_sign_ups to authenticated;
