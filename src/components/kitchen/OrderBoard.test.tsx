import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createDemoKitchenData } from '@/data/demoWorkspaceData';
import type { Order } from '@/types';
import { OrderBoard } from './OrderBoard';

const COLUMN_X: Record<string, number> = {
  'To Do column': 0,
  'In Progress column': 300,
  'Served column': 600,
};

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));

describe('Kitchen board dragging', () => {
  const onMoveOrder = vi.fn();
  const { orders, projects, crew } = createDemoKitchenData();

  beforeEach(() => {
    onMoveOrder.mockClear();
    // jsdom has no layout, so give each column (and what is inside it) a place on screen
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const column = this.closest('section[aria-label$="column"]');
      const x = COLUMN_X[column?.getAttribute('aria-label') ?? ''] ?? 0;
      return new DOMRect(x, 0, 280, column === this ? 600 : 150);
    });
    render(
      <OrderBoard
        orders={orders as Order[]}
        projects={projects}
        crew={crew}
        onMoveOrder={onMoveOrder}
        onInspectOrder={() => {}}
      />,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function dragWithMouse(target: Element, toX: number) {
    fireEvent.mouseDown(target, { button: 0, clientX: 50, clientY: 50 });
    fireEvent.mouseMove(document, { clientX: 70, clientY: 50 });
    await settle();
    fireEvent.mouseMove(document, { clientX: toX, clientY: 50 });
    await settle();
    fireEvent.mouseUp(document, { clientX: toX, clientY: 50 });
    await settle();
  }

  it('moves a ticket grabbed by its body, not only by the grip', async () => {
    await dragWithMouse(screen.getByText('Confirm auditorium booking & AV rig'), 700);
    expect(onMoveOrder).toHaveBeenCalledExactlyOnceWith('ord-101', 'served');
  });

  it('does not start a drag from the status selector', async () => {
    await dragWithMouse(screen.getByLabelText(/Change status for Confirm auditorium/), 700);
    expect(onMoveOrder).not.toHaveBeenCalled();
  });

  it('moves a ticket to the next column with the arrow keys', async () => {
    const grip = screen.getByRole('button', { name: 'Drag order ORD-101' });
    grip.focus();
    fireEvent.keyDown(grip, { code: 'Space' });
    await settle();
    fireEvent.keyDown(document, { code: 'ArrowRight' });
    await settle();
    fireEvent.keyDown(document, { code: 'Space' });
    await settle();
    expect(onMoveOrder).toHaveBeenCalledExactlyOnceWith('ord-101', 'in-progress');
  });
});
