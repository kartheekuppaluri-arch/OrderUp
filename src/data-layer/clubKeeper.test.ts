import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createKitchenStore } from '@/store/useKitchenStore';
import { createClubKeeper } from './clubKeeper';
import { ClubError } from './errors';
import type { Change, KitchenRecord } from './records';

const at = '2027-01-01T10:00:00Z';
const record = (): KitchenRecord => ({
  club: { id: 'club', slug: 'robots', name: 'Robotics', description: '', holiday_country: null, holiday_region: null, closed_dates: [], promises_on: false, created_at: at, updated_at: at },
  me: { id: 'me', role: 'admin', keys: [], leads: [] },
  members: ['me', 'maya'].map((id) => ({ id, user_id: id, name: id, title: '', specialty: '', skills: [], description: '', is_available: true, unavailability_reason: null, role: id === 'me' ? 'admin' : 'member', status: 'active', created_at: at })),
  keys: [],
  leads: [],
  projects: [{ id: 'p1', name: 'HackNight', description: '', category: 'Event', status: 'active', start_date: '2027-02-01', deadline: '2027-02-10', location: null, latitude: null, longitude: null, venue: null, registration: null, is_outdoor_event: false, created_at: at, updated_at: at }],
  orders: [{ id: 'o1', number: 1, title: 'Book the hall', description: '', project_id: 'p1', assignee_id: 'maya', status: 'todo', priority: 'medium', due_date: null, is_offered: false, station_id: null, needs_check: false, at_pass: false, excused: false, promise: null, is_blocked: false, blocked_reason: null, blocked_note: null, blocked_at: null, created_by: 'me', created_at: at, updated_at: at }],
  templates: [],
  activity: [],
  notices: [], stations: [], checks: [], links: [],
});

/** Lets everything that is already on its way finish. */
const settled = () => vi.advanceTimersByTimeAsync(0);

function open() {
  const there = record();
  const sent: Array<{ request: string; changes: Change[] }> = [];
  const refusals: string[] = [];
  let signal = () => {};
  let connection = (_: boolean) => {};
  const server = {
    load: vi.fn(async () => structuredClone(there)),
    apply: vi.fn(async (request: string, changes: Change[]) => {
      sent.push(structuredClone({ request, changes }));
    }),
    readNotices: vi.fn(async (_: number[]) => {}),
    listen: vi.fn((onChange: () => void, onConnection: (live: boolean) => void) => {
      signal = onChange;
      connection = onConnection;
      return () => {};
    }),
  };
  const built = createClubKeeper(structuredClone(there), server, (m) => refusals.push(m), 'user');
  const { keeper, room, listen } = built;
  return { signal: () => signal(), connect: (live: boolean) => connection(live), listen, there, sent, refusals, server, room, store: createKitchenStore(keeper) };
}

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
  return () => vi.useRealTimers();
});

