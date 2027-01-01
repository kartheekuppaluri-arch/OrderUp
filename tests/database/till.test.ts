import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import pg from 'pg';
import { localSupabase, operator, person, visitor, type Person } from '../localSupabase';
import { change, join, look, ok, project, refused, startClub } from './club';

const DAY = '2026-12-01';
const id = () => crypto.randomUUID();
const database = new pg.Client({ connectionString: localSupabase().DB_URL });
type Member = Person & { member: string };
type Row = Record<string, unknown> & { id: string };
interface Till {
  holder: boolean;
  expenses: Row[];
  entries: Array<Row & { kind: string; amount_paise: number; from_club: boolean }>;
  lines: Row[];
  history: Array<{ text: string }>;
}

let club: { id: string; slug: string };
let owner: Member;
let tara: Member; // also holds the Till key
let maya: Member;
let event: ReturnType<typeof project>;

beforeAll(() => database.connect());
afterAll(() => database.end());
beforeEach(async () => {
  const who = await person('Olivia');
  club = await startClub(who);
  owner = { ...who, member: (await look(who, club.slug)).me.id };
  event = project();
  await ok(change(owner, club.id, [event]));
  [tara, maya] = [await join('Tara', owner, club), await join('Maya', owner, club)];
  await ok(owner.db.from('member_keys').insert({ club_id: club.id, member_id: tara.member, key: 'till' }));
});

const till = (who: Person) => ok(who.db.rpc('get_till', { p_club: club.id })) as Promise<Till>;
const send = (who: Person, data: object = {}, expense = id(), revision?: number) =>
  who.db.rpc('save_expense', { p_club: club.id, p_id: expense, p_revision: revision ?? null,
    p_data: { amount_paise: 45050, spent_on: DAY, description: 'Samosas', project_id: event.id, ...data } });
async function sent(who: Person, data: object = {}) {
  const expense = id();
  await ok(send(who, data, expense));
  return expense;
}
const decide = (who: Person, expense: string, more: object = {}) =>
  who.db.rpc('decide_expense', { p_expense: expense, p_revision: 1, p_approve: true, p_entry: id(), ...more });
const repay = (who: Person, expense: string, amount: number, entry = id()) =>
  who.db.rpc('record_repayment', { p_expense: expense, p_id: entry, p_amount_paise: amount, p_on: DAY });
const reverse = (who: Person, entry: string, key = id()) =>
  who.db.rpc('reverse_entry', { p_entry: entry, p_id: key, p_reason: 'Wrong amount' });
const entryOf = async (expense: string, kind: string) =>
  (await till(tara)).entries.find((entry) => entry.expense_id === expense && entry.kind === kind && entry.amount_paise > 0)!;

describe('nobody settles their own expense', () => {
  it('not as the owner, not with the key, not for someone else who then pays them', async () => {
    for (const who of [owner, tara]) {
      const own = await sent(who);
      await refused(decide(who, own), 'PT403');
      await refused(decide(who, own, { p_approve: false, p_note: 'x' }), 'PT403');
    }
    const onBehalf = await sent(tara, { member_id: maya.member });
    await refused(decide(tara, onBehalf), 'PT403');
    await ok(decide(owner, onBehalf));
    await refused(repay(tara, onBehalf, 1), 'PT403');
    await refused(reverse(tara, (await entryOf(onBehalf, 'expense')).id), 'PT403');
  });

  it('not by writing to the tables', async () => {
    const own = await sent(tara);
    const { db } = tara;
    await refused(db.from('expenses').update({ status: 'approved' }).eq('id', own), '42501');
    await refused(db.from('expenses').insert({ id: id(), club_id: club.id, number: 99, status: 'approved' }), '42501');
    await refused(db.from('ledger_entries').insert({ id: id(), club_id: club.id }), '42501');
    await refused(db.from('budget_lines').insert({ club_id: club.id, name: 'x', planned_paise: 1 }), '42501');
    await refused(owner.db.from('clubs').update({ own_approval: true }).eq('id', club.id), '42501');
    await refused(change(owner, club.id, [{ entity: 'club', id: club.id, op: 'update', set: { own_approval: true }, was: { own_approval: false } }]));
    await refused(db.schema('private' as 'public').rpc('add_entry', {}));
  });

  it('not by changing who paid, or the amount, after someone said yes', async () => {
    const expense = await sent(maya);
    await ok(decide(owner, expense));
    await refused(send(maya, { amount_paise: 999999 }, expense, 2), 'PT403');
    // Nor while it is being looked at: the yes was for what it said before
    const other = await sent(maya);
    await ok(send(maya, { amount_paise: 999999 }, other, 1));
    await refused(decide(owner, other), 'PT403');
    await ok(decide(owner, other, { p_revision: 2 }));
  });

  it('except a single keyholder whom the owner allowed it, and then it is marked', async () => {
    await refused(tara.db.rpc('set_own_approval', { p_club: club.id, p_on: true }), 'PT403');
    await refused(owner.db.rpc('set_own_approval', { p_club: club.id, p_on: true }), 'PT403'); // Tara could do it
    await ok(owner.db.from('member_keys').delete().eq('member_id', tara.member).select());
    const own = await sent(owner);
    await refused(decide(owner, own), 'PT403');
    await ok(owner.db.rpc('set_own_approval', { p_club: club.id, p_on: true }));
    await ok(decide(owner, own));
    const now = await till(owner);
    expect(now.expenses[0]).toMatchObject({ status: 'approved', own_approval: true });
    expect(now.history[0].text).toBe('Approved expense 1, their own, as the only keyholder.');
    // As soon as there is someone to ask, the exception is over
    await ok(owner.db.from('member_keys').insert({ club_id: club.id, member_id: tara.member, key: 'till' }));
    await refused(decide(owner, await sent(owner)), 'PT403');
  });
});

