import type { CrewMember, OrderPriority, Project } from '@/types';
import { addDaysToIsoDate, getTodayIsoDate } from './dateUtils';

export type DecoderConfidence = 'high' | 'medium' | 'low';

export interface DecodedOrderSuggestion {
  id: string;
  selected: boolean;
  sourceText: string;
  title: string;
  description: string;
  projectId: string | null;
  assigneeId: string | null;
  priority: OrderPriority;
  dueDate: string | null;
  confidence: DecoderConfidence;
  confidenceReason: string;
}

const ACTION_VERBS = [
  'confirm',
  'finish',
  'complete',
  'create',
  'make',
  'design',
  'book',
  'reserve',
  'send',
  'share',
  'prepare',
  'publish',
  'launch',
  'test',
  'verify',
  'check',
  'coordinate',
  'review',
  'update',
  'print',
  'order',
  'draft',
  'collect',
  'arrange',
  'set up',
  'setup',
  'upload',
  'fix',
  'call',
  'email',
  'submit',
];

const WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

const NON_TASK_PATTERNS = [
  /^(hi|hey|hello|thanks|thank you|ok|okay|cool|sounds good|got it|nice|great)[!.\s]*$/i,
];

function extractDeadline(clause: string, referenceDate: Date): string | null {
  const lower = clause.toLowerCase();

  const isoMatch = lower.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];

  if (/\btoday\b|\btonight\b|\beod\b/.test(lower)) {
    return getTodayIsoDate(referenceDate);
  }
  if (/\btomorrow\b/.test(lower)) {
    return addDaysToIsoDate(1, referenceDate);
  }
  if (/\bnext week\b/.test(lower)) {
    return addDaysToIsoDate(7, referenceDate);
  }

  for (let dayIdx = 0; dayIdx < WEEKDAYS.length; dayIdx += 1) {
    const dayName = WEEKDAYS[dayIdx];
    const regex = new RegExp(`\\b(by|on|before|this|next)?\\s*${dayName}\\b`, 'i');
    if (regex.test(lower)) {
      const currentDay = referenceDate.getDay();
      let delta = (dayIdx - currentDay + 7) % 7;
      if (delta === 0) delta = 7;
      if (lower.includes(`next ${dayName}`) && delta < 7) {
        delta += 7;
      }
      return addDaysToIsoDate(delta, referenceDate);
    }
  }

  return null;
}

function extractPriority(clause: string): { priority: OrderPriority; explicit: boolean } {
  const lower = clause.toLowerCase();
  if (/\b(urgent|asap|immediately|critical|right away)\b/.test(lower)) {
    return { priority: 'urgent', explicit: true };
  }
  if (/\b(high priority|important|priority|soon)\b/.test(lower)) {
    return { priority: 'high', explicit: true };
  }
  if (/\b(low priority|whenever|no rush)\b/.test(lower)) {
    return { priority: 'low', explicit: true };
  }
  return { priority: 'medium', explicit: false };
}

function extractAssignee(clause: string, crew: CrewMember[]): CrewMember | null {
  const lower = clause.toLowerCase();
  if (/\b(someone|anyone|somebody|anybody)\b/.test(lower)) {
    // Check if an explicit crew name is ALSO mentioned (e.g. "Rahul, someone...")
    // Otherwise never invent an assignee for "someone"
  }

  for (const member of crew) {
    const fullLower = member.name.toLowerCase();
    const firstLower = fullLower.split(/\s+/)[0];
    if (
      new RegExp(`\\b${escapeRegExp(fullLower)}\\b`, 'i').test(lower) ||
      (firstLower.length >= 3 &&
        new RegExp(`\\b${escapeRegExp(firstLower)}\\b`, 'i').test(lower))
    ) {
      return member;
    }
  }
  return null;
}