describe('a shared kitchen', () => {
  it('sends only the fields that changed, with what they were', async () => {
    const { store, sent } = open();
    store.getState().updateOrder('o1', { title: 'Book the big hall', priority: 'high' });
    await settled();
    expect(sent.map((batch) => batch.changes)).toEqual([
      [{ entity: 'order', id: 'o1', op: 'update', set: { title: 'Book the big hall', priority: 'high' }, was: { title: 'Book the hall', priority: 'medium' } }],
    ]);
  });

  it('leaves the consequences of a removal to the server', async () => {
    const { store, sent } = open();
    store.getState().deleteCrewMember('maya');
    store.getState().deleteProject('p1');
    await settled();
    expect(sent.flatMap((batch) => batch.changes)).toEqual([
      { entity: 'member', id: 'maya', op: 'remove' },
      { entity: 'project', id: 'p1', op: 'remove' },
    ]);
  });

  it('keeps changes through a lost connection and sends each with the same request', async () => {
    const { store, server, room, sent } = open();
    const requests: string[] = [];
    server.apply.mockImplementationOnce(async (request) => {
      requests.push(request);
      throw new ClubError('offline', '');
    });
    store.getState().moveOrder('o1', 'in-progress');
    store.getState().moveOrder('o1', 'served');
    await settled();
    expect(room.getState()).toMatchObject({ link: 'offline', unsent: 2 });
    expect(store.getState().orders[0].status).toBe('served');

    await vi.advanceTimersByTimeAsync(1000);
    expect(room.getState()).toMatchObject({ link: 'ok', unsent: 0 });
    expect(sent).toHaveLength(2);
    expect(sent[0].request).toBe(requests[0]);
    expect(sent.map((batch) => batch.changes[0].set!.status)).toEqual(['in-progress', 'served']);
  });

  it('keeps saying that a change is waiting when an older reading still arrives', async () => {
    const { store, server, room, sent } = open();
    const record = await server.load();
    let answer = () => {};
    server.load.mockImplementationOnce(() => new Promise((resolve) => (answer = () => resolve(record))));
    void room.getState().refresh();
    server.apply.mockRejectedValueOnce(new ClubError('offline', '')).mockRejectedValueOnce(new ClubError('offline', ''));
    store.getState().moveOrder('o1', 'served');
    await settled();
    answer();
    await settled();
    expect(room.getState()).toMatchObject({ link: 'offline', unsent: 1 });
    expect(store.getState().orders[0].status).toBe('served');

    await vi.advanceTimersByTimeAsync(4000);
    expect(room.getState()).toMatchObject({ link: 'ok', unsent: 0 });
    expect(sent).toHaveLength(1);
  });

  it('sends what a closed tab could not, the next time the club is opened', async () => {
    const closed = open();
    closed.server.apply.mockRejectedValue(new ClubError('offline', ''));
    closed.store.getState().moveOrder('o1', 'served');
    await settled();
    vi.clearAllTimers();

    const reopened = open();
    const stop = reopened.listen();
    await settled();
    expect(reopened.sent).toHaveLength(1);
    expect(reopened.sent[0].request).toBe(closed.server.apply.mock.calls[0][0]);
    expect(Object.keys(window.localStorage).filter((key) => key.includes('unsent'))).toEqual([]);
    stop();
  });

  it('does not let an older reading undo a change made while it was under way', async () => {
    const { store, server, room, there } = open();
    let finish = (_: KitchenRecord) => {};
    server.load.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    void room.getState().refresh();
    await settled();
    store.getState().moveOrder('o1', 'in-progress');
    const old = structuredClone(there);
    there.orders[0].status = 'in-progress';
    await settled();
    finish(old);
    await settled();
    expect(store.getState().orders[0].status).toBe('in-progress');
  });

  it('puts a refused change back and says why, without sending what was built on it', async () => {
    const { store, server, refusals, sent } = open();
    server.apply.mockRejectedValueOnce(new ClubError('refused', 'Ask the lead.'));
    store.getState().moveOrder('o1', 'in-progress');
    store.getState().moveOrder('o1', 'served');
    await settled();
    expect(refusals).toEqual(['Ask the lead.']);
    expect(sent).toEqual([]);
    expect(store.getState().orders[0].status).toBe('todo');
  });

  describe('when two people changed the same thing', () => {
    async function collide() {
      const club = open();
      club.server.apply.mockRejectedValueOnce(
        new ClubError('clash', '', [{ entity: 'order', id: 'o1', column: 'priority', theirs: 'urgent', yours: 'low' }]),
      );
      club.there.orders[0].priority = 'urgent';
      club.store.getState().updateOrder('o1', { priority: 'low', title: 'Hall' });
      await settled();
      expect(club.room.getState().clashes).toHaveLength(1);
      expect(club.sent).toEqual([]);
      return club;
    }

    it('keeps theirs and still saves the rest', async () => {
      const { room, sent, store } = await collide();
      room.getState().settle('theirs');
      await settled();
      expect(sent[0].changes[0].set).toEqual({ title: 'Hall' });
      expect(store.getState().orders[0].priority).toBe('urgent');
    });

    it('uses mine, but only over what the person has seen', async () => {
      const { room, sent } = await collide();
      room.getState().settle('mine');
      await settled();
      expect(sent[0].changes[0]).toMatchObject({
        set: { priority: 'low', title: 'Hall' },
        was: { priority: 'urgent', title: 'Book the hall' },
      });
    });
  });

  it('shows what others did after a fresh reading', async () => {
    const { store, room, there } = open();
    there.orders.push({ ...there.orders[0], id: 'o2', number: 2, title: 'Print posters' });
    await room.getState().refresh();
    expect(store.getState().orders.map((order) => order.title)).toContain('Print posters');
  });

  it('says who was first when two people press Mine, instead of asking', async () => {
    const { store, server, refusals, room, there } = open();
    there.orders[0].assignee_id = null;
    await room.getState().refresh();
    server.apply.mockImplementationOnce(async () => {
      there.orders[0].assignee_id = 'maya';
      throw new ClubError('clash', '', [{ entity: 'order', id: 'o1', column: 'assignee_id', theirs: 'maya', yours: 'me' }]);
    });
    store.getState().updateOrder('o1', { assigneeId: 'me', isOffered: false });
    await settled();
    expect(refusals).toEqual(['maya took it first.']);
    expect(room.getState().clashes).toBeNull();
    expect(store.getState().orders[0].assigneeId).toBe('maya');
  });

  it('reads once for several signals, and again shortly after connecting', async () => {
    const club = open();
    const stop = club.listen();
    club.connect(true);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(club.server.load).toHaveBeenCalledTimes(2);
    club.there.orders[0].status = 'served';
    club.signal();
    club.signal();
    club.signal();
    await vi.advanceTimersByTimeAsync(200);
    expect(club.server.load).toHaveBeenCalledTimes(3);
    expect(club.store.getState().orders[0].status).toBe('served');
    stop();
  });

  it('looks by itself every half minute where live connections are blocked', async () => {
    const club = open();
    const stop = club.listen();
    club.connect(false);
    await vi.advanceTimersByTimeAsync(125_000);
    expect(club.server.load.mock.calls.length).toBeGreaterThanOrEqual(3);
    stop();
    const before = club.server.load.mock.calls.length;
    await vi.advanceTimersByTimeAsync(95_000);
    expect(club.server.load).toHaveBeenCalledTimes(before);
  });

  it('closes when the club is no longer theirs to see', async () => {
    const { room, server } = open();
    server.load.mockRejectedValueOnce(new ClubError('gone', ''));
    await room.getState().refresh();
    expect(room.getState().link).toBe('gone');
  });
});
