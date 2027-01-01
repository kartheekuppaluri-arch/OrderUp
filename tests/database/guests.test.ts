import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import pg from 'pg';
import { localSupabase, person, visitor, type Person } from '../localSupabase';
import { change, join, look, ok, project, refused, startClub } from './club';

const database = new pg.Client({ connectionString: localSupabase().DB_URL });
const switchTo = (on: boolean) => database.query(`update private.switches set is_on = $1 where name = 'guests'`, [on]);
beforeAll(async () => {
  await database.connect();
  await switchTo(true);
});
afterAll(async () => {
  await switchTo(false);
  await database.end();
});

const id = () => crypto.randomUUID();
const secret = () => `${id()}${id()}`.replaceAll('-', '').slice(0, 48);
const web = visitor(); // nobody is signed in
interface Scan { result: string; name?: string; number?: number; check_in?: string; inside?: number }
interface Guests { guests: Array<{ id: string; number: number; name: string; email: string; state: string; in_at: string | null }>; cancelled: number; passes: Array<{ id: string; scans: number; ended: boolean }> }

let club: { id: string; slug: string };
let owner: Person;
let lead: Person & { member: string }; // runs the event, has no Guest list key
let gita: Person & { member: string }; // holds the Guest list key and runs nothing
let event: ReturnType<typeof project>;
let address: string;

async function form(set: object = {}, of = event) {
  await ok(lead.db.from('guest_forms').insert({ project_id: of.id, club_id: club.id, capacity: 50, contact: 'guests@example.test', is_open: true, ...set }).select('project_id'));
  return (await ok(lead.db.from('guest_forms').select('address').eq('project_id', of.id).single())).address as string;
}
beforeEach(async () => {
  owner = await person('Olivia');
  club = await startClub(owner);
  event = project();
  await ok(change(owner, club.id, [event]));
  [lead, gita] = [await join('Lee', owner, club), await join('Gita', owner, club)];
  await ok(owner.db.from('project_leads').insert({ club_id: club.id, project_id: event.id, member_id: lead.member }));
  await ok(owner.db.from('member_keys').insert({ club_id: club.id, member_id: gita.member, key: 'guest_list' }));
  address = await form();
});

const signUp = (name: string, more: object = {}) => {
  const token = secret();
  return { token, reply: web.rpc('sign_up', { p_address: address, p_name: name, p_email: `${id()}@example.test`, p_answers: {}, p_is_adult: true, p_token: token, ...more }) };
};
async function guest(name: string, more: object = {}) {
  const { token, reply } = signUp(name, more);
  const { state } = (await ok(reply)) as { state: string };
  const ticket = (await ok(web.rpc('my_ticket', { p_token: token }))) as { code: string | null; number: number; ahead: number | null };
  return { token, state, ...ticket };
}
const pass = async (who: Person = gita) => ((await ok(who.db.rpc('make_door_pass', { p_project: event.id, p_label: 'Main door', p_hours: 4 }))) as { id: string; token: string });
const scan = async (door: string, code: string | null, more: object = {}) => (await ok(web.rpc('door_scan', { p_pass: door, p_code: code, p_request: id(), ...more }))) as Scan;
const list = async (who: Person = gita) => (await ok(who.db.rpc('get_guests', { p_project: event.id }))) as Guests;

