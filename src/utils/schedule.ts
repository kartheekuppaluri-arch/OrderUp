import type { ClosedDate, Order, Project } from '@/types';
import type { PublicHoliday } from '@/services/holidayService';
import { formatShortDate, getTodayIsoDate, isValidIsoDate } from './dateUtils';
import type { ReadinessInsight } from './intelligence';

/** Everything that can make a day a bad one to rely on. Only ever used to warn, never to reschedule. */
export interface ScheduleContext {
  holidays: PublicHoliday[];
  closedDates: ClosedDate[];
}

export interface DateFlag {
  kind: 'closed' | 'holiday' | 'weekend';
  label: string;
  /** Worth a mark on the board. Weekends and regional holidays are mentioned only in detail views. */
  strong: boolean;
}

export interface NearbyDate {
  key: string;
  label: string;
  startDate: string;
  endDate: string;
  kind: 'closed' | 'holiday';
  regional: boolean;
}

export function shiftIsoDate(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return getTodayIsoDate(new Date(y, m - 1, d + days));
}

function dayNumber(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
}

export const daysBetween = (from: string, to: string) => dayNumber(to) - dayNumber(from);

function weekdayOf(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}

export const isWeekend = (iso: string) => [0, 6].includes(weekdayOf(iso));

export function formatDateRange(startDate: string, endDate: string): string {
  if (startDate === endDate) return formatShortDate(startDate);
  // One year is enough when both days share it
  const start =
    startDate.slice(0, 4) === endDate.slice(0, 4)
      ? formatShortDate(startDate).split(',')[0]
      : formatShortDate(startDate);
  return `${start} – ${formatShortDate(endDate)}`;
}

/** What is special about a date, most serious first. */
export function getDateFlags(iso: string | null, context: ScheduleContext): DateFlag[] {
  if (!iso || !isValidIsoDate(iso)) return [];
  const closed = context.closedDates
    .filter((entry) => entry.startDate <= iso && iso <= entry.endDate)
    .map((entry): DateFlag => ({ kind: 'closed', label: entry.label, strong: true }));
  const onDate = context.holidays.filter((holiday) => holiday.date === iso);
  const holidays = onDate
    .filter((holiday) => holiday.nationwide)
    .map((holiday): DateFlag => ({
      kind: 'holiday',
      label: holiday.tentative ? `${holiday.name} (date may change)` : holiday.name,
      strong: true,
    }));
  // One day can be five festivals in five states: say so once
  const regional = onDate.filter((holiday) => !holiday.nationwide);
  if (regional.length > 0) {
    const others = regional.length > 1 ? ` and ${regional.length - 1} more` : '';
    holidays.push({
      kind: 'holiday',
      label: `${regional[0].name}${others} (some regions)`,
      strong: false,
    });
  }
  const weekend: DateFlag[] = isWeekend(iso)
    ? [{ kind: 'weekend', label: weekdayOf(iso) === 6 ? 'Saturday' : 'Sunday', strong: false }]
    : [];
  return [...closed, ...holidays, ...weekend];
}

export interface RunUp {
  daysLeft: number;
  /** Days before the event that are not a weekend, a nationwide holiday or a closed date. */
  usableDays: number;
  /** Ordinary weekdays taken away by holidays and closed dates. */
  lostDays: number;
}

/** Counts from today up to the day before the event. */
export function getRunUp(
  eventDate: string,
  context: ScheduleContext,
  todayIso: string = getTodayIsoDate(),
): RunUp {
  const daysLeft = Math.max(0, daysBetween(todayIso, eventDate));
  let usableDays = 0;
  let lostDays = 0;
  // A year is plenty, and keeps a mistyped far-off date from counting forever
  for (let day = 0; day < Math.min(daysLeft, 366); day += 1) {
    const date = shiftIsoDate(todayIso, day);
    if (isWeekend(date)) continue;
    if (getDateFlags(date, context).some((flag) => flag.strong)) lostDays += 1;
    else usableDays += 1;
  }
  return { daysLeft, usableDays, lostDays };
}

