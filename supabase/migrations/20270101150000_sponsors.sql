-- Sponsors: companies, the people there, what was asked, pledged and promised.
--
-- Everything here needs the Sponsors key. Three amounts are kept apart on purpose: an estimate is a
-- hope, a pledge is their word, and received money exists only as an entry in the ledger.

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  industry text not null default '' check (length(industry) <= 80),
  website text not null default '' check (website = '' or (website ~* '^https?://' and length(website) <= 300)),
  notes text not null default '' check (length(notes) <= 2000),
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (club_id, id)
);
create unique index one_company_by_that_name on public.companies (club_id, lower(btrim(name))) where deleted_at is null;

-- Personal details of people outside the club. Removing someone really removes them
create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null,
  company_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 120),
  role text not null default '' check (length(role) <= 80),
  email text not null default '' check (length(email) <= 200),
  phone text not null default '' check (length(phone) <= 40),
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (club_id, company_id) references public.companies (club_id, id) on delete cascade
);
create index contacts_by_company on public.contacts (company_id);

create table public.sponsorships (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null,
  company_id uuid not null,
  project_id uuid,
  stage text not null default 'idea' check (stage in ('idea', 'asked', 'talking', 'pledged', 'declined')),
  package text not null default '' check (length(package) <= 80),
  estimated_paise bigint check (estimated_paise between 0 and 100000000000),
  pledged_paise bigint check (pledged_paise between 0 and 100000000000),
  in_kind text not null default '' check (length(in_kind) <= 300),
  expected_on date,
  owner_id uuid,
  next_step text not null default '' check (length(next_step) <= 200),
  follow_up_on date,
  lost_reason text not null default '' check (length(lost_reason) <= 300),
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (club_id, id),
  -- A promise of money or goods is what makes it a pledge
  constraint pledge_says_what check (stage <> 'pledged' or coalesce(pledged_paise, 0) > 0 or btrim(in_kind) <> ''),
  foreign key (club_id, company_id) references public.companies (club_id, id),
  foreign key (club_id, project_id) references public.projects (club_id, id),
  foreign key (club_id, owner_id) references public.members (club_id, id)
);
create index sponsorships_by_company on public.sponsorships (company_id);
create index sponsorships_by_project on public.sponsorships (project_id);

-- What the club owes them in return. An order does the work, so there is no status here to forget
create table public.promises (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null,
  sponsorship_id uuid not null,
  order_id uuid not null,
  text text not null check (length(btrim(text)) between 1 and 200),
  due_on date,
  proof text not null default '' check (length(proof) <= 500),
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (club_id, id),
  foreign key (club_id, sponsorship_id) references public.sponsorships (club_id, id),
  foreign key (club_id, order_id) references public.orders (club_id, id)
);
create index promises_by_sponsorship on public.promises (sponsorship_id);
create index promises_by_order on public.promises (order_id);

-- What was said and when
create table public.touches (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null,
  company_id uuid not null,
  author_id uuid,
  happened_on date not null,
  body text not null check (length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  foreign key (club_id, company_id) references public.companies (club_id, id) on delete cascade,
  foreign key (club_id, author_id) references public.members (club_id, id)
);
create index touches_by_company on public.touches (company_id);

-- Agreements, and proof that a promise was kept
create table public.sponsor_files (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null,
  sponsorship_id uuid not null,
  promise_id uuid,
  path text not null unique,
  name text not null check (length(btrim(name)) between 1 and 200),
  added_by uuid,
  created_at timestamptz not null default now(),
  foreign key (club_id, sponsorship_id) references public.sponsorships (club_id, id),
  foreign key (club_id, promise_id) references public.promises (club_id, id),
  foreign key (club_id, added_by) references public.members (club_id, id)
);
create index sponsor_files_by_sponsorship on public.sponsor_files (sponsorship_id);
create index sponsor_files_by_promise on public.sponsor_files (promise_id);

alter table public.ledger_entries add column sponsorship_id uuid,
  add foreign key (club_id, sponsorship_id) references public.sponsorships (club_id, id),
  add constraint only_income_comes_from_sponsors check (sponsorship_id is null or kind = 'income');
create index ledger_by_sponsorship on public.ledger_entries (sponsorship_id);

-- -------------------------------------------------------------------------------------------- Rules

create function private.sign_sponsor_row() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'touches' then
    new.author_id := private.my_member(new.club_id);
    if new.happened_on > private.today(new.club_id) then perform private.refuse('That day is still to come.'); end if;
  else
    new.added_by := private.my_member(new.club_id);
    if not new.path ~ ('^' || new.club_id || '/' || new.sponsorship_id || '/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$')
      or not exists (select 1 from storage.objects where bucket_id = 'sponsors' and name = new.path) then
      perform private.refuse('The file did not arrive. Add it again.');
    end if;
    if new.promise_id is not null and not exists (
      select 1 from public.promises where id = new.promise_id and sponsorship_id = new.sponsorship_id) then
      perform private.refuse('That promise belongs to something else.');
    end if;
  end if;
  return new;
end $$;
create trigger sign_touch before insert on public.touches for each row execute function private.sign_sponsor_row();
create trigger sign_sponsor_file before insert on public.sponsor_files for each row execute function private.sign_sponsor_row();

create function private.check_sponsor_row() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'companies' then
    if new.deleted_at is not null and old.deleted_at is null and exists (
      select 1 from public.sponsorships where company_id = new.id and deleted_at is null) then
      perform private.refuse('Remove what was agreed with this company first.');
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE' and (new.stage <> 'pledged' or new.deleted_at is not null) and exists (
    select 1 from public.ledger_entries where sponsorship_id = new.id group by sponsorship_id having sum(amount_paise) > 0) then
    perform private.refuse('Money was already received for this, so it has to stay a pledge.');
  end if;
  if tg_op = 'UPDATE' and new.deleted_at is not null and exists (
    select 1 from public.promises where sponsorship_id = new.id and deleted_at is null) then
    perform private.refuse('Something is still promised to them. Remove the promises first.');
  end if;
  if exists (select 1 from public.companies where id = new.company_id and deleted_at is not null) then
    perform private.refuse('This company was removed.');
  end if;
  return new;
