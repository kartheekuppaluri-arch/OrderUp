import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { person, visitor, type Person } from '../localSupabase';
import { change, invite, join, look, ok, order, project, refused, startClub, type Change } from './club';

let owner: Person;
let club: { id: string; slug: string };
let plan: Change;
beforeEach(async () => {
  owner = await person('Olivia');
  club = await startClub(owner);
  plan = project();
  await ok(change(owner, club.id, [plan]));
});

const set = (id: string, to: Record<string, unknown>, was: Record<string, unknown>): Change => ({
  entity: 'order', id, op: 'update', set: to, was,
});
const only = async (who: Person) => (await look(who, club.slug)).orders[0];
const notices = async (who: Person) => (await look(who, club.slug)).notices.map((notice) => notice.kind);

describe('a crowd', () => {
  it('twenty people press Mine at the same moment and exactly one gets the order', async () => {
    const task = order(plan.id);
    await ok(change(owner, club.id, [task]));
    const crowd = await Promise.all(
      Array.from({ length: 20 }, async (_, i) => {
        const who = await person(`chef${i}`);
        const { token } = await invite(owner, club.id);
        await ok(who.db.rpc('accept_invitation', { p_token: token, p_name: `Chef ${i}` }));
        return { ...who, member: (await look(who, club.slug)).me.id };
      }),
    );
    const answers = await Promise.all(
      crowd.map((who) => change(who, club.id, [set(task.id, { assignee_id: who.member }, { assignee_id: null })])),
    );
    const winners = crowd.filter((_, i) => answers[i].error === null);
    expect(winners).toHaveLength(1);
    expect((await only(owner)).assignee_id).toBe(winners[0].member);
  }, 30_000);

  it('fifty orders created at once have fifty different numbers', async () => {
    await Promise.all(Array.from({ length: 50 }, () => ok(change(owner, club.id, [order(plan.id)]))));
    const numbers = (await look(owner, club.slug)).orders.map((one) => one.number as number);
    expect([...numbers].sort((a, b) => a - b)).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
  }, 30_000);
});

describe('offers', () => {
  it('work given to someone waits for their yes, and they are told', async () => {
    const maya = await join('Maya', owner, club);
    const task = order(plan.id, { assignee_id: maya.member });
    await ok(change(owner, club.id, [task]));
    expect((await only(maya)).is_offered).toBe(true);
    expect(await notices(maya)).toEqual(['order_offered']);

    // Nobody else can say yes for her, not even the owner
    await ok(change(owner, club.id, [set(task.id, { is_offered: false }, { is_offered: true })]));
    expect((await only(maya)).is_offered).toBe(true);

    await ok(change(maya, club.id, [set(task.id, { is_offered: false }, { is_offered: true })]));
    expect((await only(maya)).is_offered).toBe(false);
    expect(await notices(maya)).toEqual([]);
    expect((await look(owner, club.slug)).activity[0].summary).toBe('Maya took Book the hall.');
  });

  it('saying no frees the order and tells whoever offered it', async () => {
    const maya = await join('Maya', owner, club);
    const task = order(plan.id, { assignee_id: maya.member });
    await ok(change(owner, club.id, [task]));
    await ok(change(maya, club.id, [set(task.id, { assignee_id: null }, { assignee_id: maya.member })]));
    expect(await only(owner)).toMatchObject({ assignee_id: null, is_offered: false });
    expect(await notices(owner)).toEqual(['order_declined']);
  });

  it('starting is a yes, taking a free order needs none, and a name without an account is not asked', async () => {
    const maya = await join('Maya', owner, club);
    const ravi = crypto.randomUUID();
    const [started, free, his] = [order(plan.id, { assignee_id: maya.member }), order(plan.id), order(plan.id, { assignee_id: ravi })];
    await ok(change(owner, club.id, [{ entity: 'member', id: ravi, op: 'create', set: { name: 'Ravi' } }, started, free, his]));
    await ok(change(maya, club.id, [
      set(started.id, { status: 'in-progress' }, { status: 'todo' }),
      set(free.id, { assignee_id: maya.member }, { assignee_id: null }),
    ]));
    expect((await look(owner, club.slug)).orders.map((one) => one.is_offered)).toEqual([false, false, false]);
  });

  it('someone whose order is given away is told', async () => {
    const [maya, chitra] = [await join('Maya', owner, club), await join('Chitra', owner, club)];
    const task = order(plan.id);
    await ok(change(owner, club.id, [task]));
    await ok(change(maya, club.id, [set(task.id, { assignee_id: maya.member }, { assignee_id: null })]));
    await ok(change(owner, club.id, [set(task.id, { assignee_id: chitra.member }, { assignee_id: maya.member })]));
    expect(await notices(maya)).toEqual(['order_moved_on']);
    expect(await notices(chitra)).toEqual(['order_offered']);
  });
});

