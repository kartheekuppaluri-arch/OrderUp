import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { localSupabase, person, visitor, type Person } from '../localSupabase';
import { change, invite, join, look, ok, order, project, refused, startClub } from './club';

const database = new pg.Client({ connectionString: localSupabase().DB_URL });
let owner: Person;
let outsider: Person;
let club: { id: string; slug: string };
let event: ReturnType<typeof project>;
let task: ReturnType<typeof order>;
let tables: string[];
let expense: string;
let sponsorship: string;
let session: string;
let recipe: string;
let offered: string;
const handover = crypto.randomUUID();
const CLOSED = ['guests', 'door_passes', 'check_ins', 'handovers', 'handover_keys'];

beforeAll(async () => {
  await database.connect();
  [owner, outsider] = await Promise.all([person('Olivia'), person('Oscar')]);
  club = await startClub(owner);
  await startClub(outsider); // an outsider with every right in a club of their own
  event = project();
  task = order(event.id);
  await ok(change(owner, club.id, [event, task, {
    entity: 'template', id: crypto.randomUUID(), op: 'create', set: { name: 'Plan', orders: [] },
  }]));
  const chef = await join('Maya', owner, club);
  await ok(owner.db.from('project_leads').insert({ club_id: club.id, project_id: event.id, member_id: chef.member }));
  await ok(owner.db.from('member_keys').insert({ club_id: club.id, member_id: chef.member, key: 'till' }));
  await ok(owner.db.rpc('import_kitchen', {
    p_club: club.id, p_import: crypto.randomUUID(), p_data: { crew: [], projects: [], orders: [] },
  }));
  const second = order(event.id);
  await ok(change(owner, club.id, [second,
    { entity: 'station', id: crypto.randomUUID(), op: 'create', set: { name: 'Stage' } },
    { entity: 'check', id: crypto.randomUUID(), op: 'create', set: { order_id: task.id, text: 'Call them' } },
    { entity: 'link', id: crypto.randomUUID(), op: 'create', set: { order_id: second.id, waits_for: task.id } },
  ]));
  await ok(owner.db.from('comments').insert({ club_id: club.id, order_id: task.id, body: 'Secret' }));
  // Money of every kind
  const spent = crypto.randomUUID();
  await ok(owner.db.rpc('save_budget_line', { p_club: club.id, p_id: crypto.randomUUID(), p_name: 'Food', p_planned_paise: 100 }));
  await ok(chef.db.rpc('save_expense', { p_club: club.id, p_id: spent, p_data: { amount_paise: 100, spent_on: '2026-12-01', description: 'Tape' } }));
  await ok(owner.db.rpc('decide_expense', { p_expense: spent, p_revision: 1, p_approve: true }));
  expense = spent;
  // A sponsor with everything
  const [company, deal, promise] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
  sponsorship = deal;
  const here = { club_id: club.id };
  await ok(owner.db.from('companies').insert({ ...here, id: company, name: 'Acme' }));
  await ok(owner.db.from('contacts').insert({ ...here, company_id: company, name: 'Priya' }));
  await ok(owner.db.from('touches').insert({ ...here, company_id: company, happened_on: '2026-12-01', body: 'Called' }));
  await ok(owner.db.from('sponsorships').insert({ ...here, id: deal, company_id: company, stage: 'pledged', pledged_paise: 5 }));
  await ok(owner.db.rpc('add_promise', { p_sponsorship: deal, p_id: promise, p_text: 'Logo', p_order: task.id }));
  const path = `${club.id}/${deal}/${crypto.randomUUID()}.pdf`;
  await owner.db.storage.from('sponsors').upload(path, new Blob(['%PDF'], { type: 'application/pdf' }));
  await ok(owner.db.from('sponsor_files').insert({ ...here, sponsorship_id: deal, path, name: 'Agreement' }));
  // The day itself
  const times = { starts_at: '2027-02-10T09:00:00Z', ends_at: '2027-02-10T10:00:00Z' };
  session = crypto.randomUUID();
  await ok(owner.db.from('sessions').insert({ ...here, ...times, id: session, project_id: event.id, title: 'Doors' }));
  await ok(owner.db.from('bookings').insert({ ...here, project_id: event.id, place: 'Hall' }));
  await ok(owner.db.from('loans').insert({ ...here, item: 'Projector', lender: 'Library', due_on: '2027-02-12' }));
  // Guests, written past the switch that keeps them off
  await ok(owner.db.from('guest_forms').insert({ ...here, project_id: event.id, capacity: 5, contact: 'x@example.test' }));
  await database.query(`with g as (insert into public.guests (club_id, project_id, number, name, email, state, token_hash, code_hash)
      values ($1, $2, 1, 'Asha', 'asha@example.test', 'going', sha256($3), sha256($4)) returning id),
    d as (insert into public.door_passes (club_id, project_id, label, token_hash, expires_at) values ($1, $2, 'Door', sha256($4), now() + interval '1 hour') returning id)
    insert into public.check_ins (club_id, guest_id, pass_id, request) select $1, g.id, d.id, gen_random_uuid() from g, d`,
    [club.id, event.id, Buffer.from(crypto.randomUUID()), Buffer.from(crypto.randomUUID())]);
  await database.query('insert into public.guest_counts (project_id, club_id, signed_up, came, cancelled) values ($1, $2, 1, 1, 0)', [event.id, club.id]);
  // Gives the owner a notice, so there is one to steal
  const { token } = await invite(owner, club.id, { p_needs_approval: true, p_max_uses: 2 });
  const hopeful = await person('Hana');
  await ok(hopeful.db.rpc('accept_invitation', { p_token: token, p_name: 'Hana' }));
  // A closed event, and somebody handing over
  const old = project('Old night');
  await ok(change(owner, club.id, [old]));
  recipe = (await ok(owner.db.rpc('close_event', { p_project: old.id, p_serves: 5, p_well: '', p_badly: '', p_next: '' }))) as string;
  const [lee, mia] = [await join('Lee', owner, club), await join('Mia', owner, club)];
  await ok(owner.db.from('project_leads').insert({ ...here, project_id: event.id, member_id: lee.member }));
  await ok(owner.db.rpc('start_handover', { p_club: club.id, p_from: lee.member, p_id: handover, p_note: 'x' }));
  await ok(owner.db.rpc('offer_key', { p_handover: handover, p_kind: 'event', p_project: event.id, p_to: mia.member }));
  offered = ((await ok(mia.db.rpc('get_handovers', { p_club: club.id }))) as { for_me: Array<{ id: string }> }).for_me[0].id;
  tables = (await database.query<{ relname: string }>(
    `select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'v', 'm', 'p')`,
  )).rows.map((row) => row.relname);
});
afterAll(() => database.end());

