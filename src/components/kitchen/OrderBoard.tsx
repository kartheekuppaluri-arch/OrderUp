import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
} from '@dnd-kit/core';
import type { CrewMember, Order, OrderStatus, Project } from '@/types';
import { OrderCard } from '@/components/orders/OrderCard';
import { useIsCompact } from '@/hooks/useMediaQuery';
import {
  finishPrinting,
  markDropped,
  markPrinted,
  usePrintQueue,
  wasPrinted,
} from '@/store/orderMoments';
import { DURATION, printDelay, useCalmMotion } from '@/utils/motion';
import { BoardTab } from './BoardTab';
import { OrderColumn } from './OrderColumn';

interface OrderBoardProps {
  orders: Order[];
  projects: Project[];
  crew: CrewMember[];
  onMoveOrder: (orderId: string, status: OrderStatus) => void;
  onInspectOrder: (order: Order) => void;
  /** Takes a free or offered order. Only in a shared club. */
  onTakeOrder?: (order: Order) => void;
  /** What a ticket says about the work around it. Only in a shared club. */
  factsOf?: (order: Order) => string[];
  /** The status filter in use: phones open that column. */
  focusStatus?: OrderStatus | 'all';
}

/** How long a served ticket stays in view on phones, so its stamp can be seen. */
const SERVED_LINGER_MS = 1400;

const COLUMNS: Array<{ status: OrderStatus; title: string; subtitle: string }> = [
  { status: 'todo', title: 'To Do', subtitle: 'Waiting to be prepared' },
  { status: 'in-progress', title: 'In Progress', subtitle: 'Currently being cooked' },
  { status: 'served', title: 'Served', subtitle: 'Completed & ready' },
];

/** The column under the pointer wins; keyboard drags have no pointer, so use the overlap instead. */
const detectColumn: CollisionDetection = (args) =>
  args.pointerCoordinates ? pointerWithin(args) : rectIntersection(args);

/** Arrow keys carry the ticket to the previous or next column. */
const moveBetweenColumns: KeyboardCoordinateGetter = (event, { context }) => {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.code];
  if (!step) return undefined;
  event.preventDefault();

  const from = context.over?.id ?? context.active?.data.current?.status;
  const current = COLUMNS.findIndex((col) => col.status === from);
  const next = COLUMNS[current + step];
  const rect = current >= 0 && next ? context.droppableRects.get(next.status) : undefined;
  return rect ? { x: rect.left, y: rect.top } : undefined;
};

