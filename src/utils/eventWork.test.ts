import { describe, expect, it } from 'vitest';
import { changesBetween, toSnapshot, type KitchenRecord } from '@/data-layer/records';
import type { Order } from '@/types';
import { heldUpBy, isBurnt, openWaits, wouldCircle } from './eventWork';

const order = (id: string, extra: Partial<Order> = {}): Order => ({
  id, ticketNumber: id, title: id, description: '', projectId: 'p', assigneeId: null, status: 'todo',
  priority: 'medium', dueDate: null, createdAt: '', updatedAt: '', ...extra,
});
const waits = (...ids: string[]) => ids.map((orderId) => ({ id: `w-${orderId}`, orderId }));

describe('orders that wait', () => {
  const orders = [order('a', { waitsFor: waits('b', 'gone') }), order('b', { waitsFor: waits('c') }), order('c')];
  it('count only unserved orders that still exist', () => {
    expect(openWaits(orders[0], orders).map((one) => one.id)).toEqual(['b']);
    expect(openWaits(orders[0], [orders[0], order('b', { status: 'served' })])).toEqual([]);
    expect(heldUpBy(orders[2], orders).map((one) => one.id)).toEqual(['b']);
  });
  it('see a circle coming, however long', () => {
    expect(wouldCircle(orders[2], orders[0], orders)).toBe(true);
    expect(wouldCircle(orders[0], orders[2], orders)).toBe(false);
  });
});

it('held up in time is not burnt', () => {
  const late = order('a', { dueDate: '2027-01-01' });
  expect(isBurnt(late, '2027-01-02')).toBe(true);
  expect(isBurnt(late, '2027-01-01')).toBe(false);
  expect(isBurnt({ ...late, excused: true }, '2027-01-02')).toBe(false);
  expect(isBurnt({ ...late, status: 'served' }, '2027-01-02')).toBe(false);
});

describe('what is sent to the club', () => {
  const record = {
    club: { id: 'k', slug: 'k', name: 'K', description: '', holiday_country: null, holiday_region: null, closed_dates: [], promises_on: false, created_at: '', updated_at: '' },
    me: { id: 'm', role: 'owner', keys: [], leads: [] }, members: [], keys: [], leads: [], projects: [], templates: [], notices: [], activity: [],
    stations: [{ id: 's', name: 'Stage' }],
    orders: [1, 2].map((number) => ({
      id: `o${number}`, number, title: 'T', description: '', project_id: 'p', assignee_id: null, status: 'todo', priority: 'medium', due_date: null,
      is_offered: false, is_blocked: false, blocked_reason: null, blocked_note: null, blocked_at: null, created_by: null,
      station_id: null, needs_check: false, at_pass: false, excused: false, promise: null, created_at: '', updated_at: '',
    })),
    checks: [{ id: 'c1', order_id: 'o1', text: 'Call', done: false }],
    links: [{ id: 'l1', order_id: 'o1', waits_for: 'o2' }],
  } as KitchenRecord;
  const before = toSnapshot(record, 'all');
  const withFirst = (change: Partial<Order>) => ({
    ...before, orders: before.orders.map((one) => (one.id === 'o1' ? { ...one, ...change } : one)),
  });

  it('is nothing when nothing changed', () => {
    expect(changesBetween(before, toSnapshot(structuredClone(record), 'all'))).toEqual([]);
  });
  it('is one tick, not the whole order', () => {
    const after = withFirst({ checks: [{ id: 'c1', text: 'Call', done: true }] });
    expect(changesBetween(before, after)).toEqual([{ entity: 'check', id: 'c1', op: 'update', set: { done: true }, was: { done: false } }]);
  });
  it('makes an order before the lines and links that belong to it', () => {
    const made = order('o3', { checks: [{ id: 'c2', text: 'New', done: false }], waitsFor: waits('o2') });
    expect(changesBetween(before, { ...before, orders: [made, ...before.orders] }).map((one) => one.entity)).toEqual(['order', 'check', 'link']);
  });
  it('leaves the lines of a deleted order to the server', () => {
    const after = { ...before, orders: before.orders.slice(1) };
    expect(changesBetween(before, after)).toEqual([{ entity: 'order', id: 'o1', op: 'remove' }]);
  });
  it('removes a station by itself', () => {
    const after = { ...before, workspace: { ...before.workspace, stations: [] } };
    expect(changesBetween(before, after)).toEqual([{ entity: 'station', id: 's', op: 'remove' }]);
  });
});