/** Holidays and closed dates within a week either side of the event. */
export function getNearbyDates(
  eventDate: string,
  context: ScheduleContext,
  radius = 7,
): NearbyDate[] {
  const from = shiftIsoDate(eventDate, -radius);
  const to = shiftIsoDate(eventDate, radius);
  return [
    ...context.closedDates.map((entry): NearbyDate => ({
      key: entry.id,
      label: entry.label,
      startDate: entry.startDate,
      endDate: entry.endDate,
      kind: 'closed',
      regional: false,
    })),
    ...context.holidays.map((holiday): NearbyDate => ({
      key: `${holiday.date}-${holiday.name}`,
      label: holiday.tentative ? `${holiday.name} (date may change)` : holiday.name,
      startDate: holiday.date,
      endDate: holiday.date,
      kind: 'holiday',
      regional: !holiday.nationwide,
    })),
  ]
    .filter((entry) => entry.startDate <= to && entry.endDate >= from)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
}

export interface DeadlineClash {
  order: Order;
  flags: DateFlag[];
}

/** Open orders, not yet late, whose deadline lands on a flagged date. */
export function getDeadlineClashes(
  orders: Order[],
  context: ScheduleContext,
  todayIso: string = getTodayIsoDate(),
): DeadlineClash[] {
  return orders
    .filter((order) => order.status !== 'served' && order.dueDate !== null && order.dueDate >= todayIso)
    .map((order) => ({ order, flags: getDateFlags(order.dueDate, context) }))
    .filter((clash) => clash.flags.length > 0)
    .sort((a, b) => (a.order.dueDate ?? '').localeCompare(b.order.dueDate ?? ''));
}

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/**
 * Schedule warnings for Kitchen Intelligence. They explain deadline pressure in words and leave the
 * readiness score alone, so the published formula stays true.
 */
export function buildScheduleInsights(
  projects: Project[],
  allOrders: Order[],
  context: ScheduleContext,
  todayIso: string = getTodayIsoDate(),
): ReadinessInsight[] {
  const insights: ReadinessInsight[] = [];
  const live = projects.filter((p) => p.status === 'active' || p.status === 'planning');
  const ids = new Set(live.map((p) => p.id));
  const orders = allOrders.filter((order) => ids.has(order.projectId));

  for (const project of live) {
    if (project.deadline < todayIso) continue;
    const flag = getDateFlags(project.deadline, context).find((item) => item.strong);
    if (flag) {
      insights.push({
        id: `event-on-closed-day-${project.id}`,
        severity: 'warning',
        title: `${project.name} lands on ${flag.label}`,
        explanation: `${formatShortDate(project.deadline)} is ${
          flag.kind === 'closed' ? 'marked as closed for your club' : 'a public holiday'
        }. Rooms, staff and guests may not be available.`,
        suggestedAction: 'Check the venue is open that day, or pick another date.',
        linkTo: '/app',
      });
    }
  }

  const clashes = getDeadlineClashes(orders, context, todayIso);
  const strong = clashes.filter((clash) => clash.flags.some((flag) => flag.strong));
  if (strong.length > 0) {
    const [{ order, flags }] = strong;
    insights.push({
      id: 'deadlines-on-holidays',
      severity: 'warning',
      title: `${plural(strong.length, 'deadline falls', 'deadlines fall')} on a holiday or closed date`,
      explanation: `"${order.title}" (${order.ticketNumber}) is due ${formatShortDate(order.dueDate)}: ${flags[0].label}.`,
      suggestedAction: 'Finish these a day early, or move the deadline yourself.',
      linkTo: '/app/kitchen',
    });
  }

  if (live.length === 1) {
    const [project] = live;
    const open = orders.filter((order) => order.status !== 'served').length;
    const { daysLeft, usableDays, lostDays } = getRunUp(project.deadline, context, todayIso);
    if (open > 0 && lostDays > 0 && daysLeft <= 21) {
      insights.push({
        id: 'short-run-up',
        severity: open > usableDays ? 'warning' : 'info',
        title: `${plural(usableDays, 'working day')} left, not ${daysLeft}`,
        explanation: `Weekends, holidays and closed dates take up the rest, with ${plural(open, 'order')} still open.`,
        suggestedAction: 'Plan the work around the days your crew really has.',
        linkTo: '/app/kitchen',
      });
    }
  }

  const weekendOnly = clashes.length - strong.length;
  if (weekendOnly > 0) {
    insights.push({
      id: 'weekend-deadlines',
      severity: 'info',
      title: `${plural(weekendOnly, 'deadline falls', 'deadlines fall')} on a weekend`,
      explanation: 'Fine if your crew works weekends. Offices, printers and vendors often do not.',
      suggestedAction: 'Check anything that depends on someone outside the club.',
      linkTo: '/app/kitchen',
    });
  }
  return insights;
}