export function OrderBoard({
  orders,
  projects,
  crew,
  onMoveOrder,
  onInspectOrder,
  onTakeOrder,
  factsOf,
  focusStatus = 'all',
}: OrderBoardProps) {
  const compact = useIsCompact();
  const calm = useCalmMotion();
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [wasMoved, setWasMoved] = useState(false);

  // Phones: one column at a time
  const [shownStatus, setShownStatus] = useState<OrderStatus>('todo');
  useEffect(() => {
    if (focusStatus !== 'all') setShownStatus(focusStatus);
  }, [focusStatus]);

  // Freshly served ticket still shown in its old column on phones
  const [lingering, setLingering] = useState<{ id: string; status: OrderStatus } | null>(null);
  const lingerTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(lingerTimer.current), []);

  // New tickets print at the top of To Do, then slide to their sorted place
  const printQueue = usePrintQueue((state) => state.printQueue);
  const [alreadyPrinted] = useState(() => new Set(printQueue.filter(wasPrinted)));
  const printing = printQueue.filter(
    (id) => !alreadyPrinted.has(id) && orders.some((o) => o.id === id && o.status === 'todo'),
  );
  const printingKey = printing.join();
  useEffect(() => {
    if (!printingKey) return;
    const ids = printingKey.split(',');
    markPrinted(ids);
    setShownStatus('todo');
    const seconds = calm ? 0 : printDelay(ids.length - 1) + DURATION.print + 0.4;
    // Not cancelled on unmount: leaving the page must not leave tickets waiting to print again
    window.setTimeout(() => finishPrinting(ids), seconds * 1000);
  }, [printingKey, calm]);

  const ordersIn = (status: OrderStatus) => {
    const list = orders.filter(
      (o) => (lingering?.id === o.id ? lingering.status : o.status) === status,
    );
    if (status !== 'todo' || printing.length === 0) return list;
    return [
      ...printing.flatMap((id) => list.find((o) => o.id === id) ?? []),
      ...list.filter((o) => !printing.includes(o.id)),
    ];
  };

  const handleMoveOrder = (orderId: string, status: OrderStatus) => {
    window.clearTimeout(lingerTimer.current);
    const previous = orders.find((o) => o.id === orderId)?.status;
    if (compact && !calm && status === 'served' && previous) {
      setLingering({ id: orderId, status: previous });
      lingerTimer.current = window.setTimeout(() => setLingering(null), SERVED_LINGER_MS);
    } else {
      setLingering(null);
    }
    onMoveOrder(orderId, status);
  };

  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { distance: 6 },
    }),
    // Press and hold, so a quick swipe over a ticket still scrolls the page
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: moveBetweenColumns,
    }),
  );

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const crewMap = useMemo(() => new Map(crew.map((c) => [c.id, c])), [crew]);

  const activeOrder = useMemo(
    () => (activeOrderId ? orders.find((o) => o.id === activeOrderId) ?? null : null),
    [activeOrderId, orders],
  );

  const handleDragStart = (event: DragStartEvent) => {
    setActiveOrderId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveOrderId(null);
    const { active, over } = event;
    const orderId = String(active.id);
    const column = COLUMNS.find((col) => col.status === over?.id);
    const isMove =
      column !== undefined && orders.find((o) => o.id === orderId)?.status !== column.status;
    setWasMoved(isMove);
    if (!isMove) return;
    markDropped(orderId);
    onMoveOrder(orderId, column.status);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={detectColumn}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => {
        setActiveOrderId(null);
        setWasMoved(false);
      }}
      // The selector is pinned to the top of a phone screen, so scrolling there would fight it
      autoScroll={!compact}
    >
      {compact && (
        <div className="paper-canvas sticky top-0 z-30 -mx-4 mb-1 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 sm:-mx-6 sm:px-6">
          <div
            role="group"
            aria-label="Kitchen columns"
            className="grid grid-cols-[1fr_1.45fr_1fr] gap-1 rounded-[8px] border border-[#292827]/25 bg-[#EAE0C8] p-1"
          >
            {COLUMNS.map((col) => (
              <BoardTab
                key={col.status}
                status={col.status}
                title={col.title}
                count={orders.filter((o) => o.status === col.status).length}
                active={shownStatus === col.status}
                onSelect={setShownStatus}
              />
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5 items-stretch">
        {COLUMNS.filter((col) => !compact || col.status === shownStatus).map((col) => (
          <OrderColumn
            key={col.status}
            status={col.status}
            title={col.title}
            subtitle={col.subtitle}
            orders={ordersIn(col.status)}
            projectMap={projectMap}
            crewMap={crewMap}
            onInspectOrder={onInspectOrder}
            onMoveOrder={handleMoveOrder}
            onTakeOrder={onTakeOrder}
            factsOf={factsOf}
            printing={printing}
            compact={compact}
          />
        ))}
      </div>

      {/* Moved tickets settle in their new column; anything else glides back home */}
      <DragOverlay dropAnimation={calm || wasMoved ? null : undefined}>
        {activeOrder ? (
          <OrderCard
            order={activeOrder}
            project={projectMap.get(activeOrder.projectId)}
            assignee={activeOrder.assigneeId ? crewMap.get(activeOrder.assigneeId) : undefined}
            onInspect={() => {}}
            onMoveStatus={() => {}}
            isDragOverlay
          />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