it('a hundred people try for the last ten places, and exactly ten get one', async () => {
  await ok(lead.db.from('guest_forms').update({ capacity: 10 }).eq('project_id', event.id).select());
  const states = await Promise.all(Array.from({ length: 100 }, async (_, n) => ((await ok(signUp(`Guest ${n}`).reply)) as { state: string }).state));
  expect(states.filter((state) => state === 'going')).toHaveLength(10);
  expect(states.filter((state) => state === 'waiting')).toHaveLength(90);
  const { guests } = await list();
  expect(new Set(guests.map((one) => one.number)).size).toBe(100);
  expect(guests.filter((one) => one.state === 'going').map((one) => one.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

it('without a waiting list the rest are told that it is full', async () => {
  await ok(lead.db.from('guest_forms').update({ capacity: 10, keeps_waiting_list: false }).eq('project_id', event.id).select());
  const replies = await Promise.all(Array.from({ length: 40 }, (_, n) => signUp(`Guest ${n}`).reply));
  expect(replies.filter((one) => one.error === null)).toHaveLength(10);
  expect(new Set(replies.filter((one) => one.error).map((one) => one.error!.message))).toEqual(new Set(['Every place is taken.']));
});

it('a ticket scanned on many phones at once lets one person in', async () => {
  const asha = await guest('Asha');
  const doors = await Promise.all([pass(), pass(), pass(), pass()]);
  const answers = await Promise.all([...doors, ...doors].map((door) => scan(door.token, asha.code)));
  expect(answers.filter((one) => one.result === 'in')).toHaveLength(1);
  expect(answers.filter((one) => one.result === 'already')).toHaveLength(7);
  expect((await list()).passes.reduce((sum, one) => sum + one.scans, 0)).toBe(1);

  // The answer got lost on the way: asking again is the same scan
  const ben = await guest('Ben');
  const request = id();
  const first = await scan(doors[0].token, ben.code, { p_request: request });
  expect(await scan(doors[0].token, ben.code, { p_request: request })).toMatchObject({ result: 'in', check_in: first.check_in, inside: 2 });
  // A wrong tap is taken back at the same door only
  await refused(web.rpc('door_undo', { p_pass: doors[1].token, p_check_in: first.check_in }));
  await ok(web.rpc('door_undo', { p_pass: doors[0].token, p_check_in: first.check_in }).then((reply) => ({ ...reply, data: true })));
  expect((await scan(doors[1].token, ben.code)).result).toBe('in');
});

it('the code says nothing about its guest, and cannot open their page or anything else', async () => {
  const asha = await guest('Asha Verma', { p_email: 'asha@example.test' });
  expect(asha.code).toMatch(/^[A-Za-z0-9_-]{24}$/);
  expect(asha.code).not.toBe(asha.token);
  expect(await ok(web.rpc('my_ticket', { p_token: asha.code }))).toEqual({ state: 'unknown' });
  await refused(web.rpc('cancel_ticket', { p_token: asha.code }), 'PT404');
  await refused(web.rpc('door_look', { p_pass: asha.code }), 'PT404');
  const door = await pass();
  for (const made of ['x', secret().slice(0, 24), asha.token]) expect(await scan(door.token, made)).toEqual({ result: 'unknown' });
  // Nothing that could be used as a ticket is stored
  const stored = JSON.stringify((await database.query('select * from public.guests where project_id = $1', [event.id])).rows.map((row) => ({ ...row, token_hash: '', code_hash: '' })));
  expect(stored).not.toContain(asha.token);
  expect(stored).not.toContain(asha.code);
  // A ticket for another event is only unknown
  const other = project('Other night');
  await ok(change(owner, club.id, [other]));
  await ok(owner.db.from('project_leads').insert({ club_id: club.id, project_id: other.id, member_id: lead.member }));
  await form({}, other);
  const elsewhere = (await ok(gita.db.rpc('make_door_pass', { p_project: other.id, p_label: 'x', p_hours: 1 }))) as { token: string };
  expect(await scan(elsewhere.token, asha.code)).toEqual({ result: 'unknown' });
});

it('a door pass shows names one at a time, ends when told, and opens nothing else', async () => {
  await guest('Asha Verma', { p_email: 'asha@example.test' });
  const door = await pass();
  const find = (text: string) => ok(web.rpc('door_find', { p_pass: door.token, p_text: text })) as Promise<Array<{ id: string; name: string }>>;
  expect(await find('as')).toEqual([]);
  expect(await find('%%%')).toEqual([]);
  const [asha] = await find('verm');
  expect(Object.keys(asha).sort()).toEqual(['id', 'inside', 'name', 'number']);
  expect((await ok(web.rpc('door_admit', { p_pass: door.token, p_guest: asha.id, p_request: id() }))) as Scan).toMatchObject({ result: 'in', name: 'Asha Verma' });
  const seen = JSON.stringify([await ok(web.rpc('door_look', { p_pass: door.token })), await find('verm'), await find('#1')]);
  expect(seen).not.toContain('@');
  await ok(gita.db.rpc('end_door_pass', { p_pass: door.id }).then((reply) => ({ ...reply, data: true })));
  await refused(web.rpc('door_find', { p_pass: door.token, p_text: 'verm' }), 'PT404');
  const short = await pass();
  await database.query(`update public.door_passes set expires_at = now() - interval '1 second' where id = $1`, [short.id]);
  await refused(web.rpc('door_look', { p_pass: short.token }), 'PT404');
});

it('guest details need the Guest list key, whatever the role', async () => {
  await guest('Asha Verma', { p_email: 'asha@example.test' });
  const stranger = await person('Sam');
  await refused(lead.db.rpc('get_guests', { p_project: event.id }), 'PT403');
  await refused(lead.db.rpc('make_door_pass', { p_project: event.id, p_label: 'x', p_hours: 1 }), 'PT403');
  await refused(stranger.db.rpc('get_guests', { p_project: event.id }), 'PT404');
  await refused(stranger.db.rpc('get_sign_ups', { p_club: club.id }), 'PT404');
  const [asha] = (await list()).guests;
  await refused(lead.db.rpc('remove_guest', { p_guest: asha.id }), 'PT403');
  for (const who of [lead.db, gita.db, owner.db, web]) {
    for (const table of ['guests', 'door_passes', 'check_ins']) await refused(who.from(table).select('*'));
  }
  const open = JSON.stringify([await look(lead, club.slug), await ok(lead.db.rpc('get_sign_ups', { p_club: club.id })), await ok(web.rpc('look_at_sign_up', { p_address: address }))]);
  expect(open).not.toMatch(/Asha|asha@/);
  await refused(gita.db.from('guest_forms').insert({ project_id: id(), club_id: club.id, capacity: 5, contact: 'x@y.z' }));
});

it('a place that comes free goes to whoever waits longest, and cancelling erases the details', async () => {
  await ok(lead.db.from('guest_forms').update({ capacity: 1 }).eq('project_id', event.id).select());
  const [asha, ben, chris] = [await guest('Asha', { p_email: 'asha@example.test' }), await guest('Ben'), await guest('Chris')];
  expect([asha.state, ben.state, chris.state, ben.ahead, chris.ahead, ben.code]).toEqual(['going', 'waiting', 'waiting', 0, 1, null]);
  expect((await scan((await pass()).token, asha.code)).result).toBe('in');
  await refused(web.rpc('cancel_ticket', { p_token: asha.token }), 'PT403');
  await database.query('delete from public.check_ins where club_id = $1', [club.id]);
  await ok(web.rpc('cancel_ticket', { p_token: asha.token }).then((reply) => ({ ...reply, data: true })));
  expect((await list()).guests.map((one) => [one.name, one.state])).toEqual([['Ben', 'going'], ['Chris', 'waiting']]);
  expect(JSON.stringify((await database.query('select * from public.guests where project_id = $1', [event.id])).rows)).not.toMatch(/Asha|asha@/);
  expect((await scan((await pass()).token, asha.code)).result).toBe('cancelled');
  await ok(lead.db.from('guest_forms').update({ capacity: 5 }).eq('project_id', event.id).select());
  expect((await list()).guests.every((one) => one.state === 'going')).toBe(true);
  expect((await guest('Asha', { p_email: 'asha@example.test' })).state).toBe('going');
});

it('the form holds people to what it asks, and the same person gets one place', async () => {
  const questions = [{ id: 'food', label: 'Food', kind: 'choice', options: ['Veg', 'Jain'], required: true }, { id: 'note', label: 'Note', kind: 'text' }];
  await ok(lead.db.from('guest_forms').update({ questions }).eq('project_id', event.id).select());
  const answers = { food: 'Veg', extra: 'ignored' };
  await refused(signUp('Asha', { p_answers: {} }).reply, 'PT403');
  await refused(signUp('Asha', { p_answers: { food: 'Steak' } }).reply, 'PT403');
  await refused(signUp('Asha', { p_answers: answers, p_is_adult: false }).reply, 'PT403');
  await refused(signUp('Asha', { p_answers: answers, p_email: 'nope' }).reply, 'PT403');
  const { token, reply } = signUp('Asha', { p_answers: answers, p_email: 'Asha@Example.test ' });
  await ok(reply);
  // Sent again after a lost answer
  await ok(signUp('Asha', { p_answers: answers, p_email: 'asha@example.test', p_token: token }).reply);
  await refused(signUp('Asha', { p_answers: answers, p_email: 'asha@example.test' }).reply, 'PT409');
  const { guests } = await list();
  expect(guests).toHaveLength(1);
  expect(guests[0]).toMatchObject({ email: 'asha@example.test', answers: { food: 'Veg' } });
  await refused(lead.db.from('guest_forms').update({ questions: [{ id: 'x', label: 'Only one', kind: 'choice', options: ['a'] }] }).eq('project_id', event.id));
});

it('details go by themselves after the event, and only numbers stay', async () => {
  const asha = await guest('Asha');
  await guest('Ben');
  await scan((await pass()).token, asha.code);
  const forget = () => database.query('select private.forget_guests()');
  await forget();
  expect((await list()).guests).toHaveLength(2);
  await database.query(`update public.projects set start_date = current_date - 41, deadline = current_date - 31 where id = $1`, [event.id]);
  await forget();
  await forget(); // running twice changes nothing
  expect(await list()).toMatchObject({ guests: [], cancelled: 0, passes: [] });
  const { past } = (await ok(lead.db.rpc('get_sign_ups', { p_club: club.id }))) as { past: object[] };
  expect(past).toMatchObject([{ signed_up: 2, came: 1, cancelled: 0 }]);
  expect(await ok(web.rpc('my_ticket', { p_token: asha.token }))).toEqual({ state: 'unknown' });
  const { rows } = await database.query(`select command, active from cron.job where jobname = 'forget-guests'`);
  expect(rows).toEqual([{ command: 'select private.forget_guests()', active: true }]);
});

it('deleting the event forgets its guests at once', async () => {
  await guest('Asha');
  await ok(change(owner, club.id, [{ entity: 'project', id: event.id, op: 'remove' }]));
  expect((await database.query('select 1 from public.guests where project_id = $1', [event.id])).rows).toEqual([]);
});

it('while the switch is off, nothing about guests works', async () => {
  const asha = await guest('Asha');
  const door = await pass();
  try {
    await switchTo(false);
    expect(await ok(web.rpc('look_at_sign_up', { p_address: address }))).toEqual({ state: 'closed' });
    await refused(signUp('Ben').reply, 'PT404');
    expect(await ok(web.rpc('my_ticket', { p_token: asha.token }))).toEqual({ state: 'unknown' });
    await refused(web.rpc('door_scan', { p_pass: door.token, p_code: asha.code, p_request: id() }), 'PT404');
    await refused(gita.db.rpc('make_door_pass', { p_project: event.id, p_label: 'x', p_hours: 1 }), 'PT403');
    await refused(lead.db.from('guest_forms').update({ is_open: true }).eq('project_id', event.id), 'PT403');
  } finally {
    await switchTo(true);
  }
});