describe('every table', () => {
  it('has row level security on, in both schemas', async () => {
    const open = await database.query(
      `select relname from pg_class where relnamespace in ('public'::regnamespace, 'private'::regnamespace)
       and relkind in ('r', 'p') and not relrowsecurity`,
    );
    expect(open.rows).toEqual([]);
    expect(tables.length).toBeGreaterThanOrEqual(10);
  });

  it('shows an outsider nothing of this club, and its owner something', async () => {
    for (const table of tables) {
      const column = table === 'clubs' ? 'id' : 'club_id';
      const columns = table === 'invitations' ? 'id' : '*';
      if (CLOSED.includes(table)) {
        // Not even the owner reads these directly: only through functions that ask for the key
        expect((await database.query(`select 1 from public.${table} where club_id = $1`, [club.id])).rows.length, table).toBeGreaterThan(0);
        for (const who of [owner, outsider]) await refused(who.db.from(table).select('*'), '42501');
        continue;
      }
      const mine = await owner.db.from(table).select(columns).eq(column, club.id);
      expect(mine.error, table).toBeNull();
      expect(mine.data?.length, `${table} should hold something to steal`).toBeGreaterThan(0);
      const theirs = await outsider.db.from(table).select(columns).eq(column, club.id);
      expect(theirs.data, table).toEqual([]);
    }
  });

  it('is closed to visitors who are not signed in', async () => {
    for (const table of tables) {
      await refused(visitor().from(table).select('*').limit(1), '42501');
    }
  });

  it('refuses every write by an outsider', async () => {
    for (const table of tables) {
      const column = table === 'clubs' ? 'id' : 'club_id';
      const inserted = await outsider.db.from(table).insert({ [column]: club.id });
      expect(inserted.error, table).not.toBeNull();
      const removed = await outsider.db.from(table).delete().eq(column, club.id).select('club_id');
      expect(removed.data ?? [], table).toEqual([]);
    }
    for (const [table, set] of [
      ['orders', { title: 'Hacked' }], ['projects', { name: 'Hacked' }], ['members', { name: 'Hacked' }],
      ['templates', { name: 'Hacked' }],
    ] as const) {
      const { data } = await outsider.db.from(table).update(set).eq('club_id', club.id).select('id');
      expect(data ?? [], table).toEqual([]);
    }
  });
});

