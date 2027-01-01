import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createKitchenStore, type KitchenState } from '@/store/useKitchenStore';
import { createLocalKeeper } from '@/store/localKeeper';
import { RECOVERY_STORAGE_KEY } from '@/utils/recovery';
import { STORAGE_KEY } from '@/utils/validation';

/** Each keeper remembers only what it saw itself, exactly like a separate tab. */
const openTab = () => createKitchenStore(createLocalKeeper());
const order = (tab: ReturnType<typeof openTab>, id: string) =>
  tab.getState().orders.find((o) => o.id === id)!;
const saved = () => JSON.parse(window.localStorage.getItem(STORAGE_KEY)!) as KitchenState;
const newOrder = (title: string) => ({
  title,
  description: '',
  projectId: 'proj-techfest',
  assigneeId: null,
  priority: 'medium' as const,
  dueDate: null,
});

beforeEach(() => {
  window.localStorage.clear();
  openTab().getState().resetDemoData();
});

describe('two open tabs', () => {
  it('keeps what both of them changed', () => {
    const a = openTab();
    const b = openTab();
    a.getState().moveOrder('ord-101', 'served');
    b.getState().moveOrder('ord-102', 'served');

    const reloaded = openTab();
    expect(order(reloaded, 'ord-101').status).toBe('served');
    expect(order(reloaded, 'ord-102').status).toBe('served');
  });

  it('keeps different edits to the same order', () => {
    const a = openTab();
    const b = openTab();
    a.getState().updateOrder('ord-101', { priority: 'low' });
    b.getState().updateOrder('ord-101', { title: 'Confirm the big hall' });
    expect(order(openTab(), 'ord-101')).toMatchObject({
      priority: 'low',
      title: 'Confirm the big hall',
    });
  });

  it('never hands out one ticket number twice', () => {
    const a = openTab();
    const b = openTab();
    const first = a.getState().createOrder(newOrder('From tab A'));
    const second = b.getState().createOrder(newOrder('From tab B'));
    expect(second.ticketNumber).not.toBe(first.ticketNumber);
    expect(saved().orders.map((o) => o.title)).toEqual(
      expect.arrayContaining(['From tab A', 'From tab B']),
    );
  });

  it('leaves each tab on the project it was looking at', () => {
    const a = openTab();
    const b = openTab();
    a.getState().setSelectedProjectId('proj-techfest');
    b.getState().setSelectedProjectId('proj-workshop');
    a.getState().moveOrder('ord-101', 'served');
    b.getState().catchUp();
    expect(b.getState().selectedProjectId).toBe('proj-workshop');
  });

  it('does not replace records that stayed the same', () => {
    const a = openTab();
    const b = openTab();
    const untouched = order(b, 'ord-103');
    a.getState().moveOrder('ord-101', 'served');
    b.getState().catchUp();
    expect(order(b, 'ord-101').status).toBe('served');
    expect(order(b, 'ord-103')).toBe(untouched);
  });
});

describe('a save that does not work', () => {
  const refuse = (name: string) =>
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('No', name);
    });

  it('says why, keeps the change on screen, and recovers by itself', () => {
    const tab = openTab();
    const broken = refuse('QuotaExceededError');
    tab.getState().moveOrder('ord-101', 'served');
    expect(tab.getState().saveProblem).toBe('full');
    expect(order(tab, 'ord-101').status).toBe('served');

    broken.mockRestore();
    tab.getState().moveOrder('ord-102', 'served');
    expect(tab.getState().saveProblem).toBeNull();
    expect(order(openTab(), 'ord-101').status).toBe('served');
  });

  it('tells a refusal apart from a lack of room', () => {
    const tab = openTab();
    const broken = refuse('SecurityError');
    tab.getState().moveOrder('ord-101', 'served');
    expect(tab.getState().saveProblem).toBe('blocked');
    broken.mockRestore();
  });

  it('does not erase unsaved work, or another tab, when both have news', () => {
    const a = openTab();
    const b = openTab();
    const broken = refuse('QuotaExceededError');
    a.getState().moveOrder('ord-101', 'served');
    broken.mockRestore();
    b.getState().moveOrder('ord-102', 'served');

    a.getState().catchUp();
    a.getState().retrySave();
    expect(a.getState().saveProblem).toBe('other-tab');
    expect(order(a, 'ord-101').status).toBe('served');
    expect(saved().orders.find((o) => o.id === 'ord-102')?.status).toBe('served');
  });

  it('keeps the original when another tab finds the save damaged', () => {
    const a = openTab();
    window.localStorage.setItem(STORAGE_KEY, '{broken');
    a.getState().catchUp();
    expect(window.localStorage.getItem(RECOVERY_STORAGE_KEY)).toContain('{broken');
  });
});

describe("serving an 86'd order", () => {
  it('ends the blocker, so reopening it does not bring the blocker back', () => {
    const tab = openTab();
    expect(order(tab, 'ord-110').isBlocked).toBe(true);
    tab.getState().moveOrder('ord-110', 'served');
    tab.getState().moveOrder('ord-110', 'todo');
    const reopened = order(openTab(), 'ord-110');
    expect(reopened.isBlocked).toBe(false);
    expect(reopened.blockedReason).toBeUndefined();
    expect(reopened.blockedNote).toBeUndefined();
  });

  it('also clears blockers left behind by earlier versions', () => {
    const data = saved();
    Object.assign(data.orders.find((o) => o.id === 'ord-110')!, { status: 'served' });
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    const tab = openTab();
    tab.getState().moveOrder('ord-110', 'in-progress');
    expect(order(tab, 'ord-110').isBlocked).toBe(false);
  });
});
