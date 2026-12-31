import type { ZodType, ZodTypeDef } from 'zod';
import {
  closedDateSchema,
  persistedActivitySchema,
  persistedCrewSchema,
  persistedOrderSchema,
  persistedProjectSchema,
  persistedTemplateSchema,
  persistedWorkspaceSchema,
  STORAGE_KEY,
  STORAGE_VERSION,
  type PersistedKitchenData,
} from './validation';

/** Untouched copies of damaged saves live here, separate from the live workspace key. */
export const RECOVERY_STORAGE_KEY = `${STORAGE_KEY}-recovery`;

export interface DataRecovery {
  /** partial: readable records were loaded. unreadable: the demo workspace was loaded instead. */
  outcome: 'partial' | 'unreadable';
  issues: string[];
  /** Exact raw LocalStorage payloads, oldest first. */
  copies: string[];
  /** False when the browser refused to store the copy; saving is paused until the user decides. */
  preserved: boolean;
}

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Validates one record. Fields listed in `fallbacks` are safe to blank (they never carry a
 * relationship, status or date we would have to invent); any other invalid field rejects the record.
 */
function repairRecord<T>(
  schema: ZodType<T, ZodTypeDef, unknown>,
  value: unknown,
  fallbacks: UnknownRecord,
): { record: T | null; resetFields: string[] } {
  const first = schema.safeParse(value);
  if (first.success) return { record: first.data, resetFields: [] };
  if (!isRecord(value)) return { record: null, resetFields: [] };

  const patched: UnknownRecord = { ...value };
  const resetFields: string[] = [];
  for (const issue of first.error.issues) {
    const field = String(issue.path[0] ?? '');
    if (!(field in fallbacks)) return { record: null, resetFields: [] };
    patched[field] = fallbacks[field];
    // A field that was simply absent loses nothing, so it is not reported
    if (value[field] !== undefined && !resetFields.includes(field)) resetFields.push(field);
  }

  const second = schema.safeParse(patched);
  return second.success
    ? { record: second.data, resetFields }
    : { record: null, resetFields: [] };
}

function repairList<T>(
  source: UnknownRecord,
  key: string,
  label: string,
  schema: ZodType<T, ZodTypeDef, unknown>,
  fallbacks: UnknownRecord,
  issues: string[],
): T[] {
  const list = source[key];
  if (!Array.isArray(list)) {
    issues.push(`The saved ${key} list was missing or unreadable.`);
    return [];
  }

  const records: T[] = [];
  list.forEach((item: unknown, index) => {
    const raw = isRecord(item) ? item : {};
    const name = [raw.ticketNumber, raw.name].find((v) => typeof v === 'string' && v !== '');
    const title = `${label} ${typeof name === 'string' ? `"${name}"` : `#${index + 1}`}`;

    const { record, resetFields } = repairRecord(schema, item, fallbacks);
    if (!record) {
      issues.push(`${title} could not be read and was left out.`);
      return;
    }
    if (resetFields.length > 0) {
      issues.push(`${title}: cleared unreadable ${resetFields.join(', ')}.`);
    }
    records.push(record);
  });
  return records;
}

/** Highest ticket number seen anywhere in the save, so numbers are never reused. */
function nextTicketAfter(raw: string): number {
  const used = [...raw.matchAll(/ORD-(\d{1,9})\b/g)].map((match) => Number(match[1]));
  return used.reduce((max, value) => Math.max(max, value), 100) + 1;
}