describe('notices', () => {
  it('belong to one person, who alone can put them away', async () => {
    const [maya, chitra] = [await join('Maya', owner, club), await join('Chitra', owner, club)];
    await ok(change(owner, club.id, [order(plan.id, { assignee_id: maya.member })]));
    const ids = (await look(maya, club.slug)).notices.map((notice) => notice.id);
    expect((await chitra.db.from('notices').select('id')).data).toEqual([]);
    expect((await owner.db.from('notices').select('id')).data).toEqual([]);
    await ok(chitra.db.rpc('read_notices', { p_club: club.id, p_notices: ids }));
    expect(await notices(maya)).toEqual(['order_offered']);
    await refused(maya.db.from('notices').update({ kind: 'now_leads' }).in('id', ids), '42501');
    await ok(maya.db.rpc('read_notices', { p_club: club.id, p_notices: ids }));
    expect(await notices(maya)).toEqual([]);
  });

  it('organisers hear of a request to join until one of them answers it', async () => {
    const { token } = await invite(owner, club.id, { p_needs_approval: true, p_max_uses: 3 });
    const pia = await person('Pia');
    await ok(pia.db.rpc('accept_invitation', { p_token: token, p_name: 'Pia' }));
    const [notice] = (await look(owner, club.slug)).notices;
    expect(notice.kind).toBe('asked_to_join');
    await ok(owner.db.rpc('decide_request', { p_member: notice.about_id, p_approve: true }));
    expect(await notices(owner)).toEqual([]);
  });
});

describe('live signals', () => {
  const open: Array<[Person | { db: ReturnType<typeof visitor> }, RealtimeChannel]> = [];
  afterEach(async () => {
    await Promise.all(open.splice(0).map(([who]) => who.db.removeAllChannels()));
  });
  /** Joins the club's channel. Resolves to what it was told, or null when it was not let in. */
  async function listen(who: { db: ReturnType<typeof visitor> }) {
    const heard: unknown[] = [];
    await who.db.realtime.setAuth();
    const channel = who.db.channel(`club:${club.id}`, { config: { private: true } });
    open.push([who, channel]);
    const joined = await new Promise<boolean>((resolve) => {
      channel
        .on('broadcast', { event: 'changed' }, (message) => heard.push(message.payload))
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') resolve(true);
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') resolve(false);
        });
    });
    return joined ? { heard, channel } : null;
  }

  it('reach members within two seconds, once per change, and say nothing about it', async () => {
    const maya = await join('Maya', owner, club);
    const live = (await listen(maya))!;
    expect(live).not.toBeNull();
    // The first listener after a restart wakes the service up, which takes a few seconds
    await expect.poll(async () => {
      await ok(change(owner, club.id, [order(plan.id)]));
      return live.heard.length;
    }, { timeout: 15_000, interval: 500 }).toBeGreaterThan(0);
    await new Promise((resolve) => setTimeout(resolve, 700));
    live.heard.length = 0;

    const before = Date.now();
    await ok(change(owner, club.id, [order(plan.id, { title: 'Secret budget' }), order(plan.id), order(plan.id)]));
    await expect.poll(() => live.heard.length, { timeout: 5000, interval: 20 }).toBe(1);
    expect(Date.now() - before).toBeLessThan(2000);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(live.heard).toHaveLength(1);
    expect(JSON.stringify(live.heard)).not.toMatch(/Secret|order|title/i);
  }, 20_000);

  it('are closed to outsiders and visitors, and members cannot send fake ones', async () => {
    const outsider = await person('Oscar');
    expect(await listen(outsider)).toBeNull();
    expect(await listen({ db: visitor() })).toBeNull();
    const [maya, chitra] = [await join('Maya', owner, club), await join('Chitra', owner, club)];
    const [hers, other] = [(await listen(maya))!, (await listen(chitra))!];
    await hers.channel.send({ type: 'broadcast', event: 'changed', payload: { fake: true } });
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(other.heard).toEqual([]);
  }, 30_000);
});
