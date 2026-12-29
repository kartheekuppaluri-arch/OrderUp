import { beforeEach, describe, expect, it } from 'vitest';
import { loadPersistedKitchenData, useKitchenStore } from '@/store/useKitchenStore';
import { STORAGE_KEY } from '@/utils/validation';

describe('Kitchen Store & LocalStorage Persistence', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useKitchenStore.getState().resetDemoData();
  });

  it('creates, edits, moves, and deletes orders without reusing ticket numbers', () => {
    const store = useKitchenStore.getState();
    const projectId = store.projects[0].id;

    const created = store.createOrder({
      title: 'Test Stage Lighting',
      description: 'Check DMX cables',
      projectId,
      assigneeId: store.crew[0].id,
      priority: 'high',
      dueDate: '2027-01-10',
    });

    expect(created.ticketNumber).toBe('ORD-111');
    expect(created.status).toBe('todo');

    store.moveOrder(created.id, 'served');
    expect(
      useKitchenStore.getState().orders.find((o) => o.id === created.id)?.status,
    ).toBe('served');

    store.deleteOrder(created.id);
    expect(
      useKitchenStore.getState().orders.find((o) => o.id === created.id),
    ).toBeUndefined();

    const next = useKitchenStore.getState().createOrder({
      title: 'Second Order',
      description: '',
      projectId,
      assigneeId: null,
      priority: 'low',
      dueDate: null,
    });
    expect(next.ticketNumber).toBe('ORD-112');
    expect(useKitchenStore.getState().activity.length).toBeGreaterThan(0);
  });

  it('safely unassigns orders when a crew member is deleted', () => {
    const targetCrew = useKitchenStore.getState().crew[0];
    const assignedBefore = useKitchenStore
      .getState()
      .orders.filter((o) => o.assigneeId === targetCrew.id);
    expect(assignedBefore.length).toBeGreaterThan(0);

    useKitchenStore.getState().deleteCrewMember(targetCrew.id);

    const stateAfter = useKitchenStore.getState();
    expect(stateAfter.crew.find((c) => c.id === targetCrew.id)).toBeUndefined();
    for (const oldOrder of assignedBefore) {
      const updated = stateAfter.orders.find((o) => o.id === oldOrder.id);
      expect(updated).toBeDefined();
      expect(updated?.assigneeId).toBeNull();
    }
  });

  it('removes associated orders when a project is deleted so no orphans remain', () => {
    const project = useKitchenStore.getState().projects[0];
    useKitchenStore.getState().deleteProject(project.id);

    const stateAfter = useKitchenStore.getState();
    expect(stateAfter.projects.find((p) => p.id === project.id)).toBeUndefined();
    expect(stateAfter.orders.some((o) => o.projectId === project.id)).toBe(false);
  });

  it('recovers gracefully from malformed LocalStorage data', () => {
    window.localStorage.setItem(STORAGE_KEY, '{not-valid-json');
    const fallback1 = loadPersistedKitchenData();
    expect(fallback1.workspace.name).toBe('VIT Tech Collective');
    expect(fallback1.orders.length).toBeGreaterThan(0);

    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, projects: 'bad' }));
    const fallback2 = loadPersistedKitchenData();
    expect(fallback2.workspace.name).toBe('VIT Tech Collective');
    expect(fallback2.crew.length).toBe(5);
  });
});
