import { beforeEach, expect, it } from 'vitest';
import { person, type Person } from '../localSupabase';
import { change, join, look, ok, order, project, refused, startClub } from './club';

const DAY = '2026-12-01';
const SECRET = 73951;
const id = () => crypto.randomUUID();
type Member = Person & { member: string };
interface Sponsors {
  companies: Array<{ id: string; revision: number }>;
  promises: Array<{ id: string; order_id: string }>;
  received: Array<{ sponsorship_id: string; amount_paise: number }>;
  history: Array<{ text: string }>;
}

let club: { id: string; slug: string };
let owner: Person;
let sana: Member; // holds the Sponsors key
let maya: Member;
let event: ReturnType<typeof project>;
let company: string;
let deal: string;

beforeEach(async () => {
  owner = await person('Olivia');
  club = await startClub(owner);
  event = project();
  await ok(change(owner, club.id, [event]));
  [sana, maya] = [await join('Sana', owner, club), await join('Maya', owner, club)];
  await ok(owner.db.from('member_keys').insert({ club_id: club.id, member_id: sana.member, key: 'sponsors' }));
  [company, deal] = [id(), id()];
  await ok(sana.db.from('companies').insert({ id: company, club_id: club.id, name: 'Zephyr Cola', notes: 'Likes cricket' }));
  await ok(sana.db.from('contacts').insert({ club_id: club.id, company_id: company, name: 'Priya Nair', phone: '98765' }));
  await ok(sana.db.from('sponsorships').insert({ id: deal, club_id: club.id, company_id: company, project_id: event.id, stage: 'pledged', pledged_paise: SECRET, estimated_paise: SECRET + 1 }));
});

const sponsors = (who: Person) => ok(who.db.rpc('get_sponsors', { p_club: club.id })) as Promise<Sponsors>;
const promise = (who: Person, text = 'Logo on the banner', key = id(), to = id()) =>
  who.db.rpc('add_promise', { p_sponsorship: deal, p_id: key, p_text: text, p_order: to, p_project: event.id, p_due: '2027-02-05' });
const receive = (who: Person, amount: number, more: object = {}) =>
  who.db.rpc('record_income', { p_club: club.id, p_id: id(), p_amount_paise: amount, p_on: DAY, p_text: 'From a sponsor', p_sponsorship: deal, ...more });

it('needs the Sponsors key, whatever the role', async () => {
  await ok(receive(owner, SECRET));
  await ok(promise(sana));
  await ok(owner.db.from('members').update({ role: 'admin' }).eq('id', maya.member).select());
  await refused(maya.db.rpc('get_sponsors', { p_club: club.id }), 'PT403');
  const tables = ['companies', 'contacts', 'sponsorships', 'promises', 'touches', 'sponsor_files', 'ledger_entries', 'activity'];
  const everything = JSON.stringify([await look(maya, club.slug), await ok(maya.db.rpc('get_till', { p_club: club.id })),
    ...(await Promise.all(tables.map((table) => ok(maya.db.from(table).select('*')))))]);
  for (const secret of ['Zephyr', 'Priya', '98765', String(SECRET)]) expect(everything).not.toContain(secret);
  // The work itself is an ordinary order that everyone can see
  expect(everything).toContain('Logo on the banner');
  await refused(maya.db.from('companies').insert({ club_id: club.id, name: 'x' }));
  await refused(promise(maya), 'PT404');
  expect(await ok(maya.db.from('sponsorships').update({ stage: 'declined' }).eq('id', deal).select('id'))).toEqual([]);
});

it('the two keys stay apart: one sees sponsor money, the other only names', async () => {
  await ok(owner.db.from('member_keys').insert({ club_id: club.id, member_id: maya.member, key: 'till' }));
  await ok(receive(maya, 500));
  await ok(receive(maya, 900, { p_sponsorship: null, p_text: 'Ticket money' }));
  expect((await sponsors(sana)).received).toMatchObject([{ sponsorship_id: deal, amount_paise: 500 }]);
  expect(await ok(sana.db.from('ledger_entries').select('amount_paise'))).toEqual([{ amount_paise: 500 }]);
  await refused(receive(sana, 1), 'PT403');
  await refused(sana.db.rpc('open_pledges', { p_club: club.id }), 'PT403');
  expect(await ok(maya.db.rpc('open_pledges', { p_club: club.id }))).toEqual([{ id: deal, name: 'Zephyr Cola', project_id: event.id }]);
  expect(await ok(maya.db.from('contacts').select('*'))).toEqual([]);
});

