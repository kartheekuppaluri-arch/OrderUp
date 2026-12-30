import type { CrewMember, OrderPriority, Project } from '@/types';
import { addDaysToIsoDate } from './dateUtils';
import { containsPhrase, tokenizeWords } from './textMatch';

export type DecoderConfidence = 'high' | 'medium' | 'low';

export type EvidenceField = 'chef' | 'deadline' | 'project' | 'priority';

/** The words in `sourceText` a field was read from: `sourceText.slice(start, end)`. */
export interface DecoderEvidence {
  field: EvidenceField;
  start: number;
  end: number;
}

interface TextSpan {
  start: number;
  end: number;
}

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
  evidence: DecoderEvidence[];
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

function findSpan(text: string, pattern: RegExp): TextSpan | null {
  const match = pattern.exec(text);
  if (!match) return null;
  const leading = match[0].length - match[0].trimStart().length;
  return { start: match.index + leading, end: match.index + match[0].length };
}

function extractDeadline(
  clause: string,
  referenceDate: Date,
): { dueDate: string | null; span: TextSpan | null } {
  const iso = findSpan(clause, /\b\d{4}-\d{2}-\d{2}\b/);
  if (iso) return { dueDate: clause.slice(iso.start, iso.end), span: iso };

  const relative: Array<[RegExp, number]> = [
    [/\b(?:today|tonight|eod)\b/i, 0],
    [/\b(?:by )?tomorrow\b/i, 1],
    [/\bnext week\b/i, 7],
  ];
  for (const [pattern, days] of relative) {
    const span = findSpan(clause, pattern);
    if (span) return { dueDate: addDaysToIsoDate(days, referenceDate), span };
  }

  for (let dayIdx = 0; dayIdx < WEEKDAYS.length; dayIdx += 1) {
    const dayName = WEEKDAYS[dayIdx];
    const span = findSpan(clause, new RegExp(`\\b(by|on|before|this|next)?\\s*${dayName}\\b`, 'i'));
    if (span) {
      const currentDay = referenceDate.getDay();
      let delta = (dayIdx - currentDay + 7) % 7;
      if (delta === 0) delta = 7;
      if (clause.toLowerCase().includes(`next ${dayName}`) && delta < 7) {
        delta += 7;
      }
      return { dueDate: addDaysToIsoDate(delta, referenceDate), span };
    }
  }

  return { dueDate: null, span: null };
}

const PRIORITY_CUES: Array<[OrderPriority, RegExp]> = [
  ['urgent', /\b(urgent|asap|immediately|critical|right away)\b/i],
  ['high', /\b(high priority|important|priority|soon)\b/i],
  ['low', /\b(low priority|whenever|no rush)\b/i],
];

function extractPriority(clause: string): {
  priority: OrderPriority;
  explicit: boolean;
  span: TextSpan | null;
} {
  for (const [priority, pattern] of PRIORITY_CUES) {
    const span = findSpan(clause, pattern);
    if (span) return { priority, explicit: true, span };
  }
  return { priority: 'medium', explicit: false, span: null };
}

