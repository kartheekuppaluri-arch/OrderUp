import { beforeAll, describe, expect, it } from 'vitest';
import { person, type Person } from '../localSupabase';
import { change, invite, join, look, ok, order, project, refused, startClub } from './club';

type Member = Person & { member: string };
let owner: Person;
let admin: Member;
let lead: Member;
let chef: Member;
let other: Member;
let club: { id: string; slug: string };
const event = project('HackNight');
const second = project('Workshop');

beforeAll(async () => {
  owner = await person('Olivia');
  club = await startClub(owner);
  [admin, lead, chef, other] = await Promise.all([
    join('Adil', owner, club, { p_role: 'admin' }), join('Lena', owner, club),
    join('Chitra', owner, club), join('Omar', owner, club),
  ]);
  await ok(change(admin, club.id, [event, second]));
  await ok(admin.db.from('project_leads').insert({ club_id: club.id, project_id: event.id, member_id: lead.member }));
});

const edit = (who: Person, id: string, set: Record<string, unknown>, was: Record<string, unknown>) =>
  change(who, club.id, [{ entity: 'order', id, op: 'update', set, was }]);
async function newOrder(by: Person, set: Record<string, unknown> = {}, projectId = event.id) {
  const made = order(projectId, set);
  await ok(change(by, club.id, [made]));
  return made.id;
}
const find = async (id: string) => (await look(owner, club.slug)).orders.find((o) => o.id === id)!;

describe('orders', () => {
  it('a member takes a free order, moves it, and gives it back', async () => {
    const id = await newOrder(admin);
    await ok(edit(chef, id, { assignee_id: chef.member }, { assignee_id: null }));
    await ok(edit(chef, id, { status: 'served' }, { status: 'todo' }));
    await ok(edit(chef, id, { assignee_id: null }, { assignee_id: chef.member }));
  });

  it("a member cannot touch someone else's order, or hand out work", async () => {
    const id = await newOrder(admin, { assignee_id: other.member });
    await refused(edit(chef, id, { status: 'served' }, { status: 'todo' }), 'PT403');
    await refused(change(chef, club.id, [order(event.id, { assignee_id: other.member })]), 'PT403');
    const free = await newOrder(admin);
    await refused(edit(chef, free, { assignee_id: other.member }, { assignee_id: null }), 'PT403');
    await refused(edit(chef, free, { status: 'served' }, { status: 'todo' }), 'PT403');
    await refused(change(chef, club.id, [{ entity: 'order', id: free, op: 'remove' }]), 'PT403');
  });

  it('a chef cannot quietly move their own deadline, but the author can', async () => {
    const id = await newOrder(admin, { assignee_id: chef.member, due_date: '2027-02-03' });
    await refused(edit(chef, id, { due_date: '2027-03-03' }, { due_date: '2027-02-03' }), 'PT403');
    const own = await newOrder(chef, { assignee_id: chef.member });
    await ok(edit(chef, own, { due_date: '2027-03-03' }, { due_date: null }));
  });

  it('a lead runs their own event and no other', async () => {
    const mine = await newOrder(admin, { assignee_id: chef.member });
    const notMine = await newOrder(admin, { assignee_id: chef.member }, second.id);
    await ok(edit(lead, mine, { assignee_id: other.member, priority: 'high' }, { assignee_id: chef.member, priority: 'medium' }));
    await refused(edit(lead, notMine, { priority: 'high' }, { priority: 'medium' }), 'PT403');
    await ok(change(lead, club.id, [{ entity: 'project', id: event.id, op: 'update', set: { location: 'Lab 2' }, was: { location: null } }]));
    await refused(change(lead, club.id, [{ entity: 'project', id: second.id, op: 'update', set: { location: 'Lab 2' }, was: { location: null } }]), 'PT403');
    await refused(change(lead, club.id, [{ entity: 'project', id: event.id, op: 'remove' }]), 'PT403');
    await refused(change(lead, club.id, [project()]));
  });

  it('serving ends a blocker for good', async () => {
    const id = await newOrder(admin, { is_blocked: true, blocked_reason: 'Other' });
    expect((await find(id)).blocked_at).not.toBeNull();
    await ok(edit(admin, id, { status: 'served' }, { status: 'todo' }));
    await ok(edit(admin, id, { status: 'todo' }, { status: 'served' }));
    expect(await find(id)).toMatchObject({ is_blocked: false, blocked_reason: null, blocked_at: null });
  });

  it('columns the server owns cannot be written', async () => {
    const id = await newOrder(admin);
    await refused(admin.db.from('orders').update({ number: 1 }).eq('id', id), '42501');
    await refused(admin.db.from('orders').update({ created_by: chef.member }).eq('id', id), '42501');
    await refused(edit(admin, id, { number: 1 }, {}), 'PT400');
    await refused(owner.db.from('activity').insert({ club_id: club.id, action: 'x', entity_type: 'order', entity_id: 'x', summary: 'Forged' }), '42501');
    await refused(owner.db.from('activity').delete().eq('club_id', club.id), '42501');
    await refused(owner.db.from('orders').delete().eq('id', id), '42501');
  });
});