end $$;
create trigger check_company before update on public.companies for each row execute function private.check_sponsor_row();
create trigger check_sponsorship before insert or update on public.sponsorships for each row execute function private.check_sponsor_row();

create trigger touch_companies before update on public.companies for each row execute function private.touch();
create trigger touch_contacts before update on public.contacts for each row execute function private.touch();
create trigger touch_sponsorships before update on public.sponsorships for each row execute function private.touch();
create trigger touch_promises before update on public.promises for each row execute function private.touch();

-- Sentences name no amount and no person outside the club. Details of contacts are not kept at all
create function private.log_sponsor_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  now_is jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  was jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end;
  company uuid := case tg_table_name when 'companies' then (now_is ->> 'id')::uuid
    when 'promises' then (select s.company_id from public.sponsorships s where s.id = (now_is ->> 'sponsorship_id')::uuid)
    else (now_is ->> 'company_id')::uuid end;
  called text := (select name from public.companies where id = company);
  verb text := case when tg_op = 'INSERT' then 'Added' when tg_op = 'DELETE' or (now_is ->> 'deleted_at' is not null and was ->> 'deleted_at' is null)
    then 'Removed' else 'Changed' end;
  said text;
begin
  said := case tg_table_name
    when 'companies' then format('%s %s.', verb, called)
    when 'contacts' then format('%s a contact at %s.', verb, called)
    when 'promises' then format('%s a promise to %s: %s.', verb, called, now_is ->> 'text')
    else case when verb = 'Changed' and was ->> 'stage' <> now_is ->> 'stage'
      then format('Moved %s to %s.', called, now_is ->> 'stage') else format('%s what is planned with %s.', verb, called) end end;
  perform private.log((now_is ->> 'club_id')::uuid, 'sponsor.' || lower(verb), 'workspace', company::text, said,
    case when tg_op = 'UPDATE' and tg_table_name <> 'contacts'
      then private.difference(was - 'updated_at' - 'revision', now_is - 'updated_at' - 'revision') end, 'sponsors');
  return null;
end $$;
create trigger log_companies after insert or update on public.companies for each row execute function private.log_sponsor_row();
create trigger log_contacts after insert or update or delete on public.contacts for each row execute function private.log_sponsor_row();
create trigger log_sponsorships after insert or update on public.sponsorships for each row execute function private.log_sponsor_row();
create trigger log_promises after insert or update on public.promises for each row execute function private.log_sponsor_row();

create trigger tell_companies after insert or update on public.companies for each row execute function private.tell();
create trigger tell_contacts after insert or update or delete on public.contacts for each row execute function private.tell();
create trigger tell_sponsorships after insert or update on public.sponsorships for each row execute function private.tell();
create trigger tell_promises after insert or update on public.promises for each row execute function private.tell();
create trigger tell_touches after insert or delete on public.touches for each row execute function private.tell();
create trigger tell_sponsor_files after insert or delete on public.sponsor_files for each row execute function private.tell();

-- -------------------------------------------------------------------------- Who sees and changes what

