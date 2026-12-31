import type { ActivityEntry, CrewMember, Order, Project, Workspace } from '@/types';
import { addDaysToIsoDate } from '@/utils/dateUtils';
import { STORAGE_VERSION, type PersistedKitchenData } from '@/utils/validation';

export function createDemoKitchenData(referenceDate: Date = new Date()): PersistedKitchenData {
  const nowIso = referenceDate.toISOString();
  const hoursAgo = (hours: number) =>
    new Date(referenceDate.getTime() - hours * 3_600_000).toISOString();

  const workspace: Workspace = {
    id: 'vit-tech-collective',
    name: 'VIT Tech Collective',
    description:
      'Student technical society coordinating flagship hackathons, hands-on workshops, and semester recruitment drives.',
    holidayCountry: 'IN',
    holidayRegion: 'IN-TN',
    closedDates: [
      {
        id: 'closed-demo-exams',
        label: 'Mid-semester exams',
        kind: 'exams',
        startDate: addDaysToIsoDate(9, referenceDate),
        endDate: addDaysToIsoDate(12, referenceDate),
      },
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const projects: Project[] = [
    {
      id: 'proj-techfest',
      name: "TechFest '26",
      description:
        'Annual two-day technical symposium with keynote talks, hardware expo, and 24-hour flagship hackathon.',
      category: 'Annual Club Fest',
      status: 'active',
      startDate: addDaysToIsoDate(-10, referenceDate),
      deadline: addDaysToIsoDate(14, referenceDate),
      location: 'Main Auditorium & Courtyard',
      isOutdoorEvent: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'proj-workshop',
      name: 'Technical Workshop',
      description:
        'Hands-on TypeScript & Full-Stack Systems bootcamp for 150 sophomore attendees.',
      category: 'Workshop',
      status: 'active',
      startDate: addDaysToIsoDate(-5, referenceDate),
      deadline: addDaysToIsoDate(6, referenceDate),
      location: 'CS Block Lab 302',
      isOutdoorEvent: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'proj-recruitment',
      name: 'Recruitment Drive',
      description:
        'Spring intake for design, engineering, and operations leads across campus chapters.',
      category: 'Recruitment',
      status: 'planning',
      startDate: addDaysToIsoDate(-2, referenceDate),
      deadline: addDaysToIsoDate(21, referenceDate),
      location: 'Student Activity Centre',
      isOutdoorEvent: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const crew: CrewMember[] = [
    {
      id: 'crew-meera',
      name: 'Meera Rao',
      role: 'Design Lead',
      specialty: 'Visual Design & Branding',
      skills: ['Design', 'Posters', 'Figma', 'Branding', 'Deck'],
      description: 'Leads event identity, stage visuals, social reels, and sponsor decks.',
      createdAt: nowIso,
    },
    {
      id: 'crew-rahul',
      name: 'Rahul Sharma',
      role: 'Development Lead',
      specialty: 'Web & Registration Systems',
      skills: ['Web', 'Registration', 'Testing', 'Forms', 'Portal'],
      description: 'Owns registration portals, QR check-in tooling, and website deployments.',
      createdAt: nowIso,
    },
    {
      id: 'crew-ananya',
      name: 'Ananya Iyer',
      role: 'Marketing Lead',
      specialty: 'Outreach & Sponsorships',
      skills: ['Marketing', 'Social', 'Reel', 'Sponsorship', 'Copy'],
      description: 'Coordinates campus outreach, sponsor proposals, and social announcements.',
      createdAt: nowIso,
    },
    {
      id: 'crew-arjun',
      name: 'Arjun Nair',
      role: 'Operations Lead',
      specialty: 'Volunteers & Scheduling',
      skills: ['Operations', 'Volunteers', 'Schedule', 'Coordination', 'Check-in'],
      description: 'Manages volunteer shift rosters, room readiness, and speaker hospitality.',
      createdAt: nowIso,
    },
    {
      id: 'crew-karthik',
      name: 'Karthik Menon',
      role: 'Logistics Lead',
      specialty: 'Venues, AV & Procurement',
      skills: ['Logistics', 'Venue', 'Auditorium', 'AV', 'Procurement'],
      description: 'Handles auditorium bookings, sound/AV checks, badges, and vendor deliveries.',
      createdAt: nowIso,
    },
  ];

  const orders: Order[] = [
    {
      id: 'ord-101',
      ticketNumber: 'ORD-101',
      title: 'Confirm auditorium booking & AV rig',
      description: 'Lock Main Auditorium slot with facilities office and verify dual wireless mics.',
      projectId: 'proj-techfest',
      assigneeId: 'crew-karthik',
      status: 'todo',
      priority: 'urgent',
      dueDate: addDaysToIsoDate(-1, referenceDate), // Overdue demo item
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'ord-102',
      ticketNumber: 'ORD-102',
      title: 'Finalise event posters for campus boards',
      description: 'Export A3 print-ready posters and digital vertical banners for TechFest.',
      projectId: 'proj-techfest',
      assigneeId: 'crew-meera',
      status: 'in-progress',
      priority: 'high',
      dueDate: addDaysToIsoDate(2, referenceDate),
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'ord-103',
      ticketNumber: 'ORD-103',
      title: 'Publish registration form',
      description: 'Launch team registration form with track selection and dietary preferences.',
      projectId: 'proj-techfest',
      assigneeId: 'crew-rahul',
      status: 'in-progress',
      priority: 'urgent',
      dueDate: addDaysToIsoDate(0, referenceDate), // Due today
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'ord-104',
      ticketNumber: 'ORD-104',
      title: 'Review sponsorship proposal',
      description: 'Update tier benefits and send final PDF to three regional tech sponsors.',
      projectId: 'proj-techfest',
      assigneeId: 'crew-ananya',
      status: 'served',
      priority: 'high',
      dueDate: addDaysToIsoDate(-3, referenceDate), // Served past deadline -> NOT overdue
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'ord-105',
      ticketNumber: 'ORD-105',
      title: 'Prepare workshop slides & starter repo',
      description: 'Assemble hands-on TypeScript exercises and verify Wi-Fi fallback zip.',
      projectId: 'proj-workshop',
      assigneeId: 'crew-rahul',
      status: 'in-progress',
      priority: 'high',
      dueDate: addDaysToIsoDate(3, referenceDate),
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'ord-106',
      ticketNumber: 'ORD-106',
      title: 'Test event registration page on mobile',
      description: 'Run end-to-end form validation and confirmation email checks on iOS/Android.',
      projectId: 'proj-workshop',
      assigneeId: 'crew-rahul',
      status: 'todo',
      priority: 'medium',
      dueDate: addDaysToIsoDate(-2, referenceDate), // Overdue demo item
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'ord-107',
      ticketNumber: 'ORD-107',
      title: 'Design social media reel for speaker reveal',
      description: 'Cut 25-second motion teaser announcing workshop mentors.',
      projectId: 'proj-workshop',
      assigneeId: 'crew-meera',
      status: 'served',
      priority: 'medium',
      dueDate: addDaysToIsoDate(-1, referenceDate),
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'ord-108',
      ticketNumber: 'ORD-108',
      title: 'Coordinate volunteer shift schedule',
      description: 'Assign 12 sophomore volunteers across registration desk and lab support.',
      projectId: 'proj-workshop',
      assigneeId: 'crew-arjun',
      status: 'todo',
      priority: 'medium',
      dueDate: addDaysToIsoDate(4, referenceDate),
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'ord-109',
      ticketNumber: 'ORD-109',
      title: 'Draft role rubrics for spring intake',
      description: 'Define evaluation criteria for design, dev, and operations interviews.',
      projectId: 'proj-recruitment',
      assigneeId: 'crew-arjun',
      status: 'todo',
      priority: 'low',
      dueDate: addDaysToIsoDate(10, referenceDate),
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'ord-110',
      ticketNumber: 'ORD-110',
      title: 'Book interview rooms in Student Activity Centre',
      description: 'Reserve two quiet rooms for weekend portfolio & system reviews.',
      projectId: 'proj-recruitment',
      assigneeId: null,
      status: 'todo',
      priority: 'medium',
      dueDate: addDaysToIsoDate(12, referenceDate),
      isBlocked: true,
      blockedReason: 'Waiting for approval',
      blockedNote: 'Student Affairs has to sign off on weekend access before the rooms can be held.',
      blockedAt: hoursAgo(3),
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  // Orders and the activity feed tell the same story, so a first visit shows a kitchen mid-shift
  const createdAt = hoursAgo(72);
  const lastTouched: Record<string, number> = {
    'ord-103': 1,
    'ord-110': 3,
    'ord-107': 6,
    'ord-105': 22,
    'ord-104': 27,
    'ord-108': 46,
  };
  for (const order of orders) {
    order.createdAt = createdAt;
    order.updatedAt = order.id in lastTouched ? hoursAgo(lastTouched[order.id]) : createdAt;
  }

  const logged = (
    actionType: ActivityEntry['actionType'],
    orderId: string,
    description: string,
  ): ActivityEntry => ({
    id: `act-demo-${orderId}`,
    actionType,
    entityType: 'order',
    entityId: orderId,
    description,
    timestamp: hoursAgo(lastTouched[orderId]),
  });

  const activity: ActivityEntry[] = [
    logged('order_moved', 'ord-103', 'Moved Publish registration form to In Progress.'),
    logged(
      'order_blocked',
      'ord-110',
      "86'd ORD-110 (Book interview rooms in Student Activity Centre): Waiting for approval.",
    ),
    logged('order_moved', 'ord-107', 'Moved Design social media reel for speaker reveal to Served.'),
    logged('order_moved', 'ord-105', 'Moved Prepare workshop slides & starter repo to In Progress.'),
    logged('order_moved', 'ord-104', 'Moved Review sponsorship proposal to Served.'),
    logged(
      'order_assigned',
      'ord-108',
      'Arjun Nair was assigned Coordinate volunteer shift schedule.',
    ),
  ];

  return {
    version: STORAGE_VERSION,
    workspace,
    projects,
    orders,
    crew,
    activity,
    nextTicketNumber: 111,
    selectedProjectId: 'all',
  };
}
