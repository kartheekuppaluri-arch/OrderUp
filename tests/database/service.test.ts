import { beforeEach, expect, it } from 'vitest';
import { person, type Person } from '../localSupabase';
import { change, join, look, ok, project, refused, startClub } from './club';

const id = () => crypto.randomUUID();
const at = (time: string, day = '2027-02-10') => `${day}T${time}:00+05:30`;
interface Session { id: string; title: string; starts_at: string; ends_at: string; revision: number }
interface Service { sessions: Session[]; bookings: Array<{ id: string; stage: string }>; loans: Array<{ id: string; returned: number }> }

let club: { id: string; slug: string };
let owner: Person;
let lead: Person & { member: string };
let maya: Person & { member: string };
let event: ReturnType<typeof project>;

beforeEach(async () => {
  owner = await person('Olivia');
  club = await startClub(owner);
  event = project();
  await ok(change(owner, club.id, [event]));
  [lead, maya] = [await join('Lee', owner, club), await join('Maya', owner, club)];
  await ok(owner.db.from('project_leads').insert({ club_id: club.id, project_id: event.id, member_id: lead.member }));
});

const service = (who: Person) => ok(who.db.rpc('get_service', { p_club: club.id })) as Promise<Service>;
const session = (title: string, from: string, to: string, more: object = {}) =>
  ({ id: id(), club_id: club.id, project_id: event.id, title, starts_at: from, ends_at: to, ...more });
const shift = (who: Person, one: { id: string; starts_at: string }, minutes: number) =>
  who.db.rpc('shift_sessions', { p_session: one.id, p_was: one.starts_at, p_minutes: minutes });
const starts = async () => Object.fromEntries((await service(owner)).sessions.map((one) => [one.title, new Date(one.starts_at).getTime()]));

it('everyone in the club sees the day, and only whoever runs the event writes it', async () => {
  const doors = session('Doors', at('09:00'), at('10:00'));
  await ok(lead.db.from('sessions').insert(doors).select());
  expect((await service(maya)).sessions.map((one) => one.title)).toEqual(['Doors']);
  await refused(maya.db.from('sessions').insert(session('Party', at('20:00'), at('22:00'))));
  expect(await ok(maya.db.from('sessions').update({ title: 'x' }).eq('id', doors.id).select('id'))).toEqual([]);
  await refused(shift(maya, doors, 10), 'PT403');
  await refused(maya.db.from('bookings').insert({ club_id: club.id, project_id: event.id, place: 'Hall' }));

  const stranger = await person('Sam');
  await refused(stranger.db.rpc('get_service', { p_club: club.id }), 'PT404');
  for (const table of ['sessions', 'bookings', 'loans']) expect(await ok(stranger.db.from(table).select('*'))).toEqual([]);
  await refused(shift(stranger, doors, 10), 'PT404');

  const other = project('Other night');
  await ok(change(owner, club.id, [other]));
  await refused(lead.db.from('sessions').insert({ ...session('Not mine', at('09:00'), at('10:00')), project_id: other.id }));
  await refused(lead.db.from('sessions').insert(session('Backwards', at('10:00'), at('09:00'))));
  await refused(lead.db.from('sessions').update({ project_id: other.id }).eq('id', doors.id));
});

it('running late moves the rest of that day once, however many people press', async () => {
  const [doors, talk, lunch, morning] = [session('Doors', at('09:00'), at('10:00')), session('Talk', at('10:00'), at('11:00')),
    session('Lunch', at('12:00'), at('13:00')), session('Day two', at('09:00', '2027-02-11'), at('10:00', '2027-02-11'))];
  await ok(lead.db.from('sessions').insert([doors, talk, lunch, morning]).select());
  const before = await starts();
  const tries = await Promise.all([shift(lead, talk, 15), shift(owner, talk, 15), shift(lead, talk, 15)]);
  expect(tries.filter((one) => one.error === null).map((one) => one.data)).toEqual([2]);
  expect(tries.filter((one) => one.error).map((one) => one.error!.code)).toEqual(['PT409', 'PT409']);
  const after = await starts();
  const late = Object.fromEntries(Object.keys(before).map((title) => [title, (after[title] - before[title]) / 60_000]));
  expect(late).toEqual({ Doors: 0, Talk: 15, Lunch: 15, 'Day two': 0 });
  const said = (await look(maya, club.slug)).activity.filter((one) => one.summary.includes('Talk'));
  expect(said.map((one) => one.summary)).toEqual(['Moved "Talk" and what follows by 15 minutes.', 'Added "Talk" in the run of show.']);
});

it('a place is booked only with times and with who said so', async () => {
  const hall = { id: id(), club_id: club.id, project_id: event.id, place: 'Main hall' };
  await ok(lead.db.from('bookings').insert(hall).select());
  const set = (more: object) => lead.db.from('bookings').update(more).eq('id', hall.id).select();
  await refused(set({ stage: 'confirmed' }));
  await refused(set({ stage: 'confirmed', starts_at: at('08:00'), ends_at: at('20:00') }));
  await refused(set({ starts_at: at('08:00') }));
  await ok(set({ stage: 'confirmed', starts_at: at('08:00'), ends_at: at('20:00'), proof: 'Email from the estate office' }));
  expect((await look(maya, club.slug)).activity[0].summary).toBe('Main hall is now booked.');
});

it('borrowed things: whoever fetched them looks after them, and something missing is explained', async () => {
  const loan = { id: id(), club_id: club.id, project_id: event.id, item: 'Extension boards', quantity: 4, lender: 'Physics lab', due_on: '2027-02-12', holder_id: maya.member };
  await refused(maya.db.from('loans').insert({ ...loan, holder_id: lead.member }));
  await ok(maya.db.from('loans').insert(loan).select());
  const nia = await join('Nia', owner, club);
  const set = (who: Person, more: object) => who.db.from('loans').update(more).eq('id', loan.id).select('id');
  expect(await ok(set(nia, { returned: 4 }))).toEqual([]);
  await refused(set(maya, { returned: 5 }));
  await refused(set(maya, { returned: 3, returned_on: '2027-02-12' }));
  await ok(set(maya, { returned: 3, returned_on: '2027-02-12', outcome: 'One burnt out, we owe them a new one' }));
  expect((await look(nia, club.slug)).activity[0].summary).toBe('Gave back 3 of 4 Extension boards to Physics lab.');
  // Handing it on to somebody else is fine, and the history says who had it
  expect(await ok(set(maya, { holder_id: nia.member }))).toHaveLength(1);
});
