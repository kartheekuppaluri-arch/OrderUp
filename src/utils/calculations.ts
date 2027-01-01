import type {
  ChefWorkload,
  CrewMember,
  Order,
  OrderFiltersState,
  OrderPriority,
  OrderSortOption,
  OverviewMetrics,
  Project,
  ProjectSummary,
  WorkloadStatus,
} from '@/types';
import { getTodayIsoDate, isOrderOverdue } from './dateUtils';

const PRIORITY_WEIGHT: Record<OrderPriority, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
};

export function getWorkloadStatus(activeCount: number): WorkloadStatus {
  if (activeCount >= 5) return 'OVERLOADED';
  if (activeCount === 4) return 'HEAVY';
  if (activeCount >= 2) return 'BALANCED';
  if (activeCount === 1) return 'AVAILABLE';
  return 'IDLE';
}

export function calculateChefWorkload(
  memberId: string,
  orders: Order[],
  todayIso: string = getTodayIsoDate(),
): ChefWorkload {
  let todoCount = 0;
  let inProgressCount = 0;
  let servedCount = 0;
  let overdueCount = 0;
  let urgentHighCount = 0;

  for (const order of orders) {
    if (order.assigneeId !== memberId) continue;

    if (order.status === 'todo') {
      todoCount += 1;
    } else if (order.status === 'in-progress') {
      inProgressCount += 1;
    } else if (order.status === 'served') {
      servedCount += 1;
    }

    if (order.status !== 'served' && (order.priority === 'urgent' || order.priority === 'high')) {
      urgentHighCount += 1;
    }

    if (isOrderOverdue(order, todayIso)) {
      overdueCount += 1;
    }
  }

  const activeCount = todoCount + inProgressCount;

  return {
    memberId,
    todoCount,
    inProgressCount,
    servedCount,
    overdueCount,
    activeCount,
    urgentHighCount,
    visualSegments: Math.min(5, activeCount),
    status: getWorkloadStatus(activeCount),
  };
}

export function calculateOverviewMetrics(
  orders: Order[],
  projects: Project[],
  todayIso: string = getTodayIsoDate(),
): OverviewMetrics {
  let pendingOrders = 0;
  let inProgressOrders = 0;
  let servedOrders = 0;
  let overdueOrders = 0;

  for (const order of orders) {
    if (order.status === 'todo') pendingOrders += 1;
    else if (order.status === 'in-progress') inProgressOrders += 1;
    else if (order.status === 'served') servedOrders += 1;

    if (isOrderOverdue(order, todayIso)) {
      overdueOrders += 1;
    }
  }

  const totalOrders = orders.length;
  const activeProjects = projects.filter((p) => p.status === 'active').length;
  const completionPercentage =
    totalOrders === 0 ? 0 : Math.round((servedOrders / totalOrders) * 100);

  return {
    totalOrders,
    pendingOrders,
    inProgressOrders,
    servedOrders,
    overdueOrders,
    activeProjects,
    completionPercentage,
  };
}

export function calculateProjectSummary(
  project: Project,
  orders: Order[],
  todayIso: string = getTodayIsoDate(),
): ProjectSummary {
  const projectOrders = orders.filter((o) => o.projectId === project.id);
  const totalOrders = projectOrders.length;
  const servedOrders = projectOrders.filter((o) => o.status === 'served').length;
  const overdueOrders = projectOrders.filter((o) => isOrderOverdue(o, todayIso)).length;
  const completionPercentage =
    totalOrders === 0 ? 0 : Math.round((servedOrders / totalOrders) * 100);

  return {
    project,
    totalOrders,
    servedOrders,
    overdueOrders,
    completionPercentage,
  };
}

export function filterAndSortOrders(
  orders: Order[],
  filters: OrderFiltersState,
  projects: Project[],
  crew: CrewMember[],
  todayIso: string = getTodayIsoDate(),
): Order[] {
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const crewMap = new Map(crew.map((c) => [c.id, c]));
  const query = filters.search.trim().toLowerCase();

  const filtered = orders.filter((order) => {
    if (filters.projectId !== 'all' && order.projectId !== filters.projectId) {
      return false;
    }

    if (filters.assigneeId === 'unassigned') {
      if (order.assigneeId !== null) return false;
    } else if (filters.assigneeId !== 'all' && order.assigneeId !== filters.assigneeId) {
      return false;
    }

    if (filters.priority !== 'all' && order.priority !== filters.priority) {
      return false;
    }

    if (filters.status !== 'all' && order.status !== filters.status) {
      return false;
    }

    if (filters.stationId && order.stationId !== filters.stationId) {
      return false;
    }

    if (filters.overdueOnly && !isOrderOverdue(order, todayIso)) {
      return false;
    }

    if (query) {
      const projectName = projectMap.get(order.projectId)?.name.toLowerCase() ?? '';
      const chefName = order.assigneeId
        ? (crewMap.get(order.assigneeId)?.name.toLowerCase() ?? '')
        : '';

      const matchesQuery =
        order.title.toLowerCase().includes(query) ||
        order.description.toLowerCase().includes(query) ||
        order.ticketNumber.toLowerCase().includes(query) ||
        projectName.includes(query) ||
        chefName.includes(query);

      if (!matchesQuery) return false;
    }

    return true;
  });

  return sortOrders(filtered, filters.sortBy);
}

export function sortOrders(orders: Order[], sortBy: OrderSortOption): Order[] {
  const copy = [...orders];

  copy.sort((a, b) => {
    if (sortBy === 'deadline-asc') {
      if (a.dueDate && b.dueDate) {
        const cmp = a.dueDate.localeCompare(b.dueDate);
        if (cmp !== 0) return cmp;
      } else if (a.dueDate && !b.dueDate) {
        return -1;
      } else if (!a.dueDate && b.dueDate) {
        return 1;
      }
      return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
    }

    if (sortBy === 'priority-desc') {
      const diff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      if (diff !== 0) return diff;
      if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      if (a.dueDate) return -1;
      if (b.dueDate) return 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    }

    if (sortBy === 'created-desc') {
      return b.createdAt.localeCompare(a.createdAt);
    }

    // updated-desc
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  return copy;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
