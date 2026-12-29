import { beforeEach, describe, expect, it } from 'vitest';
import {
  computeTemplateRelativeDate,
  loadPersistedKitchenData,
  useKitchenStore,
} from '@/store/useKitchenStore';
import { recommendChefsForOrder } from '@/utils/smartAssignment';
import { formatZReportPlainText, generateZReport } from '@/utils/zReport';
import { STORAGE_KEY } from '@/utils/validation';

describe("Phase 4: The 86'd Board & Crew Availability", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useKitchenStore.getState().resetDemoData();
  });

  it('blocks and unblocks an order while preserving original priority, deadline, assignee, and project', () => {
    const order = useKitchenStore.getState().orders[0];
    const original = {
      status: order.status,
      priority: order.priority,
      dueDate: order.dueDate,
      assigneeId: order.assigneeId,
      projectId: order.projectId,
    };

    useKitchenStore
      .getState()
      .blockOrder(order.id, 'Venue not confirmed', 'Waiting for registrar signature');

    const blocked = useKitchenStore.getState().orders.find((o) => o.id === order.id)!;
    expect(blocked.isBlocked).toBe(true);
    expect(blocked.blockedReason).toBe('Venue not confirmed');
    expect(blocked.blockedNote).toBe('Waiting for registrar signature');
    expect(blocked.blockedAt).toBeDefined();
    expect(blocked.status).toBe(original.status);
    expect(blocked.priority).toBe(original.priority);
    expect(blocked.dueDate).toBe(original.dueDate);
    expect(blocked.assigneeId).toBe(original.assigneeId);
    expect(blocked.projectId).toBe(original.projectId);

    useKitchenStore.getState().unblockOrder(order.id);
    const unblocked = useKitchenStore.getState().orders.find((o) => o.id === order.id)!;
    expect(unblocked.isBlocked).toBe(false);
    expect(unblocked.blockedReason).toBeUndefined();
    expect(unblocked.status).toBe(original.status);
  });

  it('excludes unavailable crew members from smart assignment without deleting their orders', () => {
    const state = useKitchenStore.getState();
    const targetChef = state.crew[0];
    const assignedBefore = state.orders.filter((o) => o.assigneeId === targetChef.id).length;
    expect(assignedBefore).toBeGreaterThan(0);

    state.setCrewAvailability(targetChef.id, false, 'Out for exams');
    const updatedState = useKitchenStore.getState();

    expect(
      updatedState.orders.filter((o) => o.assigneeId === targetChef.id).length,
    ).toBe(assignedBefore);

    const recs = recommendChefsForOrder(
      { title: 'Design poster', description: 'Figma graphics', priority: 'high', dueDate: null },
      updatedState.crew,
      updatedState.orders,
    );
    expect(recs.some((r) => r.member.id === targetChef.id)).toBe(false);
  });

  it('loads older v1 LocalStorage data safely without templates or Phase 4 optional fields', () => {
    const legacyPayload = {
      version: 1,
      workspace: useKitchenStore.getState().workspace,
      projects: useKitchenStore.getState().projects,
      orders: useKitchenStore.getState().orders.map(({ isBlocked, blockedReason, ...rest }) => rest),
      crew: useKitchenStore.getState().crew.map(({ isAvailable, ...rest }) => rest),
      activity: [],
      nextTicketNumber: 120,
      selectedProjectId: 'all',
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(legacyPayload));

    const loaded = loadPersistedKitchenData();
    expect(loaded.templates?.length).toBe(3);
    expect(loaded.orders.length).toBe(legacyPayload.orders.length);
  });
});

describe("Phase 4: Chef's Specials Templates", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useKitchenStore.getState().resetDemoData();
  });

  it('applies a starter template with unique ticket numbers, calculated relative dates, and no copied assignees', () => {
    const store = useKitchenStore.getState();
    const workshopTpl = store.templates.find((t) => t.name === 'Workshop')!;
    expect(workshopTpl).toBeDefined();

    const start = '2027-02-01';
    const createdProject = store.applyTemplate(workshopTpl.id, {
      projectName: 'AI Systems Bootcamp',
      description: 'Spring workshop',
      category: 'Workshop',
      startDate: start,
      deadline: '2027-02-15',
      location: 'Lab 101',
      isOutdoorEvent: false,
      orders: workshopTpl.orders.map((o) => ({
        title: o.title,
        description: o.description,
        priority: o.priority,
        dueDate: computeTemplateRelativeDate(start, o.relativeDueDays),
      })),
    });

    expect(createdProject).not.toBeNull();
    const after = useKitchenStore.getState();
    const newOrders = after.orders.filter((o) => o.projectId === createdProject!.id);
    expect(newOrders.length).toBe(workshopTpl.orders.length);
    expect(newOrders.every((o) => o.status === 'todo')).toBe(true);
    expect(newOrders.every((o) => o.assigneeId === null)).toBe(true);
    expect(new Set(newOrders.map((o) => o.ticketNumber)).size).toBe(newOrders.length);
    expect(newOrders.some((o) => o.dueDate === '2027-02-03')).toBe(true);
  });

  it('creates, edits, and deletes a custom template from an existing project', () => {
    const store = useKitchenStore.getState();
    const sourceProj = store.projects[0];
    const created = store.createTemplateFromProject(
      sourceProj.id,
      'Custom Fest Special',
      'Reusable fest checklist',
    );
    expect(created).not.toBeNull();
    expect(created!.isStarter).toBe(false);

    useKitchenStore.getState().updateTemplate(created!.id, { name: 'Updated Fest Special' });
    expect(
      useKitchenStore.getState().templates.find((t) => t.id === created!.id)?.name,
    ).toBe('Updated Fest Special');

    useKitchenStore.getState().deleteTemplate(created!.id);
    expect(
      useKitchenStore.getState().templates.find((t) => t.id === created!.id),
    ).toBeUndefined();
  });
});

describe('Phase 4: End-of-Shift Z-Report', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useKitchenStore.getState().resetDemoData();
  });

  it('computes accurate scoped counts, blocked count, empty project handling, and plain-text export', () => {
    const state = useKitchenStore.getState();
    const project = state.projects[0];
    const firstOrder = state.orders.find((o) => o.projectId === project.id && o.status !== 'served')!;
    state.blockOrder(firstOrder.id, 'Missing resources');

    const updated = useKitchenStore.getState();
    const report = generateZReport(project, updated.orders, updated.crew, updated.activity);

    expect(report.projectName).toBe(project.name);
    expect(report.overview.blockedOrders).toBe(1);
    expect(report.recentActivity.length).toBeGreaterThan(0);

    const plainText = formatZReportPlainText(report);
    expect(plainText).toContain('END-OF-SHIFT Z-REPORT');
    expect(plainText).toContain(project.name);
    expect(plainText).toContain("Blocked (86'd): 1");

    const emptyReport = generateZReport(project, [], updated.crew, []);
    expect(emptyReport.overview.totalOrders).toBe(0);
    expect(emptyReport.overview.completionPercentage).toBe(0);
    expect(emptyReport.recentActivity).toEqual([]);
  });
});
