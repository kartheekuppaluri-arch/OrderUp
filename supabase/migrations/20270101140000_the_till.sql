-- The Till: budgets, expenses with receipts, and a ledger. It records money. It never holds or moves it.
--
-- Nobody writes to these tables directly: every change goes through a function below. Amounts are
-- whole paise. The ledger is only ever added to, and all totals are sums over it.

alter table public.clubs add column own_approval boolean not null default false;
comment on column public.clubs.own_approval is
  'A club with a single keyholder may let that person approve their own expenses. Each one is marked.';

create table private.till_counters (
  club_id uuid primary key references public.clubs on delete cascade,
  next_expense integer not null default 1,
  next_entry integer not null default 1
);
alter table private.till_counters enable row level security;

create table public.budget_lines (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs on delete cascade,
  project_id uuid,
  name text not null check (length(btrim(name)) between 1 and 80),
  planned_paise bigint not null check (planned_paise between 0 and 100000000000),
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (club_id, id),
  foreign key (club_id, project_id) references public.projects (club_id, id)
);
create index budget_lines_by_project on public.budget_lines (project_id);

create table public.expenses (
  id uuid primary key,
  club_id uuid not null references public.clubs on delete cascade,
  number integer not null,
  -- Who paid, and who therefore is owed. Usually also who sent it in
  member_id uuid not null,
  submitted_by uuid not null,
  project_id uuid,
  amount_paise bigint not null check (amount_paise between 1 and 100000000000),
  spent_on date not null,
  description text not null check (length(btrim(description)) between 1 and 200),
  vendor text not null default '' check (length(vendor) <= 120),
  from_club boolean not null default false,
  receipts text[] not null default '{}' check (cardinality(receipts) <= 6),
  status text not null default 'submitted' check (status in ('submitted', 'approved', 'rejected', 'withdrawn')),
  decided_by uuid,
  decided_at timestamptz,
  decision_note text not null default '' check (length(decision_note) <= 500),
  own_approval boolean not null default false,
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (club_id, id),
  unique (club_id, number),
  foreign key (club_id, member_id) references public.members (club_id, id),
  foreign key (club_id, submitted_by) references public.members (club_id, id),
  foreign key (club_id, decided_by) references public.members (club_id, id),
  foreign key (club_id, project_id) references public.projects (club_id, id)
);
create index expenses_by_member on public.expenses (member_id);
create index expenses_by_submitter on public.expenses (submitted_by);
create index expenses_by_project on public.expenses (project_id);

-- income: money the club received. expense: a cost that was approved, paid by a person or from the
-- club's own money. repayment: money given back to a person. A mistake is reversed with the same
-- amount below zero, so both stay readable.
create table public.ledger_entries (
  id uuid primary key,
  club_id uuid not null references public.clubs on delete cascade,
  number integer not null,
  kind text not null check (kind in ('income', 'expense', 'repayment')),
  amount_paise bigint not null check (amount_paise <> 0 and abs(amount_paise) <= 100000000000),
  from_club boolean not null default false,
  happened_on date not null,
  text text not null check (length(btrim(text)) between 1 and 500),
  project_id uuid,
  line_id uuid,
  expense_id uuid,
  member_id uuid,
  reverses_id uuid unique,
  recorded_by uuid not null,
  created_at timestamptz not null default now(),
  unique (club_id, id),
  unique (club_id, number),
  check ((amount_paise < 0) = (reverses_id is not null)),
  check ((kind = 'income') = (expense_id is null)),
  check ((kind = 'income') = (member_id is null)),
  foreign key (club_id, project_id) references public.projects (club_id, id),
  foreign key (club_id, line_id) references public.budget_lines (club_id, id),
  foreign key (club_id, expense_id) references public.expenses (club_id, id),
  foreign key (club_id, member_id) references public.members (club_id, id),
  foreign key (club_id, reverses_id) references public.ledger_entries (club_id, id),
  foreign key (club_id, recorded_by) references public.members (club_id, id)
);
create index ledger_by_expense on public.ledger_entries (expense_id);
create index ledger_by_line on public.ledger_entries (line_id);