describe('without the Till key', () => {
  it('people see their own expenses, and no other amount anywhere', async () => {
    const SECRET = 73951;
    await ok(tara.db.rpc('save_budget_line', { p_club: club.id, p_id: id(), p_name: 'Sound', p_planned_paise: SECRET }));
    await ok(tara.db.rpc('record_income', { p_club: club.id, p_id: id(), p_amount_paise: SECRET, p_on: DAY, p_text: 'College grant' }));
    const secret = await sent(tara, { amount_paise: SECRET });
    await ok(decide(owner, secret));
    await ok(repay(owner, secret, SECRET));
    const mine = await sent(maya);
    await ok(decide(owner, mine));
    await ok(repay(owner, mine, 50));

    const seen = await till(maya);
    expect(seen.holder).toBe(false);
    expect(seen.expenses.map((one) => one.id)).toEqual([mine]);
    expect(seen.entries.map((one) => one.amount_paise).sort()).toEqual([45050, 50]);
    const everything = JSON.stringify([seen, await look(maya, club.slug),
      await ok(maya.db.from('activity').select('*')), await ok(maya.db.from('notices').select('*')),
      await ok(maya.db.from('budget_lines').select('*')), await ok(maya.db.from('ledger_entries').select('*')),
      await ok(maya.db.from('expenses').select('*'))]);
    expect(everything).not.toContain(String(SECRET));
    expect(everything).not.toContain('College grant');
    // An organiser is no keyholder either
    await ok(owner.db.from('members').update({ role: 'admin' }).eq('id', maya.member).select());
    expect(JSON.stringify([await till(maya), await look(maya, club.slug)])).not.toContain(String(SECRET));
    await refused(decide(maya, await sent(tara)), 'PT403');
    await refused(maya.db.rpc('record_income', { p_club: club.id, p_id: id(), p_amount_paise: 1, p_on: DAY, p_text: 'x' }), 'PT403');
    await refused(send(maya, { from_club: true }), 'PT403');
    await refused(send(maya, { member_id: tara.member }), 'PT403');
  });

  it('not even keyholders get an amount in a notice or a log sentence', async () => {
    const expense = await sent(maya, { amount_paise: 73951 });
    await ok(decide(owner, expense));
    await ok(repay(owner, expense, 73951));
    for (const who of [owner, tara, maya]) {
      expect(JSON.stringify((await look(who, club.slug)).notices)).not.toContain('73951');
    }
    expect((await till(owner)).history.map((one) => one.text).join()).not.toMatch(/739/);
  });

  it('losing the key closes the Till at once', async () => {
    const expense = await sent(maya);
    await ok(owner.db.from('member_keys').delete().eq('member_id', tara.member).select());
    expect((await till(tara)).expenses).toEqual([]);
    await refused(decide(tara, expense), 'PT403');
  });
});

