import type { CrewMember, Order, Project } from '@/types';
import { calculateChefWorkload } from './calculations';
import { getTodayIsoDate, isOrderOverdue } from './dateUtils';

export type ReadinessStatus = 'READY' | 'NEEDS ATTENTION' | 'AT RISK' | 'LIMITED DATA';

export type InsightSeverity = 'critical' | 'warning' | 'info';

export interface ReadinessInsight {
  id: string;
  severity: InsightSeverity;
  title: string;
  explanation: string;
  suggestedAction: string;
  linkTo: string;
}

export interface ReadinessBreakdown {
  completionScore: number; // max 35
  overdueScore: number; // max 25
  urgentPendingScore: number; // max 15
  deadlinePressureScore: number; // max 15
  workloadBalanceScore: number; // max 10
}

export interface ProjectReadinessReport {
  projectId: string | 'all';
  projectName: string;
  deadline: string | null;
  daysUntilDeadline: number | null;
  score: number;
  status: ReadinessStatus;
  summaryText: string;
  insufficientData: boolean;
  totalOrders: number;
  servedOrders: number;
  pendingOrders: number;
  overdueOrders: number;
  urgentUnfinishedOrders: number;
  unassignedOrders: number;
  completionPercentage: number;
  breakdown: ReadinessBreakdown;
  insights: ReadinessInsight[];
  calculatedAt: string;
}

/**
 * Deterministic weighted readiness formula (0-100):
 * - Order completion:          35%
 * - Overdue order health:      25%
 * - Urgent/high pending health:15%
 * - Deadline pressure:         15%
 * - Crew workload balance:     10%
 */
