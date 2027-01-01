import type { Order, Project, Station } from '@/types';
import { daysBetween, shiftIsoDate } from './schedule';

export const PREP_COLUMNS = 36;
/** How many columns a ticket takes, so its title can be read. */
const TICKET = 8;

export interface PrepTicket {
  order: Order;
  /** Grid lines: a ticket ends on the day it is due. */
  from: number;
  to: number;
}
export interface PrepSheet {
  start: string;
  /** Where today is torn, from 0 to 1. Null once the event is over. */
  tear: number | null;
  rows: Array<{ id: string; name: string; tickets: PrepTicket[] }>;
  undated: Order[];
  marks: Array<{ date: string; at: number }>;
}

/** Time runs across, stations run down, and the event is the edge on the right. */
export function layOutPrepSheet(project: Project, orders: Order[], stations: Station[], today: string): PrepSheet {
  const mine = orders.filter((order) => order.projectId === project.id);
  const dated = mine.filter((order) => order.dueDate).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
  // Starts where there is something to see, with room on the left for the first ticket
  const earliest = [project.startDate, today, dated[0]?.dueDate].filter((date): date is string => Boolean(date)).sort()[0];
  const spanOf = (from: string) => Math.max(7, daysBetween(from, project.deadline));
  const start = shiftIsoDate(earliest, -Math.ceil((spanOf(earliest) * TICKET) / (PREP_COLUMNS - TICKET)));
  const days = Math.max(1, daysBetween(start, project.deadline));
  const at = (date: string) => Math.min(1, Math.max(0, daysBetween(start, date) / days));

  const ticket = (order: Order): PrepTicket => {
    const to = Math.max(TICKET, Math.round(at(order.dueDate!) * PREP_COLUMNS)) + 1;
    return { order, from: to - TICKET, to };
  };
  const known = new Set(stations.map((station) => station.id));
  const rows = [
    ...stations.map(({ id, name }) => ({ id, name, tickets: dated.filter((order) => order.stationId === id).map(ticket) })),
    {
      id: '',
      name: stations.length > 0 ? 'No station' : 'Everyone',
      tickets: dated.filter((order) => !order.stationId || !known.has(order.stationId)).map(ticket),
    },
  ].filter((row) => row.tickets.length > 0);

  const marks = [0.25, 0.5, 0.75].map((share) => {
    const date = shiftIsoDate(start, Math.round(days * share));
    return { date, at: at(date) };
  });
  return {
    start,
    tear: today > project.deadline ? null : at(today),
    rows,
    undated: mine.filter((order) => !order.dueDate),
    marks,
  };
}
