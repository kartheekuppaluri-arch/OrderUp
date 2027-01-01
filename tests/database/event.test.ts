import { beforeEach, describe, expect, it } from 'vitest';
import pg from 'pg';
import { changesBetween, toSnapshot } from '@/data-layer/records';
import { createKitchenStore } from '@/store/useKitchenStore';
import { STORAGE_VERSION } from '@/utils/validation';
import { localSupabase, person, type Person } from '../localSupabase';
import { change, join, look, ok, order, project, refused, startClub, type Change } from './club';

let owner: Person;
let club: { id: string; slug: string };
let plan: Change;
beforeEach(async () => {
  owner = await person('Olivia');
  club = await startClub(owner);
  plan = project();
  await ok(change(owner, club.id, [plan]));
});
const make = (entity: string, set: Record<string, unknown>): Change => ({ entity, id: crypto.randomUUID(), op: 'create', set });
const set = (one: { id: string }, to: Record<string, unknown>, was: Record<string, unknown>, entity = 'order'): Change => ({
  entity, id: one.id, op: 'update', set: to, was,
});
const waits = (one: Change, other: Change) => make('link', { order_id: one.id, waits_for: other.id });
const find = async (one: { id: string }) => (await look(owner, club.slug)).orders.find((row) => row.id === one.id)!;
const notices = async (who: Person) => (await look(who, club.slug)).notices.map((notice) => notice.kind);
const day = (offset: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(Date.now() + offset * 86_400_000);

it('takes everything the app sends when it makes something', async () => {
  const before = toSnapshot((await look(owner, club.slug)) as never, 'all');
  const store = createKitchenStore({
    newId: () => crypto.randomUUID(),
    load: () => ({ data: { ...before, version: STORAGE_VERSION } as never, recovery: null }),
    catchUp: () => null, save: () => null, watch: () => {},
  });
  const { createOrder, updateOrder, createProject, createCrewMember, updateClub } = store.getState();
  updateClub({ stations: [{ id: crypto.randomUUID(), name: 'Stage' }] });
  const crew = createCrewMember({ name: 'Asha', role: 'Cook', specialty: '', skills: [], description: '' });
  const event = createProject({ name: 'Fest', description: 'x', category: 'Event', startDate: day(1), deadline: day(9), isOutdoorEvent: false });
  const first = createOrder({ title: 'A', description: '', projectId: event.id, assigneeId: crew.id, priority: 'low', dueDate: null, needsCheck: true });
  const second = createOrder({ title: 'B', description: '', projectId: event.id, assigneeId: null, priority: 'low', dueDate: day(2) });
  updateOrder(second.id, {
    stationId: store.getState().workspace.stations![0].id,
    checks: [{ id: crypto.randomUUID(), text: 'One', done: true }],
    waitsFor: [{ id: crypto.randomUUID(), orderId: first.id }],
  });
  await ok(change(owner, club.id, changesBetween(before, store.getState()) as Change[]));
  expect((await look(owner, club.slug)).links).toHaveLength(1);
});

describe('The Pass', () => {
  async function onTheLine() {
    const maya = await join('Maya', owner, club);
    const task = order(plan.id, { assignee_id: maya.member, needs_check: true });
    await ok(change(owner, club.id, [task]));
    await ok(change(maya, club.id, [set(task, { status: 'in-progress' }, { status: 'todo' })]));
    return { maya, task };
  }

  it('finished is not served: a chef hands it over, an organiser serves it', async () => {
    const { maya, task } = await onTheLine();
    await refused(change(maya, club.id, [set(task, { status: 'served' }, { status: 'in-progress' })]), 'PT403');
    await refused(change(maya, club.id, [set(task, { needs_check: false }, { needs_check: true })]), 'PT403');
    await ok(change(maya, club.id, [set(task, { at_pass: true }, { at_pass: false })]));
    expect(await notices(owner)).toEqual(['at_pass']);
    await ok(change(owner, club.id, [set(task, { status: 'served' }, { status: 'in-progress' })]));
    expect(await find(task)).toMatchObject({ status: 'served', at_pass: false });
    expect(await notices(owner)).toEqual([]);
  });

  it('can be sent back, and the chef is told', async () => {
    const { maya, task } = await onTheLine();
    await ok(change(maya, club.id, [set(task, { at_pass: true }, { at_pass: false })]));
    await ok(change(owner, club.id, [set(task, { at_pass: false }, { at_pass: true })]));
    expect(await find(task)).toMatchObject({ status: 'in-progress', at_pass: false });
    expect(await notices(maya)).toEqual(['sent_back']);
  });

  it("the event's lead looks first when there is one", async () => {
    const { maya, task } = await onTheLine();
    const lead = await join('Leela', owner, club);
    await ok(owner.db.from('project_leads').insert({ club_id: club.id, project_id: plan.id, member_id: lead.member }));
    await ok(change(maya, club.id, [set(task, { at_pass: true }, { at_pass: false })]));
    expect(await notices(lead)).toContain('at_pass');
    expect(await notices(owner)).toEqual([]);
    await ok(change(lead, club.id, [set(task, { status: 'served' }, { status: 'in-progress' })]));
  });

  it('is skipped by orders that do not ask for it', async () => {
    const task = order(plan.id);
    await ok(change(owner, club.id, [task, set(task, { at_pass: true }, { at_pass: false })]));
    expect((await find(task)).at_pass).toBe(false);
  });
});

describe('waiting on another order', () => {
  it('serving the last one it waits for tells its chef', async () => {
    const maya = await join('Maya', owner, club);
    const [hall, sound, posters] = [order(plan.id), order(plan.id), order(plan.id, { assignee_id: maya.member })];
    await ok(change(owner, club.id, [hall, sound, posters, waits(posters, hall), waits(posters, sound)]));
    await ok(change(maya, club.id, [set(posters, { is_offered: false }, { is_offered: true })]));
    await ok(change(owner, club.id, [set(hall, { status: 'served' }, { status: 'todo' })]));
    expect(await notices(maya)).toEqual([]);
    await ok(change(owner, club.id, [set(sound, { status: 'served' }, { status: 'todo' })]));
    expect(await notices(maya)).toEqual(['order_released']);
  });

  it('refuses a circle, however long, also when two people close it at the same moment', async () => {
    const [a, b, c] = [order(plan.id), order(plan.id), order(plan.id)];
    await ok(change(owner, club.id, [a, b, c, waits(a, b)]));
    await refused(change(owner, club.id, [waits(b, a)]), 'PT400');
    await refused(change(owner, club.id, [waits(a, a)]));
    const both = await Promise.all([change(owner, club.id, [waits(b, c)]), change(owner, club.id, [waits(c, a)])]);
    expect(both.filter((answer) => answer.error === null)).toHaveLength(1);
  });

  it('cannot reach into another club', async () => {
    const other = await person('Oscar');
    const theirs = await startClub(other);
    const [theirPlan, mine] = [project(), order(plan.id)];
    const their = order(theirPlan.id);
    await ok(change(other, theirs.id, [theirPlan, their]));
    await ok(change(owner, club.id, [mine]));
    await refused(change(owner, club.id, [waits(mine, their)]));
    await refused(change(other, theirs.id, [make('check', { order_id: mine.id, text: 'Hello' })]));
  });
});

describe('burnt orders', () => {
  it("one that was 86'd before its deadline is never burnt, until it gets a new deadline", async () => {
    const [early, late] = [order(plan.id, { due_date: day(0) }), order(plan.id, { due_date: day(-1) })];
    await ok(change(owner, club.id, [early, late]));
    const block = { is_blocked: true, blocked_reason: 'Other' };
    const free = { is_blocked: false, blocked_reason: null };
    await ok(change(owner, club.id, [set(early, block, free), set(late, block, free)]));
    expect((await find(early)).excused).toBe(true);
    expect((await find(late)).excused).toBe(false);
    await ok(change(owner, club.id, [set(early, free, block)]));
    expect((await find(early)).excused).toBe(true);
    await ok(change(owner, club.id, [set(early, { due_date: day(3) }, { due_date: day(0) })]));
    expect((await find(early)).excused).toBe(false);
  });

  it('works for a club whose timezone the database does not know', async () => {
    const db = new pg.Client({ connectionString: localSupabase().DB_URL });
    await db.connect();
    await db.query(`update public.clubs set timezone = 'Mars/Base' where id = $1`, [club.id]);
    await db.end();
    await ok(change(owner, club.id, [order(plan.id, { due_date: day(5), is_blocked: true, blocked_reason: 'Other' })]));
  });
});

describe('promises', () => {
  const promise = 'I stack the chairs next time';
  it('are off at first, then made only by whoever has the order, never about money, never logged', async () => {
    const [maya, chitra] = [await join('Maya', owner, club), await join('Chitra', owner, club)];
    const task = order(plan.id);
    await ok(change(owner, club.id, [task]));
    await ok(change(maya, club.id, [set(task, { assignee_id: maya.member }, { assignee_id: null })]));
    const says = (who: Person, text: string | null, was: string | null = null) =>
      change(who, club.id, [set(task, { promise: text }, { promise: was })]);
    await refused(says(maya, promise), 'PT403');
    const turn = (on: boolean) => change(owner, club.id, [{ entity: 'club', id: club.id, op: 'update', set: { promises_on: on }, was: { promises_on: !on } }]);
    await ok(turn(true));
    await refused(says(chitra, promise));
    await refused(says(owner, promise), 'PT403');
    for (const text of ['Pay ₹200', 'I treat everyone', 'Rs 50 each']) await refused(says(maya, text), 'PT403');
    const before = (await look(maya, club.slug)).activity.length;
    await ok(says(maya, promise));
    await ok(says(maya, null, promise));
    await ok(says(maya, promise));
    expect((await look(maya, club.slug)).activity).toHaveLength(before);
    expect((await find(task)).promise).toBe(promise);
    await ok(turn(false));
    expect((await find(task)).promise).toBeNull();
  });
});

describe('checklists, stations and comments', () => {
  it('follow the order: its chef may tick, another member may not', async () => {
    const [maya, chitra] = [await join('Maya', owner, club), await join('Chitra', owner, club)];
    const task = order(plan.id, { assignee_id: maya.member });
    const line = make('check', { order_id: task.id, text: 'Ask for the key' });
    await ok(change(owner, club.id, [task, line]));
    await refused(change(chitra, club.id, [set(line, { done: true }, { done: false }, 'check')]));
    await ok(change(maya, club.id, [set(line, { done: true }, { done: false }, 'check')]));
    await refused(change(chitra, club.id, [make('check', { order_id: task.id, text: 'Hm' })]));
    await refused(change(maya, club.id, [make('station', { name: 'Mine' })]));
    await ok(change(maya, club.id, [{ entity: 'check', id: line.id, op: 'remove' }]));
    expect((await look(maya, club.slug)).checks).toEqual([]);
  });

  it('a comment carries its real author, tells those involved once, and is gone when deleted', async () => {
    const maya = await join('Maya', owner, club);
    const task = order(plan.id);
    await ok(change(owner, club.id, [task]));
    const say = (who: Person, body: string, id = crypto.randomUUID()) =>
      who.db.from('comments').insert({ id, club_id: club.id, order_id: task.id, body });
    const id = crypto.randomUUID();
    await ok(say(maya, 'The hall is free on Friday', id));
    await ok(say(maya, 'And on Saturday'));
    await refused(maya.db.from('comments').insert({ club_id: club.id, order_id: task.id, body: 'x', author_id: owner.id }), '42501');
    expect(await notices(owner)).toEqual(['commented']);
    expect(await notices(maya)).toEqual([]);
    await ok(say(owner, 'Take Friday'));
    expect(await notices(maya)).toEqual(['commented']);
    await owner.db.from('comments').update({ deleted_at: new Date().toISOString() }).eq('id', id);
    const { data } = await maya.db.from('comments').select('body, author_id').eq('id', id).single();
    expect(data).toEqual({ body: '', author_id: maya.member });
  });
});
