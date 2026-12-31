import type { DemoOrder } from '@/types';

export const HERO_ROTATING_PHRASES = [
  'Too many orders?',
  'Deadlines everywhere?',
  "Who's handling this?",
  'Is the event ready?',
];

export const INITIAL_PREVIEW_ORDERS: DemoOrder[] = [
  {
    id: 'ord-101',
    ticketCode: '#ORD-101',
    title: 'Confirm auditorium AV & mic check',
    project: "TechFest '26",
    status: 'todo',
    priority: 'urgent',
    assignee: { name: 'Rahul S.', initials: 'RS', role: 'Logistics Lead' },
    deadline: 'Fri, 5 PM',
  },
  {
    id: 'ord-102',
    ticketCode: '#ORD-102',
    title: 'Publish hackathon registration form',
    project: 'HackNight 4.0',
    status: 'todo',
    priority: 'high',
    assignee: { name: 'Ananya K.', initials: 'AK', role: 'Web Team' },
    deadline: 'Sat, 12 PM',
  },
  {
    id: 'ord-103',
    ticketCode: '#ORD-103',
    title: 'Design sponsor deck & booth map',
    project: "TechFest '26",
    status: 'in_progress',
    priority: 'high',
    assignee: { name: 'Meera R.', initials: 'MR', role: 'Design Lead' },
    deadline: 'Thu, 8 PM',
  },
  {
    id: 'ord-104',
    ticketCode: '#ORD-104',
    title: 'Order 120 participant lanyards',
    project: 'HackNight 4.0',
    status: 'in_progress',
    priority: 'normal',
    assignee: { name: 'Kabir M.', initials: 'KM', role: 'Operations' },
    deadline: 'Mon, 2 PM',
  },
  {
    id: 'ord-105',
    ticketCode: '#ORD-105',
    title: 'Lock keynote speaker travel dates',
    project: "TechFest '26",
    status: 'served',
    priority: 'normal',
    assignee: { name: 'Diya P.', initials: 'DP', role: 'Club President' },
    deadline: 'Done',
  },
  {
    id: 'ord-106',
    ticketCode: '#ORD-106',
    title: 'Finalize Figma workshop starter kit',
    project: 'Design Sprint',
    status: 'served',
    priority: 'normal',
    assignee: { name: 'Meera R.', initials: 'MR', role: 'Design Lead' },
    deadline: 'Done',
  },
];

/** Lands on the sample board when a visitor simulates a rush. */
export const RUSH_ORDERS: DemoOrder[] = [
  {
    id: 'rush-1',
    ticketCode: '#ORD-107',
    title: 'Find a backup projector',
    project: "TechFest '26",
    status: 'todo',
    priority: 'urgent',
    assignee: { name: 'Rahul S.', initials: 'RS', role: 'Logistics Lead' },
    deadline: 'Today',
  },
  {
    id: 'rush-2',
    ticketCode: '#ORD-108',
    title: 'Move check-in to the east gate',
    project: 'HackNight 4.0',
    status: 'todo',
    priority: 'high',
    assignee: { name: 'Kabir M.', initials: 'KM', role: 'Operations' },
    deadline: 'Today',
  },
  {
    id: 'rush-3',
    ticketCode: '#ORD-109',
    title: 'Reprint 40 name badges',
    project: 'HackNight 4.0',
    status: 'todo',
    priority: 'normal',
    assignee: { name: 'Ananya K.', initials: 'AK', role: 'Web Team' },
    deadline: 'Tomorrow',
  },
];

export const RUSH_BLOCKED = { id: 'rush-2', reason: 'Venue not confirmed' };

/** Written so the app's own Decoder reads them; the landing story runs it for real. */
export const STORY_MESSAGES = [
  {
    channel: '#events-core',
    sender: 'Club Lead • 10:14 AM',
    text: 'Rahul, please confirm the TechFest venue by Friday.',
  },
  {
    channel: '#design-line',
    sender: 'Event Head • 4:32 PM',
    text: 'Meera, please design the TechFest poster by Thursday.',
  },
  {
    channel: '#sponsors',
    sender: 'President • 9:05 PM',
    text: 'Ananya, please share the TechFest sponsor deck before Monday, it is urgent.',
  },
];

export const CREW_SAMPLE_ROSTER = [
  {
    name: 'Rahul Sharma',
    initials: 'RS',
    role: 'Logistics Lead',
    activeOrders: 3,
    capacity: 5,
    status: 'Balanced',
    currentTask: 'Auditorium AV & stage power',
  },
  {
    name: 'Meera Rao',
    initials: 'MR',
    role: 'Design Lead',
    activeOrders: 4,
    capacity: 5,
    status: 'Busy',
    currentTask: 'Sponsor deck & wayfinding',
  },
  {
    name: 'Ananya Kulkarni',
    initials: 'AK',
    role: 'Web & Registrations',
    activeOrders: 2,
    capacity: 5,
    status: 'Ready',
    currentTask: 'Registration page & poster QR code',
  },
  {
    name: 'Kabir Mehta',
    initials: 'KM',
    role: 'Operations',
    activeOrders: 2,
    capacity: 5,
    status: 'Ready',
    currentTask: 'Lanyards & volunteer shift sheet',
  },
];