do $$
declare name text;
begin
  foreach name in array array['companies', 'contacts', 'sponsorships', 'promises', 'touches', 'sponsor_files'] loop
    execute format('alter table public.%I enable row level security', name);
    execute format('revoke all on public.%I from anon, authenticated, public', name);
    execute format('grant select on public.%I to authenticated', name);
    execute format('create policy "the Sponsors key opens this" on public.%I for select to authenticated
      using (private.has_key(club_id, ''sponsors''))', name);
    execute format('create policy "the Sponsors key adds" on public.%I for insert to authenticated
      with check (private.has_key(club_id, ''sponsors''))', name);
  end loop;
  foreach name in array array['companies', 'contacts', 'sponsorships', 'promises'] loop
    execute format('create policy "the Sponsors key changes" on public.%I for update to authenticated
      using (private.has_key(club_id, ''sponsors'')) with check (private.has_key(club_id, ''sponsors''))', name);
  end loop;
end $$;
create policy "contacts can be forgotten" on public.contacts for delete to authenticated using (private.has_key(club_id, 'sponsors'));
create policy "people take back what they wrote" on public.touches for delete to authenticated
  using (private.has_key(club_id, 'sponsors') and author_id = private.my_member(club_id));
create policy "files can be removed" on public.sponsor_files for delete to authenticated using (private.has_key(club_id, 'sponsors'));

grant insert (id, club_id, name, industry, website, notes), update (name, industry, website, notes, deleted_at) on public.companies to authenticated;
grant insert (id, club_id, company_id, name, role, email, phone), update (name, role, email, phone), delete on public.contacts to authenticated;
grant insert (id, club_id, company_id, project_id, stage, package, estimated_paise, pledged_paise, in_kind, expected_on, owner_id, next_step, follow_up_on, lost_reason),
  update (project_id, stage, package, estimated_paise, pledged_paise, in_kind, expected_on, owner_id, next_step, follow_up_on, lost_reason, deleted_at)
  on public.sponsorships to authenticated;
grant insert (id, club_id, sponsorship_id, order_id, text, due_on), update (order_id, text, due_on, proof, deleted_at) on public.promises to authenticated;
grant insert (id, club_id, company_id, happened_on, body), delete on public.touches to authenticated;
grant insert (id, club_id, sponsorship_id, promise_id, path, name), delete on public.sponsor_files to authenticated;

-- Sponsor money is an entry in the ledger. The Sponsors key shows those entries and no others
drop policy "keyholders see the ledger, and people what concerns their expenses" on public.ledger_entries;
create policy "keyholders see the ledger, and people what concerns them" on public.ledger_entries for select to authenticated
  using (private.has_key(club_id, 'till') or (expense_id is not null and private.own_expense(expense_id))
    or (sponsorship_id is not null and private.has_key(club_id, 'sponsors')));

-- -------------------------------------------------------------------------------------------- Files

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sponsors', 'sponsors', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Kept at club/sponsorship/name
create function private.may_use_sponsor_file(p_name text, p_to text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when p_name ~ '^([0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/){2}[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'
    then private.has_key(split_part(p_name, '/', 1)::uuid, 'sponsors') and case p_to
      when 'add' then exists (select 1 from public.sponsorships s where s.id = split_part(p_name, '/', 2)::uuid
        and s.club_id = split_part(p_name, '/', 1)::uuid and s.deleted_at is null)
      when 'drop' then not exists (select 1 from public.sponsor_files f where f.path = p_name)
      else true end
    else false end
$$;
create policy "the Sponsors key opens files" on storage.objects for select to authenticated
  using (bucket_id = 'sponsors' and private.may_use_sponsor_file(name, 'see'));
create policy "the Sponsors key adds files" on storage.objects for insert to authenticated
  with check (bucket_id = 'sponsors' and private.may_use_sponsor_file(name, 'add'));
create policy "unused sponsor files can go" on storage.objects for delete to authenticated
  using (bucket_id = 'sponsors' and private.may_use_sponsor_file(name, 'drop'));

-- ---------------------------------------------------------------------------------------- Functions

-- A promise and the order that keeps it, together or not at all. Runs with the person's own rights
create function public.add_promise(p_sponsorship uuid, p_id uuid, p_text text, p_order uuid, p_project uuid default null, p_due date default null)
returns void language plpgsql security invoker set search_path = '' as $$
declare club uuid := (select club_id from public.sponsorships where id = p_sponsorship and deleted_at is null);
begin
  if club is null then raise sqlstate 'PT404' using message = 'There is no such sponsorship.'; end if;
  if exists (select 1 from public.promises where id = p_id) then return; end if; -- Sent twice, arrived twice
  if p_project is not null then
    insert into public.orders (id, club_id, title, project_id, due_date) values (p_order, club, btrim(p_text), p_project, p_due);
  end if;
  insert into public.promises (id, club_id, sponsorship_id, order_id, text, due_on) values (p_id, club, p_sponsorship, p_order, btrim(p_text), p_due);
end $$;

drop function public.record_income(uuid, uuid, bigint, date, text, uuid);
create function public.record_income(p_club uuid, p_id uuid, p_amount_paise bigint, p_on date, p_text text,
  p_project uuid default null, p_sponsorship uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare entry public.ledger_entries; s public.sponsorships;
begin
  perform private.open_till(p_club);
  if exists (select 1 from public.ledger_entries where id = p_id and club_id = p_club) then return; end if;
  perform private.check_day(p_club, p_on);
  if p_sponsorship is not null then
    select * into s from public.sponsorships where id = p_sponsorship and club_id = p_club and deleted_at is null and stage = 'pledged' for update;
    if not found then perform private.refuse('That sponsor has not pledged anything yet.'); end if;
  end if;
  perform private.check_event(p_club, p_project);
  if coalesce(p_amount_paise, 0) < 1 then perform private.refuse('Write how much came in.'); end if;
  entry.id := p_id; entry.club_id := p_club; entry.kind := 'income'; entry.amount_paise := p_amount_paise;
  entry.from_club := false; entry.happened_on := p_on; entry.text := btrim(p_text);
  entry.project_id := coalesce(p_project, s.project_id); entry.sponsorship_id := p_sponsorship;
  perform private.add_entry(entry);
  perform private.log_money(p_club, 'income', p_id, 'Recorded money that came in.');
end $$;

-- Whoever writes money down has to say which pledge it is for. That needs the company's name and no more
create function public.open_pledges(p_club uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_key(p_club, 'till') then perform private.refuse('You need the Till key for that.'); end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', c.name, 'project_id', s.project_id) order by c.name), '[]')
    from public.sponsorships s join public.companies c on c.id = s.company_id
    where s.club_id = p_club and s.stage = 'pledged' and s.deleted_at is null);
end $$;

create function public.get_sponsors(p_club uuid) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not private.has_key(p_club, 'sponsors') then
    if not private.is_member(p_club) then raise sqlstate 'PT404' using message = 'There is no club here that you can open.'; end if;
    perform private.refuse('You need the Sponsors key for that.');
  end if;
  return jsonb_build_object(
    'companies', (select coalesce(jsonb_agg(to_jsonb(c) order by lower(c.name)), '[]') from public.companies c where c.club_id = p_club and c.deleted_at is null),
    'contacts', (select coalesce(jsonb_agg(to_jsonb(k) order by k.created_at, k.id), '[]') from public.contacts k where k.club_id = p_club),
    'sponsorships', (select coalesce(jsonb_agg(to_jsonb(s) order by s.created_at desc, s.id), '[]') from public.sponsorships s where s.club_id = p_club and s.deleted_at is null),
    'promises', (select coalesce(jsonb_agg(to_jsonb(p) order by p.created_at, p.id), '[]') from public.promises p where p.club_id = p_club and p.deleted_at is null),
    'touches', (select coalesce(jsonb_agg(to_jsonb(t) order by t.happened_on desc, t.created_at desc), '[]') from public.touches t where t.club_id = p_club),
    'files', (select coalesce(jsonb_agg(to_jsonb(f) order by f.created_at, f.id), '[]') from public.sponsor_files f where f.club_id = p_club),
    'received', (select coalesce(jsonb_agg(jsonb_build_object('sponsorship_id', l.sponsorship_id, 'amount_paise', l.amount_paise, 'on', l.happened_on) order by l.number), '[]')
      from public.ledger_entries l where l.club_id = p_club and l.sponsorship_id is not null),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'about', a.entity_id, 'text', a.summary, 'actor_id', a.actor_id, 'at', a.created_at) order by a.id desc), '[]')
      from (select * from public.activity where club_id = p_club and visibility = 'sponsors' order by id desc limit 300) a));
end $$;

revoke all on function private.sign_sponsor_row, private.check_sponsor_row, private.log_sponsor_row, private.may_use_sponsor_file from public, anon, authenticated;
grant execute on function private.may_use_sponsor_file to authenticated;
revoke all on function public.add_promise, public.record_income, public.open_pledges, public.get_sponsors from public, anon;
grant execute on function public.add_promise, public.record_income, public.open_pledges, public.get_sponsors to authenticated;
