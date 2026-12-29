import type {
  CrewMember,
  Order,
  OrderPriority,
  OrderStatus,
  Project,
} from '@/types';
import { calculateChefWorkload, calculateProjectSummary } from './calculations';
import { getTodayIsoDate, isOrderOverdue } from './dateUtils';

export interface DistributionItem {
  key: string;
  label: string;
  count: number;
  percentage: number;
}

export interface WorkspaceAnalytics {
  totalOrders: number;
  completedOrders: number;
  pendingOrders: number;
  overdueOrders: number;
  byStatus: DistributionItem[];
  byPriority: DistributionItem[];
  projectCompletion: Array<{
    projectId: string;
    name: string;
    totalOrders: number;
    servedOrders: number;
    completionPercentage: number;
  }>;
  crewWorkload: Array<{
    memberId: string;
    name: string;
    role: string;
    activeCount: number;
    servedCount: number;
  }>;
}

const STATUS_LABELS: Array<{ key: OrderStatus; label: string }> = [
  { key: 'todo', label: 'To Do' },
  { key: 'in-progress', label: 'In Progress' },
  { key: 'served', label: 'Served' },
];

const PRIORITY_LABELS: Array<{ key: OrderPriority; label: string }> = [
  { key: 'urgent', label: 'Urgent' },
  { key: 'high', label: 'High' },
  { key: 'medium', label: 'Medium' },
  { key: 'low', label: 'Low' },
];

export function computeWorkspaceAnalytics(
  orders: Order[],
  projects: Project[],
  crew: CrewMember[],
  todayIso: string = getTodayIsoDate(),
): WorkspaceAnalytics {
  const totalOrders = orders.length;
  const completedOrders = orders.filter((o) => o.status === 'served').length;
  const pendingOrders = totalOrders - completedOrders;
  const overdueOrders = orders.filter((o) => isOrderOverdue(o, todayIso)).length;

  const pct = (count: number) =>
    totalOrders === 0 ? 0 : Math.round((count / totalOrders) * 100);

  const byStatus: DistributionItem[] = STATUS_LABELS.map(({ key, label }) => {
    const count = orders.filter((o) => o.status === key).length;
    return { key, label, count, percentage: pct(count) };
  });

  const byPriority: DistributionItem[] = PRIORITY_LABELS.map(({ key, label }) => {
    const count = orders.filter((o) => o.priority === key).length;
    return { key, label, count, percentage: pct(count) };
  });

  const projectCompletion = projects.map((project) => {
    const summary = calculateProjectSummary(project, orders, todayIso);
    return {
      projectId: project.id,
      name: project.name,
      totalOrders: summary.totalOrders,
      servedOrders: summary.servedOrders,
      completionPercentage: summary.completionPercentage,
    };
  });

  const crewWorkload = crew.map((member) => {
    const workload = calculateChefWorkload(member.id, orders, todayIso);
    return {
      memberId: member.id,
      name: member.name,
      role: member.role,
      activeCount: workload.activeCount,
      servedCount: workload.servedCount,
    };
  });

  return {
    totalOrders,
    completedOrders,
    pendingOrders,
    overdueOrders,
    byStatus,
    byPriority,
    projectCompletion,
    crewWorkload,
  };
}
