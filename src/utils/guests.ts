import { sheet } from './till';

export interface Question {
  id: string;
  label: string;
  kind: 'text' | 'choice';
  options?: string[];
  required?: boolean;
}
/** closed: not open, or not there. over: too late. full: no places and no waiting list. */
export type FormState = 'closed' | 'over' | 'open' | 'waiting' | 'full';
export interface GuestForm {
  project_id: string;
  revision: number;
  address: string;
  is_open: boolean;
  capacity: number;
  keeps_waiting_list: boolean;
  closes_at: string | null;
  intro: string;
  questions: Question[];
  contact: string;
  keep_days: number;
  state: FormState;
  going: number;
  waiting: number;
  inside: number;
}
export interface SignUps {
  /** Off until whoever runs this installation has legal advice on guests under 18. */
  on: boolean;
  forms: GuestForm[];
  past: Array<{ project_id: string; signed_up: number; came: number; cancelled: number; forgotten_at: string }>;
}
export interface Guest {
  id: string;
  number: number;
  name: string;
  email: string;
  answers: Record<string, string>;
  state: 'going' | 'waiting';
  signed_up_at: string;
  in_at: string | null;
}
export interface DoorPass {
  id: string;
  label: string;
  expires_at: string;
  ended: boolean;
  scans: number;
}
export interface GuestBook {
  guests: Guest[];
  cancelled: number;
  passes: DoorPass[];
}

export interface AboutEvent {
  event: string;
  club: string;
  date: string;
  place: string | null;
  contact: string;
  keep_days: number;
}
export type SignUpLook = { state: 'closed' } | (AboutEvent & { state: Exclude<FormState, 'closed'>; intro: string; questions: Question[] });
export type Ticket =
  | { state: 'unknown' }
  | (AboutEvent & {
      state: 'going' | 'waiting' | 'cancelled';
      name: string;
      number: number;
      code: string | null;
      ahead: number | null;
      sessions: Array<{ title: string; starts_at: string; place: string }>;
    });

export interface DoorLook {
  event: string;
  label: string;
  expires_at: string;
  inside: number;
  expected: number;
  sessions: Array<{ id: string; title: string; starts_at: string }>;
}
export interface ScanResult {
  result: 'in' | 'already' | 'waiting' | 'cancelled' | 'unknown';
  name?: string;
  number?: number;
  at?: string;
  check_in?: string | null;
  inside?: number;
}

/** A secret chosen on this device. The server keeps only its fingerprint. */
export const newSecret = () =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(30)))).replaceAll('+', '-').replaceAll('/', '_');

/** What was scanned, if it can be a ticket at all. Other codes are never sent anywhere. */
export const ticketIn = (text: string) => (/^[A-Za-z0-9_-]{24}$/.test(text.trim()) ? text.trim() : null);

/** One line per guest, safe to open as a spreadsheet. */
export const guestSheet = ({ guests }: GuestBook, questions: Question[]): string =>
  sheet([
    ['Number', 'Name', 'Email', 'Place', 'Came', ...questions.map(({ label }) => label)],
    ...guests.map((one) => [one.number, one.name, one.email, one.state === 'going' ? 'Has a place' : 'Waiting', one.in_at ? 'Yes' : 'No', ...questions.map(({ id }) => one.answers[id] ?? '')]),
  ]);