describe('the ledger', () => {
  it('is never changed or emptied, not even by the database owner', async () => {
    await ok(decide(owner, await sent(maya)));
    for (const sql of ['update public.ledger_entries set amount_paise = 1', 'delete from public.ledger_entries', 'truncate public.ledger_entries']) {
      await expect(database.query(sql)).rejects.toThrow('The ledger cannot be changed');
    }
  });

  it('takes a mistake back with an opposite entry, in the right order, once', async () => {
    const expense = await sent(maya);
    await ok(decide(owner, expense));
    await ok(repay(owner, expense, 45050));
    const cost = await entryOf(expense, 'expense');
    const payment = await entryOf(expense, 'repayment');
    await refused(reverse(owner, cost.id), 'PT403');
    await ok(reverse(owner, payment.id));
    await refused(reverse(owner, payment.id), 'PT403');
    await ok(reverse(owner, cost.id));
    const now = await till(owner);
    expect(now.entries.reduce((sum, entry) => sum + entry.amount_paise, 0)).toBe(0);
    expect(now.entries.map((entry) => entry.number)).toEqual([4, 3, 2, 1]);
    await refused(reverse(owner, now.entries[0].id), 'PT403');
    // It can be put right and sent in again
    expect(now.expenses[0]).toMatchObject({ status: 'rejected', decision_note: 'Wrong amount' });
    await ok(send(maya, { amount_paise: 40000 }, expense, now.expenses[0].revision as number));
  });

  it('pays a debt once, however many people press the button, and never more than is owed', async () => {
    const expense = await sent(maya, { amount_paise: 10000 });
    await ok(decide(owner, expense));
    await refused(repay(owner, expense, 10001), 'PT403');
    await refused(repay(owner, expense, 0), 'PT403');
    const tries = await Promise.all([owner, tara, owner, tara, owner].map((who) => repay(who, expense, 6000)));
    expect(tries.filter((one) => !one.error)).toHaveLength(1);
    await ok(repay(tara, expense, 4000));
    await refused(repay(tara, expense, 1), 'PT403');
  });

  it('does the same request once when it arrives twice', async () => {
    const [expense, entry, payment, income, line] = [id(), id(), id(), id(), id()];
    for (let i = 0; i < 2; i++) {
      await ok(send(maya, {}, expense));
      await ok(decide(owner, expense, { p_entry: entry }));
      await ok(repay(owner, expense, 50, payment));
      await ok(owner.db.rpc('record_income', { p_club: club.id, p_id: income, p_amount_paise: 5, p_on: DAY, p_text: 'Stall' }));
      await ok(owner.db.rpc('save_budget_line', { p_club: club.id, p_id: line, p_name: 'Food', p_planned_paise: 5 }));
    }
    const now = await till(owner);
    expect([now.expenses.length, now.entries.length, now.lines.length]).toEqual([1, 3, 1]);
  });

  it('two approvals at once make one entry', async () => {
    const expense = await sent(maya);
    const both = await Promise.all([decide(owner, expense), decide(tara, expense)]);
    expect(both.filter((one) => !one.error)).toHaveLength(1);
    expect((await till(owner)).entries).toHaveLength(1);
  });
});

it('refuses amounts and days that make no sense', async () => {
  for (const data of [{ amount_paise: 0 }, { amount_paise: -5 }, { amount_paise: 10.5 }, { amount_paise: 1e15 },
    { spent_on: '2099-01-01' }, { spent_on: null }, { description: ' ' }, { project_id: id() }]) {
    await refused(send(maya, data));
  }
});

it('a budget line in use stays, and belongs to its own event', async () => {
  const [line, other] = [id(), id()];
  const second = project('Elsewhere');
  await ok(change(owner, club.id, [second]));
  await ok(tara.db.rpc('save_budget_line', { p_club: club.id, p_id: line, p_name: 'Food', p_planned_paise: 100000, p_project: event.id }));
  await ok(tara.db.rpc('save_budget_line', { p_club: club.id, p_id: other, p_name: 'Food', p_planned_paise: 1, p_project: second.id }));
  const expense = await sent(maya);
  await refused(decide(owner, expense, { p_line: other }), 'PT403');
  await ok(decide(owner, expense, { p_line: line }));
  await refused(tara.db.rpc('remove_budget_line', { p_line: line }), 'PT403');
  await ok(tara.db.rpc('remove_budget_line', { p_line: other }));
  await refused(tara.db.rpc('save_budget_line', { p_club: club.id, p_id: line, p_name: 'x', p_planned_paise: 1, p_revision: 9 }), 'PT403');
  // Deleting the event leaves the money and its name
  await ok(change(owner, club.id, [{ entity: 'project', id: event.id, op: 'remove' }]));
  expect((await till(owner)) as unknown as { events: unknown[] }).toMatchObject({
    entries: [{ project_id: event.id }],
    events: expect.arrayContaining([{ id: event.id, name: 'HackNight', deleted: true }]),
  });
});

