import type { Order } from '@/types';
import { getTodayIsoDate, isOrderOverdue } from './dateUtils';

/** Orders this one still waits for. */
export function openWaits(order: Order, orders: Order[]): Order[] {
  const ids = new Set(order.waitsFor?.map((wait) => wait.orderId));
  return ids.size === 0 ? [] : orders.filter((one) => ids.has(one.id) && one.status !== 'served');
}

/** Unfinished orders that wait for this one. */
export const heldUpBy = (order: Order, orders: Order[]): Order[] =>
  orders.filter((one) => one.status !== 'served' && one.waitsFor?.some((wait) => wait.orderId === order.id));

/** Whether `other` already waits for `order`, directly or through others. Linking them back would be a circle. */
export function wouldCircle(order: Order, other: Order, orders: Order[]): boolean {
  const byId = new Map(orders.map((one) => [one.id, one]));
  const seen = new Set<string>();
  const ahead = [other.id];
  while (ahead.length > 0) {
    const id = ahead.pop()!;
    if (id === order.id) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    ahead.push(...(byId.get(id)?.waitsFor ?? []).map((wait) => wait.orderId));
  }
  return false;
}

/** Past its deadline with nobody having said in time that something was missing. */
export const isBurnt = (order: Order, today = getTodayIsoDate()): boolean =>
  isOrderOverdue(order, today) && !order.excused;
