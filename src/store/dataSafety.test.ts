import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDemoKitchenData } from '@/data/demoWorkspaceData';
import { hydrateKitchenData, useKitchenStore } from '@/store/useKitchenStore';
import { buildWorkspaceExportJson, parseAndValidateImportJson } from '@/utils/exportImport';
import { RECOVERY_STORAGE_KEY, type DataRecovery } from '@/utils/recovery';
import {
  persistedKitchenDataSchema,
  STORAGE_KEY,
  type PersistedKitchenData,
} from '@/utils/validation';

const STARTER_IDS = ['tpl-workshop', 'tpl-hackathon', 'tpl-recruitment'];

function save(value: unknown): string {
  const raw = typeof value === 'string' ? value : JSON.stringify(value);
  window.localStorage.setItem(STORAGE_KEY, raw);
  return raw;
}

function storedCopies(): string[] {
  return JSON.parse(window.localStorage.getItem(RECOVERY_STORAGE_KEY) ?? '{"copies":[]}').copies;
}

function currentData(): PersistedKitchenData {
  return persistedKitchenDataSchema.parse({ version: 1, ...useKitchenStore.getState() });
}

function loadIntoStore(data: PersistedKitchenData, recovery: DataRecovery | null): void {
  useKitchenStore.setState({ ...data, recovery } as Partial<
    ReturnType<typeof useKitchenStore.getState>
  >);
}

function importJson(json: string): void {
  const result = parseAndValidateImportJson(json);
  if (!result.ok) throw new Error(result.error);
  useKitchenStore.getState().importKitchenData(result.data);
}

beforeEach(() => {
  window.localStorage.clear();
  useKitchenStore.setState({ recovery: null });
  useKitchenStore.getState().resetDemoData();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Template backups', () => {
  const addCustom = () =>
    useKitchenStore
      .getState()
      .createTemplateFromProject('proj-techfest', 'Fest Playbook', 'Our yearly checklist')!;

  it('round-trips custom templates and keeps one copy of each starter', () => {
    const custom = addCustom();
    const json = buildWorkspaceExportJson(currentData());

    useKitchenStore.getState().resetDemoData();
    expect(useKitchenStore.getState().templates).toHaveLength(3);

    importJson(json);
    importJson(json);
    const { templates } = useKitchenStore.getState();
    expect(templates.map((t) => t.id)).toEqual([...STARTER_IDS, custom.id]);
    expect(templates[3]).toEqual(custom);
    expect(hydrateKitchenData().data.templates?.[3]).toEqual(custom);
  });

  it('keeps current custom templates when a legacy backup has no templates field', () => {
    const custom = addCustom();
    const legacy = createDemoKitchenData();
    expect(legacy.templates).toBeUndefined();

    importJson(JSON.stringify(legacy));
    expect(useKitchenStore.getState().templates.map((t) => t.id)).toEqual([
      ...STARTER_IDS,
      custom.id,
    ]);
  });

  it('restores missing starters when a backup only holds custom templates', () => {
    const custom = addCustom();
    importJson(JSON.stringify({ ...createDemoKitchenData(), templates: [custom] }));
    expect(useKitchenStore.getState().templates.map((t) => t.id)).toEqual([
      ...STARTER_IDS,
      custom.id,
    ]);
  });

  it('rejects malformed template data and leaves the workspace untouched', () => {
    const custom = addCustom();
    const before = window.localStorage.getItem(STORAGE_KEY);
    const bad = { ...createDemoKitchenData(), templates: [{ ...custom, orders: 'nope' }] };

    const result = parseAndValidateImportJson(JSON.stringify(bad));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('templates.0.orders');
    expect(useKitchenStore.getState().templates).toContainEqual(custom);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(before);
  });
});

