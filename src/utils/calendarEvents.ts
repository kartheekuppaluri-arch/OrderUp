import type { CrewMember, Order, Project } from '@/types';
import { shiftIsoDate } from './schedule';

export type DeadlineChoice = 'important' | 'all' | 'none';

/** One all-day entry. ORDER UP stores dates without times, so no timezone can move them. */
export interface CalendarItem {
  /** Always the same for the same project or order, so sending twice updates instead of duplicating. */
  id: string;
  kind: 'event' | 'milestone' | 'deadline';
  title: string;
  description: string;
  date: string;
  location?: string;
}

export interface GoogleEventPayload {
  id: string;
  status: 'confirmed';
  summary: string;
  description: string;
  location: string;
  start: { date: string };
  end: { date: string };
  transparency: 'opaque' | 'transparent';
  extendedProperties: { private: { orderupProject: string } };
}

/** Google allows only a–v and 0–9 in event ids, which hexadecimal fits inside. */
export function toCalendarId(kind: CalendarItem['kind'], recordId: string): string {
  const bytes = new TextEncoder().encode(`${kind}:${recordId}`);
  return `orderup${[...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

export function projectPlace(project: Project): string | undefined {
  const parts = [project.location, project.venue?.address].filter(Boolean) as string[];
  if (parts.length === 2 && parts[1].toLowerCase().startsWith(parts[0].toLowerCase())) return parts[1];
  return parts.join(', ') || undefined;
}

export function buildCalendarItems(
  project: Project,
  orders: Order[],
  crew: CrewMember[],
  deadlines: DeadlineChoice,
): CalendarItem[] {
  const footer = 'Sent from ORDER UP.';
  const items: CalendarItem[] = [
    {
      id: toCalendarId('event', project.id),
      kind: 'event',
      title: project.name,
      description: [
        project.description,
        project.registration && `Registration: ${project.registration.url}`,
        footer,
      ]
        .filter(Boolean)
        .join('\n\n'),
      date: project.deadline,
      location: projectPlace(project),
    },
  ];
  if (project.startDate < project.deadline) {
    items.push({
      id: toCalendarId('milestone', project.id),
      kind: 'milestone',
      title: `Planning starts: ${project.name}`,
      description: footer,
      date: project.startDate,
    });
  }

  const due = orders
    .filter((order) => order.projectId === project.id && order.status !== 'served' && order.dueDate)
    .filter(
      (order) =>
        deadlines === 'all' ||
        (deadlines === 'important' && (order.priority === 'urgent' || order.priority === 'high')),
    )
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''));
  for (const order of due) {
    const chef = crew.find((member) => member.id === order.assigneeId)?.name;
    items.push({
      id: toCalendarId('deadline', order.id),
      kind: 'deadline',
      title: `Due: ${order.title}`,
      description: [
        order.description,
        [`Project: ${project.name}`, `Order: ${order.ticketNumber}`, `Priority: ${order.priority}`, `Chef: ${chef ?? 'Unassigned'}`].join('\n'),
        footer,
      ]
        .filter(Boolean)
        .join('\n\n'),
      date: order.dueDate as string,
    });
  }
  return items;
}

export function toGoogleEvent(item: CalendarItem, projectId: string): GoogleEventPayload {
  return {
    id: item.id,
    status: 'confirmed',
    summary: item.title,
    description: item.description,
    location: item.location ?? '',
    start: { date: item.date },
    // Google's end date is the first day after the event
    end: { date: shiftIsoDate(item.date, 1) },
    // Deadlines should not make people look busy
    transparency: item.kind === 'event' ? 'opaque' : 'transparent',
    extendedProperties: { private: { orderupProject: projectId } },
  };
}

const compactDate = (iso: string) => iso.replaceAll('-', '');

/** Opens Google Calendar with one entry filled in. It needs no connection, and saves nothing itself. */
export function googleCalendarLink(item: CalendarItem): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: item.title,
    dates: `${compactDate(item.date)}/${compactDate(shiftIsoDate(item.date, 1))}`,
    details: item.description,
    ...(item.location ? { location: item.location } : {}),
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

const escapeIcs = (text: string) =>
  text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Calendar files allow 75 bytes a line; longer ones continue after a space. */
function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  let folded = '';
  let length = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (length + size > 74) {
      folded += '\r\n ';
      length = 1;
    }
    folded += char;
    length += size;
  }
  return folded;
}

export function buildIcsFile(items: CalendarItem[], now: Date = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ORDER UP//Event schedule//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...items.flatMap((item) => [
      'BEGIN:VEVENT',
      `UID:${item.id}@orderup`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compactDate(item.date)}`,
      `DTEND;VALUE=DATE:${compactDate(shiftIsoDate(item.date, 1))}`,
      `SUMMARY:${escapeIcs(item.title)}`,
      `DESCRIPTION:${escapeIcs(item.description)}`,
      ...(item.location ? [`LOCATION:${escapeIcs(item.location)}`] : []),
      `TRANSP:${item.kind === 'event' ? 'OPAQUE' : 'TRANSPARENT'}`,
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ];
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}