describe('every function', () => {
  it('refuses an outsider', async () => {
    const { db } = outsider;
    const { id: invitation } = await invite(owner, club.id);
    const kitchen = await look(owner, club.slug);
    await refused(db.rpc('get_kitchen', { p_slug: club.slug }), 'PT404');
    await refused(change(outsider, club.id, [order(event.id)]), 'PT404');
    await refused(db.rpc('create_invitation', { p_club: club.id }), 'PT403');
    await refused(db.rpc('revoke_invitation', { p_invitation: invitation }), 'PT404');
    await refused(db.rpc('decide_request', { p_member: kitchen.me.id, p_approve: false }), 'PT404');
    await refused(db.rpc('hand_over_club', { p_club: club.id, p_to: kitchen.me.id }), 'PT403');
    await refused(db.rpc('import_kitchen', { p_club: club.id, p_import: crypto.randomUUID(), p_data: {} }), 'PT403');
    const imports = (await ok(owner.db.from('imports').select('id').eq('club_id', club.id))) as Array<{ id: string }>;
    await refused(db.rpc('undo_import', { p_import: imports[0].id }), 'PT404');
    await ok(db.rpc('read_notices', { p_club: club.id, p_notices: kitchen.notices.map((notice) => notice.id) }));
    expect((await look(owner, club.slug)).notices).toHaveLength(kitchen.notices.length);
    const at = crypto.randomUUID();
    const [entry] = (await ok(owner.db.from('ledger_entries').select('id').eq('club_id', club.id))) as Array<{ id: string }>;
    const [line] = (await ok(owner.db.from('budget_lines').select('id').eq('club_id', club.id))) as Array<{ id: string }>;
    await refused(db.rpc('get_till', { p_club: club.id }), 'PT404');
    await refused(db.rpc('save_expense', { p_club: club.id, p_id: at, p_data: {} }), 'PT404');
    await refused(db.rpc('withdraw_expense', { p_expense: expense }), 'PT404');
    await refused(db.rpc('decide_expense', { p_expense: expense, p_revision: 2, p_approve: true }), 'PT404');
    await refused(db.rpc('record_repayment', { p_expense: expense, p_id: at, p_amount_paise: 1, p_on: '2026-12-01' }), 'PT404');
    await refused(db.rpc('record_income', { p_club: club.id, p_id: at, p_amount_paise: 1, p_on: '2026-12-01', p_text: 'x' }), 'PT404');
    await refused(db.rpc('reverse_entry', { p_entry: entry.id, p_id: at, p_reason: 'x' }), 'PT404');
    await refused(db.rpc('save_budget_line', { p_club: club.id, p_id: at, p_name: 'x', p_planned_paise: 1 }), 'PT404');
    await refused(db.rpc('remove_budget_line', { p_line: line.id }), 'PT404');
    await refused(db.rpc('set_own_approval', { p_club: club.id, p_on: true }), 'PT403');
    await refused(db.rpc('get_sponsors', { p_club: club.id }), 'PT404');
    await refused(db.rpc('open_pledges', { p_club: club.id }), 'PT403');
    await refused(db.rpc('add_promise', { p_sponsorship: sponsorship, p_id: at, p_text: 'x', p_order: task.id }), 'PT404');
    await refused(db.rpc('get_service', { p_club: club.id }), 'PT404');
    await refused(db.rpc('shift_sessions', { p_session: session, p_was: '2027-02-10T09:00:00Z', p_minutes: 5 }), 'PT404');
    await refused(db.rpc('get_sign_ups', { p_club: club.id }), 'PT404');
    await refused(db.rpc('get_guests', { p_project: event.id }), 'PT404');
    await refused(db.rpc('make_door_pass', { p_project: event.id, p_label: 'x', p_hours: 1 }), 'PT404');
    await refused(db.rpc('close_event', { p_project: event.id, p_serves: 1, p_well: '', p_badly: '', p_next: '' }), 'PT404');
    await refused(db.rpc('start_from_recipe', { p_recipe: recipe, p_id: at, p_name: 'x', p_start: '2028-01-01', p_parts: [] }), 'PT404');
    await refused(db.rpc('get_handovers', { p_club: club.id }), 'PT404');
    await refused(db.rpc('start_handover', { p_club: club.id, p_from: kitchen.me.id, p_id: at, p_note: '' }), 'PT404');
    await refused(db.rpc('offer_key', { p_handover: handover, p_kind: 'event', p_project: event.id, p_to: kitchen.me.id }), 'PT404');
    await refused(db.rpc('answer_key', { p_key: offered, p_accept: true }), 'PT404');
    await refused(db.rpc('finish_handover', { p_handover: handover }), 'PT404');
    await refused(db.rpc('cancel_handover', { p_handover: handover }), 'PT404');
    await refused(db.rpc('edit_handover_note', { p_handover: handover, p_was: 'x', p_note: 'y' }), 'PT404');
    await refused(db.rpc('join_requests', { p_club: club.id }), 'PT403');
    expect(JSON.stringify(await ok(db.rpc('my_clubs')))).not.toContain(club.id);
  });

  it('is closed to visitors, except what a link they hold is for', async () => {
    const callable = await database.query<{ name: string }>(
      `select proname as name from pg_proc where pronamespace = 'public'::regnamespace
       and has_function_privilege('anon', oid, 'execute') order by 1`,
    );
    expect(callable.rows.map((row) => row.name)).toEqual(['cancel_ticket', 'door_admit', 'door_find', 'door_look', 'door_scan', 'door_undo',
      'look_at_sign_up', 'my_ticket', 'peek_invitation', 'sign_up']);
  });

  it('pins its search path when it runs with raised rights', async () => {
    const loose = await database.query(
      `select proname from pg_proc where pronamespace in ('public'::regnamespace, 'private'::regnamespace)
       and prosecdef and not coalesce(array_to_string(proconfig, ',') like '%search_path=%', false)`,
    );
    expect(loose.rows).toEqual([]);
  });
});