describe('Damaged LocalStorage recovery', () => {
  it('loads a valid workspace without raising a recovery notice', () => {
    const demo = createDemoKitchenData();
    save({ ...demo, workspace: { ...demo.workspace, name: 'Robotics Club' } });

    const { data, recovery } = hydrateKitchenData();
    expect(recovery).toBeNull();
    expect(data.workspace.name).toBe('Robotics Club');
    expect(data.orders).toEqual(demo.orders);
    expect(window.localStorage.getItem(RECOVERY_STORAGE_KEY)).toBeNull();
  });

  it('defaults absent optional fields without reporting a loss', () => {
    const demo = createDemoKitchenData();
    const { description, ...order } = demo.orders[0];
    const { activity, ...rest } = demo;
    save({ ...rest, orders: [order, ...demo.orders.slice(1)] });

    const { data, recovery } = hydrateKitchenData();
    expect(description).not.toBe('');
    expect(activity).not.toHaveLength(0);
    expect(recovery).toBeNull();
    expect(data.orders).toHaveLength(10);
    expect(data.orders[0].description).toBe('');
    expect(data.activity).toEqual([]);
  });

  it('drops only the malformed order and preserves the raw save byte for byte', () => {
    const demo = createDemoKitchenData();
    const orders = demo.orders.map((o, i) => (i === 1 ? { ...o, status: 'burnt' } : o));
    const raw = save({
      ...demo,
      workspace: { ...demo.workspace, name: 'Robotics Club' },
      orders,
    });

    const { data, recovery } = hydrateKitchenData();
    expect(data.workspace.name).toBe('Robotics Club');
    expect(data.projects).toEqual(demo.projects);
    expect(data.crew).toEqual(demo.crew);
    expect(data.orders.map((o) => o.id)).toEqual(
      demo.orders.filter((_, i) => i !== 1).map((o) => o.id),
    );
    expect(recovery).toMatchObject({ outcome: 'partial', preserved: true, copies: [raw] });
    expect(recovery?.issues).toEqual(['Order "ORD-102" could not be read and was left out.']);
    expect(storedCopies()).toEqual([raw]);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(raw);
  });

  it('clears an unreadable optional value instead of dropping the order, and reports it', () => {
    const demo = createDemoKitchenData();
    save({ ...demo, orders: [{ ...demo.orders[0], dueDate: 42, isBlocked: 'yes' }] });

    const { data, recovery } = hydrateKitchenData();
    expect(data.orders[0]).toMatchObject({ id: 'ord-101', dueDate: null, priority: 'urgent' });
    expect(data.orders[0].isBlocked).toBeUndefined();
    expect(recovery?.issues[0]).toContain('dueDate, isBlocked');
  });

  it('never leaves references to projects or chefs that were not recovered', () => {
    const demo = createDemoKitchenData();
    save({
      ...demo,
      projects: demo.projects.map((p) => (p.id === 'proj-workshop' ? { ...p, name: 7 } : p)),
      crew: demo.crew.filter((c) => c.id !== 'crew-karthik'),
    });

    const { data, recovery } = hydrateKitchenData();
    const projectIds = data.projects.map((p) => p.id);
    expect(projectIds).toEqual(['proj-techfest', 'proj-recruitment']);
    expect(data.orders.every((o) => projectIds.includes(o.projectId))).toBe(true);
    expect(data.orders.find((o) => o.id === 'ord-101')?.assigneeId).toBeNull();
    // 1 project + its 4 orders + 1 unassigned order
    expect(recovery?.issues).toHaveLength(6);
  });

  it('never reuses a ticket number after recovery', () => {
    const demo = createDemoKitchenData();
    save({
      ...demo,
      nextTicketNumber: 'x',
      orders: [{ ...demo.orders[0], ticketNumber: 'ORD-250', status: null }, demo.orders[1]],
    });
    expect(hydrateKitchenData().data.nextTicketNumber).toBe(251);
  });

  it('keeps invalid JSON recoverable after the user carries on and reloads', () => {
    const raw = save('{"version":1,"workspace":{"name":"Robotics');
    const { data, recovery } = hydrateKitchenData();
    expect(recovery).toMatchObject({ outcome: 'unreadable', preserved: true });
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(raw);

    loadIntoStore(data, recovery);
    useKitchenStore.getState().setSelectedProjectId('proj-techfest');
    expect(window.localStorage.getItem(STORAGE_KEY)).not.toBe(raw);
    expect(hydrateKitchenData().recovery?.copies).toEqual([raw]);
  });

  it('preserves the original when it came from a newer app version', () => {
    const raw = save({ ...createDemoKitchenData(), version: 2, futureField: 'keep me' });
    const { data, recovery } = hydrateKitchenData();
    expect(data.version).toBe(1);
    expect(recovery).toMatchObject({ outcome: 'partial', copies: [raw] });
  });

  it('keeps an earlier damaged copy when a second one turns up', () => {
    const first = save('{one');
    hydrateKitchenData();
    const second = save('{two');
    hydrateKitchenData();
    hydrateKitchenData();
    expect(storedCopies()).toEqual([first, second]);
  });

  it('pauses saving when the original cannot be copied, until the user discards it', () => {
    const raw = save('{broken');
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    const { data, recovery } = hydrateKitchenData();
    setItem.mockRestore();
    expect(recovery?.preserved).toBe(false);

    loadIntoStore(data, recovery);
    useKitchenStore.getState().setSelectedProjectId('proj-techfest');
    useKitchenStore.getState().resetDemoData();
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(raw);

    useKitchenStore.getState().discardRecovery();
    expect(useKitchenStore.getState().recovery).toBeNull();
    expect(hydrateKitchenData().data.workspace.name).toBe('VIT Tech Collective');
    expect(window.localStorage.getItem(STORAGE_KEY)).not.toBe(raw);
  });
});
