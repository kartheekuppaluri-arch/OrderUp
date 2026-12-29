import type { ActivityEntry, CrewMember, Order, Project } from '@/types';
import { addDaysToIsoDate, formatShortDate, getTodayIsoDate, isOrderOverdue } from './dateUtils';

export interface ZReportData {
  projectId: string | 'all';
  projectName: string;
  generatedAt: string;
  overview: {
    totalOrders: number;
    servedOrders: number;
    inProgressOrders: number;
    todoOrders: number;
    blockedOrders: number;
    completionPercentage: number;
  };
  deadlineHealth: {
    overdueOrders: number;
    dueSoonOrders: number; // within 3 days
    upcomingOrders: number;
  };
  crewSummary: {
    totalCrew: number;
    unavailableCount: number;
    unassignedOrders: number;
    activeByMember: Array<{ name: string; activeCount: number; isAvailable: boolean }>;
  };
  priorityBreakdown: {
    urgent: number;
    high: number;
    medium: number;
    low: number;
  };
  recentActivity: ActivityEntry[];
  insights: string[];
}

export function generateZReport(
  project: Project | null,
  allOrders: Order[],
  crew: CrewMember[],
  activity: ActivityEntry[],
  todayIso: string = getTodayIsoDate(),
): ZReportData {
  const scopedOrders = project
    ? allOrders.filter((o) => o.projectId === project.id)
    : allOrders;

  const totalOrders = scopedOrders.length;
  const servedOrders = scopedOrders.filter((o) => o.status === 'served').length;
  const inProgressOrders = scopedOrders.filter((o) => o.status === 'in-progress').length;
  const todoOrders = scopedOrders.filter((o) => o.status === 'todo').length;
  const blockedOrders = scopedOrders.filter(
    (o) => o.status !== 'served' && Boolean(o.isBlocked),
  ).length;
  const completionPercentage =
    totalOrders === 0 ? 0 : Math.round((servedOrders / totalOrders) * 100);

  const [ty, tm, td] = todayIso.split('-').map(Number);
  const soonCutoff = addDaysToIsoDate(3, new Date(ty, tm - 1, td));

  let overdueOrders = 0;
  let dueSoonOrders = 0;
  let upcomingOrders = 0;

  for (const order of scopedOrders) {
    if (order.status === 'served') continue;
    if (isOrderOverdue(order, todayIso)) {
      overdueOrders += 1;
    } else if (order.dueDate) {
      if (order.dueDate <= soonCutoff) dueSoonOrders += 1;
      else upcomingOrders += 1;
    }
  }

  const unassignedOrders = scopedOrders.filter(
    (o) => o.status !== 'served' && o.assigneeId === null,
  ).length;

  const activeByMember = crew.map((member) => ({
    name: member.name,
    activeCount: scopedOrders.filter(
      (o) => o.assigneeId === member.id && o.status !== 'served',
    ).length,
    isAvailable: member.isAvailable !== false,
  }));

  const unavailableCount = crew.filter((c) => c.isAvailable === false).length;

  const priorityBreakdown = {
    urgent: scopedOrders.filter((o) => o.priority === 'urgent').length,
    high: scopedOrders.filter((o) => o.priority === 'high').length,
    medium: scopedOrders.filter((o) => o.priority === 'medium').length,
    low: scopedOrders.filter((o) => o.priority === 'low').length,
  };

  const scopedOrderIds = new Set(scopedOrders.map((o) => o.id));
  const recentActivity = activity
    .filter(
      (entry) =>
        !project ||
        entry.entityId === project.id ||
        scopedOrderIds.has(entry.entityId),
    )
    .slice(0, 6);

  // Deterministic, explainable insights
  const insights: string[] = [];
  if (totalOrders === 0) {
    insights.push('No orders have been added to this scope yet.');
  } else {
    insights.push(`The scope is ${completionPercentage}% complete (${servedOrders}/${totalOrders} served).`);
    if (overdueOrders > 0) {
      insights.push(`${overdueOrders} order${overdueOrders === 1 ? ' is' : 's are'} overdue.`);
    }
    if (blockedOrders > 0) {
      insights.push(`${blockedOrders} order${blockedOrders === 1 ? ' is' : 's are'} currently 86'd (blocked).`);
    }
    const highUrgentOpen = scopedOrders.filter(
      (o) => o.status !== 'served' && (o.priority === 'urgent' || o.priority === 'high'),
    ).length;
    if (highUrgentOpen > 0) {
      insights.push(`${highUrgentOpen} urgent or high-priority order${highUrgentOpen === 1 ? ' remains' : 's remain'} unfinished.`);
    }
    if (unassignedOrders > 0) {
      insights.push(`${unassignedOrders} open order${unassignedOrders === 1 ? ' has' : 's have'} no assigned chef.`);
    }
  }

  return {
    projectId: project?.id ?? 'all',
    projectName: project?.name ?? 'All Projects',
    generatedAt: new Date().toISOString(),
    overview: {
      totalOrders,
      servedOrders,
      inProgressOrders,
      todoOrders,
      blockedOrders,
      completionPercentage,
    },
    deadlineHealth: {
      overdueOrders,
      dueSoonOrders,
      upcomingOrders,
    },
    crewSummary: {
      totalCrew: crew.length,
      unavailableCount,
      unassignedOrders,
      activeByMember,
    },
    priorityBreakdown,
    recentActivity,
    insights,
  };
}

export function formatZReportPlainText(report: ZReportData): string {
  const dateStr = formatShortDate(getTodayIsoDate(new Date(report.generatedAt)));
  const lines = [
    `ORDER UP — END-OF-SHIFT Z-REPORT`,
    `Scope: ${report.projectName} (${dateStr})`,
    ``,
    `OVERVIEW`,
    `• Completion: ${report.overview.completionPercentage}% (${report.overview.servedOrders}/${report.overview.totalOrders} served)`,
    `• To Do: ${report.overview.todoOrders} | In Progress: ${report.overview.inProgressOrders} | Blocked (86'd): ${report.overview.blockedOrders}`,
    ``,
    `DEADLINE HEALTH`,
    `• Overdue: ${report.deadlineHealth.overdueOrders} | Due <=3d: ${report.deadlineHealth.dueSoonOrders} | Upcoming: ${report.deadlineHealth.upcomingOrders}`,
    ``,
    `CREW (${report.crewSummary.totalCrew} total, ${report.crewSummary.unassignedOrders} unassigned)`,
    ...report.crewSummary.activeByMember.map(
      (m) => `• ${m.name}: ${m.activeCount} active${m.isAvailable ? '' : ' [UNAVAILABLE]'}`,
    ),
    ``,
    `KEY OBSERVATIONS`,
    ...report.insights.map((i) => `• ${i}`),
  ];
  return lines.join('\n');
}