-- Not even the functions below can change history
create function private.ledger_is_final() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise sqlstate 'PT403' using message = 'The ledger cannot be changed. Reverse the entry instead.';
end $$;
create trigger ledger_is_final before update or delete on public.ledger_entries
  for each row execute function private.ledger_is_final();
create trigger ledger_is_never_emptied before truncate on public.ledger_entries
  for each statement execute function private.ledger_is_final();

create trigger touch_budget_lines before update on public.budget_lines for each row execute function private.touch();
create trigger touch_expenses before update on public.expenses for each row execute function private.touch();

-- ------------------------------------------------------------------------------------- Who sees what

create function private.own_expense(p_expense uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.expenses e where e.id = p_expense
    and private.my_member(e.club_id) in (e.member_id, e.submitted_by) and private.is_member(e.club_id))
$$;

alter table public.budget_lines enable row level security;
alter table public.expenses enable row level security;
alter table public.ledger_entries enable row level security;
revoke all on public.budget_lines, public.expenses, public.ledger_entries from anon, authenticated, public;
grant select on public.budget_lines, public.expenses, public.ledger_entries to authenticated;

create policy "keyholders see budgets" on public.budget_lines for select to authenticated
  using (private.has_key(club_id, 'till'));
create policy "keyholders see expenses, and people their own" on public.expenses for select to authenticated
  using (private.has_key(club_id, 'till')
    or (private.is_member(club_id) and private.my_member(club_id) in (member_id, submitted_by)));
create policy "keyholders see the ledger, and people what concerns their expenses" on public.ledger_entries
  for select to authenticated
  using (private.has_key(club_id, 'till') or (expense_id is not null and private.own_expense(expense_id)));

-- ------------------------------------------------------------------------------------------ Receipts

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- A receipt is kept at club/who added it/expense/name. Anything else is nobody's
create function private.receipt_parts(p_name text) returns uuid[]
language sql immutable set search_path = '' as $$
  select case when p_name ~ '^([0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/){3}[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'
    then (string_to_array(p_name, '/'))[1:3]::uuid[] end
$$;
create function private.may_see_receipt(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select private.is_member(part[1]) and (private.has_key(part[1], 'till')
      or private.my_member(part[1]) = part[2]
      or exists (select 1 from public.expenses e where e.id = part[3] and e.club_id = part[1]
        and private.my_member(part[1]) in (e.member_id, e.submitted_by)))
    from (select private.receipt_parts(p_name) as part) p), false)
$$;
-- Added by yourself, and only while the expense is still open or not sent in yet
create function private.may_add_receipt(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select private.is_member(part[1]) and private.my_member(part[1]) = part[2]
      and not exists (select 1 from public.expenses e where e.id = part[3]
        and (e.club_id <> part[1] or e.status not in ('submitted', 'rejected')
          or private.my_member(part[1]) not in (e.member_id, e.submitted_by)))
    from (select private.receipt_parts(p_name) as part) p), false)
$$;
-- A wrong photo can go, once no expense points at it
create function private.may_drop_receipt(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select private.is_member(part[1]) and private.my_member(part[1]) = part[2]
      and not exists (select 1 from public.expenses e where e.club_id = part[1] and p_name = any (e.receipts))
    from (select private.receipt_parts(p_name) as part) p), false)
$$;

create policy "receipts are seen by keyholders and by whose they are" on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and private.may_see_receipt(name));
create policy "people add receipts to their own open expenses" on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and private.may_add_receipt(name));
create policy "people remove receipts that are not in use" on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and private.may_drop_receipt(name));

-- ------------------------------------------------------------------------------------------- Notices

alter table public.notices add column expense_id uuid,
  add foreign key (club_id, expense_id) references public.expenses (club_id, id) on delete cascade,
  drop constraint notices_kind_check,
  add constraint notices_kind_check check (kind in
    ('order_offered', 'order_declined', 'order_moved_on', 'asked_to_join', 'now_leads',
     'at_pass', 'sent_back', 'order_released', 'commented',
     'expense_submitted', 'expense_approved', 'expense_rejected', 'expense_repaid'));
create index notices_by_expense on public.notices (expense_id);

