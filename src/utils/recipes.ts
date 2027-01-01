import { formatShortDate } from './dateUtils';

export interface RecipeOrder {
  id: string;
  number: number;
  title: string;
  description: string;
  priority: string;
  /** Days from the first day of the event. Negative is before it. */
  due_in: number | null;
  served_in: number | null;
  excused: boolean;
  by: string | null;
  station: string | null;
  checks: string[];
  waits_for: string[];
}
/** The event as it was on closing. Never changed by anyone. */
export interface Facts {
  name: string;
  category: string;
  description: string;
  start_date: string;
  deadline: string;
  location: string | null;
  leads: string[];
  scrapped: number;
  orders: RecipeOrder[];
  sessions: Array<{ title: string; day: number; from: string; minutes: number; place: string; notes: string }>;
  places: Array<{ place: string; stage: string; capacity: number | null; access: string }>;
  borrowed: Array<{ item: string; quantity: number; lender: string }>;
}
export interface Recipe {
  id: string;
  project_id: string;
  facts: Facts;
  serves: number | null;
  went_well: string;
  went_badly: string;
  next_time: string;
  closed_by: string | null;
  closed_at: string;
  reopened_at: string | null;
  revision: number;
}
export interface RecipeBook {
  recipes: Recipe[];
  /** Which events were started from which recipe. */
  lineage: Array<{ id: string; made_from: string }>;
}

/** Served after its day, and nobody had said in time that something was missing. */
export const isLate = (one: RecipeOrder) => one.due_in !== null && one.served_in !== null && one.served_in > one.due_in && !one.excused;
export const daysOut = (days: number) =>
  days === 0 ? 'On the first day' : days < 0 ? `${-days} day${days === -1 ? '' : 's'} before` : `Day ${days + 1}`;

/** The work in the order it had to be done, grouped by day. */
export function method({ orders }: Facts): Array<{ when: string; orders: RecipeOrder[] }> {
  const days = [...new Set(orders.map((one) => one.due_in))].sort((a, b) => (a ?? Infinity) - (b ?? Infinity));
  return days.map((day) => ({ when: day === null ? 'Any time' : daysOut(day), orders: orders.filter((one) => one.due_in === day) }));
}

export function searchBook(recipes: Recipe[], text: string): Recipe[] {
  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return recipes.filter(({ facts, ...one }) => {
    const all = [facts.name, facts.category, facts.location, facts.deadline.slice(0, 4), one.went_well, one.went_badly, one.next_time,
      ...facts.orders.map((each) => each.title), ...facts.places.map((each) => each.place), ...facts.borrowed.map((each) => `${each.item} ${each.lender}`)].join(' ').toLowerCase();
    return words.every((word) => all.includes(word));
  });
}

/** The same lines for two events, next to each other. Money only when the reader may see it. */
export function compare(one: Recipe, other: Recipe, spent?: (project: string) => string): Array<{ label: string; values: [string, string] }> {
  const line = (label: string, of: (recipe: Recipe) => string | number | null) => ({ label, values: [one, other].map((each) => String(of(each) ?? 'Not written down')) as [string, string] });
  return [
    line('People who came', (each) => each.serves),
    line('Orders served', (each) => each.facts.orders.length),
    line('Served late', (each) => each.facts.orders.filter(isLate).length),
    line('Scrapped', (each) => each.facts.scrapped),
    line('First order due', ({ facts }) => {
      const days = facts.orders.flatMap((each) => each.due_in ?? []);
      return days.length > 0 ? daysOut(Math.min(...days)) : null;
    }),
    line('Sessions', (each) => each.facts.sessions.length),
    line('Places', (each) => each.facts.places.filter((place) => place.stage === 'confirmed').map((place) => place.place).join(', ') || each.facts.location),
    ...(spent ? [line('Spent', (each) => spent(each.project_id))] : []),
  ];
}

export const when = ({ start_date, deadline }: Facts) =>
  start_date === deadline ? formatShortDate(deadline) : `${formatShortDate(start_date)} to ${formatShortDate(deadline)}`;

export type RingKind = 'ownership' | 'admin' | 'till' | 'sponsors' | 'guest_list' | 'event' | 'orders' | 'places' | 'borrowed' | 'companies';
export interface RingKey {
  kind: RingKind;
  project_id: string | null;
  how_many: number;
}
export interface PassedKey {
  id: string;
  kind: RingKind;
  project_id: string | null;
  to_id: string;
  accepted_at: string | null;
  moved: number | null;
}
export interface Handover {
  id: string;
  from_id: string;
  note: string;
  started_at: string;
  finished_at: string | null;
  cancelled_at: string | null;
  ring: RingKey[];
  keys: PassedKey[];
  /** What nobody in the club looks after. Only organisers are told. */
  missing: { orders: Array<{ id: string; title: string; offered: boolean }>; debts: number; promises: number } | null;
}
export interface Handovers {
  handovers: Handover[];
  for_me: Array<PassedKey & { from_id: string; note: string; how_many: number | null }>;
}
/** These end with the handover if nobody takes them. Everything else is work, and work needs somebody. */
export const ENDS_BY_ITSELF: RingKind[] = ['admin', 'till', 'sponsors', 'guest_list'];
/** Only the owner can give these. */
export const OWNERS_TO_GIVE: RingKind[] = ['ownership', ...ENDS_BY_ITSELF];

const some = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
export function keyName({ kind, how_many: count }: { kind: RingKind; how_many: number | null }, event = 'an event'): string {
  const n = count ?? 0;
  switch (kind) {
    case 'ownership': return 'The club itself, as its owner';
    case 'admin': return 'Organiser role';
    case 'till': return 'Till key';
    case 'sponsors': return 'Sponsors key';
    case 'guest_list': return 'Guest list key';
    case 'event': return `Leads ${event}`;
    case 'orders': return `${some(n, 'open order')} in ${event}`;
    case 'places': return some(n, 'place booking');
    case 'borrowed': return some(n, 'borrowed item');
    case 'companies': return some(n, 'sponsor');
  }
}
export const blockers = ({ ring, missing }: Handover): string[] => [
  ...(ring.some((one) => !ENDS_BY_ITSELF.includes(one.kind)) ? ['Work is still on the ring.'] : []),
  ...(missing?.orders.length ? [`${some(missing.orders.length, 'open order')} in the club ${missing.orders.length === 1 ? 'has' : 'have'} nobody.`] : []),
  ...(missing?.debts ? [`Nobody else holds the Till, and ${some(missing.debts, 'expense')} ${missing.debts === 1 ? 'waits' : 'wait'} for an answer or for money.`] : []),
  ...(missing?.promises ? [`${some(missing.promises, 'sponsor')} with an open promise ${missing.promises === 1 ? 'has' : 'have'} nobody who looks after them.`] : []),
];