describe('changes at the same moment', () => {
  it('different fields both survive; the same field is reported, not overwritten', async () => {
    const id = await newOrder(admin);
    await ok(edit(admin, id, { priority: 'urgent' }, { priority: 'medium' }));
    await ok(edit(lead, id, { title: 'Book the big hall' }, { title: 'Book the hall' }));
    expect(await find(id)).toMatchObject({ priority: 'urgent', title: 'Book the big hall' });

    const clash = await refused(edit(lead, id, { priority: 'low' }, { priority: 'medium' }), 'PT409');
    expect(JSON.parse(clash.details)).toEqual([
      { entity: 'order', id, column: 'priority', theirs: 'urgent', yours: 'low' },
    ]);
    expect((await find(id)).priority).toBe('urgent');
  });

  it('saves all of a group or none of it', async () => {
    const id = await newOrder(admin);
    const extra = order(event.id);
    await refused(change(admin, club.id, [extra, { entity: 'order', id, op: 'update', set: { priority: 'low' }, was: { priority: 'high' } }]), 'PT409');
    expect(await find(extra.id)).toBeUndefined();
  });

  it('a repeated request is applied once', async () => {
    const request = crypto.randomUUID();
    const made = order(event.id);
    const replies = await Promise.all([1, 2, 3].map(() => change(admin, club.id, [made], request)));
    expect(replies.map((reply) => reply.error)).toEqual([null, null, null]);
  });

  it('fifty orders at once get fifty numbers', async () => {
    const made = Array.from({ length: 50 }, () => order(event.id));
    const replies = await Promise.all(made.map((one) => change(admin, club.id, [one])));
    expect(replies.filter((reply) => reply.error)).toEqual([]);
    const ids = new Set(made.map((one) => one.id));
    const numbers = (await look(owner, club.slug)).orders.filter((o) => ids.has(o.id)).map((o) => o.number);
    expect(new Set(numbers).size).toBe(50);
  });

  it('when several people take one order, exactly one gets it', async () => {
    const id = await newOrder(admin);
    const replies = await Promise.all([chef, other, lead].map((who) =>
      edit(who, id, { assignee_id: who.member }, { assignee_id: null })));
    expect(replies.filter((reply) => !reply.error)).toHaveLength(1);
  });

  it('a change to something deleted is reported', async () => {
    const id = await newOrder(admin);
    await ok(change(admin, club.id, [{ entity: 'order', id, op: 'remove' }]));
    const clash = await refused(edit(admin, id, { title: 'Too late' }, { title: 'Book the hall' }), 'PT409');
    expect(JSON.parse(clash.details)).toEqual([{ entity: 'order', id, deleted: true }]);
  });
});

describe('history', () => {
  it('names who did it and keeps what it was before', async () => {
    const id = await newOrder(admin);
    await ok(edit(lead, id, { status: 'in-progress' }, { status: 'todo' }));
    const entry = (await look(owner, club.slug)).activity.find((a) => a.entity_id === id)!;
    expect(entry).toMatchObject({ action: 'order_moved', actor_id: lead.member, changes: { status: { from: 'todo', to: 'in-progress' } } });
  });
});

describe('roles and keys', () => {
  const set = (who: Person, member: string, values: Record<string, unknown>) =>
    who.db.from('members').update(values).eq('id', member).select('id');

  it('nobody promotes themselves', async () => {
    await refused(set(chef, chef.member, { role: 'admin' }), 'PT403');
    await refused(set(admin, admin.member, { role: 'owner' }), 'PT403');
    await refused(set(admin, chef.member, { role: 'admin' }), 'PT403');
    expect(await ok(set(chef, other.member, { name: 'Renamed' }))).toEqual([]);
    await refused(chef.db.from('member_keys').insert({ club_id: club.id, member_id: chef.member, key: 'till' }), '42501');
    await refused(admin.db.from('member_keys').insert({ club_id: club.id, member_id: admin.member, key: 'till' }), '42501');
    await refused(chef.db.from('project_leads').insert({ club_id: club.id, project_id: second.id, member_id: chef.member }), '42501');
  });

  it('a member edits their own profile, not their position', async () => {
    await ok(set(chef, chef.member, { skills: ['Posters'] }));
    await refused(set(chef, chef.member, { title: 'President' }), 'PT403');
  });

  it('the owner cannot vanish, and an admin cannot remove an admin', async () => {
    const { me } = await look(owner, club.slug);
    await refused(set(owner, me.id, { status: 'left' }), 'PT403');
    await refused(set(admin, me.id, { status: 'suspended' }), 'PT403');
    const second = await join('Bea', owner, club, { p_role: 'admin' });
    await refused(set(admin, second.member, { status: 'left' }), 'PT403');
    await ok(set(owner, second.member, { status: 'left' }));
  });

  it('leaving gives back open work and keeps finished work', async () => {
    const leaver = await join('Leo', owner, club);
    const open = await newOrder(admin, { assignee_id: leaver.member });
    const done = await newOrder(admin, { assignee_id: leaver.member, status: 'served' });
    await ok(set(leaver, leaver.member, { status: 'left' }));
    expect((await find(open)).assignee_id).toBeNull();
    expect((await find(done)).assignee_id).toBe(leaver.member);
  });

  it('handing over swaps exactly one owner', async () => {
    const first = await person('Uma');
    const place = await startClub(first);
    const next = await join('Nia', first, place);
    await refused(next.db.rpc('hand_over_club', { p_club: place.id, p_to: next.member }), 'PT403');
    await ok(first.db.rpc('hand_over_club', { p_club: place.id, p_to: next.member }));
    expect((await look(next, place.slug)).me.role).toBe('owner');
    expect((await look(first, place.slug)).me.role).toBe('admin');
  });
});