function extractProject(clause: string, fullText: string, projects: Project[]): Project | null {
  const check = (text: string): Project | null => {
    const lower = text.toLowerCase();
    const matches: Project[] = [];
    for (const proj of projects) {
      const projLower = proj.name.toLowerCase();
      const shortToken = projLower.split(/[\s']/)[0];
      if (
        lower.includes(projLower) ||
        (shortToken.length >= 4 && lower.includes(shortToken))
      ) {
        matches.push(proj);
      }
    }
    return matches.length === 1 ? matches[0] : null;
  };

  return check(clause) ?? check(fullText);
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildCleanTitle(clause: string, assignee: CrewMember | null): string {
  let cleaned = clause.trim();

  // Strip chat timestamp/sender prefix like "[10:14] Rahul:" or "Ananya:"
  cleaned = cleaned.replace(/^\[[^\]]+\]\s*/g, '');
  cleaned = cleaned.replace(/^[A-Za-z][A-Za-z\s]{1,24}:\s*/g, '');

  // Strip leading assignee callout ("Rahul, please ..." or "Meera ...")
  if (assignee) {
    const first = assignee.name.split(/\s+/)[0];
    cleaned = cleaned.replace(
      new RegExp(`^(${escapeRegExp(assignee.name)}|${escapeRegExp(first)})[,:\\s]+`, 'i'),
      '',
    );
  }

  // Strip filler lead-ins
  cleaned = cleaned.replace(
    /^(please|pls|kindly|can someone|someone needs to|someone should|we need to|need to|remember to|don't forget to)\s+/i,
    '',
  );

  // Strip trailing deadline phrases
  cleaned = cleaned.replace(
    /\s+\b(by|before|on)\s+(today|tonight|tomorrow|next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{4}-\d{2}-\d{2})\b.*$/i,
    '',
  );
  cleaned = cleaned.replace(/\s*\b(asap|urgent)\b[.!]*$/i, '');
  cleaned = cleaned.replace(/[.!?]+$/, '').trim();

  if (!cleaned) return 'Follow up on chat request';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function parseConversationToOrders(
  rawText: string,
  crew: CrewMember[],
  projects: Project[],
  referenceDate: Date = new Date(),
): DecodedOrderSuggestion[] {
  const trimmed = rawText.trim();
  if (trimmed.length < 4) return [];

  // Split by newlines or sentence boundaries
  const rawClauses = trimmed
    .split(/\r?\n+|(?<=[.!?])\s+/)
    .map((c) => c.trim())
    .filter((c) => c.length >= 6);

  const suggestions: DecodedOrderSuggestion[] = [];

  for (let i = 0; i < rawClauses.length; i += 1) {
    const clause = rawClauses[i];
    if (NON_TASK_PATTERNS.some((p) => p.test(clause))) continue;

    const lower = clause.toLowerCase();
    const hasActionVerb = ACTION_VERBS.some((verb) =>
      new RegExp(`\\b${escapeRegExp(verb)}\\b`, 'i').test(lower),
    );
    const hasTaskCue =
      /\b(please|need to|needs to|must|should|has to|finish|by tomorrow|by friday|by monday|by tuesday|by wednesday|by thursday|by saturday|by sunday|is urgent|take that up)\b/i.test(
        lower,
      );

    if (!hasActionVerb && !hasTaskCue) {
      continue;
    }

    // Skip pure announcement lines like "Guys, TechFest is next Friday."
    if (!hasActionVerb && /\bis\s+(next|on|this)\b/i.test(lower)) {
      continue;
    }

    const assignee = extractAssignee(clause, crew);
    const dueDate = extractDeadline(clause, referenceDate);
    const { priority, explicit: explicitPriority } = extractPriority(clause);
    const project = extractProject(clause, trimmed, projects);
    const title = buildCleanTitle(clause, assignee);

    let confidence: DecoderConfidence = 'low';
    let confidenceReason = 'Inferred task cue, but owner and deadline are unspecified.';

    if (hasActionVerb && (assignee || dueDate)) {
      confidence = assignee && dueDate ? 'high' : 'medium';
      if (assignee && dueDate) {
        confidenceReason = `Explicit action, chef (${assignee.name}), and deadline detected.`;
      } else if (assignee) {
        confidenceReason = `Explicit action and chef (${assignee.name}) detected; deadline unset.`;
      } else {
        confidenceReason = 'Explicit action and deadline detected; no chef mentioned.';
      }
    } else if (hasActionVerb || explicitPriority) {
      confidence = 'medium';
      confidenceReason = 'Actionable request detected; verify assignee and deadline.';
    }

    suggestions.push({
      id: `dec-${i}-${title.slice(0, 8).replace(/\s+/g, '')}`,
      selected: confidence !== 'low',
      sourceText: clause,
      title,
      description: `Decoded from chat: "${clause}"`,
      projectId: project?.id ?? null,
      assigneeId: assignee?.id ?? null,
      priority,
      dueDate,
      confidence,
      confidenceReason,
    });
  }

  return suggestions;
}
