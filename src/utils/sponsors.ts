import type { Order } from '@/types';
import { formatShortDate, getTodayIsoDate } from './dateUtils';
import { formatPaise } from './till';

export type Stage = 'idea' | 'asked' | 'talking' | 'pledged' | 'declined';
export const STAGES: Stage[] = ['idea', 'asked', 'talking', 'pledged', 'declined'];
export const STAGE_LABEL: Record<Stage, string> = {
  idea: 'Worth asking',
  asked: 'Asked',
  talking: 'Talking',
  pledged: 'Pledged',
  declined: 'Said no',
};

interface Row {
  id: string;
  revision: number;
}
export interface Company extends Row {
  name: string;
  industry: string;
  website: string;
  notes: string;
}
export interface Contact extends Row {
  company_id: string;
  name: string;
  role: string;
  email: string;
  phone: string;
}
export interface Sponsorship extends Row {
  company_id: string;
  project_id: string | null;
  stage: Stage;
  package: string;
  estimated_paise: number | null;
  pledged_paise: number | null;
  in_kind: string;
  expected_on: string | null;
  owner_id: string | null;
  next_step: string;
  follow_up_on: string | null;
  lost_reason: string;
}
export interface SponsorPromise extends Row {
  sponsorship_id: string;
  order_id: string;
  text: string;
  due_on: string | null;
  proof: string;
}
export interface Sponsors {
  companies: Company[];
  contacts: Contact[];
  sponsorships: Sponsorship[];
  promises: SponsorPromise[];
  touches: Array<{ id: string; company_id: string; author_id: string | null; happened_on: string; body: string }>;
  files: Array<{ id: string; sponsorship_id: string; promise_id: string | null; path: string; name: string }>;
  /** Entries of the ledger, reversed ones included. */
  received: Array<{ sponsorship_id: string; amount_paise: number; on: string }>;
  history: Array<{ id: number; about: string; text: string; actor_id: string | null; at: string }>;
}

export const receivedFor = (sponsorship: string, received: Sponsors['received']): number =>
  received.filter((one) => one.sponsorship_id === sponsorship).reduce((total, one) => total + one.amount_paise, 0);

/** Three different things. They are shown side by side and never added to each other. */
export function sponsorMoney({ sponsorships, received }: Pick<Sponsors, 'sponsorships' | 'received'>) {
  const open = sponsorships.filter((one) => one.stage === 'asked' || one.stage === 'talking' || one.stage === 'idea');
  return {
    hopedFor: open.reduce((total, one) => total + (one.estimated_paise ?? 0), 0),
    pledged: sponsorships.filter((one) => one.stage === 'pledged').reduce((total, one) => total + (one.pledged_paise ?? 0), 0),
    received: received.reduce((total, one) => total + one.amount_paise, 0),
  };
}

export interface Standing {
  state: 'kept' | 'open' | 'at-risk';
  why: string;
}

/** Read off the order that keeps the promise, so it cannot say something else than the board. */
export function standingOf(promise: SponsorPromise, orders: Order[], today = getTodayIsoDate()): Standing {
  const order = orders.find((one) => one.id === promise.order_id);
  if (!order) return { state: 'at-risk', why: 'Its order was deleted. Nobody is working on this.' };
  if (order.status === 'served') return { state: 'kept', why: 'The order is served.' };
  if (promise.due_on && promise.due_on < today) return { state: 'at-risk', why: `It was promised for ${formatShortDate(promise.due_on)}.` };
  if (order.dueDate && order.dueDate < today) return { state: 'at-risk', why: `The order was due ${formatShortDate(order.dueDate)}.` };
  if (order.isBlocked) return { state: 'at-risk', why: "The order is 86'd: something is missing." };
  if (promise.due_on && order.dueDate && order.dueDate > promise.due_on) {
    return { state: 'at-risk', why: `The order is due ${formatShortDate(order.dueDate)}, after the day it was promised for.` };
  }
  return { state: 'open', why: order.assigneeId ? 'Someone is on it.' : 'Nobody has taken the order yet.' };
}

/** Open talks whose next step is due, the longest waiting first. */
export const dueFollowUps = (sponsorships: Sponsorship[], today = getTodayIsoDate()): Sponsorship[] =>
  sponsorships
    .filter((one) => one.follow_up_on !== null && one.follow_up_on <= today && one.stage !== 'declined')
    .sort((a, b) => a.follow_up_on!.localeCompare(b.follow_up_on!));

/** "ACME Pvt. Ltd." and "Acme" are likely the same company. */
const bare = (name: string) =>
  name.toLowerCase().replaceAll(/\b(pvt|private|ltd|limited|llp|inc|co|company|the|india)\b/g, '').replaceAll(/[^\p{L}\p{N}]/gu, '');
export const similarCompany = (name: string, companies: Company[]): Company | undefined =>
  bare(name) ? companies.find((one) => bare(one.name) === bare(name)) : undefined;

/** What the club can send to one sponsor. Plain text, so it fits into any email. */
export function sponsorReport({ club, company, sponsorship, event, promises, orders, received }: {
  club: string;
  company: Company;
  sponsorship: Sponsorship;
  event: string;
  promises: SponsorPromise[];
  orders: Order[];
  received: number;
}): string {
  const gave = [received > 0 && formatPaise(received), sponsorship.in_kind].filter(Boolean).join(' and ');
  const lines = promises.map((promise) => {
    const { state } = standingOf(promise, orders);
    return `- ${promise.text}: ${state === 'kept' ? 'done' : 'not done yet'}${promise.proof ? ` (${promise.proof})` : ''}`;
  });
  return [
    `${club}: report for ${company.name}`, `Event: ${event}`, ...(gave ? [`With thanks for ${gave}.`] : []), '',
    'What we promised:', ...(lines.length > 0 ? lines : ['- Nothing was written down.']), '',
  ].join('\n');
}