export function calculateProjectReadiness(
  project: Project | null,
  allOrders: Order[],
  crew: CrewMember[],
  todayIso: string = getTodayIsoDate(),
): ProjectReadinessReport {
  const scopedOrders = project
    ? allOrders.filter((o) => o.projectId === project.id)
    : allOrders;

  const totalOrders = scopedOrders.length;
  const servedOrders = scopedOrders.filter((o) => o.status === 'served').length;
  const unfinishedOrders = scopedOrders.filter((o) => o.status !== 'served');
  const blockedOrdersList = unfinishedOrders.filter((o) => Boolean(o.isBlocked));
  const blockedOrders = blockedOrdersList.length;
  const pendingOrders = unfinishedOrders.length;
  const overdueOrdersList = scopedOrders.filter((o) => isOrderOverdue(o, todayIso));
  const overdueOrders = overdueOrdersList.length;

  // Avoid double-counting: urgent/high unfinished excludes orders already counted as overdue
  const nonOverdueUrgentHigh = unfinishedOrders.filter(
    (o) =>
      !isOrderOverdue(o, todayIso) &&
      (o.priority === 'urgent' || o.priority === 'high'),
  );
  const urgentUnfinishedOrders = unfinishedOrders.filter(
    (o) => o.priority === 'urgent' || o.priority === 'high',
  ).length;

  const unassignedOrders = unfinishedOrders.filter((o) => o.assigneeId === null).length;
  const completionPercentage =
    totalOrders === 0 ? 0 : Math.round((servedOrders / totalOrders) * 100);

  const deadline = project?.deadline ?? null;
  let daysUntilDeadline: number | null = null;
  if (deadline) {
    const [ty, tm, td] = todayIso.split('-').map(Number);
    const [dy, dm, dd] = deadline.split('-').map(Number);
    const todayMs = Date.UTC(ty, tm - 1, td);
    const dueMs = Date.UTC(dy, dm - 1, dd);
    daysUntilDeadline = Math.round((dueMs - todayMs) / 86400000);
  }

  // Insufficient data edge case: 0 orders
  if (totalOrders === 0) {
    return {
      projectId: project?.id ?? 'all',
      projectName: project?.name ?? 'All Projects',
      deadline,
      daysUntilDeadline,
      score: 0,
      status: 'LIMITED DATA',
      summaryText:
        'No orders exist for this selection yet. Add orders in the Kitchen to compute a reliable readiness score.',
      insufficientData: true,
      totalOrders: 0,
      servedOrders: 0,
      pendingOrders: 0,
      overdueOrders: 0,
      urgentUnfinishedOrders: 0,
      unassignedOrders: 0,
      completionPercentage: 0,
      breakdown: {
        completionScore: 0,
        overdueScore: 0,
        urgentPendingScore: 0,
        deadlinePressureScore: 0,
        workloadBalanceScore: 0,
      },
      insights: [
        {
          id: 'no-orders',
          severity: 'info',
          title: 'No orders recorded yet',
          explanation: 'Readiness cannot be verified without tasks on the Kitchen board.',
          suggestedAction: 'Add initial orders for this project in the Kitchen.',
          linkTo: '/app/kitchen',
        },
      ],
      calculatedAt: new Date().toISOString(),
    };
  }

  // 1. Order completion (35 pts)
  const completionScore = Math.round((servedOrders / totalOrders) * 35);

  // 2. Overdue health (25 pts) - lose 8 pts per overdue order, floored at 0
  const overduePenalty = Math.min(25, overdueOrders * 8);
  const overdueScore = 25 - overduePenalty;

  // 3. Urgent/high non-overdue pending health (15 pts) - lose 4 pts each
  const urgentPenalty = Math.min(15, nonOverdueUrgentHigh.length * 4);
  const urgentPendingScore = 15 - urgentPenalty;

  // 4. Deadline pressure (15 pts)
  let deadlinePressureScore = 15;
  if (pendingOrders > 0 && daysUntilDeadline !== null) {
    const remainingRatio = pendingOrders / totalOrders;
    if (daysUntilDeadline < 0) {
      deadlinePressureScore = Math.max(0, Math.round(5 * (1 - remainingRatio)));
    } else if (daysUntilDeadline <= 2) {
      deadlinePressureScore = Math.max(0, Math.round(15 * (1 - remainingRatio * 0.9)));
    } else if (daysUntilDeadline <= 7) {
      deadlinePressureScore = Math.max(0, Math.round(15 * (1 - remainingRatio * 0.55)));
    } else {
      deadlinePressureScore = Math.max(0, Math.round(15 * (1 - remainingRatio * 0.2)));
    }
  }

  // 5. Crew workload balance (10 pts)
  let workloadBalanceScore = 10;
  const workloads = crew.map((m) => ({
    member: m,
    workload: calculateChefWorkload(m.id, allOrders, todayIso),
  }));
  const overloadedChefs = workloads.filter((w) => w.workload.status === 'OVERLOADED');
  if (crew.length === 0) {
    workloadBalanceScore = 4;
  } else {
    const unassignedPenalty = Math.min(5, unassignedOrders * 2);
    const overloadPenalty = Math.min(6, overloadedChefs.length * 3);
    workloadBalanceScore = Math.max(0, 10 - unassignedPenalty - overloadPenalty);
  }

  const rawScore =
    completionScore +
    overdueScore +
    urgentPendingScore +
    deadlinePressureScore +
    workloadBalanceScore;
  const score = Math.max(0, Math.min(100, rawScore));

  let status: ReadinessStatus = 'AT RISK';
  if (score >= 80) status = 'READY';
  else if (score >= 50) status = 'NEEDS ATTENTION';

  let summaryText = `${completionPercentage}% of orders are served.`;
  if (status === 'READY') {
    summaryText = `Strong position: ${servedOrders}/${totalOrders} orders served with manageable deadlines.`;
  } else if (status === 'NEEDS ATTENTION') {
    summaryText = `${pendingOrders} order${pendingOrders === 1 ? '' : 's'} remain open${
      overdueOrders > 0 ? ` (${overdueOrders} overdue)` : ''
    }. Clear blockers before event day.`;
  } else {
    summaryText = `High risk: ${overdueOrders} overdue and ${urgentUnfinishedOrders} urgent/high unfinished orders need immediate attention.`;
  }

  // Build sorted actionable insights
  const insights: ReadinessInsight[] = [];

  if (overdueOrders > 0) {
    const firstOverdue = overdueOrdersList[0];
    insights.push({
      id: 'overdue-orders',
      severity: 'critical',
      title: `${overdueOrders} order${overdueOrders === 1 ? ' is' : 's are'} overdue`,
      explanation: `"${firstOverdue.title}" (${firstOverdue.ticketNumber}) and ${
        overdueOrders === 1 ? 'its' : 'related'
      } deliverables are past their deadline.`,
      suggestedAction: 'Review overdue tickets in the Kitchen and update deadlines or reassign.',
      linkTo: '/app/kitchen',
    });
  }

  if (blockedOrders > 0) {
    const firstBlocked = blockedOrdersList[0];
    insights.push({
      id: 'blocked-orders',
      severity: 'critical',
      title: `${blockedOrders} order${blockedOrders === 1 ? ' is' : 's are'} 86'd (blocked)`,
      explanation: `"${firstBlocked.title}" (${firstBlocked.ticketNumber}) is blocked: ${
        firstBlocked.blockedReason ?? 'Blocked'
      }.`,
      suggestedAction: "Resolve blockers on The 86'd Board in the Kitchen.",
      linkTo: '/app/kitchen',
    });
  }

  if (daysUntilDeadline !== null && daysUntilDeadline < 0 && pendingOrders > 0) {
    insights.push({
      id: 'deadline-passed',
      severity: 'critical',
      title: 'Project deadline has passed with open orders',
      explanation: `${pendingOrders} order${pendingOrders === 1 ? ' remains' : 's remain'} unfinished past the target date.`,
      suggestedAction: 'Close completed work or reschedule the project deadline.',
      linkTo: '/app/kitchen',
    });
  } else if (
    daysUntilDeadline !== null &&
    daysUntilDeadline <= 5 &&
    pendingOrders > 0 &&
    completionPercentage < 80
  ) {
    insights.push({
      id: 'approaching-deadline',
      severity: 'warning',
      title: `Event is in ${daysUntilDeadline} day${daysUntilDeadline === 1 ? '' : 's'} with ${
        100 - completionPercentage
      }% pending`,
      explanation: `${pendingOrders} of ${totalOrders} orders still need to be served before ${deadline}.`,
      suggestedAction: 'Prioritise In Progress orders and clear blockers today.',
      linkTo: '/app/kitchen',
    });
  }

  if (urgentUnfinishedOrders > 0) {
    insights.push({
      id: 'urgent-unfinished',
      severity: 'warning',
      title: `${urgentUnfinishedOrders} urgent or high-priority order${
        urgentUnfinishedOrders === 1 ? ' remains' : 's remain'
      } unfinished`,
      explanation: 'High-impact deliverables can stall other event stations if delayed.',
      suggestedAction: 'Focus active crew on Urgent/High tickets first.',
      linkTo: '/app/kitchen',
    });
  }

  if (unassignedOrders > 0) {
    insights.push({
      id: 'unassigned-orders',
      severity: 'warning',
      title: `${unassignedOrders} open order${unassignedOrders === 1 ? ' has' : 's have'} no assigned chef`,
      explanation: 'Unowned orders frequently get missed during event week.',
      suggestedAction: 'Use Smart Chef Assignment on unassigned tickets.',
      linkTo: '/app/kitchen',
    });
  }

  if (overloadedChefs.length > 0) {
    const topOverloaded = overloadedChefs.sort(
      (a, b) => b.workload.activeCount - a.workload.activeCount,
    )[0];
    insights.push({
      id: 'crew-overload',
      severity: 'warning',
      title: `${topOverloaded.member.name} has ${topOverloaded.workload.activeCount} active orders`,
      explanation: 'Concentrating too many active tickets on one chef risks bottlenecks.',
      suggestedAction: 'Rebalance active orders on the Crew page.',
      linkTo: '/app/crew',
    });
  }

  if (crew.length === 0) {
    insights.push({
      id: 'no-crew',
      severity: 'info',
      title: 'No crew members in workspace',
      explanation: 'Workload balance cannot be assessed without crew members.',
      suggestedAction: 'Add team members on the Crew page.',
      linkTo: '/app/crew',
    });
  }

  if (insights.length === 0 && servedOrders === totalOrders) {
    insights.push({
      id: 'all-served',
      severity: 'info',
      title: 'All orders are served',
      explanation: 'Every ticket in this scope is complete.',
      suggestedAction: 'Perform a final walkthrough before kickoff.',
      linkTo: '/app/kitchen',
    });
  }

  return {
    projectId: project?.id ?? 'all',
    projectName: project?.name ?? 'All Projects',
    deadline,
    daysUntilDeadline,
    score,
    status,
    summaryText,
    insufficientData: false,
    totalOrders,
    servedOrders,
    pendingOrders,
    overdueOrders,
    urgentUnfinishedOrders,
    unassignedOrders,
    completionPercentage,
    breakdown: {
      completionScore,
      overdueScore,
      urgentPendingScore,
      deadlinePressureScore,
      workloadBalanceScore,
    },
    insights,
    calculatedAt: new Date().toISOString(),
  };
}