describe('invitations', () => {
  const accept = (who: Person, token: string) => who.db.rpc('accept_invitation', { p_token: token, p_name: 'Someone' });
  const peek = async (token: string) => (await ok(owner.db.rpc('peek_invitation', { p_token: token }))) as { state: string };

  it('works once, even when two people race for it', async () => {
    const { token } = await invite(owner, club.id);
    const racers = await Promise.all([person('Race'), person('Racer')]);
    const replies = await Promise.all(racers.map((who) => accept(who, token)));
    expect(replies.filter((reply) => !reply.error)).toHaveLength(1);
    expect(replies.find((reply) => reply.error)!.error!.code).toBe('PT410');
    expect((await peek(token)).state).toBe('used');
  });

  it('can be cancelled, and expires', async () => {
    const cancelled = await invite(owner, club.id);
    await ok(owner.db.rpc('revoke_invitation', { p_invitation: cancelled.id }));
    expect((await peek(cancelled.token)).state).toBe('revoked');
    await refused(accept(await person('Late'), cancelled.token), 'PT410');

    const old = await invite(owner, club.id);
    const { operator } = await import('../localSupabase');
    const { error } = await operator().from('invitations').update({ expires_at: '2020-01-01' }).eq('id', old.id);
    expect(error).toBeNull();
    expect((await peek(old.token)).state).toBe('expired');
    await refused(accept(await person('Later'), old.token), 'PT410');
  });

  it('a guess opens nothing, and the stored fingerprint cannot be read', async () => {
    expect((await peek('guess')).state).toBe('unknown');
    await refused(accept(await person('Guess'), 'guess'), 'PT404');
    await refused(owner.db.from('invitations').select('token_hash'), '42501');
  });

  it('for one email address works only for that address', async () => {
    const right = await person('Right');
    const { token } = await invite(owner, club.id, { p_email: right.email.toUpperCase() });
    await refused(accept(await person('Wrong'), token), 'PT403');
    await ok(accept(right, token));
  });

  it('only the owner invites admins, and members invite nobody', async () => {
    await refused(admin.db.rpc('create_invitation', { p_club: club.id, p_role: 'admin' }), 'PT403');
    await refused(chef.db.rpc('create_invitation', { p_club: club.id }), 'PT403');
    await refused(owner.db.rpc('create_invitation', { p_club: club.id, p_max_uses: 20 }), 'PT400');
  });

  it('lets a person claim a name already in the crew, with its orders', async () => {
    const name = { entity: 'member', id: crypto.randomUUID(), op: 'create' as const, set: { name: 'Rahul Sharma' } };
    await ok(change(admin, club.id, [name]));
    const waiting = await newOrder(admin, { assignee_id: name.id });
    const rahul = await person('Rahul');
    const { token } = await invite(admin, club.id, { p_member: name.id });
    await ok(accept(rahul, token));
    expect((await look(rahul, club.slug)).me.id).toBe(name.id);
    await ok(edit(rahul, waiting, { status: 'served' }, { status: 'todo' }));
  });

  it('group link: an organiser approves, matches to a name, or declines', async () => {
    const { token } = await invite(admin, club.id, { p_max_uses: 10, p_needs_approval: true });
    const [yes, match, no] = await Promise.all([person('Yes'), person('Match'), person('No')]);
    for (const who of [yes, match, no]) await ok(accept(who, token));
    const request = async (who: Person) =>
      (await look(admin, club.slug)).members.find((m) => m.user_id === who.id)!.id;
    const answer = (by: Person, member: string, approve: boolean, as?: string) =>
      by.db.rpc('decide_request', { p_member: member, p_approve: approve, p_as: as });

    await refused(answer(chef, await request(yes), true), 'PT404');
    await refused(admin.db.from('members').update({ status: 'active' }).eq('id', await request(yes)), 'PT403');
    await ok(answer(admin, await request(yes), true));
    const name = { entity: 'member', id: crypto.randomUUID(), op: 'create' as const, set: { name: 'Meera Rao' } };
    await ok(change(admin, club.id, [name]));
    await ok(answer(admin, await request(match), true, name.id));
    await ok(answer(admin, await request(no), false));
    expect((await look(match, club.slug)).me.id).toBe(name.id);
    await ok(yes.db.rpc('get_kitchen', { p_slug: club.slug }));
    await refused(no.db.rpc('get_kitchen', { p_slug: club.slug }), 'PT404');
  });
});