it('money can only be received for a pledge, and then the pledge stays', async () => {
  const idea = id();
  await ok(sana.db.from('sponsorships').insert({ id: idea, club_id: club.id, company_id: company, estimated_paise: 10 }));
  await refused(receive(owner, 5, { p_sponsorship: idea }), 'PT403');
  await refused(sana.db.from('sponsorships').update({ stage: 'pledged' }).eq('id', idea).select()); // pledged what?
  await ok(receive(owner, 5));
  await refused(sana.db.from('sponsorships').update({ stage: 'declined' }).eq('id', deal).select(), 'PT403');
  const [entry] = (await ok(owner.db.from('ledger_entries').select('id'))) as Array<{ id: string }>;
  await ok(owner.db.rpc('reverse_entry', { p_entry: entry.id, p_id: id(), p_reason: 'The transfer bounced' }));
  expect((await sponsors(sana)).received.reduce((sum, one) => sum + one.amount_paise, 0)).toBe(0);
  await ok(sana.db.from('sponsorships').update({ stage: 'declined' }).eq('id', deal).select());
});

it('every promise has a real order, made together or not at all', async () => {
  const [key, work] = [id(), id()];
  for (let i = 0; i < 2; i++) await ok(promise(sana, 'Stall by the gate', key, work));
  const now = await look(maya, club.slug);
  expect(now.orders).toMatchObject([{ id: work, title: 'Stall by the gate', due_date: '2027-02-05' }]);
  expect((await sponsors(sana)).promises).toMatchObject([{ id: key, order_id: work }]);
  await refused(sana.db.from('promises').insert({ club_id: club.id, sponsorship_id: deal, text: 'No order' }));
  await refused(sana.db.rpc('add_promise', { p_sponsorship: deal, p_id: id(), p_text: 'Missing', p_order: id() }));
  const before = (await look(maya, club.slug)).orders.length;
  await refused(promise(sana, ' '));
  expect((await look(maya, club.slug)).orders).toHaveLength(before);
  // An order of another club cannot be borrowed
  const elsewhere = await startClub(owner);
  const other = project('Elsewhere');
  const foreign = order(other.id);
  await ok(change(owner, elsewhere.id, [other, foreign]));
  await refused(sana.db.rpc('add_promise', { p_sponsorship: deal, p_id: id(), p_text: 'Borrowed', p_order: foreign.id }));
});

it('removing a contact forgets them everywhere', async () => {
  await ok(sana.db.from('contacts').update({ phone: '11111' }).eq('company_id', company).select());
  await ok(sana.db.from('contacts').delete().eq('company_id', company).select());
  const all = JSON.stringify([await sponsors(owner), await ok(owner.db.from('activity').select('*'))]);
  expect(all).not.toMatch(/Priya|98765|11111/);
  expect(all).toContain('Removed a contact at Zephyr Cola.');
});

it('keeps a history without amounts in its sentences, and refuses a stale edit', async () => {
  await ok(sana.db.from('sponsorships').update({ pledged_paise: 88888 }).eq('id', deal).eq('revision', 1).select());
  expect(await ok(owner.db.from('sponsorships').update({ pledged_paise: 1 }).eq('id', deal).eq('revision', 1).select())).toEqual([]);
  expect((await sponsors(owner)).history.map((one) => one.text).join(' ')).not.toMatch(/88888|739/);
  await refused(sana.db.from('companies').insert({ club_id: club.id, name: ' zephyr cola ' }), '23505');
  await refused(sana.db.from('companies').insert({ club_id: club.id, name: 'Evil', website: 'javascript:alert(1)' }));
  await refused(sana.db.from('companies').update({ deleted_at: new Date().toISOString() }).eq('id', company).select(), 'PT403');
});

it('files open with the key only', async () => {
  const files = (who: Person) => who.db.storage.from('sponsors');
  const PDF = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
  const at = `${club.id}/${deal}/${id()}.pdf`;
  expect((await files(maya).upload(at, PDF)).error).not.toBeNull();
  expect((await files(sana).upload(at, PDF)).error).toBeNull();
  await ok(sana.db.from('sponsor_files').insert({ club_id: club.id, sponsorship_id: deal, path: at, name: 'Agreement' }));
  expect((await files(owner).download(at)).error).toBeNull();
  expect((await files(maya).download(at)).error).not.toBeNull();
  await files(sana).remove([at]); // in use, so it stays
  expect((await files(sana).download(at)).error).toBeNull();
  await refused(sana.db.from('sponsor_files').insert({ club_id: club.id, sponsorship_id: deal, path: `${club.id}/${deal}/${id()}.pdf`, name: 'Ghost' }), 'PT403');
});