it('a record cannot be tied to another club, even by an organiser of both', async () => {
  const second = await startClub(owner);
  await refused(change(owner, second.id, [order(event.id)]));
  const chef = (await look(owner, club.slug)).members[0].id;
  const other = project('Elsewhere');
  await ok(change(owner, second.id, [other]));
  await refused(change(owner, second.id, [order(other.id, { assignee_id: chef })]));
});

it('someone who leaves or is paused loses access at once, with the same sign-in', async () => {
  for (const status of ['suspended', 'left']) {
    const chef = await join('Farah', owner, club);
    expect((await look(chef, club.slug)).orders.length).toBeGreaterThan(0);
    await ok(owner.db.from('members').update({ status }).eq('id', chef.member).select('id'));
    await refused(chef.db.rpc('get_kitchen', { p_slug: club.slug }), 'PT404');
    expect(await ok(chef.db.from('orders').select('id'))).toEqual([]);
  }
});

it('people waiting for approval see nothing but their own request', async () => {
  const hopeful = await person('Pia');
  const { token } = await invite(owner, club.id, { p_max_uses: 5, p_needs_approval: true });
  await ok(hopeful.db.rpc('accept_invitation', { p_token: token, p_name: 'Pia' }));
  await refused(hopeful.db.rpc('get_kitchen', { p_slug: club.slug }), 'PT404');
  expect(await ok(hopeful.db.from('orders').select('id'))).toEqual([]);
  expect(await ok(hopeful.db.from('members').select('name'))).toEqual([{ name: 'Pia' }]);
});

it('money, sponsor and guest entries in the log need their key', async () => {
  const chef = await join('Kabir', owner, club);
  await database.query(
    `insert into public.activity (club_id, action, entity_type, entity_id, summary, visibility)
     select $1, 'test', 'workspace', 'x', 'Secret for ' || v, v from unnest(array['till', 'sponsors', 'guest_list', 'admins']) v`,
    [club.id],
  );
  const secrets = async () =>
    ((await ok(chef.db.from('activity').select('summary').like('summary', 'Secret%'))) as Array<{ summary: string }>)
      .map((row) => row.summary);
  expect(await secrets()).toEqual([]);
  await ok(owner.db.from('member_keys').insert({ club_id: club.id, member_id: chef.member, key: 'sponsors' }));
  expect(await secrets()).toEqual(['Secret for sponsors']);
});
