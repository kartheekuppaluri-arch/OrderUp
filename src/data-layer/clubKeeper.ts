import { createStore, type StoreApi } from 'zustand/vanilla';
import type { ClubPerson, ClubRoom, Notice } from '@/store/clubContext';
import { reuseUnchanged, type KitchenKeeper, type KitchenSnapshot } from '@/store/kitchenKeeper';
import { STORAGE_VERSION } from '@/utils/validation';
import { ClubError, type Clash } from './errors';
import { changesBetween, toSnapshot, type Change, type KitchenRecord } from './records';

export interface ClubServer {
  load: () => Promise<KitchenRecord>;
  apply: (request: string, changes: Change[]) => Promise<void>;
  readNotices: (ids: number[]) => Promise<void>;
  /** Calls back when someone changed something. Returns how to stop. */
  listen: (onChange: () => void, onConnection: (live: boolean) => void) => () => void;
}

interface Batch {
  /** Sent again with a retry, so a change that arrived twice is applied once. */
  request: string;
  changes: Change[];
}

const FIRST_RETRY_MS = 1_000;
const SLOWEST_RETRY_MS = 30_000;
/** Several changes close together are looked at once. */
const GATHER_MS = 150;
/** How often to look when nothing arrives by itself, such as on a network that blocks live connections. */
const LOOK_MS = 30_000;
const CHECK_MS = 10_000;
/** And when it should: in case a signal got lost. */
const LOOK_WHEN_LIVE_MS = 180_000;
/** A connection can be open a moment before signals flow through it. */
const SETTLE_MS = 4_000;
const projectKey = (club: string) => `orderup-club-${club}-project`;

function rememberedProject(club: string): string {
  try {
    return window.localStorage.getItem(projectKey(club)) ?? 'all';
  } catch {
    return 'all';
  }
}

const unsentKey = (club: string, user: string) => `orderup-unsent-${user}-${club}-`;

/**
 * Changes a closed or reloaded tab did not get to send. Taking over those of a tab that is still
 * open does no harm: the server applies each request once, whoever sends it.
 */
function takeUnsent(prefix: string): Batch[] {
  try {
    const keys = Object.keys(window.localStorage).filter((key) => key.startsWith(prefix));
    return keys.flatMap((key) => {
      const batches = JSON.parse(window.localStorage.getItem(key)!) as Batch[];
      window.localStorage.removeItem(key);
      return batches;
    });
  } catch {
    return [];
  }
}

function peopleOf(record: KitchenRecord): { me: ClubPerson; people: ClubPerson[]; notices: Notice[] } {
  const people = record.members.map((member): ClubPerson => ({
    id: member.id,
    name: member.name,
    title: member.title,
    role: member.role,
    status: member.status,
    hasAccount: member.user_id !== null,
    keys: record.keys.filter((key) => key.member_id === member.id).map((key) => key.key),
    leads: record.leads.filter((lead) => lead.member_id === member.id).map((lead) => lead.project_id),
  }));
  const me = people.find((person) => person.id === record.me.id)!;
  const known = new Set([...record.orders, ...record.projects].map((one) => one.id));
  const about = record.notices.filter(
    // What it was about may have been deleted since
    (notice) => [notice.order_id, notice.project_id].every((id) => id === null || known.has(id)),
  );
  const notices = about.map((notice): Notice => ({
    id: notice.id,
    kind: notice.kind,
    actorId: notice.actor_id,
    orderId: notice.order_id,
    projectId: notice.project_id,
    aboutId: notice.about_id,
    expenseId: notice.expense_id,
    at: notice.created_at,
  }));
  return { me: { ...me, keys: record.me.keys }, people, notices };
}

/**
 * Keeps a kitchen in a shared club. A change shows at once and is sent in order, as the fields that
 * changed together with what they were. The server refuses to overwrite anything that became
 * different meanwhile; then sending stops until the person has chosen. Nothing is ever dropped
 * without saying so: what is unsent is counted, and a refusal is reported.
 */
