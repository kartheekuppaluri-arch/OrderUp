import type { Order } from '@/types';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Returns today's date in local YYYY-MM-DD format to avoid UTC timezone off-by-one issues.
 */
export function getTodayIsoDate(referenceDate: Date = new Date()): string {
  const year = referenceDate.getFullYear();
  const month = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const day = String(referenceDate.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysToIsoDate(days: number, referenceDate: Date = new Date()): string {
  const date = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate() + days,
  );
  return getTodayIsoDate(date);
}

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const parsed = new Date(y, m - 1, d);
  return (
    parsed.getFullYear() === y &&
    parsed.getMonth() === m - 1 &&
    parsed.getDate() === d
  );
}

export function isOrderOverdue(
  order: Pick<Order, 'dueDate' | 'status'>,
  todayIso: string = getTodayIsoDate(),
): boolean {
  if (order.status === 'served') return false;
  if (!order.dueDate || !isValidIsoDate(order.dueDate)) return false;
  return order.dueDate < todayIso;
}

export function isOrderDueToday(
  order: Pick<Order, 'dueDate' | 'status'>,
  todayIso: string = getTodayIsoDate(),
): boolean {
  if (order.status === 'served') return false;
  if (!order.dueDate || !isValidIsoDate(order.dueDate)) return false;
  return order.dueDate === todayIso;
}

export type DeadlineBucket = 'overdue' | 'today' | 'upcoming' | 'none' | 'served';

export function getDeadlineBucket(
  order: Pick<Order, 'dueDate' | 'status'>,
  todayIso: string = getTodayIsoDate(),
): DeadlineBucket {
  if (order.status === 'served') return 'served';
  if (!order.dueDate || !isValidIsoDate(order.dueDate)) return 'none';
  if (order.dueDate < todayIso) return 'overdue';
  if (order.dueDate === todayIso) return 'today';
  return 'upcoming';
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatShortDate(isoDate: string | null): string {
  if (!isoDate || !isValidIsoDate(isoDate)) return 'No deadline';
  const [y, m, d] = isoDate.split('-').map(Number);
  const currentYear = new Date().getFullYear();
  const monthLabel = SHORT_MONTHS[m - 1] ?? '';
  if (y === currentYear) {
    return `${monthLabel} ${d}`;
  }
  return `${monthLabel} ${d}, ${y}`;
}

export function formatRelativeTimestamp(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return 'Just now';

  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  return formatShortDate(getTodayIsoDate(date));
}