/** Salvages valid records from a save that failed validation. Null when nothing is usable. */
export function recoverKitchenData(
  parsed: unknown,
  raw: string,
): { data: PersistedKitchenData | null; issues: string[] } {
  if (!isRecord(parsed)) {
    return { data: null, issues: ['The saved workspace is not in a recognisable format.'] };
  }

  const issues: string[] = [];
  const now = new Date().toISOString();
  const timestamps = { createdAt: now, updatedAt: now };

  // Checked one by one, so a single damaged entry does not cost the club its whole calendar
  const savedWorkspace = isRecord(parsed.workspace) ? { ...parsed.workspace } : parsed.workspace;
  if (isRecord(savedWorkspace) && savedWorkspace.closedDates !== undefined) {
    savedWorkspace.closedDates = repairList(
      savedWorkspace, 'closedDates', 'Closed date', closedDateSchema, {}, issues,
    );
  }

  const workspaceResult = repairRecord(persistedWorkspaceSchema, savedWorkspace, {
    id: 'recovered-workspace',
    name: 'Recovered Workspace',
    description: '',
    holidayCountry: undefined,
    holidayRegion: undefined,
    ...timestamps,
  });
  if (!workspaceResult.record) {
    issues.push('Workspace details could not be read.');
  } else if (workspaceResult.resetFields.length > 0) {
    issues.push(`Workspace details: cleared unreadable ${workspaceResult.resetFields.join(', ')}.`);
  }

  const projects = repairList(parsed, 'projects', 'Project', persistedProjectSchema, {
    description: '',
    category: '',
    location: undefined,
    latitude: undefined,
    longitude: undefined,
    venue: undefined,
    registration: undefined,
    isOutdoorEvent: false,
    ...timestamps,
  }, issues);

  const orders = repairList(parsed, 'orders', 'Order', persistedOrderSchema, {
    description: '',
    assigneeId: null,
    dueDate: null,
    isBlocked: undefined,
    blockedReason: undefined,
    blockedNote: undefined,
    blockedAt: undefined,
    ...timestamps,
  }, issues);

  const crew = repairList(parsed, 'crew', 'Chef', persistedCrewSchema, {
    role: '',
    specialty: '',
    skills: [],
    description: '',
    avatar: undefined,
    isAvailable: undefined,
    unavailabilityReason: undefined,
    createdAt: now,
  }, issues);

  const activity = parsed.activity === undefined
    ? []
    : repairList(parsed, 'activity', 'Activity entry', persistedActivitySchema, {}, issues);

  const templates = parsed.templates === undefined
    ? []
    : repairList(parsed, 'templates', 'Template', persistedTemplateSchema, {
        description: '',
        category: '',
        ...timestamps,
      }, issues);

  const hasRecords = projects.length + orders.length + crew.length > 0
    || templates.some((template) => !template.isStarter);
  if (!workspaceResult.record && !hasRecords) return { data: null, issues };

  const savedNext = parsed.nextTicketNumber;
  const nextTicketNumber = Math.max(
    typeof savedNext === 'number' && Number.isSafeInteger(savedNext) ? savedNext : 0,
    nextTicketAfter(raw),
  );

  return {
    data: {
      version: typeof parsed.version === 'number' ? parsed.version : STORAGE_VERSION,
      workspace: workspaceResult.record ?? {
        id: 'recovered-workspace',
        name: 'Recovered Workspace',
        description: '',
        ...timestamps,
      },
      projects,
      orders,
      crew,
      activity,
      templates,
      nextTicketNumber,
      selectedProjectId:
        typeof parsed.selectedProjectId === 'string' ? parsed.selectedProjectId : 'all',
    },
    issues,
  };
}

/** Drops references that point at nothing, reporting each one instead of hiding it. */
export function enforceReferences(
  data: PersistedKitchenData,
): { data: PersistedKitchenData; issues: string[] } {
  const issues: string[] = [];
  const projectIds = new Set(data.projects.map((p) => p.id));
  const crewIds = new Set(data.crew.map((c) => c.id));

  const orders = data.orders
    .filter((order) => {
      if (projectIds.has(order.projectId)) return true;
      issues.push(`Order "${order.ticketNumber}" was left out because its project is missing.`);
      return false;
    })
    .map((order) => {
      if (order.assigneeId === null || crewIds.has(order.assigneeId)) return order;
      issues.push(`Order "${order.ticketNumber}" is now unassigned because its chef is missing.`);
      return { ...order, assigneeId: null };
    });

  const selectedProjectId = projectIds.has(data.selectedProjectId)
    ? data.selectedProjectId
    : 'all';

  return { data: { ...data, orders, selectedProjectId }, issues };
}

export function readStoredRecovery(): DataRecovery | null {
  const text = window.localStorage.getItem(RECOVERY_STORAGE_KEY);
  if (!text) return null;
  try {
    const stored = JSON.parse(text) as Partial<DataRecovery>;
    if (Array.isArray(stored.copies) && Array.isArray(stored.issues)) {
      return {
        outcome: stored.outcome === 'partial' ? 'partial' : 'unreadable',
        issues: stored.issues.map(String),
        copies: stored.copies.map(String),
        preserved: true,
      };
    }
  } catch {
    // Fall through: keep whatever text is there available for download
  }
  return { outcome: 'unreadable', issues: [], copies: [text], preserved: true };
}

/** Stores the damaged payload verbatim, keeping any earlier copy the user has not discarded. */
export function preserveDamagedSave(
  raw: string,
  outcome: DataRecovery['outcome'],
  issues: string[],
): DataRecovery {
  const earlier = readStoredRecovery()?.copies ?? [];
  const copies = earlier.includes(raw) ? earlier : [...earlier, raw];
  try {
    window.localStorage.setItem(RECOVERY_STORAGE_KEY, JSON.stringify({ outcome, issues, copies }));
    return { outcome, issues, copies, preserved: true };
  } catch {
    return { outcome, issues, copies, preserved: false };
  }
}

export function clearStoredRecovery(): void {
  window.localStorage.removeItem(RECOVERY_STORAGE_KEY);
}
