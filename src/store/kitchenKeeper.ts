import type {
  ActivityEntry,
  CrewMember,
  Order,
  Project,
  ProjectTemplate,
  Workspace,
} from '@/types';
import type { DataRecovery } from '@/utils/recovery';
import type { PersistedKitchenData } from '@/utils/validation';

/** The part of the kitchen that is kept somewhere, as opposed to the actions on it. */
export interface KitchenSnapshot {
  workspace: Workspace;
  projects: Project[];
  orders: Order[];
  crew: CrewMember[];
  activity: ActivityEntry[];
  templates: ProjectTemplate[];
  nextTicketNumber: number;
  selectedProjectId: string;
  recovery: DataRecovery | null;
}

/** full: no room left. blocked: the browser refuses. other-tab: another tab saved in the meantime. */
export type SaveProblem = 'full' | 'blocked' | 'other-tab';

/**
 * Where a kitchen is kept. The store holds the rules and the screens; a keeper only loads and
 * saves. This browser is one keeper (the demo at /app), a shared club is another.
 */
export interface KitchenKeeper {
  newId: (prefix: string) => string;
  /** What a new ticket is called until its real number is known. ORD-n when left out. */
  ticketLabel?: (next: number) => string;
  load: () => { data: PersistedKitchenData; recovery: DataRecovery | null };
  /** What changed elsewhere since this keeper last looked, or null when nothing did. */
  catchUp: (state: KitchenSnapshot) => Partial<KitchenSnapshot> | null;
  /** Returns what went wrong, or null when the change is safe. */
  save: (state: KitchenSnapshot) => SaveProblem | null;
  /** Calls back when something outside this tab changed the kitchen. */
  watch: (onChange: () => void) => void;
}

/** Keeps the objects that did not change, so an open form or card is not disturbed by a sync. */
export function reuseUnchanged<T extends { id: string }>(next: T[], current: T[]): T[] {
  const known = new Map(current.map((item) => [item.id, item]));
  const merged = next.map((item) => {
    const before = known.get(item.id);
    return before && JSON.stringify(before) === JSON.stringify(item) ? before : item;
  });
  const same = merged.length === current.length && merged.every((item, i) => item === current[i]);
  return same ? current : merged;
}
