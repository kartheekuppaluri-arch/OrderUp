import { describe, expect, it } from 'vitest';
import type { Order, Project } from '@/types';
import { agendaDays, monthGrid, shiftMonth } from './agenda';
import { layOutPrepSheet, PREP_COLUMNS } from './prepSheet';
import { tasteTest } from './tasteTest';

const order = (id: string, extra: Partial<Order> = {}): Order => ({
  id, ticketNumber: id, title: id, description: '', projectId: 'p', assigneeId: 'm', status: 'todo',
  priority: 'medium', dueDate: '2027-02-01', createdAt: '', updatedAt: '', ...extra,
});
const project: Project = {
  id: 'p', name: 'HackNight', description: '', category: 'Event', status: 'active', startDate: '2027-01-10',
  deadline: '2027-02-10', isOutdoorEvent: false, createdAt: '', updatedAt: '',
};
const taste = (orders: Order[], extra: Partial<Parameters<typeof tasteTest>[0]> = {}) =>
  tasteTest({ project, orders, leads: ['Maya'], schedule: { holidays: [], closedDates: [] }, holidays: 'ok', today: '2027-01-20', ...extra });
const state = (tastes: ReturnType<typeof taste>, id: string) => tastes.find((one) => one.id === id)?.state;

describe('the taste test', () => {
  const messy = [
    order('free', { assigneeId: null }), order('offered', { isOffered: true }), order('late', { dueDate: '2027-01-02' }),
    order('held', { dueDate: '2027-01-02', excused: true, isBlocked: true }), order('pass', { status: 'in-progress', atPass: true }),
    order('undated', { dueDate: null }), order('after', { dueDate: '2027-02-11' }),
    order('first', { dueDate: '2027-01-25', waitsFor: [{ id: 'w', orderId: 'free' }] }),
  ];
  it('names the orders behind each failure, and always offers something to do', () => {
    const tastes = taste(messy, { leads: [], holidays: 'error' });
    const behind = Object.fromEntries(tastes.map((one) => [one.id, one.orders.map((found) => found.id)]));
    expect(behind).toMatchObject({
      owned: ['free', 'offered'], burnt: ['late'], missing: ['held'], pass: ['pass'], dated: ['undated'], 'in-time': ['after'], sequence: ['first'],
    });
    for (const one of tastes) {
      expect(one.evidence).not.toBe('');
      if (one.state !== 'passed') expect(one.action?.label, one.id).toBeTruthy();
    }
    expect(tastes[0].state).toBe('failed');
  });
  it('passes a well planned event, and says what it cannot know', () => {
    const tastes = taste([order('a'), order('b', { status: 'served', dueDate: '2027-01-02' })]);
    expect(tastes.filter((one) => one.state === 'failed')).toEqual([]);
    expect(state(tastes, 'place')).toBe('unknown');
    expect(state(taste([], {}), 'planned')).toBe('unknown');
    expect(taste([]).some((one) => one.id === 'burnt')).toBe(false);
  });
  it('fails a closed day, and does not call a day good when holidays could not be read', () => {
    const closedDates = [{ id: 'c', label: 'Exams', kind: 'exams' as const, startDate: '2027-02-08', endDate: '2027-02-12' }];
    expect(state(taste([], { schedule: { holidays: [], closedDates } }), 'day')).toBe('failed');
    expect(state(taste([], { holidays: 'loading' }), 'day')).toBe('unknown');
  });
});

describe('the prep sheet', () => {
  const stations = [{ id: 's', name: 'Stage' }, { id: 'f', name: 'Food' }];
  it('puts tickets in their station, ending on the day they are due, and never off the sheet', () => {
    const sheet = layOutPrepSheet(project, [
      order('old', { dueDate: '2026-12-01' }), order('stage', { stationId: 's' }), order('day', { dueDate: '2027-02-10', stationId: 'gone' }),
      order('after', { dueDate: '2027-03-10' }), order('none', { dueDate: null }), order('other', { projectId: 'q' }),
    ], stations, '2027-01-20');
    expect(sheet.rows.map((row) => [row.name, row.tickets.map((one) => one.order.id)])).toEqual([
      ['Stage', ['stage']], ['No station', ['old', 'day', 'after']],
    ]);
    const all = sheet.rows.flatMap((row) => row.tickets);
    for (const one of all) {
      expect(one.from).toBeGreaterThanOrEqual(1);
      expect(one.to).toBeLessThanOrEqual(PREP_COLUMNS + 1);
    }
    expect(all.find((one) => one.order.id === 'day')!.to).toBe(PREP_COLUMNS + 1);
    expect(sheet.undated.map((one) => one.id)).toEqual(['none']);
    expect(sheet.tear).toBeGreaterThan(0);
    expect(sheet.tear).toBeLessThan(1);
  });
  it('has no tear once the event is over, and survives an event that is today', () => {
    expect(layOutPrepSheet(project, [], [], '2027-02-11').tear).toBeNull();
    expect(layOutPrepSheet({ ...project, startDate: '2027-02-10' }, [], [], '2027-02-10').tear).toBe(1);
  });
});

describe('the calendar', () => {
  it('lays out whole weeks from Monday, across a new year and a leap day', () => {
    const grid = monthGrid('2027-01');
    expect(grid[0][0]).toBe('2026-12-28');
    expect(grid.flat()).toHaveLength(35);
    expect(monthGrid('2028-02').flat()).toContain('2028-02-29');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
  });
  it('shows events and open deadlines, and only mine when asked', () => {
    const orders = [order('a'), order('b', { assigneeId: 'x' }), order('c', { status: 'served' }), order('d', { projectId: 'archived' })];
    const days = agendaDays([project, { ...project, id: 'archived', status: 'archived' }], orders);
    expect(days.get('2027-02-01')!.orders.map((one) => one.id)).toEqual(['a', 'b']);
    expect(days.get('2027-02-10')!.events).toHaveLength(1);
    expect(agendaDays([project], orders, 'm').get('2027-02-01')!.orders.map((one) => one.id)).toEqual(['a']);
  });
});