-- Names the expense and never an amount
create function private.notify_money(p_expense public.expenses, p_member uuid, p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.my_member(p_expense.club_id);
begin
  if p_member = me or not exists (
    select 1 from public.members where id = p_member and user_id is not null and status = 'active') then return; end if;
  delete from public.notices where member_id = p_member and expense_id = p_expense.id and kind = p_kind and read_at is null;
  insert into public.notices (club_id, member_id, kind, actor_id, expense_id)
    values (p_expense.club_id, p_member, p_kind, me, p_expense.id);
end $$;

-- ------------------------------------------------------------------------------------------ Helpers

create function private.keyholders(p_club uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.id from public.members m where m.club_id = p_club and m.status = 'active' and m.user_id is not null
    and (m.role = 'owner' or exists (select 1 from public.member_keys k where k.member_id = m.id and k.key = 'till'))
$$;

-- One change to a club's money at a time, so two people cannot pay the same debt twice
create function private.open_till(p_club uuid, p_needs_key boolean default true) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_member(p_club) then
    raise sqlstate 'PT404' using message = 'There is no club here that you can open.';
  end if;
  insert into private.till_counters (club_id) values (p_club) on conflict do nothing;
  perform 1 from private.till_counters where club_id = p_club for update;
  -- Asked after waiting for the lock: the key may have been taken away meanwhile
  if p_needs_key and not private.has_key(p_club, 'till') then
    perform private.refuse('You need the Till key for that.');
  end if;
  return private.my_member(p_club);
end $$;

create function private.check_day(p_club uuid, p_day date) returns void
language plpgsql stable set search_path = '' as $$
begin
  if p_day is null or p_day > private.today(p_club) or p_day < date '2000-01-01' then
    perform private.refuse('Choose the day it happened. It cannot be in the future.');
  end if;
end $$;

create function private.check_event(p_club uuid, p_project uuid) returns void
language plpgsql stable set search_path = '' as $$
begin
  if p_project is not null and not exists (
    select 1 from public.projects where id = p_project and club_id = p_club and deleted_at is null) then
    perform private.refuse('That event is not there any more.');
  end if;
end $$;

-- Anything that settles an expense needs someone else, unless the club's only keyholder was allowed to
create function private.check_not_own(p_expense public.expenses) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := private.my_member(p_expense.club_id);
begin
  if me not in (p_expense.member_id, p_expense.submitted_by) then return false; end if;
  if (select own_approval from public.clubs where id = p_expense.club_id)
    and (select count(*) from private.keyholders(p_expense.club_id)) = 1 then return true; end if;
  perform private.refuse('This is your own expense, so someone else with the Till key has to do that.');
  return null;
end $$;

create function private.add_entry(p_entry public.ledger_entries) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update private.till_counters set next_entry = next_entry + 1
    where club_id = p_entry.club_id returning next_entry - 1 into p_entry.number;
  p_entry.recorded_by := private.my_member(p_entry.club_id);
  p_entry.created_at := now();
  insert into public.ledger_entries values (p_entry.*);
end $$;

create function private.still_owed(p_expense public.expenses) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(case kind when 'expense' then amount_paise else -amount_paise end), 0)
  from public.ledger_entries where expense_id = p_expense.id and not from_club
$$;

-- Logged for keyholders only, and even for them the sentence names no amount
create function private.log_money(p_club uuid, p_action text, p_id uuid, p_summary text, p_changes jsonb default null)
returns void language sql security definer set search_path = '' as $$
  select private.log(p_club, 'money.' || p_action, 'workspace', p_id::text, p_summary, p_changes, 'till')
$$;

-- ----------------------------------------------------------------------------------------- Expenses

create function public.save_expense(p_club uuid, p_id uuid, p_data jsonb, p_revision integer default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.open_till(p_club, false);
  was public.expenses;
  e public.expenses;
  payer uuid := coalesce((p_data ->> 'member_id')::uuid, me);
  club_money boolean := coalesce((p_data ->> 'from_club')::boolean, false);
  files text[] := array(select jsonb_array_elements_text(coalesce(p_data -> 'receipts', '[]')));
begin
  select * into was from public.expenses where id = p_id for update;
  if found then
    if was.club_id <> p_club or me not in (was.member_id, was.submitted_by) then
      raise sqlstate 'PT404' using message = 'There is no such expense of yours.';
    end if;
    if p_revision is null then return; end if; -- Sent twice, arrived twice
    if was.status not in ('submitted', 'rejected') then perform private.refuse('This expense is settled and cannot be changed.'); end if;
    if was.revision <> p_revision then perform private.refuse('This expense changed meanwhile. Look at it again.'); end if;
    payer := was.member_id;
  end if;
  if (payer <> me or club_money) and not private.has_key(p_club, 'till')
    and (was.id is null or club_money is distinct from was.from_club) then
    perform private.refuse('You need the Till key for that.');
  end if;
  if not exists (select 1 from public.members where id = payer and club_id = p_club and status in ('active', 'left')) then
    perform private.refuse('That person is not in this club.');
  end if;
  perform private.check_day(p_club, (p_data ->> 'spent_on')::date);
  if was.id is null or was.project_id is distinct from (p_data ->> 'project_id')::uuid then
    perform private.check_event(p_club, (p_data ->> 'project_id')::uuid);
  end if;
  -- Every file is really there, belongs to this expense, and was not borrowed from somewhere else
  if exists (select 1 from unnest(files) f where not f = any (coalesce(was.receipts, '{}')) and not (
    coalesce((private.receipt_parts(f))[1:3] = array[p_club, me, p_id], false)
    and exists (select 1 from storage.objects o where o.bucket_id = 'receipts' and o.name = f))) then
    perform private.refuse('A receipt did not arrive. Add it again.');
  end if;

  if was.id is null then
    update private.till_counters set next_expense = next_expense + 1 where club_id = p_club returning next_expense - 1 into e.number;
    insert into public.expenses (id, club_id, number, member_id, submitted_by, project_id, amount_paise, spent_on,
      description, vendor, from_club, receipts)
    values (p_id, p_club, e.number, payer, me, (p_data ->> 'project_id')::uuid, (p_data ->> 'amount_paise')::bigint,
      (p_data ->> 'spent_on')::date, btrim(p_data ->> 'description'), btrim(coalesce(p_data ->> 'vendor', '')), club_money, files)
    returning * into e;
    perform private.log_money(p_club, 'sent', e.id, format('Sent in expense %s.', e.number));
  else
    update public.expenses set project_id = (p_data ->> 'project_id')::uuid, amount_paise = (p_data ->> 'amount_paise')::bigint,
      spent_on = (p_data ->> 'spent_on')::date, description = btrim(p_data ->> 'description'),
      vendor = btrim(coalesce(p_data ->> 'vendor', '')), from_club = club_money, receipts = files,
      status = 'submitted', decided_by = null, decided_at = null, decision_note = ''
    where id = p_id returning * into e;
    perform private.log_money(p_club, 'changed', e.id,
      format(case was.status when 'rejected' then 'Sent in expense %s again.' else 'Changed expense %s.' end, e.number),
      private.difference(to_jsonb(was) - 'updated_at' - 'revision', to_jsonb(e) - 'updated_at' - 'revision'));
  end if;
  if was.id is null or was.status = 'rejected' then
    perform private.notify_money(e, k, 'expense_submitted') from private.keyholders(p_club) k
      where k not in (e.member_id, e.submitted_by);
  end if;
end $$;

create function public.withdraw_expense(p_expense uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.expenses; me uuid;
begin
  select * into e from public.expenses where id = p_expense;
  if not found or not private.own_expense(p_expense) then
    raise sqlstate 'PT404' using message = 'There is no such expense of yours.';
  end if;
  me := private.open_till(e.club_id, false);
  update public.expenses set status = 'withdrawn' where id = p_expense and status in ('submitted', 'rejected') returning * into e;
  if not found then
    if (select status from public.expenses where id = p_expense) = 'withdrawn' then return; end if;
    perform private.refuse('This expense is settled and cannot be taken back.');
  end if;
  update public.notices set read_at = now() where expense_id = e.id and kind = 'expense_submitted' and read_at is null;
  perform private.log_money(e.club_id, 'withdrawn', e.id, format('Took back expense %s.', e.number));
end $$;

create function private.expense_for_keyholder(p_expense uuid) returns public.expenses
language plpgsql security definer set search_path = '' as $$
declare e public.expenses; club uuid;
begin
  select club_id into club from public.expenses where id = p_expense;
  if club is null or not private.is_member(club) then
    raise sqlstate 'PT404' using message = 'There is no such expense.';
  end if;
  perform private.open_till(club);
  select * into e from public.expenses where id = p_expense for update;
  return e;
end $$;

-- p_revision is the version the approver looked at, so nobody approves what they have not seen
create function public.decide_expense(p_expense uuid, p_revision integer, p_approve boolean,
  p_note text default '', p_line uuid default null, p_entry uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  e public.expenses := private.expense_for_keyholder(p_expense);
  me uuid := private.my_member(e.club_id);
  own boolean;
  entry public.ledger_entries;
begin
  if p_approve and exists (select 1 from public.ledger_entries where id = p_entry and expense_id = e.id and recorded_by = me) then
    return; -- Sent twice, arrived twice
  end if;
  if e.status <> 'submitted' then perform private.refuse('Somebody already decided about this expense.'); end if;
  if e.revision <> p_revision then perform private.refuse('This expense changed meanwhile. Look at it again.'); end if;
  own := private.check_not_own(e);
  if not p_approve and btrim(coalesce(p_note, '')) = '' then perform private.refuse('Say why, so it can be put right.'); end if;
  if p_line is not null and not exists (select 1 from public.budget_lines l where l.id = p_line and l.club_id = e.club_id
    and l.deleted_at is null and (l.project_id is null or l.project_id = e.project_id)) then
    perform private.refuse('That budget line belongs to another event, or is gone.');
  end if;

  update public.expenses set status = case when p_approve then 'approved' else 'rejected' end, decided_by = me,
    decided_at = now(), decision_note = btrim(coalesce(p_note, '')), own_approval = own where id = e.id returning * into e;
  if p_approve then
    entry.id := coalesce(p_entry, gen_random_uuid());
    entry.club_id := e.club_id; entry.kind := 'expense'; entry.amount_paise := e.amount_paise;
    entry.from_club := e.from_club; entry.happened_on := e.spent_on; entry.text := e.description;
    entry.project_id := e.project_id; entry.line_id := p_line; entry.expense_id := e.id; entry.member_id := e.member_id;
    perform private.add_entry(entry);
  end if;
  update public.notices set read_at = now() where expense_id = e.id and kind = 'expense_submitted' and read_at is null;
  perform private.notify_money(e, who, case when p_approve then 'expense_approved' else 'expense_rejected' end)
    from (select e.member_id union select e.submitted_by) as both_of (who);
  perform private.log_money(e.club_id, case when p_approve then 'approved' else 'rejected' end, e.id,
    format(case when not p_approve then 'Rejected expense %s.' when own
      then 'Approved expense %s, their own, as the only keyholder.' else 'Approved expense %s.' end, e.number));
end $$;

create function public.record_repayment(p_expense uuid, p_id uuid, p_amount_paise bigint, p_on date, p_note text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare
  e public.expenses := private.expense_for_keyholder(p_expense);
  owed bigint := private.still_owed(e);
  entry public.ledger_entries;
begin
  if exists (select 1 from public.ledger_entries where id = p_id and expense_id = e.id) then return; end if;
  perform private.check_not_own(e);
  perform private.check_day(e.club_id, p_on);
  if coalesce(p_amount_paise, 0) < 1 or p_amount_paise > owed then
    perform private.refuse('That is more than is still owed for this expense, or nothing at all.');
  end if;
  entry.id := p_id; entry.club_id := e.club_id; entry.kind := 'repayment'; entry.amount_paise := p_amount_paise;
  entry.from_club := false; entry.happened_on := p_on;
  entry.text := coalesce(nullif(btrim(p_note), ''), 'Paid back'); entry.project_id := e.project_id;
  entry.expense_id := e.id; entry.member_id := e.member_id;
  perform private.add_entry(entry);
  perform private.notify_money(e, e.member_id, 'expense_repaid');
  perform private.log_money(e.club_id, 'repaid', e.id, format('Recorded money paid back for expense %s.', e.number));
end $$;

-- ------------------------------------------------------------------------------ Income and reversals

create function public.record_income(p_club uuid, p_id uuid, p_amount_paise bigint, p_on date, p_text text, p_project uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare entry public.ledger_entries;
begin
  perform private.open_till(p_club);
  if exists (select 1 from public.ledger_entries where id = p_id and club_id = p_club) then return; end if;
  perform private.check_day(p_club, p_on);
  perform private.check_event(p_club, p_project);
  if coalesce(p_amount_paise, 0) < 1 then perform private.refuse('Write how much came in.'); end if;
  entry.id := p_id; entry.club_id := p_club; entry.kind := 'income'; entry.amount_paise := p_amount_paise;
  entry.from_club := false; entry.happened_on := p_on; entry.text := btrim(p_text); entry.project_id := p_project;
  perform private.add_entry(entry);
  perform private.log_money(p_club, 'income', p_id, 'Recorded money that came in.');
end $$;

create function public.reverse_entry(p_entry uuid, p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare was public.ledger_entries; entry public.ledger_entries; e public.expenses;
begin
  select * into was from public.ledger_entries where id = p_entry;
  if not found or not private.is_member(was.club_id) then
    raise sqlstate 'PT404' using message = 'There is no such entry.';
  end if;
  perform private.open_till(was.club_id);
  if exists (select 1 from public.ledger_entries where id = p_id and reverses_id = p_entry) then return; end if;
  if was.reverses_id is not null or exists (select 1 from public.ledger_entries where reverses_id = p_entry) then
    perform private.refuse('This entry was already reversed.');
  end if;
  if btrim(coalesce(p_reason, '')) = '' then perform private.refuse('Say why it is being reversed.'); end if;
  if was.expense_id is not null then
    select * into e from public.expenses where id = was.expense_id for update;
    perform private.check_not_own(e);
    if was.kind = 'expense' then
      if not was.from_club and private.still_owed(e) <> was.amount_paise then
        perform private.refuse('Money was already paid back for it. Reverse that first.');
      end if;
      update public.expenses set status = 'rejected', decided_by = private.my_member(e.club_id), decided_at = now(),
        decision_note = btrim(p_reason), own_approval = false where id = e.id returning * into e;
      perform private.notify_money(e, who, 'expense_rejected') from (select e.member_id union select e.submitted_by) as both_of (who);
    end if;
  end if;
  entry := was;
  entry.id := p_id; entry.amount_paise := -was.amount_paise; entry.reverses_id := was.id;
  entry.happened_on := private.today(was.club_id); entry.text := btrim(p_reason);
  perform private.add_entry(entry);
  perform private.log_money(was.club_id, 'reversed', coalesce(was.expense_id, was.id), format('Reversed entry %s.', was.number));
end $$;

-- ------------------------------------------------------------------------------------------- Budgets

create function public.save_budget_line(p_club uuid, p_id uuid, p_name text, p_planned_paise bigint,
  p_project uuid default null, p_revision integer default null) returns void
language plpgsql security definer set search_path = '' as $$
declare was public.budget_lines; now_is public.budget_lines;
begin
  perform private.open_till(p_club);
  select * into was from public.budget_lines where id = p_id for update;
  if not found then
    if p_revision is not null then perform private.refuse('That budget line is gone.'); end if;
    perform private.check_event(p_club, p_project);
    insert into public.budget_lines (id, club_id, project_id, name, planned_paise)
      values (p_id, p_club, p_project, btrim(p_name), p_planned_paise) returning * into now_is;
    perform private.log_money(p_club, 'planned', p_id, format('Added the budget line %s.', now_is.name),
      jsonb_build_object('planned_paise', jsonb_build_object('from', null, 'to', now_is.planned_paise)));
    return;
  end if;
  if was.club_id <> p_club or was.deleted_at is not null then perform private.refuse('That budget line is gone.'); end if;
  if p_revision is null then return; end if;
  if was.revision <> p_revision then perform private.refuse('Somebody changed this budget line meanwhile. Look at it again.'); end if;
  update public.budget_lines set name = btrim(p_name), planned_paise = p_planned_paise where id = p_id returning * into now_is;
  perform private.log_money(p_club, 'planned', p_id, format('Changed the budget line %s.', now_is.name),
    private.difference(to_jsonb(was) - 'updated_at' - 'revision', to_jsonb(now_is) - 'updated_at' - 'revision'));
end $$;

create function public.remove_budget_line(p_line uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.budget_lines;
begin
  select * into l from public.budget_lines where id = p_line;
  if not found or not private.is_member(l.club_id) then
    raise sqlstate 'PT404' using message = 'There is no such budget line.';
  end if;
  perform private.open_till(l.club_id);
  if exists (select 1 from public.ledger_entries where line_id = p_line) then
    perform private.refuse('Money was booked on this line, so it has to stay. You can set its plan to zero.');
  end if;
  update public.budget_lines set deleted_at = now() where id = p_line and deleted_at is null;
  if found then perform private.log_money(l.club_id, 'planned', p_line, format('Removed the budget line %s.', l.name)); end if;
end $$;

create function public.set_own_approval(p_club uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_owner(p_club) then perform private.refuse('Only the owner can decide that.'); end if;
  perform private.open_till(p_club);
  if p_on and (select count(*) from private.keyholders(p_club)) <> 1 then
    perform private.refuse('More than one person has the Till key, so they can approve each other''s expenses.');
  end if;
  update public.clubs set own_approval = p_on where id = p_club and own_approval <> p_on;
  if found then
    perform private.log_money(p_club, 'rule', p_club, case when p_on
      then 'Allowed the only keyholder to approve their own expenses.' else 'Stopped people approving their own expenses.' end);
  end if;
end $$;

-- ------------------------------------------------------------------------------------- Reading it all

-- Runs with the reader's own rights: without the key it holds their own expenses and nothing else
create function public.get_till(p_club uuid) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare holder boolean := private.has_key(p_club, 'till');
begin
  if not private.is_member(p_club) then
    raise sqlstate 'PT404' using message = 'There is no club here that you can open.';
  end if;
  return jsonb_build_object(
    'holder', holder,
    'own_approval', (select own_approval from public.clubs where id = p_club),
    'keyholders', (select count(*) from private.keyholders(p_club)),
    'expenses', (select coalesce(jsonb_agg(to_jsonb(e) order by e.number desc), '[]') from public.expenses e where e.club_id = p_club),
    'entries', (select coalesce(jsonb_agg(to_jsonb(l) order by l.number desc), '[]') from public.ledger_entries l where l.club_id = p_club),
    'lines', (select coalesce(jsonb_agg(to_jsonb(b) order by b.created_at, b.id), '[]') from public.budget_lines b
      where b.club_id = p_club and b.deleted_at is null),
    -- An event may be deleted. Money spent on it still names it
    'events', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'deleted', p.deleted_at is not null)), '[]')
      from public.projects p where p.club_id = p_club and (p.deleted_at is null
        or exists (select 1 from public.expenses e where e.project_id = p.id)
        or exists (select 1 from public.ledger_entries l where l.project_id = p.id))),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'about', a.entity_id, 'text', a.summary,
        'actor_id', a.actor_id, 'changes', a.changes, 'at', a.created_at) order by a.id desc), '[]')
      from (select * from public.activity where club_id = p_club and visibility = 'till' order by id desc limit 500) a));
end $$;

create trigger tell_budget_lines after insert or update on public.budget_lines for each row execute function private.tell();
create trigger tell_expenses after insert or update on public.expenses for each row execute function private.tell();
create trigger tell_ledger after insert on public.ledger_entries for each row execute function private.tell();

revoke all on function private.ledger_is_final, private.receipt_parts, private.notify_money, private.open_till,
  private.check_day, private.check_event, private.check_not_own, private.add_entry, private.still_owed, private.log_money,
  private.expense_for_keyholder, private.own_expense, private.may_see_receipt, private.may_add_receipt,
  private.may_drop_receipt, private.keyholders from public, anon, authenticated;
grant execute on function private.own_expense, private.may_see_receipt, private.may_add_receipt,
  private.may_drop_receipt, private.keyholders to authenticated;
revoke all on function public.save_expense, public.withdraw_expense, public.decide_expense, public.record_repayment,
  public.record_income, public.reverse_entry, public.save_budget_line, public.remove_budget_line, public.set_own_approval,
  public.get_till from public, anon;
grant execute on function public.save_expense, public.withdraw_expense, public.decide_expense, public.record_repayment,
  public.record_income, public.reverse_entry, public.save_budget_line, public.remove_budget_line, public.set_own_approval,
  public.get_till to authenticated;
