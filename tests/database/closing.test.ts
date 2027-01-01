import { beforeEach, expect, it } from 'vitest';
import { person, type Person } from '../localSupabase';
import { change, join, look, ok, project, refused, startClub } from './club';

const id = () => crypto.randomUUID();
type Crew = Person & { member: string };
interface Recipe { id: string; facts: { orders: Array<Record<string, unknown>>; sessions: Array<Record<string, unknown>>; scrapped: number; name: string }; serves: number; next_time: string; reopened_at: string | null; revision: number }

let club: { id: string; slug: string };
let owner: Person;
let lead: Crew;
let maya: Crew;
let event: ReturnType<typeof project>;

beforeEach(async () => {
  owner = await person('Olivia');
  club = await startClub(owner);
  event = project();
  await ok(change(owner, club.id, [event]));
  [lead, maya] = [await join('Lee', owner, club), await join('Maya', owner, club)];
  await ok(owner.db.from('project_leads').insert({ club_id: club.id, project_id: event.id, member_id: lead.member }));
});

const order = (title: string, more: object = {}, where = event.id) => ({ entity: 'order', id: id(), op: 'create', set: { title, project_id: where, ...more } });
const set = (who: Person, one: { id: string }, was: object, now: object, entity = 'order') => change(who, club.id, [{ entity, id: one.id, op: 'update', was, set: now } as never]);
const close = (who: Person, which = event.id) => who.db.rpc('close_event', { p_project: which, p_serves: 150, p_well: 'The talks', p_badly: 'The queue', p_next: 'Two doors' });
const recipe = async (who: Person = maya) => (await ok(who.db.from('recipes').select('*').eq('club_id', club.id)) as Recipe[])[0];
const again = (who: Person, from: string, as = id(), parts = ['orders', 'schedule', 'places', 'budget']) =>
  who.db.rpc('start_from_recipe', { p_recipe: from, p_id: as, p_name: 'HackNight 2028', p_start: '2028-02-01', p_parts: parts });

it('closes only when nothing is open, once, and stays closed until somebody opens it', async () => {
  const [one, two] = [order('Book the hall'), order('Posters')];
  await ok(change(owner, club.id, [one, two]));
  await refused(close(maya), 'PT403');
  await refused(close(lead), 'PT409');
  await ok(set(lead, one, { status: 'todo' }, { status: 'served' }));
  await ok(change(lead, club.id, [{ entity: 'order', id: two.id, op: 'remove' } as never]));
  const [a, b] = await Promise.all([close(lead), close(owner)]);
  expect([a.error, b.error]).toEqual([null, null]);
  expect(a.data).toBe(b.data);

  const made = await recipe();
  expect(made).toMatchObject({ serves: 150, next_time: 'Two doors', facts: { scrapped: 1 } });
  expect(made.facts.orders).toHaveLength(1);
  expect(made.facts.orders[0].served_in).toEqual(expect.any(Number));
  await refused(change(owner, club.id, [order('One more')]), 'PT403');
  await refused(set(lead, one, { status: 'served' }, { status: 'in-progress' }), 'PT403');
  const other = project('Another');
  const elsewhere = order('Elsewhere', {}, other.id);
  await ok(change(owner, club.id, [other, elsewhere]));
  await refused(set(owner, elsewhere, { project_id: other.id }, { project_id: event.id }), 'PT403');

  await ok(set(lead, event, { status: 'completed' }, { status: 'active' }, 'project'));
  expect((await recipe()).reopened_at).not.toBeNull();
  await ok(change(owner, club.id, [order('One more')]));
  await refused(close(lead), 'PT409');
});

it('an order added at the same moment is either in before the closing or refused', async () => {
  for (let round = 0; round < 8; round += 1) {
    const night = project(`Night ${round}`);
    await ok(change(owner, club.id, [night]));
    const [closed, added] = await Promise.all([close(owner, night.id), change(maya, club.id, [order('Late idea', {}, night.id)])]);
    expect([closed.error, added.error].filter((one) => one === null), `round ${round}`).toHaveLength(1);
  }
});

it('the record cannot be rewritten, and only whoever ran the event edits the review', async () => {
  await ok(close(lead));
  const made = await recipe();
  await refused(lead.db.from('recipes').update({ facts: {} }).eq('id', made.id), '42501');
  await refused(owner.db.from('recipes').delete().eq('id', made.id), '42501');
  expect(await ok(maya.db.from('recipes').update({ next_time: 'x' }).eq('id', made.id).select('id'))).toEqual([]);
  expect(await ok(lead.db.from('recipes').update({ next_time: 'Three doors' }).eq('id', made.id).eq('revision', made.revision).select('id'))).toHaveLength(1);
  const stranger = await person('Sam');
  expect(await ok(stranger.db.from('recipes').select('*'))).toEqual([]);
  await refused(again(stranger, made.id), 'PT404');
  await refused(close(stranger), 'PT404');
});

