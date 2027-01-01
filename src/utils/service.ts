import { getTodayIsoDate } from './dateUtils';
import { shiftIsoDate } from './schedule';

/** As the server sends them. Times are moments, shown in the timezone of this device. */
export interface Session {
  id: string;
  revision: number;
  project_id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  place: string;
  lead_id: string | null;
  notes: string;
}
export type BookingStage = 'idea' | 'asked' | 'confirmed' | 'declined';
export interface Booking {
  id: string;
  revision: number;
  project_id: string;
  place: string;
  stage: BookingStage;
  starts_at: string | null;
  ends_at: string | null;
  capacity: number | null;
  access: string;
  proof: string;
  next_step: string;
  follow_up_on: string | null;
  owner_id: string | null;
}
export interface Loan {
  id: string;
  revision: number;
  project_id: string | null;
  item: string;
  quantity: number;
  lender: string;
  condition: string;
  holder_id: string | null;
  due_on: string;
  returned: number;
  returned_on: string | null;
  outcome: string;
}
export interface Service {
  sessions: Session[];
  bookings: Booking[];
  loans: Loan[];
}

export const BOOKING_LABEL: Record<BookingStage, string> = { idea: 'Only an idea', asked: 'Asked, no answer yet', confirmed: 'Booked', declined: 'Not available' };

const two = (number: number) => String(number).padStart(2, '0');
export const dayOf = (moment: string) => getTodayIsoDate(new Date(moment));
export const timeOf = (moment: string) => {
  const date = new Date(moment);
  return `${two(date.getHours())}:${two(date.getMinutes())}`;
};
/** An end before the start means after midnight: 21:00 to 01:00 ends the next day. */
export function spanOf(day: string, from: string, to: string): { starts_at: string; ends_at: string } {
  const until = to <= from ? shiftIsoDate(day, 1) : day;
  return { starts_at: new Date(`${day}T${from}`).toISOString(), ends_at: new Date(`${until}T${to}`).toISOString() };
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const overlap = (a: { starts_at: string; ends_at: string }, b: { starts_at: string; ends_at: string }) =>
  Date.parse(a.starts_at) < Date.parse(b.ends_at) && Date.parse(b.starts_at) < Date.parse(a.ends_at);

/** What cannot both be true: one room or one person in two places at once, or a room outside its booking. */
export function sessionTrouble(session: Session, { sessions, bookings }: Service, name: (id: string) => string): string[] {
  const found: string[] = [];
  for (const other of sessions) {
    if (other.id === session.id || !overlap(session, other)) continue;
    if (session.place && same(session.place, other.place)) found.push(`${session.place} is also used for "${other.title}" then.`);
    if (session.lead_id && session.lead_id === other.lead_id) found.push(`${name(session.lead_id)} also runs "${other.title}" then.`);
  }
  const booked = bookings.filter((one) => one.project_id === session.project_id && one.stage === 'confirmed' && session.place && same(one.place, session.place));
  if (booked.length > 0 && !booked.some((one) => Date.parse(one.starts_at!) <= Date.parse(session.starts_at) && Date.parse(one.ends_at!) >= Date.parse(session.ends_at))) {
    found.push(`${session.place} is not booked for all of this time.`);
  }
  return found;
}

/** Two events of this club in one place at one time. What others booked, the app cannot know. */
export const bookingTrouble = (booking: Booking, bookings: Booking[]): Booking | undefined =>
  booking.starts_at === null || booking.stage === 'declined' ? undefined : bookings.find((other) =>
    other.id !== booking.id && other.stage !== 'declined' && other.starts_at !== null && same(other.place, booking.place)
    && overlap(booking as { starts_at: string; ends_at: string }, other as { starts_at: string; ends_at: string }));

/** Several things can be on at once. Next are all that start together at the earliest time to come. */
export function nowAndNext(sessions: Session[], now: number): { on: Session[]; next: Session[] } {
  const on = sessions.filter((one) => Date.parse(one.starts_at) <= now && now < Date.parse(one.ends_at));
  const coming = sessions.filter((one) => Date.parse(one.starts_at) > now);
  const first = Math.min(...coming.map((one) => Date.parse(one.starts_at)));
  return { on, next: coming.filter((one) => Date.parse(one.starts_at) === first) };
}

export type LoanState = 'late' | 'today' | 'out' | 'back' | 'short';
export function loanState(loan: Loan, today = getTodayIsoDate()): LoanState {
  if (loan.returned_on) return loan.returned < loan.quantity ? 'short' : 'back';
  if (loan.due_on < today) return 'late';
  return loan.due_on === today ? 'today' : 'out';
}
