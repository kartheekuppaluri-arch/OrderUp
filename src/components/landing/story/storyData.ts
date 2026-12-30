import { createDemoKitchenData } from '@/data/demoWorkspaceData';
import type { STORY_MESSAGES } from '@/data/landingDemoData';
import type { DemoOrder, DemoOrderPriority, DemoOrderStatus, OrderPriority } from '@/types';
import { formatShortDate } from '@/utils/dateUtils';
import { parseConversationToOrders, type DecoderEvidence } from '@/utils/messageDecoder';

export const STEPS = [
  {
    tab: 'Message',
    title: 'It starts in the group chat.',
    body: 'Someone asks for something, forty messages follow, and by evening nobody remembers who said yes.',
  },
  {
    tab: 'Draft',
    title: 'The Decoder marks it up.',
    body: 'It picks out the chef, the deadline and the project, and shows you the exact words it read.',
  },
  {
    tab: 'Print',
    title: 'You approve it. It prints.',
    body: 'Nothing reaches the Kitchen without your say. Then the ticket lands in To Do, with a name on it.',
  },
  {
    tab: 'Cook',
    title: 'Everyone can see it cooking.',
    body: 'The chef moves it to In Progress. Nobody has to ask in the chat whether it is being handled.',
  },
  {
    tab: 'Serve',
    title: 'Served.',
    body: 'Stamped, and off everyone\u2019s mind. That is one order. Your event has fifty.',
  },
];

/**
 * The pinned scene's timeline, as scroll progress from 0 to 1.
 * Every step moves, then rests, so there is always a moment to read.
 */
export const STEP_AT = [0, 0.18, 0.38, 0.58, 0.77];
/** Where a click on a step scrolls to: its movement finished, nothing else started. */
export const REST_AT = [0, 0.335, 0.55, 0.72, 0.96];
/** The stamp only lands once the ticket has arrived under Served. */
export const STAMP_AT = 0.87;

export const stepAt = (progress: number) =>
  Math.max(0, STEP_AT.filter((start) => progress >= start).length - 1);

/** How far one step's own stretch of the scroll has been covered, 0 to 1. */
export const stepFill = (progress: number, index: number) => {
  const start = STEP_AT[index];
  const end = STEP_AT[index + 1] ?? STAMP_AT;
  return Math.min(1, Math.max(0, (progress - start) / (end - start)));
};

export const LANES: Array<{ status: DemoOrderStatus; label: string }> = [
  { status: 'todo', label: 'To Do' },
  { status: 'in_progress', label: 'In Progress' },
  { status: 'served', label: 'Served' },
];

const TICKET_PRIORITY: Record<OrderPriority, DemoOrderPriority> = {
  urgent: 'urgent',
  high: 'high',
  medium: 'normal',
  low: 'normal',
};

export interface Story {
  message: (typeof STORY_MESSAGES)[number];
  evidence: DecoderEvidence[];
  fields: Array<[label: string, value: string]>;
  ticket: Omit<DemoOrder, 'status'>;
}

/** Runs the real Decoder with the demo crew, so the story cannot promise more than the app does. */
export function buildStory(message: Story['message']): Story {
  const { crew, projects } = createDemoKitchenData();
  const [draft] = parseConversationToOrders(message.text, crew, projects);
  const chef = crew.find((member) => member.id === draft.assigneeId);
  const project = projects.find((item) => item.id === draft.projectId);
  const deadline = formatShortDate(draft.dueDate);
  return {
    message,
    evidence: draft.evidence,
    fields: [
      ['Order', draft.title],
      ['Chef', chef?.name ?? 'Not named'],
      ['Deadline', deadline],
      ['Project', project?.name ?? 'You choose'],
    ],
    ticket: {
      id: message.channel,
      ticketCode: '#ORD-111',
      title: draft.title,
      project: project?.name ?? 'No project yet',
      priority: TICKET_PRIORITY[draft.priority],
      assignee: {
        name: chef?.name ?? 'Unassigned',
        initials: (chef?.name ?? '?').split(' ').map((word) => word[0]).join(''),
        role: chef?.role ?? '',
      },
      deadline,
    },
  };
}
