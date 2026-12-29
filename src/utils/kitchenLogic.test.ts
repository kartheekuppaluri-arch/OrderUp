import { describe, expect, it } from 'vitest';
import type { CrewMember, Order, OrderFiltersState, Project } from '@/types';
import {
  calculateChefWorkload,
  calculateOverviewMetrics,
  filterAndSortOrders,
  getWorkloadStatus,
} from '@/utils/calculations';
import { getDeadlineBucket, isOrderDueToday, isOrderOverdue } from '@/utils/dateUtils';
import { recommendChefsForOrder } from '@/utils/smartAssignment';
import { orderFormSchema, projectFormSchema } from '@/utils/validation';

const TODAY = '2026-12-29';

const SAMPLE_PROJECTS: Project[] = [
  {
    id: 'p1',
    name: "TechFest '26",
    description: 'Annual fest',
    category: 'Fest',
    status: 'active',
    startDate: '2026-12-01',
    deadline: '2027-01-15',
    isOutdoorEvent: true,
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
  },
  {
    id: 'p2',
    name: 'Workshop',
    description: 'TS Bootcamp',
    category: 'Workshop',
    status: 'planning',
    startDate: '2026-12-10',
    deadline: '2027-01-10',
    isOutdoorEvent: false,
    createdAt: '2026-12-10T10:00:00Z',
    updatedAt: '2026-12-10T10:00:00Z',
  },
];

const SAMPLE_CREW: CrewMember[] = [
  {
    id: 'c1',
    name: 'Meera Rao',
    role: 'Design Lead',
    specialty: 'Posters & Branding',
    skills: ['Design', 'Posters', 'Figma'],
    description: 'Visuals',
    createdAt: '2026-12-01T10:00:00Z',
  },
  {
    id: 'c2',
    name: 'Rahul Sharma',
    role: 'Dev Lead',
    specialty: 'Web & Portal',
    skills: ['Web', 'Registration'],
    description: 'Engineering',
    createdAt: '2026-12-01T10:00:00Z',
  },
];

const SAMPLE_ORDERS: Order[] = [
  {
    id: 'o1',
    ticketNumber: 'ORD-101',
    title: 'Design event poster',
    description: 'Print A3 poster',
    projectId: 'p1',
    assigneeId: 'c1',
    status: 'todo',
    priority: 'urgent',
    dueDate: '2026-12-27', // overdue
    createdAt: '2026-12-20T10:00:00Z',
    updatedAt: '2026-12-20T10:00:00Z',
  },
  {
    id: 'o2',
    ticketNumber: 'ORD-102',
    title: 'Publish registration portal',
    description: 'Deploy form',
    projectId: 'p1',
    assigneeId: 'c2',
    status: 'in-progress',
    priority: 'high',
    dueDate: '2026-12-29', // due today
    createdAt: '2026-12-21T10:00:00Z',
    updatedAt: '2026-12-21T10:00:00Z',
  },
  {
    id: 'o3',
    ticketNumber: 'ORD-103',
    title: 'Send sponsor deck',
    description: 'Email sponsors',
    projectId: 'p2',
    assigneeId: 'c1',
    status: 'served',
    priority: 'medium',
    dueDate: '2026-12-25', // past dueDate, but served -> NOT overdue
    createdAt: '2026-12-22T10:00:00Z',
    updatedAt: '2026-12-22T10:00:00Z',
  },
  {
    id: 'o4',
    ticketNumber: 'ORD-104',
    title: 'Confirm room keys',
    description: 'Check with admin',
    projectId: 'p2',
    assigneeId: null,
    status: 'todo',
    priority: 'low',
    dueDate: null,
    createdAt: '2026-12-23T10:00:00Z',
    updatedAt: '2026-12-23T10:00:00Z',
  },
];

describe('Date & Overdue Logic', () => {
  it('identifies overdue, due today, future, no deadline, and served orders accurately', () => {
    expect(isOrderOverdue(SAMPLE_ORDERS[0], TODAY)).toBe(true);
    expect(isOrderOverdue(SAMPLE_ORDERS[1], TODAY)).toBe(false);
    expect(isOrderDueToday(SAMPLE_ORDERS[1], TODAY)).toBe(true);
    expect(isOrderOverdue(SAMPLE_ORDERS[2], TODAY)).toBe(false); // served is never overdue
    expect(getDeadlineBucket(SAMPLE_ORDERS[2], TODAY)).toBe('served');
    expect(getDeadlineBucket(SAMPLE_ORDERS[3], TODAY)).toBe('none');
    expect(getDeadlineBucket({ dueDate: '2027-01-05', status: 'todo' }, TODAY)).toBe('upcoming');
  });
});