export function createClubKeeper(
  first: KitchenRecord,
  server: ClubServer,
  onRefused: (message: string) => void,
  user: string,
): { keeper: KitchenKeeper; room: StoreApi<ClubRoom>; listen: () => () => void } {
  const club = first.club.id;
  /** The kitchen as the screens last had it. Comparing with it tells what a person just did. */
  let seen: KitchenSnapshot = toSnapshot(first, rememberedProject(club));
  /** Read from the server, waiting for the screens to take it in. */
  let arrived: KitchenSnapshot | null = null;
  let tellScreens = () => {};

  const prefix = unsentKey(club, user);
  const mine = prefix + crypto.randomUUID();
  let queue: Batch[] = takeUnsent(prefix);
  let sending = false;
  let reading: Promise<void> | null = null;
  /** Counts every change made here, so a reading that started before it is not believed. */
  let edits = 0;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const room = createStore<ClubRoom>(() => ({
    id: club,
    slug: first.club.slug,
    ...peopleOf(first),
    unsent: 0,
    link: 'ok',
    clashes: null,
    readAt: Date.now(),
    live: false,
    putAway,
    refresh,
    retry,
    settle,
  }));

  const count = () => {
    room.setState({ unsent: queue.reduce((total, batch) => total + batch.changes.length, 0) });
    // Kept aside until sent, because a phone may close this page without warning
    try {
      if (queue.length > 0) window.localStorage.setItem(mine, JSON.stringify(queue));
      else window.localStorage.removeItem(mine);
    } catch {
      // No room or not allowed: the changes still live in this tab, and leaving it gives a warning
    }
  };
  count();

  function putAway(ids: number[]) {
    room.setState({ notices: room.getState().notices.filter((notice) => !ids.includes(notice.id)) });
    // Nothing is lost if this fails: the notice simply comes back
    server.readNotices(ids).catch(unreachable);
  }

  function retry() {
    clearTimeout(timer);
    if (queue.length > 0) void send();
    else void refresh();
  }

  /** Records why the server could not be used. False when it was a real answer instead. */
  function unreachable(error: unknown): boolean {
    const kind = error instanceof ClubError ? error.kind : 'offline';
    if (kind === 'signed-out') {
      room.setState({ link: 'signed-out' });
      return true;
    }
    if (kind !== 'offline') return false;
    room.setState({ link: 'offline' });
    clearTimeout(timer);
    timer = setTimeout(retry, Math.min(SLOWEST_RETRY_MS, FIRST_RETRY_MS * 2 ** failures));
    failures += 1;
    return true;
  }

  function reached() {
    failures = 0;
    clearTimeout(timer);
    if (room.getState().link !== 'ok') room.setState({ link: 'ok' });
  }

  async function send(): Promise<void> {
    if (sending || room.getState().clashes || queue.length === 0) return;
    sending = true;
    const batch = queue[0];
    try {
      await server.apply(batch.request, batch.changes);
      queue.shift();
      reached();
    } catch (error) {
      if (unreachable(error)) return;
      reached();
      const answer = error as ClubError;
      const lost = answer.kind === 'clash' && lostRace(batch, answer.clashes);
      if (answer.kind === 'clash' && !lost) {
        room.setState({ clashes: answer.clashes });
        return;
      }
      // Later changes to the same records were made on top of one that never happened
      const ids = new Set(batch.changes.map((change) => change.id));
      queue.shift();
      drop((change) => ids.has(change.id));
      onRefused(lost || answer.message);
    } finally {
      sending = false;
      count();
    }
    if (queue.length > 0) await send();
    else await refresh();
  }

  /** Two people pressed Mine. That is not a question to ask, only something to say. */
  function lostRace(batch: Batch, clashes: Clash[]): string | null {
    const [change] = batch.changes;
    const [clash] = clashes;
    if (batch.changes.length !== 1 || clashes.length !== 1 || clash.deleted) return null;
    const { me, people } = room.getState();
    const took = clash.column === 'assignee_id' && change.was?.assignee_id === null && clash.yours === me.id;
    if (!took || Object.keys(change.set!).length !== 1) return null;
    return `${people.find((person) => person.id === clash.theirs)?.name ?? 'Someone else'} took it first.`;
  }

  function drop(unwanted: (change: Change) => boolean) {
    queue = queue
      .map((batch) => ({ ...batch, changes: batch.changes.filter((change) => !unwanted(change)) }))
      .filter((batch) => batch.changes.length > 0);
  }

  function settle(keep: 'mine' | 'theirs') {
    const clashes = room.getState().clashes;
    if (!clashes || queue.length === 0) return;
    for (const clash of clashes) {
      if (clash.deleted) {
        drop((change) => change.id === clash.id);
        continue;
      }
      const touching = (batch: Batch) =>
        batch.changes.filter((change) => change.id === clash.id && change.set && clash.column in change.set);
      if (keep === 'mine') {
        // Now the person has seen it, so it may be replaced, but only if it is still that
        for (const change of touching(queue[0])) change.was![clash.column] = clash.theirs;
      } else {
        for (const change of queue.flatMap(touching)) {
          delete change.set![clash.column];
          delete change.was![clash.column];
        }
      }
    }
    drop((change) => change.op === 'update' && Object.keys(change.set!).length === 0);
    if (queue.length > 0) queue[0].request = crypto.randomUUID();
    room.setState({ clashes: null });
    count();
    retry();
  }

  async function read(): Promise<void> {
    const startedAt = edits;
    try {
      const record = await server.load();
      if (queue.length > 0) {
        // Not proof that the changes here can leave: this answer may be older than a failed sending.
        // Trying them again is, and it ends with a new reading
        void send();
        return;
      }
      reached();
      if (edits !== startedAt) return; // sending ended with a new reading
      arrived = toSnapshot(record, seen.selectedProjectId);
      room.setState({ ...peopleOf(record), readAt: Date.now() });
      tellScreens();
    } catch (error) {
      if (!unreachable(error)) room.setState({ link: 'gone' });
    }
  }

  async function refresh(): Promise<void> {
    if (queue.length > 0 || sending) return;
    // A second wish while reading gets a reading of its own: the first may be older than the wish
    while (reading) await reading;
    if (queue.length > 0 || sending) return;
    reading = read().finally(() => {
      reading = null;
    });
    await reading;
  }

  const keeper: KitchenKeeper = {
    newId: () => crypto.randomUUID(),
    // Only the server can hand out the next number, because others may be taking one right now
    ticketLabel: () => 'New order',

    load: () => {
      const { recovery: _, ...data } = seen;
      return { data: { ...data, version: STORAGE_VERSION }, recovery: null };
    },

    catchUp: (state) => {
      if (!arrived) return null;
      const changes: Partial<KitchenSnapshot> = {
        workspace:
          JSON.stringify(arrived.workspace) === JSON.stringify(state.workspace)
            ? state.workspace
            : arrived.workspace,
        projects: reuseUnchanged(arrived.projects, state.projects),
        orders: reuseUnchanged(arrived.orders, state.orders),
        crew: reuseUnchanged(arrived.crew, state.crew),
        templates: reuseUnchanged(arrived.templates, state.templates),
        activity: reuseUnchanged(arrived.activity, state.activity),
        nextTicketNumber: arrived.nextTicketNumber,
        selectedProjectId: arrived.selectedProjectId,
      };
      arrived = null;
      seen = { ...seen, ...changes };
      return changes;
    },

    save: (state) => {
      if (state.selectedProjectId !== seen.selectedProjectId) {
        try {
          window.localStorage.setItem(projectKey(club), state.selectedProjectId);
        } catch {
          // Only a convenience: the filter starts at "all" next time
        }
      }
      const changes = changesBetween(seen, state);
      seen = state;
      if (changes.length > 0) {
        edits += 1;
        queue.push({ request: crypto.randomUUID(), changes });
        count();
        void send();
      }
      // Trouble with the connection is shown by the club itself, see ClubNotice
      return null;
    },

    watch: (onChange) => {
      tellScreens = onChange;
    },
  };

  /** Looks again whenever the person comes back to this tab or the connection returns. */
  const listen = () => {
    const look = () => {
      if (document.visibilityState === 'visible') retry();
    };
    if (queue.length > 0) retry();

    let gathering: ReturnType<typeof setTimeout> | undefined;
    let settling: ReturnType<typeof setTimeout> | undefined;
    // A hidden tab waits: coming back to it looks anyway
    const soon = () => {
      if (document.visibilityState !== 'visible') return;
      clearTimeout(gathering);
      gathering = setTimeout(() => void refresh(), GATHER_MS);
    };
    const stop = server.listen(soon, (live) => {
      if (live && !room.getState().live) {
        soon();
        clearTimeout(settling);
        settling = setTimeout(soon, SETTLE_MS);
      }
      room.setState({ live });
    });
    const clock = setInterval(() => {
      const due = room.getState().live ? LOOK_WHEN_LIVE_MS : LOOK_MS;
      if (room.getState().link === 'ok' && Date.now() - room.getState().readAt >= due) soon();
    }, CHECK_MS);

    window.addEventListener('online', look);
    window.addEventListener('focus', look);
    document.addEventListener('visibilitychange', look);
    return () => {
      stop();
      clearInterval(clock);
      clearTimeout(gathering);
      clearTimeout(settling);
      clearTimeout(timer);
      window.removeEventListener('online', look);
      window.removeEventListener('focus', look);
      document.removeEventListener('visibilitychange', look);
    };
  };

  return { keeper, room, listen };
}
