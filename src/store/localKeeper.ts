import { createDemoKitchenData } from '@/data/demoWorkspaceData';
import { withStarterTemplates } from '@/data/starterTemplates';
import {
  enforceReferences,
  preserveDamagedSave,
  readStoredRecovery,
  recoverKitchenData,
  type DataRecovery,
} from '@/utils/recovery';
import {
  persistedKitchenDataSchema,
  STORAGE_KEY,
  STORAGE_VERSION,
  type PersistedKitchenData,
} from '@/utils/validation';
import type { KitchenKeeper, KitchenSnapshot, SaveProblem } from './kitchenKeeper';

/**
 * Reads the saved workspace. If anything in it is damaged, the raw payload is copied to a separate
 * recovery key first, then every readable record is loaded. The live key is not written here.
 */
export function hydrateKitchenData(): {
  data: PersistedKitchenData;
  recovery: DataRecovery | null;
} {
  let raw: string | null = null;
  let storedRecovery: DataRecovery | null = null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
    storedRecovery = readStoredRecovery();
  } catch {
    // Storage is unavailable (server, private mode): nothing to read or protect
  }
  if (!raw) return { data: createDemoKitchenData(), recovery: storedRecovery };

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    return {
      data: createDemoKitchenData(),
      recovery: preserveDamagedSave(raw, 'unreadable', ['The saved file is not valid JSON.']),
    };
  }

  const validated = persistedKitchenDataSchema.safeParse(parsedJson);
  const salvaged = validated.success
    ? { data: validated.data, issues: [] }
    : recoverKitchenData(parsedJson, raw);
  if (!salvaged.data) {
    return {
      data: createDemoKitchenData(),
      recovery: preserveDamagedSave(raw, 'unreadable', salvaged.issues),
    };
  }

  const checked = enforceReferences(salvaged.data);
  const issues = [...salvaged.issues, ...checked.issues];
  if (salvaged.data.version > STORAGE_VERSION) {
    issues.push('This workspace was saved by a newer version of ORDER UP; some details may be missing.');
  }
  return {
    data: {
      ...checked.data,
      version: STORAGE_VERSION,
      templates: withStarterTemplates(checked.data.templates),
    },
    recovery: issues.length > 0 ? preserveDamagedSave(raw, 'partial', issues) : storedRecovery,
  };
}

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Keeps the objects that did not change, so an open form or card is not disturbed by a sync. */
function reuseUnchanged<T extends { id: string }>(next: T[], current: T[]): T[] {
  const known = new Map(current.map((item) => [item.id, item]));
  const merged = next.map((item) => {
    const before = known.get(item.id);
    return before && JSON.stringify(before) === JSON.stringify(item) ? before : item;
  });
  const same = merged.length === current.length && merged.every((item, i) => item === current[i]);
  return same ? current : merged;
}

/**
 * Keeps the kitchen in this browser. Every open tab shares one save, so a tab always takes in what
 * the others wrote before it adds its own change, and never writes over something it has not seen.
 */
export function createLocalKeeper(): KitchenKeeper {
  /** The save exactly as this tab last read or wrote it. */
  let lastSeen: string | null = null;
  let problem: SaveProblem | null = null;

  return {
    newId: (prefix) => {
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
      }
      return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    },

    load: () => {
      const loaded = hydrateKitchenData();
      lastSeen = readRaw();
      return loaded;
    },

    catchUp: (state) => {
      const raw = readRaw();
      // Changes that never reached storage exist only here: loading another save would erase them
      if (raw === null || raw === lastSeen || problem) return null;
      // Saving is paused around a damaged save until the user decides; do not reload it meanwhile
      if (state.recovery && !state.recovery.preserved) {
        lastSeen = raw;
        return null;
      }
      const { data, recovery } = hydrateKitchenData();
      lastSeen = raw;
      return {
        workspace:
          JSON.stringify(data.workspace) === JSON.stringify(state.workspace)
            ? state.workspace
            : data.workspace,
        projects: reuseUnchanged(data.projects, state.projects),
        orders: reuseUnchanged(data.orders, state.orders),
        crew: reuseUnchanged(data.crew, state.crew),
        activity: reuseUnchanged(
          data.activity as KitchenSnapshot['activity'],
          state.activity,
        ),
        templates: reuseUnchanged(data.templates ?? [], state.templates),
        nextTicketNumber: data.nextTicketNumber,
        // Which project you are looking at belongs to this tab, unless it no longer exists
        selectedProjectId: data.projects.some((p) => p.id === state.selectedProjectId)
          ? state.selectedProjectId
          : 'all',
        recovery,
      };
    },

    save: (state) => {
      // The live key still holds the only copy of a damaged save: never overwrite it
      if (state.recovery && !state.recovery.preserved) return problem;
      if (typeof window === 'undefined') return null;

      const raw = readRaw();
      if (raw !== null && raw !== lastSeen) {
        // Only reachable after a failed save, while another tab managed to write
        problem = 'other-tab';
        return problem;
      }

      const data: PersistedKitchenData = {
        version: STORAGE_VERSION,
        workspace: state.workspace,
        projects: state.projects,
        orders: state.orders,
        crew: state.crew,
        activity: state.activity,
        templates: state.templates,
        nextTicketNumber: state.nextTicketNumber,
        selectedProjectId: state.selectedProjectId,
      };
      const text = JSON.stringify(data);
      try {
        window.localStorage.setItem(STORAGE_KEY, text);
        lastSeen = text;
        problem = null;
      } catch (error) {
        problem =
          error instanceof DOMException && /quota/i.test(error.name) ? 'full' : 'blocked';
      }
      return problem;
    },

    watch: (onChange) => {
      if (typeof window === 'undefined') return;
      window.addEventListener('storage', (event) => {
        if (event.key === STORAGE_KEY) onChange();
      });
    },
  };
}
