import { useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import type { CrewMember, Order, OrderStatus, Project } from '@/types';
import { OrderCard } from '@/components/orders/OrderCard';
import { OrderColumn } from './OrderColumn';

interface OrderBoardProps {
  orders: Order[];
  projects: Project[];
  crew: CrewMember[];
  onMoveOrder: (orderId: string, status: OrderStatus) => void;
  onInspectOrder: (order: Order) => void;
}

const COLUMNS: Array<{ status: OrderStatus; title: string; subtitle: string }> = [
  { status: 'todo', title: 'To Do', subtitle: 'Waiting to be prepared' },
  { status: 'in-progress', title: 'In Progress', subtitle: 'Currently being cooked' },
  { status: 'served', title: 'Served', subtitle: 'Completed & ready' },
];

export function OrderBoard({
  orders,
  projects,
  crew,
  onMoveOrder,
  onInspectOrder,
}: OrderBoardProps) {
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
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
    if (!over) return;

    const draggedOrderId = String(active.id);
    const overId = String(over.id);

    // Dropped directly onto a column
    if (overId === 'todo' || overId === 'in-progress' || overId === 'served') {
      onMoveOrder(draggedOrderId, overId);
      return;
    }

    // Dropped onto another order card: inherit that card's column status
    const targetOrder = orders.find((o) => o.id === overId);
    if (targetOrder) {
      onMoveOrder(draggedOrderId, targetOrder.status);
    }
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5 items-start">
        {COLUMNS.map((col) => (
          <OrderColumn
            key={col.status}
            status={col.status}
            title={col.title}
            subtitle={col.subtitle}
            orders={orders.filter((o) => o.status === col.status)}
            projectMap={projectMap}
            crewMap={crewMap}
            onInspectOrder={onInspectOrder}
            onMoveOrder={onMoveOrder}
          />
        ))}
      </div>

      <DragOverlay>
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
