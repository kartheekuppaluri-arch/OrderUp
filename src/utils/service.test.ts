import { expect, it } from 'vitest';
import { bookingTrouble, dayOf, loanState, nowAndNext, sessionTrouble, spanOf, timeOf, type Booking, type Loan, type Session } from './service';

const DAY = '2027-02-10';
const session = (title: string, from: string, to: string, more: Partial<Session> = {}): Session =>
  ({ id: title, revision: 1, project_id: 'p', title, place: '', lead_id: null, notes: '', ...spanOf(DAY, from, to), ...more });
const booking = (from: string, to: string, more: Partial<Booking> = {}): Booking =>
  ({ id: 'b', revision: 1, project_id: 'p', place: 'Main Hall', stage: 'confirmed', capacity: null, access: '', proof: 'mail', next_step: '', follow_up_on: null, owner_id: null, ...spanOf(DAY, from, to), ...more });
const trouble = (one: Session, sessions: Session[], bookings: Booking[] = []) => sessionTrouble(one, { sessions: [one, ...sessions], bookings, loans: [] }, () => 'Maya');

it('keeps the time that was written, also past midnight', () => {
  const late = spanOf(DAY, '21:00', '01:00');
  expect([dayOf(late.starts_at), timeOf(late.starts_at), dayOf(late.ends_at), timeOf(late.ends_at)]).toEqual([DAY, '21:00', '2027-02-11', '01:00']);
});

it('notices one room or one person in two places, but not back to back', () => {
  const talk = session('Talk', '10:00', '11:00', { place: 'Main hall', lead_id: 'm' });
  expect(trouble(talk, [session('Next', '11:00', '12:00', { place: 'Main hall', lead_id: 'm' })])).toEqual([]);
  expect(trouble(talk, [session('Lab', '10:30', '12:00', { place: ' main HALL', lead_id: 'm' })])).toEqual(['Main hall is also used for "Lab" then.', 'Maya also runs "Lab" then.']);
  expect(trouble(talk, [session('Elsewhere', '10:30', '12:00')])).toEqual([]);
});

it('notices a session outside the hours its room is booked for', () => {
  const talk = session('Talk', '10:00', '11:00', { place: 'Main hall' });
  expect(trouble(talk, [], [booking('09:00', '12:00')])).toEqual([]);
  expect(trouble(talk, [], [booking('10:30', '12:00')])).toEqual(['Main hall is not booked for all of this time.']);
  expect(trouble(talk, [], [booking('10:30', '12:00', { stage: 'asked' })])).toEqual([]);
});

it('notices two events of the club in one place at once', () => {
  const mine = booking('09:00', '12:00');
  expect(bookingTrouble(mine, [mine, booking('11:00', '13:00', { id: 'c', project_id: 'q' })])?.id).toBe('c');
  expect(bookingTrouble(mine, [mine, booking('11:00', '13:00', { id: 'c', stage: 'declined' })])).toBeUndefined();
  expect(bookingTrouble(mine, [mine, booking('12:00', '13:00', { id: 'c' })])).toBeUndefined();
});

it('knows what is on and what is next', () => {
  const all = [session('A', '09:00', '10:00'), session('B', '09:30', '11:00'), session('C', '11:00', '12:00'), session('D', '11:00', '12:30'), session('E', '13:00', '14:00')];
  const at = (time: string) => { const { on, next } = nowAndNext(all, new Date(`${DAY}T${time}`).getTime()); return [on.map((one) => one.title).join(''), next.map((one) => one.title).join('')]; };
  expect(at('08:00')).toEqual(['', 'A']);
  expect(at('09:45')).toEqual(['AB', 'CD']);
  expect(at('10:00')).toEqual(['B', 'CD']);
  expect(at('12:45')).toEqual(['', 'E']);
  expect(at('14:00')).toEqual(['', '']);
});

it('borrowed things are late only until they are back', () => {
  const loan = (more: Partial<Loan>) => loanState({ quantity: 4, returned: 0, returned_on: null, due_on: DAY, ...more } as Loan, DAY);
  expect([loan({}), loan({ due_on: '2027-02-09' }), loan({ due_on: '2027-02-11' }), loan({ returned: 4, returned_on: DAY, due_on: '2027-01-01' }), loan({ returned: 3, returned_on: DAY })])
    .toEqual(['today', 'late', 'out', 'back', 'short']);
});
