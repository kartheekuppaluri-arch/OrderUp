import type { Order, Project } from '@/types';
import { shiftIsoDate } from './schedule';

export interface AgendaDay {
  date: string;
  events: Project[];
  orders: Order[];
}

const live = (project: Project) => project.status !== 'archived';

/** Events and the deadlines of open orders, by day. */
export function agendaDays(projects: Project[], orders: Order[], mine: string | null = null): Map<string, AgendaDay> {
  const days = new Map<string, AgendaDay>();
  const on = (date: string) => {
    if (!days.has(date)) days.set(date, { date, events: [], orders: [] });
    return days.get(date)!;
  };
  const shown = new Set(projects.filter(live).map((project) => project.id));
  for (const project of projects) if (live(project)) on(project.deadline).events.push(project);
  for (const order of orders) {
    if (order.status === 'served' || !order.dueDate || !shown.has(order.projectId)) continue;
    if (mine && order.assigneeId !== mine) continue;
    on(order.dueDate).orders.push(order);
  }
  return days;
}

/** The weeks of a month, Monday first, including the days around it that complete them. `month` is YYYY-MM. */
export function monthGrid(month: string): string[][] {
  const [year, number] = month.split('-').map(Number);
  const first = `${month}-01`;
  const weekday = (new Date(year, number - 1, 1).getDay() + 6) % 7;
  const length = new Date(year, number, 0).getDate();
  const weeks = Math.ceil((weekday + length) / 7);
  return Array.from({ length: weeks }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => shiftIsoDate(first, week * 7 + day - weekday)),
  );
}

export function shiftMonth(month: string, by: number): string {
  const [year, number] = month.split('-').map(Number);
  const date = new Date(year, number - 1 + by, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}