it('tells the people concerned, and stops telling once it is dealt with', async () => {
  const kinds = async (who: Person) => (await look(who, club.slug)).notices.map((one) => one.kind).filter((kind) => kind.startsWith('expense'));
  const expense = await sent(maya);
  expect([await kinds(owner), await kinds(tara), await kinds(maya)]).toEqual([['expense_submitted'], ['expense_submitted'], []]);
  await refused(decide(owner, expense, { p_approve: false, p_note: ' ' }), 'PT403');
  await ok(decide(owner, expense, { p_approve: false, p_note: 'The receipt is unreadable' }));
  expect([await kinds(tara), await kinds(maya)]).toEqual([[], ['expense_rejected']]);
  await ok(send(maya, {}, expense, 2));
  await ok(maya.db.rpc('withdraw_expense', { p_expense: expense }));
  expect(await kinds(owner)).toEqual([]);
  await refused(decide(owner, expense, { p_revision: 4 }), 'PT403');
});

describe('receipts', () => {
  const PHOTO = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])], { type: 'image/jpeg' });
  const files = (who: Person) => who.db.storage.from('receipts');
  const path = (who: Member, expense: string, end = 'jpg') => `${club.id}/${who.member}/${expense}/${id()}.${end}`;

  it('open for keyholders and for whose they are, and for nobody else', async () => {
    const expense = id();
    const at = path(maya, expense);
    expect((await files(maya).upload(at, PHOTO)).error).toBeNull();
    await ok(send(maya, { receipts: [at] }, expense));
    const zoe = await join('Zoe', owner, club);
    const outsider = await person('Oscar');
    await startClub(outsider);
    for (const who of [maya, owner, tara]) expect((await files(who).download(at)).error).toBeNull();
    for (const who of [zoe, outsider, { db: visitor() } as Person]) {
      expect((await files(who).download(at)).error).not.toBeNull();
      expect((await files(who).createSignedUrl(at, 60)).error).not.toBeNull();
      expect((await files(who).list(`${club.id}/${maya.member}/${expense}`)).data ?? []).toEqual([]);
    }
    const open = await fetch(`${localSupabase().API_URL}/storage/v1/object/public/receipts/${at}`);
    expect(open.ok).toBe(false);
    // Leaving the club closes them too
    await ok(owner.db.from('members').update({ status: 'left' }).eq('id', maya.member).select());
    expect((await files(maya).download(at)).error).not.toBeNull();
  });

  it('a link made for one stops working', async () => {
    const at = path(maya, id());
    await files(maya).upload(at, PHOTO);
    const { data } = await files(maya).createSignedUrl(at, 1);
    expect((await fetch(data!.signedUrl)).ok).toBe(true);
    await new Promise((done) => setTimeout(done, 2200));
    expect((await fetch(data!.signedUrl)).ok).toBe(false);
  });

  it('cannot be swapped, added or removed once the expense is settled', async () => {
    const expense = id();
    const at = path(maya, expense);
    await files(maya).upload(at, PHOTO);
    await ok(send(maya, { receipts: [at] }, expense));
    await files(maya).remove([at]);
    expect((await files(maya).download(at)).error).toBeNull(); // in use, so it stayed
    expect((await files(maya).upload(at, PHOTO, { upsert: true })).error).not.toBeNull();
    await ok(decide(owner, expense));
    expect((await files(maya).upload(path(maya, expense), PHOTO)).error).not.toBeNull();
  });

  it('only real files of this expense can be attached, and only pictures and PDFs', async () => {
    const [expense, other] = [id(), id()];
    const elsewhere = path(maya, other);
    await files(maya).upload(elsewhere, PHOTO);
    await refused(send(maya, { receipts: [elsewhere] }, expense), 'PT403');
    await refused(send(maya, { receipts: [path(maya, expense)] }, expense), 'PT403');
    expect((await files(maya).upload(path(tara, expense), PHOTO)).error).not.toBeNull();
    expect((await files(maya).upload(`${club.id}/x.jpg`, PHOTO)).error).not.toBeNull();
    const page = new Blob(['<script>'], { type: 'text/html' });
    expect((await files(maya).upload(path(maya, expense), page)).error).not.toBeNull();
    const huge = new Blob([new Uint8Array(5_300_000)], { type: 'image/jpeg' });
    expect((await files(maya).upload(path(maya, expense), huge)).error).not.toBeNull();
    // Not in use: the person who added it may take it away
    await files(maya).remove([elsewhere]);
    expect((await operator().storage.from('receipts').download(elsewhere)).error).not.toBeNull();
  });
});