describe('Filtering, Search & Sorting', () => {
  const baseFilters: OrderFiltersState = {
    search: '',
    projectId: 'all',
    assigneeId: 'all',
    priority: 'all',
    status: 'all',
    overdueOnly: false,
    sortBy: 'deadline-asc',
  };

  it('searches by title, ticket number, project, and chef name', () => {
    expect(
      filterAndSortOrders(SAMPLE_ORDERS, { ...baseFilters, search: 'ORD-102' }, SAMPLE_PROJECTS, SAMPLE_CREW, TODAY),
    ).toHaveLength(1);
    expect(
      filterAndSortOrders(SAMPLE_ORDERS, { ...baseFilters, search: 'meera' }, SAMPLE_PROJECTS, SAMPLE_CREW, TODAY),
    ).toHaveLength(2);
    expect(
      filterAndSortOrders(SAMPLE_ORDERS, { ...baseFilters, search: 'workshop' }, SAMPLE_PROJECTS, SAMPLE_CREW, TODAY),
    ).toHaveLength(2);
  });

  it('applies combined filters simultaneously', () => {
    const res = filterAndSortOrders(
      SAMPLE_ORDERS,
      {
        ...baseFilters,
        projectId: 'p1',
        assigneeId: 'c1',
        priority: 'urgent',
        status: 'todo',
        overdueOnly: true,
      },
      SAMPLE_PROJECTS,
      SAMPLE_CREW,
      TODAY,
    );
    expect(res.map((o) => o.id)).toEqual(['o1']);
  });

  it('sorts by priority urgent-first and deadline earliest-first', () => {
    const byPriority = filterAndSortOrders(
      SAMPLE_ORDERS,
      { ...baseFilters, sortBy: 'priority-desc' },
      SAMPLE_PROJECTS,
      SAMPLE_CREW,
      TODAY,
    );
    expect(byPriority.map((o) => o.priority)).toEqual(['urgent', 'high', 'medium', 'low']);

    const byDeadline = filterAndSortOrders(
      SAMPLE_ORDERS,
      { ...baseFilters, sortBy: 'deadline-asc' },
      SAMPLE_PROJECTS,
      SAMPLE_CREW,
      TODAY,
    );
    // null deadline goes last
    expect(byDeadline[byDeadline.length - 1].id).toBe('o4');
  });
});

describe('Workload & Overview Calculations', () => {
  it('excludes served orders from active workload and caps visual segments at 5', () => {
    const meeraWorkload = calculateChefWorkload('c1', SAMPLE_ORDERS, TODAY);
    expect(meeraWorkload.todoCount).toBe(1);
    expect(meeraWorkload.servedCount).toBe(1);
    expect(meeraWorkload.activeCount).toBe(1); // served excluded
    expect(meeraWorkload.overdueCount).toBe(1);
    expect(meeraWorkload.status).toBe('AVAILABLE');

    expect(getWorkloadStatus(0)).toBe('IDLE');
    expect(getWorkloadStatus(1)).toBe('AVAILABLE');
    expect(getWorkloadStatus(2)).toBe('BALANCED');
    expect(getWorkloadStatus(3)).toBe('BALANCED');
    expect(getWorkloadStatus(4)).toBe('HEAVY');
    expect(getWorkloadStatus(5)).toBe('OVERLOADED');

    // > 5 active orders
    const heavyOrders: Order[] = Array.from({ length: 7 }).map((_, i) => ({
      ...SAMPLE_ORDERS[0],
      id: `heavy-${i}`,
      ticketNumber: `ORD-20${i}`,
      assigneeId: 'c2',
      status: i % 2 === 0 ? 'todo' : 'in-progress',
    }));
    const heavyWorkload = calculateChefWorkload('c2', heavyOrders, TODAY);
    expect(heavyWorkload.activeCount).toBe(7);
    expect(heavyWorkload.visualSegments).toBe(5);
    expect(heavyWorkload.status).toBe('OVERLOADED');
  });

  it('computes overview metrics without dividing by zero on empty workspace', () => {
    const emptyMetrics = calculateOverviewMetrics([], [], TODAY);
    expect(emptyMetrics.totalOrders).toBe(0);
    expect(emptyMetrics.completionPercentage).toBe(0);

    const metrics = calculateOverviewMetrics(SAMPLE_ORDERS, SAMPLE_PROJECTS, TODAY);
    expect(metrics.totalOrders).toBe(4);
    expect(metrics.servedOrders).toBe(1);
    expect(metrics.overdueOrders).toBe(1);
    expect(metrics.completionPercentage).toBe(25);
  });
});

describe('Smart Assignment Scoring', () => {
  it('recommends chef with skill match and lower workload deterministically', () => {
    const recs = recommendChefsForOrder(
      {
        title: 'Design social poster',
        description: 'Need Figma graphics',
        priority: 'medium',
        dueDate: '2027-01-02',
      },
      SAMPLE_CREW,
      [],
      TODAY,
    );
    expect(recs[0].member.id).toBe('c1');
    expect(recs[0].reasons[0]).toMatch(/Relevant/i);
  });

  it('handles empty crew gracefully', () => {
    const recs = recommendChefsForOrder(
      { title: 'Task', description: '', priority: 'low', dueDate: null },
      [],
      SAMPLE_ORDERS,
      TODAY,
    );
    expect(recs).toEqual([]);
  });
});

describe('Validation Schemas', () => {
  it('rejects whitespace-only order title and invalid project date ranges', () => {
    const badOrder = orderFormSchema.safeParse({
      title: '   ',
      description: '',
      projectId: 'p1',
      assigneeId: null,
      priority: 'medium',
      dueDate: null,
    });
    expect(badOrder.success).toBe(false);

    const badProject = projectFormSchema.safeParse({
      name: 'Fest',
      description: 'Valid desc',
      category: 'Event',
      status: 'active',
      startDate: '2026-12-20',
      deadline: '2026-12-10',
      isOutdoorEvent: false,
    });
    expect(badProject.success).toBe(false);
  });
});
