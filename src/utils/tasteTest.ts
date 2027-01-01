import type { EventTab } from '@/components/events/EventDetailsModal';
import type { HolidayStatus } from '@/hooks/useSchedule';
import type { Order, Project } from '@/types';
import { formatShortDate, getTodayIsoDate } from './dateUtils';
import { isBurnt, openWaits } from './eventWork';
import type { Booking } from './service';
import { getDateFlags, type ScheduleContext } from './schedule';

/** unknown: nobody has told the app, so it cannot say. That is never counted as good. */
export type TasteState = 'passed' | 'failed' | 'unknown';

export interface Taste {
  id: string;
  question: string;
  state: TasteState;
  /** What was looked at and what was found. */
  evidence: string;
  /** The orders behind it, so each can be opened. */
  orders: Order[];
  /** What to do about it. Always there unless the check passed. */
  action?: { label: string; order?: string; tab?: EventTab; page?: 'people' | 'kitchen' };
}

interface TasteInput {
  project: Project;
  /** Every order of the club: an event can wait for work done elsewhere. */
  orders: Order[];
  leads: string[];
  schedule: ScheduleContext;
  holidays: HolidayStatus;
  /** Places asked for, for any event. */
  bookings?: Booking[];
  today?: string;
}

const count = (orders: Order[]) => `${orders.length} order${orders.length === 1 ? '' : 's'}`;

/** Yes always means ready. Separate checks with their proof. There is no total on purpose: one score would hide which part is not ready. */
export function tasteTest({ project, orders: all, leads, schedule, holidays, bookings = [], today = getTodayIsoDate() }: TasteInput): Taste[] {
  const orders = all.filter((order) => order.projectId === project.id);
  const open = orders.filter((order) => order.status !== 'served');

  /** A check over the open orders that passes when none of them is found wanting. */
  const over = (id: string, question: string, bad: Order[], good: string, found: string, action: string): Taste =>
    bad.length === 0
      ? { id, question, state: 'passed', evidence: good, orders: [] }
      : { id, question, state: 'failed', evidence: `${count(bad)} ${found}`, orders: bad, action: { label: action, order: bad[0].id } };

  const free = open.filter((order) => order.assigneeId === null || order.isOffered);
  const clashing = open.filter((order) =>
    openWaits(order, all).some((other) => order.dueDate && other.dueDate && other.dueDate > order.dueDate),
  );
  const dayOff = getDateFlags(project.deadline, schedule).find((flag) => flag.strong);
  const holidaysKnown = holidays === 'ok' || holidays === 'stale';
  const where = project.venue?.name ?? project.location;
  const asked = bookings.filter((one) => one.project_id === project.id && one.stage !== 'declined');
  const booked = asked.filter((one) => one.stage === 'confirmed');
  const places = (list: Booking[]) => list.map((one) => one.place).join(', ');

  const tastes: Taste[] = [
    orders.length === 0
      ? {
          id: 'planned',
          question: 'Is the work written down?',
          state: 'unknown',
          evidence: 'There are no orders for this event, so nothing below can be checked against them.',
          orders: [],
          action: { label: 'Write the first order', page: 'kitchen' },
        }
      : {
          id: 'planned',
          question: 'Is the work written down?',
          state: 'passed',
          evidence: `${count(orders)}, ${orders.length - open.length} served.`,
          orders: [],
        },
    ...(orders.length === 0
      ? []
      : [
          over('owned', 'Does somebody have every order?', free, 'Every open order has someone who said yes.', 'nobody has said yes to.', 'Find someone'),
          over('burnt', 'Is everything still on time?', open.filter((order) => isBurnt(order, today)), 'No open order is past its deadline.', 'past the deadline.', 'Rescue the first one'),
          over('missing', 'Does everyone have what they need?', open.filter((order) => order.isBlocked), "Nothing is 86'd.", "86'd, waiting for something.", 'See what is missing'),
          over('pass', 'Has finished work been checked?', open.filter((order) => order.atPass), 'Nothing waits on The Pass.', 'on The Pass, waiting for a second look.', 'Look at it'),
          over('dated', 'Does every order have a date?', open.filter((order) => !order.dueDate), 'Every open order has a deadline.', 'without a deadline, so nobody can see it coming late.', 'Give it a date'),
          over(
            'in-time',
            'Is everything due before the event?',
            open.filter((order) => order.dueDate !== null && order.dueDate > project.deadline),
            'Every deadline is on or before the event.',
            `due after the event on ${formatShortDate(project.deadline)}.`,
            'Move the date',
          ),
          over('sequence', 'Do the dates follow what waits for what?', clashing, 'No order is due before something it waits for.', 'due before something still needed for it.', 'Sort out the dates'),
        ]),
    {
      id: 'led',
      question: 'Is someone leading it?',
      state: leads.length > 0 ? 'passed' : 'failed',
      evidence: leads.length > 0 ? `${leads.join(', ')}.` : 'No event lead has been chosen. Organisers decide everything for now.',
      orders: [],
      action: leads.length > 0 ? undefined : { label: 'Choose a lead', page: 'people' },
    },
    asked.length > 0
      ? {
          id: 'place',
          question: 'Is the place booked?',
          state: booked.length > 0 ? 'passed' : 'failed',
          evidence: booked.length > 0
            ? `${places(booked)}. ${booked[0].proof}.`.replace('..', '.')
            : `${places(asked)}. Nobody there has said yes yet.`,
          orders: [],
        }
      : {
      id: 'place',
      question: 'Is there a place for it?',
      state: where ? 'passed' : 'unknown',
      evidence: where ? `${where}. Whether it is booked is not something the app can see.` : 'No venue has been written down.',
      orders: [],
      action: where ? undefined : { label: 'Add the venue', tab: 'venue' },
    },
    {
      id: 'day',
      question: 'Is it a good day?',
      state: dayOff ? 'failed' : holidaysKnown ? 'passed' : 'unknown',
      evidence: dayOff
        ? `${formatShortDate(project.deadline)} is ${dayOff.label}. Rooms, staff and guests may not be available.`
        : holidaysKnown
          ? `${formatShortDate(project.deadline)} is not a public holiday or one of your closed dates.`
          : 'Public holidays could not be checked. It is not one of your own closed dates.',
      orders: [],
      action: dayOff || !holidaysKnown ? { label: 'Check the date', tab: 'schedule' } : undefined,
    },
    {
      id: 'sign-up',
      question: 'Can people sign up?',
      state: project.registration ? 'passed' : 'unknown',
      evidence: project.registration
        ? 'A sign-up link is saved. Open it once yourself to see that it still works.'
        : 'No sign-up link has been saved. That is fine if this event does not need one.',
      orders: [],
      action: project.registration ? undefined : { label: 'Add the link', tab: 'registration' },
    },
  ];
  const rank: Record<TasteState, number> = { failed: 0, unknown: 1, passed: 2 };
  return tastes.sort((a, b) => rank[a.state] - rank[b.state]);
}