it('starts again with the same work on new dates, and the original stays as it was', async () => {
  const [hall, posters] = [order('Book the hall', { due_date: '2027-01-20', priority: 'high', assignee_id: maya.member }), order('Posters', { due_date: '2027-02-05', needs_check: true })];
  await ok(change(owner, club.id, [hall, posters,
    { entity: 'check', id: id(), op: 'create', set: { order_id: posters.id, text: 'Print' } },
    { entity: 'link', id: id(), op: 'create', set: { order_id: posters.id, waits_for: hall.id } }] as never));
  await ok(change(owner, club.id, [{ entity: 'check', id: id(), op: 'create', set: { order_id: posters.id, text: 'Hang' } }]));
  const first = (await look(owner, club.slug)).projects.find((one: { id: string }) => one.id === event.id)!;
  await ok(owner.db.from('sessions').insert({ club_id: club.id, project_id: event.id, title: 'Doors', starts_at: `${first.deadline}T18:30:00+05:30`, ends_at: `${first.deadline}T20:00:00+05:30`, place: 'Hall 2' }).select());
  await ok(owner.db.from('bookings').insert({ club_id: club.id, project_id: event.id, place: 'Hall 2', stage: 'confirmed', starts_at: '2027-02-10T10:00:00Z', ends_at: '2027-02-10T12:00:00Z', proof: 'Email', capacity: 200 }).select());
  await ok(owner.db.rpc('save_budget_line', { p_club: club.id, p_id: id(), p_name: 'Food', p_planned_paise: 500000, p_project: event.id, p_revision: null }));
  for (const one of [hall, posters]) await ok(set(owner, one, { status: 'todo' }, { status: 'served' }));
  await ok(close(owner));
  const before = await recipe();

  await refused(again(maya, before.id), 'PT403');
  const next = id();
  const tries = await Promise.all([again(owner, before.id, next), again(owner, before.id, next)]);
  expect(tries.map((one) => one.error)).toEqual([null, null]);
  const now = await look(owner, club.slug);
  expect(now.projects.find((one: { id: string }) => one.id === next)).toMatchObject({ name: 'HackNight 2028', start_date: '2028-02-01', status: 'planning', made_from: before.id });
  const copies = now.orders.filter((one: { project_id: string }) => one.project_id === next);
  const shift = (day: string) => new Date(Date.parse('2028-02-01') + Date.parse(day) - Date.parse(first.start_date)).toISOString().slice(0, 10);
  const [newHall, newPosters] = ['Book the hall', 'Posters'].map((title) => copies.find((one: { title: string }) => one.title === title)!);
  expect(copies).toHaveLength(2);
  expect(newHall).toMatchObject({ due_date: shift('2027-01-20'), priority: 'high', status: 'todo', assignee_id: null });
  expect(newPosters).toMatchObject({ due_date: shift('2027-02-05'), needs_check: true });
  expect(now.checks.filter((one: { order_id: string }) => one.order_id === newPosters.id).map((one: { text: string; done: boolean }) => [one.text, one.done])).toEqual([['Print', false], ['Hang', false]]);
  expect(now.links).toContainEqual(expect.objectContaining({ order_id: newPosters.id, waits_for: newHall.id }));
  const service = await ok(owner.db.rpc('get_service', { p_club: club.id })) as { sessions: Array<Record<string, string>>; bookings: Array<Record<string, string>> };
  const doors = service.sessions.find((one) => one.project_id === next)!;
  expect(Date.parse(doors.starts_at)).toBe(Date.parse(`${shift(first.deadline)}T18:30:00+05:30`));
  expect(service.bookings.find((one) => one.project_id === next)).toMatchObject({ place: 'Hall 2', stage: 'idea', proof: '', starts_at: null });
  expect(await ok(owner.db.from('budget_lines').select('name, planned_paise').eq('project_id', next))).toEqual([{ name: 'Food', planned_paise: 500000 }]);

  // Whatever happens to the copy, and even to the old event, the recipe is the same
  await ok(set(owner, newHall, { title: 'Book the hall' }, { title: 'Book the big hall' }));
  await ok(change(owner, club.id, [{ entity: 'project', id: next, op: 'remove' } as never]));
  await ok(change(owner, club.id, [{ entity: 'project', id: event.id, op: 'remove' } as never]));
  expect(await recipe()).toEqual(before);
});

