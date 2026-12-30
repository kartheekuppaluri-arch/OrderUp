import type {
  ChefRecommendation,
  CrewMember,
  Order,
  OrderPriority,
} from '@/types';
import { calculateChefWorkload } from './calculations';
import { getTodayIsoDate } from './dateUtils';
import { containsPhrase, tokenizeWords } from './textMatch';

/** Joining words in a role such as "Design and Media" say nothing about skill. */
const ROLE_STOP_WORDS = ['and', 'the', 'for', 'with'];

export interface SmartAssignmentInput {
  title: string;
  description: string;
  priority: OrderPriority;
  dueDate: string | null;
}

/**
 * Deterministic, explainable chef recommendation utility.
 * Higher score = better fit. Ties break deterministically by lowest active workload, then name.
 */
export function recommendChefsForOrder(
  input: SmartAssignmentInput,
  crew: CrewMember[],
  orders: Order[],
  todayIso: string = getTodayIsoDate(),
): ChefRecommendation[] {
  const availableCrew = crew.filter((member) => member.isAvailable !== false);
  if (availableCrew.length === 0) return [];

  const words = tokenizeWords(`${input.title} ${input.description}`);
  const isUrgentOrder = input.priority === 'urgent' || input.priority === 'high';

  const workloads = availableCrew.map((member) => ({
    member,
    workload: calculateChefWorkload(member.id, orders, todayIso),
  }));

  const minActiveCount = Math.min(...workloads.map((w) => w.workload.activeCount));
  const minUrgentCount = Math.min(...workloads.map((w) => w.workload.urgentHighCount));

  const scored: ChefRecommendation[] = workloads.map(({ member, workload }) => {
    // Base score 100
    let score = 100;
    const reasons: string[] = [];

    // 1. Active workload penalty (12 pts per active order)
    score -= workload.activeCount * 12;
    if (workload.activeCount === 0) {
      reasons.push(`${member.name.split(' ')[0]} currently has zero active orders.`);
    } else if (workload.activeCount === minActiveCount) {
      reasons.push(
        `${member.name.split(' ')[0]} has the lowest active workload (${workload.activeCount} active).`,
      );
    }

    // 2. Urgent / high-priority active order penalty (8 pts each, 12 pts if new order is also urgent/high)
    const urgentPenalty = isUrgentOrder ? 12 : 8;
    score -= workload.urgentHighCount * urgentPenalty;
    if (workload.urgentHighCount === minUrgentCount && workloads.length > 1) {
      reasons.push(
        `Fewer urgent/high orders (${workload.urgentHighCount}) than busier crew members.`,
      );
    }

    // 3. Overdue pressure penalty (10 pts per overdue order)
    score -= workload.overdueCount * 10;

    // 4. Skill & specialty keyword match (+18 for specialty/role match, +10 per matching skill, capped)
    const matchedKeywords: string[] = [];
    const roleTokens = tokenizeWords(`${member.role} ${member.specialty}`).filter(
      (t) => t.length >= 3 && !ROLE_STOP_WORDS.includes(t),
    );

    for (const token of roleTokens) {
      if (containsPhrase(words, token) && !matchedKeywords.includes(token)) {
        matchedKeywords.push(token);
      }
    }

    let skillBonus = 0;
    for (const skill of member.skills) {
      const normalized = skill.trim().toLowerCase();
      if (normalized.length >= 2 && containsPhrase(words, normalized)) {
        skillBonus += 14;
        if (!matchedKeywords.includes(skill)) {
          matchedKeywords.push(skill);
        }
      }
    }

    if (matchedKeywords.length > 0) {
      score += Math.min(30, skillBonus + (matchedKeywords.length > 0 ? 10 : 0));
      reasons.unshift(
        `Relevant ${matchedKeywords.slice(0, 2).join(' & ')} experience (${member.specialty}).`,
      );
    }

    // 5. Upcoming deadline pressure: if order has a tight deadline (<= 3 days), prefer balanced chefs
    if (input.dueDate && workload.status === 'OVERLOADED') {
      score -= 15;
    }

    if (reasons.length === 0) {
      reasons.push(
        `Balanced availability with ${workload.activeCount} active order${workload.activeCount === 1 ? '' : 's'}.`,
      );
    }

    return {
      member,
      workload,
      score,
      reasons,
    };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.workload.activeCount !== b.workload.activeCount) {
      return a.workload.activeCount - b.workload.activeCount;
    }
    return a.member.name.localeCompare(b.member.name);
  });

  return scored;
}
