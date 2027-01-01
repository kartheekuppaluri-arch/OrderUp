import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { useState } from 'react';
import { AppRoutes, DemoKitchen } from './App';
import { Modal } from '@/components/shared/Modal';
import { useKitchenStore } from '@/store/useKitchenStore';
import { finishPrinting, usePrintQueue, wasJustServed } from '@/store/orderMoments';
import { STORAGE_KEY } from '@/utils/validation';

// The kitchen is downloaded separately; have it here before each test looks at it
beforeAll(() => DemoKitchen.preload());

const kitchen = () => useKitchenStore.getState();
const queue = () => usePrintQueue.getState().printQueue;
const newOrder = (title: string) =>
  kitchen().createOrder({
    title,
    description: '',
    projectId: 'proj-techfest',
    assigneeId: null,
    priority: 'low',
    dueDate: null,
  });

function openApp(route: string, reducedMotion: 'always' | 'never' = 'always') {
  return render(
    <MotionConfig reducedMotion={reducedMotion}>
      <MemoryRouter initialEntries={[route]}>
        <AppRoutes />
      </MemoryRouter>
    </MotionConfig>,
  );
}

function usePhoneScreen() {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: query.includes('max-width'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
      }) as unknown as MediaQueryList,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  kitchen().resetDemoData();
});
afterEach(() => vi.restoreAllMocks());

describe('one-shot order moments', () => {
  it('queues new orders for the printer in order, without saving that anywhere', () => {
    const first = newOrder('First');
    const second = newOrder('Second');
    expect(queue()).toEqual([first.id, second.id]);
    expect(window.localStorage.getItem(STORAGE_KEY)).not.toContain('printQueue');
    finishPrinting([first.id]);
    expect(queue()).toEqual([second.id]);
  });

  it('forgets them when the workspace is replaced', () => {
    newOrder('Gone');
    kitchen().resetDemoData();
    expect(queue()).toEqual([]);
  });

  it('marks an order as just served only when its status really changes', () => {
    const served = kitchen().orders.find((o) => o.status === 'served')!;
    kitchen().updateOrder(served.id, { status: 'served', title: 'Renamed' });
    expect(wasJustServed(served.id)).toBe(false);

    kitchen().updateOrder('ord-101', { status: 'served' });
    expect(wasJustServed('ord-101')).toBe(true);
  });

  it('prints a new ticket first in To Do, then gives it its sorted place', async () => {
    openApp('/app/kitchen', 'never');
    const titles = () =>
      within(screen.getByRole('region', { name: 'To Do column' }))
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent);
    act(() => void newOrder('No deadline yet'));
    expect(titles()[0]).toBe('No deadline yet');
    await waitFor(() => expect(titles()[0]).not.toBe('No deadline yet'), { timeout: 3000 });
    expect(titles()).toContain('No deadline yet');
    expect(queue()).toEqual([]);
  });
});

describe('phone layout', () => {
  it('shows one Kitchen column at a time and moves orders without dragging', () => {
    usePhoneScreen();
    openApp('/app/kitchen');
    expect(screen.getAllByRole('region', { name: /column$/ })).toHaveLength(1);

    fireEvent.click(screen.getAllByRole('button', { name: 'Start cooking' })[0]);
    expect(screen.getByRole('button', { name: 'Show In Progress, 4 orders' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Show In Progress/ }));
    expect(screen.getByRole('region', { name: 'In Progress column' })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Mark served' })[0]);
    expect(screen.getByRole('button', { name: 'Show Served, 3 orders' })).toBeInTheDocument();
  });

  it('reaches Settings, Intelligence and the Z-Report from the More sheet', () => {
    openApp('/app');
    fireEvent.click(screen.getByRole('button', { name: 'More kitchen sections' }));
    const sheet = screen.getByRole('dialog');
    expect(within(sheet).getByRole('link', { name: /Settings/ })).toHaveAttribute(
      'href',
      '/app/settings',
    );
    expect(within(sheet).getByRole('link', { name: /Intelligence/ })).toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole('button', { name: /Z-Report/ }));
    expect(screen.getByRole('button', { name: 'Download' })).toBeInTheDocument();
  });
});

describe('dialogs', () => {
  function Nested() {
    const [outer, setOuter] = useState(false);
    const [inner, setInner] = useState(false);
    return (
      <>
        <button onClick={() => setOuter(true)}>Open outer</button>
        <Modal open={outer} onClose={() => setOuter(false)} title="Outer">
          <input aria-label="Name" />
          <button onClick={() => setInner(true)}>Open inner</button>
        </Modal>
        <Modal open={inner} onClose={() => setInner(false)} title="Inner">
          <p>Sure?</p>
        </Modal>
      </>
    );
  }

  it('moves focus in, lets Escape close only the top one, and gives focus back', async () => {
    render(
      <MotionConfig reducedMotion="always">
        <Nested />
      </MotionConfig>,
    );
    const opener = screen.getByRole('button', { name: 'Open outer' });
    opener.focus();
    fireEvent.click(opener);
    expect(screen.getByLabelText('Name')).toHaveFocus();

    const innerOpener = screen.getByRole('button', { name: 'Open inner' });
    innerOpener.focus();
    fireEvent.click(innerOpener);
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByText('Sure?')).not.toBeInTheDocument());
    expect(screen.getByRole('dialog', { name: 'Outer' })).toBeInTheDocument();
    expect(innerOpener).toHaveFocus();

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(opener).toHaveFocus();
  });
});