it('an organiser without the Till key gets the event, and is not handed the budget', async () => {
  await ok(owner.db.rpc('save_budget_line', { p_club: club.id, p_id: id(), p_name: 'Food', p_planned_paise: 500000, p_project: event.id, p_revision: null }));
  await ok(close(owner));
  await ok(owner.db.from('members').update({ role: 'admin' }).eq('id', maya.member).select());
  const next = id();
  await ok(again(maya, (await recipe()).id, next));
  expect(await ok(owner.db.from('budget_lines').select('id').eq('project_id', next))).toEqual([]);
  expect(JSON.stringify(await recipe())).not.toContain('500000');
});

// ------------------------------------------------------------------------------------------ Handover

interface Ring { kind: string; project_id: string | null; how_many: number }
interface Desk {
  handovers: Array<{ id: string; ring: Ring[]; finished_at: string | null; missing: { orders: Array<{ title: string }>; debts: number; promises: number } | null; keys: Array<{ id: string; accepted_at: string | null; moved: number }> }>;
  for_me: Array<{ id: string; kind: string; how_many: number }>;
}
const desk = (who: Person) => ok(who.db.rpc('get_handovers', { p_club: club.id })) as Promise<Desk>;
const start = async (who: Person, from: string) => {
  const made = id();
  await ok(who.db.rpc('start_handover', { p_club: club.id, p_from: from, p_id: made, p_note: 'Ask the caretaker for the hall' }));
  return made;
};
const offer = (who: Person, handover: string, kind: string, to: string, where: string | null = null) =>
  who.db.rpc('offer_key', { p_handover: handover, p_kind: kind, p_project: where, p_to: to });
const take = async (who: Person, yes = true) => who.db.rpc('answer_key', { p_key: (await desk(who)).for_me[0].id, p_accept: yes });
const finish = (who: Person, handover: string) => who.db.rpc('finish_handover', { p_handover: handover });
const memberId = async (who: Person) => (await ok(who.db.rpc('my_clubs')), (await look(who, club.slug)).me.id as string);

it('passes each thing on by name, and finishes only when nothing is left without an owner', async () => {
  const mine = order('Chase the caterer', { assignee_id: lead.member });
  const nobodys = order('Return the keys');
  await ok(change(owner, club.id, [mine, nobodys]));
  await ok(change(lead, club.id, [{ entity: 'order', id: mine.id, op: 'update', was: { is_offered: true }, set: { is_offered: false } } as never]));
  await ok(owner.db.from('member_keys').insert({ club_id: club.id, member_id: lead.member, key: 'till' }));
  const handover = await start(owner, lead.member);
  await refused(maya.db.rpc('start_handover', { p_club: club.id, p_from: owner.id ?? lead.member, p_id: id(), p_note: '' }), 'PT403');
  expect((await desk(owner)).handovers[0].ring.map((one) => one.kind).sort()).toEqual(['event', 'orders', 'till']);
  expect((await desk(maya)).handovers).toEqual([]);

  await refused(finish(owner, handover), 'PT409');
  await refused(offer(maya, handover, 'event', maya.member, event.id), 'PT403');
  await ok(offer(owner, handover, 'event', maya.member, event.id));
  expect((await look(maya, club.slug)).me.leads).toEqual([]);
  await ok(take(maya, false));
  await ok(offer(owner, handover, 'event', maya.member, event.id));
  await ok(take(maya));
  expect((await look(maya, club.slug)).me.leads).toEqual([event.id]);
  expect((await look(lead, club.slug)).me.leads).toEqual([]);

  await ok(offer(owner, handover, 'orders', maya.member, event.id));
  await ok(take(maya));
  expect((await look(maya, club.slug)).orders.find((one: { id: string }) => one.id === mine.id)).toMatchObject({ assignee_id: maya.member, is_offered: false });

  // Everything Lee had is passed on, and still: one order in the club is nobody's
  await refused(finish(owner, handover), 'PT409');
  expect((await desk(owner)).handovers[0].missing!.orders.map((one) => one.title)).toEqual(['Return the keys']);
  await ok(change(maya, club.id, [{ entity: 'order', id: nobodys.id, op: 'update', was: { assignee_id: null }, set: { assignee_id: maya.member } } as never]));
  await ok(finish(owner, handover));
  expect((await look(lead, club.slug)).me.keys).toEqual([]);
  expect((await desk(owner)).handovers[0]).toMatchObject({ finished_at: expect.any(String), ring: [] });
  await refused(finish(owner, handover), 'PT409');
});