/** Where a chef or project is named: the full name if it is there, otherwise its first word. */
function findName(text: string, name: string): TextSpan | null {
  for (const candidate of [name, name.split(/\s+/)[0]]) {
    if (candidate.length < 3) continue;
    const span = findSpan(
      text,
      new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(candidate)}(?![\\p{L}\\p{N}])`, 'iu'),
    );
    if (span) return span;
  }
  return null;
}

/** Orders the spans, moves them to positions in the full line, and drops any that overlap. */
function collectEvidence(
  spans: Record<EvidenceField, TextSpan | null>,
  offset: number,
): DecoderEvidence[] {
  let lastEnd = -1;
  return (Object.entries(spans) as Array<[EvidenceField, TextSpan | null]>)
    .flatMap(([field, span]) =>
      span ? [{ field, start: span.start + offset, end: span.end + offset }] : [],
    )
    .sort((x, y) => x.start - y.start)
    .filter((item) => {
      if (item.start < lastEnd) return false;
      lastEnd = item.end;
      return true;
    });
}

/**
 * Removes a chat timestamp and "Sender:" prefix, so the sender is never read as the assignee.
 * Handles "Meera:", "[10:14] Meera:" and WhatsApp's "28/12/26, 10:14 PM - Meera Rao:".
 */
function stripSenderPrefix(clause: string, crew: CrewMember[]): string {
  const body = clause
    .replace(/^\[[^\]]+\]\s*/, '')
    .replace(/^\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]m)?\s*-\s*/i, '')
    .trim();
  const prefix = body.match(/^@?([\p{L}][\p{L}.'’ ]{0,39}?)\s*:\s*/u);
  if (!prefix) return body;

  const label = prefix[1].toLowerCase();
  const isCrew = crew.some((member) => {
    const name = member.name.toLowerCase();
    return label === name || label === name.split(/\s+/)[0];
  });
  // "Please book these: ..." is the request itself, not a sender
  const isRequest =
    label.split(/\s+/).length > 3 ||
    /\b(please|pls)\b/.test(label) ||
    ACTION_VERBS.some((verb) => new RegExp(`\\b${verb}\\b`).test(label));
  return isCrew || !isRequest ? body.slice(prefix[0].length) : body;
}

// Crew names are swapped for "<1>" style markers ("<1,2>" when several people are meant)
const NAME = '@?\uE000([\\d,]+)\uE001';
const LEAD_IN =
  '(?:(?:hey|hi|hello|ok|okay|guys|so|also|then|please|pls|kindly|can|could|would|will)[,\\s]+)*';
const DUTY =
  "(?:(?:will|should|must|needs? to|has to|have to|is going to)(?!\\s+(?:be|not|have)\\b)|to|is (?:handling|responsible|in charge|on it|taking))\\b";

const RESPONSIBILITY_PATTERNS = [
  // "Rahul, ..." / "Hey Rahul: ..."
  `^${LEAD_IN}${NAME}\\s*[,:]`,
  // "Rahul please ..." / "Can Rahul book ..." / "Guys, Meera finish ..."
  `(?:^|[,;–-]\\s*)${LEAD_IN}${NAME},?\\s+(?:please|pls|kindly|can you|could you|you|${ACTION_VERBS.join('|')})\\b`,
  // "Rahul needs to ..." but not "check if Rahul will ..."
  `(?<!\\b(?:if|whether|that|when|until|once|after|before|because|since)\\s+)${NAME}\\s+${DUTY}`,
  // "assigned to Rahul" / "Owner: Rahul"
  `\\bassign(?:ed)?(?:\\s+(?:this|it|that))?\\s+(?:to\\s+)?${NAME}`,
  `\\bowner\\s*:?\\s*${NAME}`,
  // "please confirm the venue, Rahul"
  `,\\s*${NAME}[.!?\\s]*$`,
];

/** Finds who the message makes responsible. Merely mentioning a name is not enough. */
function extractAssignee(
  message: string,
  crew: CrewMember[],
): { assignee: CrewMember | null; ambiguous: boolean } {
  const aliases = new Map<string, number[]>();
  crew.forEach((member, index) => {
    const full = member.name.trim().toLowerCase();
    const first = full.split(/\s+/)[0];
    for (const alias of new Set(first.length >= 3 ? [full, first] : [full])) {
      aliases.set(alias, [...(aliases.get(alias) ?? []), index]);
    }
  });

  let marked = message;
  // Longest names first, so "Rahul Sharma" wins over "Rahul"
  for (const alias of [...aliases.keys()].sort((a, b) => b.length - a.length)) {
    if (!alias) continue;
    marked = marked.replace(
      new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(alias)}(?![\\p{L}\\p{N}])`, 'giu'),
      `\uE000${aliases.get(alias)!.join(',')}\uE001`,
    );
  }
  // "Rahul and Meera" / "Rahul, Meera" act as one group
  marked = marked.replace(/\uE001(?:\s*(?:,|&|\/|\band\b|\bor\b)\s*)+@?\uE000/giu, ',');

  const responsible = new Set<string>();
  for (const pattern of RESPONSIBILITY_PATTERNS) {
    for (const match of marked.matchAll(new RegExp(pattern, 'giu'))) {
      match[1].split(',').forEach((index) => responsible.add(index));
    }
  }

  return {
    assignee: responsible.size === 1 ? crew[Number([...responsible][0])] : null,
    ambiguous: responsible.size > 1,
  };
}

/** First words too generic to identify a project on their own. */
const GENERIC_PROJECT_WORDS = [
  'annual', 'monthly', 'weekly', 'club', 'college', 'student', 'team', 'event', 'project',
];

function extractProject(clause: string, fullText: string, projects: Project[]): Project | null {
  const check = (text: string): Project | null => {
    const words = tokenizeWords(text);
    const named = projects.filter((project) => containsPhrase(words, project.name));
    if (named.length > 0) return named.length === 1 ? named[0] : null;

    const matches = projects.filter((project) => {
      const shortName = tokenizeWords(project.name)[0] ?? '';
      return (
        shortName.length >= 4 &&
        !GENERIC_PROJECT_WORDS.includes(shortName) &&
        !ACTION_VERBS.includes(shortName) &&
        containsPhrase(words, shortName)
      );
    });
    return matches.length === 1 ? matches[0] : null;
  };

  return check(clause) ?? check(fullText);
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildCleanTitle(message: string, assignee: CrewMember | null): string {
  let cleaned = message.trim();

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
    const message = stripSenderPrefix(clause, crew);
    if (NON_TASK_PATTERNS.some((p) => p.test(message))) continue;

    const lower = message.toLowerCase();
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

    const { assignee, ambiguous } = extractAssignee(message, crew);
    const { dueDate, span: deadlineSpan } = extractDeadline(message, referenceDate);
    const { priority, explicit: explicitPriority, span: prioritySpan } = extractPriority(message);
    const project = extractProject(message, trimmed, projects);
    const title = buildCleanTitle(message, assignee);

    let confidence: DecoderConfidence = 'low';
    let confidenceReason = 'Inferred task cue, but owner and deadline are unspecified.';

    if (ambiguous) {
      confidenceReason = 'More than one chef could be responsible; choose who should own this.';
    } else if (hasActionVerb && (assignee || dueDate)) {
      confidence = assignee && dueDate ? 'high' : 'medium';
      if (assignee && dueDate) {
        confidenceReason = `Explicit action, chef (${assignee.name}), and deadline detected.`;
      } else if (assignee) {
        confidenceReason = `Explicit action and chef (${assignee.name}) detected; deadline unset.`;
      } else {
        confidenceReason = 'Explicit action and deadline detected; no chef clearly named as responsible.';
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
      evidence: collectEvidence(
        {
          chef: assignee && findName(message, assignee.name),
          deadline: deadlineSpan,
          project: project && findName(message, project.name),
          priority: prioritySpan,
        },
        clause.length - message.length,
      ),
    });
  }

  return suggestions;
}
