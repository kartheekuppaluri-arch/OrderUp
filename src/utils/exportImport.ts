import {
  persistedKitchenDataSchema,
  STORAGE_VERSION,
  type PersistedKitchenData,
} from './validation';

export interface WorkspaceExportPayload {
  format: 'order-up-workspace';
  exportedAt: string;
  data: PersistedKitchenData;
}

export type ImportValidationResult =
  | { ok: true; data: PersistedKitchenData }
  | { ok: false; error: string };

export function buildWorkspaceExportJson(data: PersistedKitchenData): string {
  const payload: WorkspaceExportPayload = {
    format: 'order-up-workspace',
    exportedAt: new Date().toISOString(),
    data: {
      ...data,
      version: STORAGE_VERSION,
    },
  };
  return JSON.stringify(payload, null, 2);
}

export function parseAndValidateImportJson(rawJson: string): ImportValidationResult {
  let parsedUnknown: unknown;
  try {
    parsedUnknown = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'The selected file does not contain valid JSON.' };
  }

  if (!parsedUnknown || typeof parsedUnknown !== 'object') {
    return { ok: false, error: 'Import file must be a JSON object.' };
  }

  const record = parsedUnknown as Record<string, unknown>;
  let candidate: unknown = parsedUnknown;

  if ('format' in record) {
    if (record.format !== 'order-up-workspace') {
      return { ok: false, error: 'Unrecognized export format identifier.' };
    }
    candidate = record.data;
  }

  if (!candidate || typeof candidate !== 'object') {
    return { ok: false, error: 'Missing workspace data payload.' };
  }

  const version = (candidate as Record<string, unknown>).version;
  if (typeof version !== 'number' || version > STORAGE_VERSION) {
    return {
      ok: false,
      error: `Incompatible workspace schema version (${String(version)}). Expected version ${STORAGE_VERSION}.`,
    };
  }

  const validated = persistedKitchenDataSchema.safeParse(candidate);
  if (!validated.success) {
    const firstIssue = validated.error.issues[0];
    return {
      ok: false,
      error: `Invalid workspace data: ${firstIssue?.path.join('.') || 'schema'} — ${
        firstIssue?.message ?? 'validation failed'
      }.`,
    };
  }

  const data = validated.data;
  const projectIds = new Set(data.projects.map((p) => p.id));
  const crewIds = new Set(data.crew.map((c) => c.id));

  for (const order of data.orders) {
    if (!projectIds.has(order.projectId)) {
      return {
        ok: false,
        error: `Order ${order.ticketNumber} references missing project "${order.projectId}".`,
      };
    }
    if (order.assigneeId !== null && !crewIds.has(order.assigneeId)) {
      return {
        ok: false,
        error: `Order ${order.ticketNumber} references missing crew member "${order.assigneeId}".`,
      };
    }
  }

  return { ok: true, data };
}