it('a sponsor promise and its sponsor need somebody, and only a key holder can take them', async () => {
  const [company, deal, promise, work] = [id(), id(), id(), id()];
  await ok(owner.db.from('member_keys').insert({ club_id: club.id, member_id: lead.member, key: 'sponsors' }));
  await ok(lead.db.from('companies').insert({ id: company, club_id: club.id, name: 'Acme' }).select());
  await ok(lead.db.from('sponsorships').insert({ id: deal, club_id: club.id, company_id: company, project_id: event.id, stage: 'pledged', pledged_paise: 100000, owner_id: lead.member }).select());
  await ok(lead.db.rpc('add_promise', { p_sponsorship: deal, p_id: promise, p_text: 'Logo on the poster', p_order: work, p_project: event.id }));
  await ok(change(maya, club.id, [{ entity: 'order', id: work, op: 'update', was: { assignee_id: null }, set: { assignee_id: maya.member } } as never]));
  const handover = await start(owner, lead.member);
  await ok(offer(owner, handover, 'event', maya.member, event.id));
  await ok(take(maya));
  await refused(offer(owner, handover, 'companies', maya.member), 'PT403');
  await refused(finish(owner, handover), 'PT409');
  await ok(offer(owner, handover, 'sponsors', maya.member));
  await ok(take(maya));
  await ok(offer(owner, handover, 'companies', maya.member));
  await ok(take(maya));
  expect(await ok(maya.db.from('sponsorships').select('owner_id').eq('id', deal))).toEqual([{ owner_id: maya.member }]);
  await ok(finish(owner, handover));
});

it('roles and keys pass only from the owner, and the owner can pass on the club itself', async () => {
  await ok(owner.db.from('members').update({ role: 'admin' }).eq('id', lead.member).select());
  const handover = await start(owner, lead.member);
  // An admin cannot give away what they could not give before, not even their own role
  await refused(offer(lead, handover, 'admin', maya.member), 'PT403');
  await ok(offer(owner, handover, 'admin', maya.member));
  const waiting = (await desk(maya)).for_me[0].id;
  await refused(lead.db.rpc('answer_key', { p_key: waiting, p_accept: true }), 'PT404');

  const me = await memberId(owner);
  const whole = await start(owner, me);
  await refused(offer(lead, whole, 'ownership', lead.member), 'PT403');
  await ok(offer(owner, whole, 'ownership', lead.member));
  const [a, b] = await Promise.all([take(lead), take(lead)]);
  expect([a.error, b.error].filter((one) => one === null).length).toBeGreaterThan(0);
  const members = (await look(lead, club.slug)).members as Array<{ id: string; role: string }>;
  expect(members.filter((one) => one.role === 'owner').map((one) => one.id)).toEqual([lead.member]);
  // The offer of the admin role came from somebody who is not the owner any more
  await refused(maya.db.rpc('answer_key', { p_key: waiting, p_accept: true }), 'PT403');
  await refused(finish(owner, whole), 'PT403');
  await ok(finish(lead, whole));
  expect((await look(owner, club.slug)).me.role).toBe('member');
});

it('shows a stranger and the wrong member nothing, and lets one handover run for each person', async () => {
  const handover = await start(owner, lead.member);
  await refused(owner.db.rpc('start_handover', { p_club: club.id, p_from: lead.member, p_id: id(), p_note: '' }), 'PT409');
  const stranger = await person('Sam');
  await refused(stranger.db.rpc('get_handovers', { p_club: club.id }), 'PT404');
  for (const name of ['finish_handover', 'cancel_handover']) await refused(stranger.db.rpc(name, { p_handover: handover }), 'PT404');
  await refused(offer(stranger, handover, 'event', maya.member, event.id), 'PT404');
  await refused(maya.db.rpc('cancel_handover', { p_handover: handover }), 'PT403');
  expect((await desk(lead)).handovers[0].missing).toBeNull();
  await ok(lead.db.rpc('edit_handover_note', { p_handover: handover, p_was: 'Ask the caretaker for the hall', p_note: 'Ask Ravi' }));
  await refused(owner.db.rpc('edit_handover_note', { p_handover: handover, p_was: 'Ask the caretaker for the hall', p_note: 'Mine' }), 'PT409');
  await ok(owner.db.rpc('cancel_handover', { p_handover: handover }));
  await start(owner, lead.member);
});
