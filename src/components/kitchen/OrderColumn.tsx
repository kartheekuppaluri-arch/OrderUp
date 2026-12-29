import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import type { CrewMember, Order, OrderStatus, Project } from '@/types';
import { cn } from '@/utils/cn';
import { OrderCard } from '@/components/orders/OrderCard';

interface OrderColumnProps {
  status: OrderStatus;
  title: string;
  subtitle: string;
  orders: Order[];
  projectMap: Map<string, Project>;
  crewMap: Map<string, CrewMember>;
  onInspectOrder: (order: Order) => void;
  onMoveOrder: (orderId: string, status: OrderStatus) => void;
}

const HEADER_ACCENT: Record<OrderStatus, string> = {
  todo: 'bg-[#EAE0C8] text-[#292827]',
  'in-progress': 'bg-[#F9EED6] text-[#875C0C]',
  served: 'bg-[#DFEDE4] text-[#22543A]',
};

export function OrderColumn({
  status,
  title,
  subtitle,
  orders,
  projectMap,
  crewMap,
  onInspectOrder,
  onMoveOrder,
}: OrderColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: status,
    data: { type: 'column', status },
  });

  return (
    <section
      ref={setNodeRef}
      aria-label={`${title} column`}
      className={cn(
        'rounded-[8px] border bg-[#FAF6EC]/90 p-3.5 sm:p-4 flex flex-col min-h-[260px] transition-colors duration-150',
        isOver
          ? 'border-[#C83E32] bg-[#F7E1DE]/35'
          : 'border-[#292827]/18',
      )}
    >
      <div className="flex items-start justify-between gap-2 pb-3 mb-3 border-b border-[#292827]/12">
        <div>
          <span
            className={cn(
              'inline-flex items-center rounded-[4px] px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider',
              HEADER_ACCENT[status],
            )}
          >
            {title}
          </span>
          <p className="mt-1 text-[11px] text-[#76726C]">{subtitle}</p>
        </div>

        <span className="font-mono text-xs font-semibold tabular-nums rounded-[4px] border border-[#292827]/15 bg-[#F5EEDC] px-2 py-0.5 text-[#292827]">
          {orders.length}
        </span>
      </div>

      <SortableContext items={orders.map((o) => o.id)} strategy={verticalListSortingStrategy}>
        <div className="space-y-3 flex-1">
          {orders.length > 0 ? (
            orders.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                project={projectMap.get(order.projectId)}
                assignee={order.assigneeId ? crewMap.get(order.assigneeId) : undefined}
                onInspect={onInspectOrder}
                onMoveStatus={onMoveOrder}
              />
            ))
          ) : (
            <div className="rounded-[5px] border border-dashed border-[#292827]/20 bg-[#F5EEDC]/50 py-10 px-4 text-center">
              <p className="text-xs font-medium text-[#54514C]">No orders in {title}</p>
              <p className="mt-0.5 text-[11px] text-[#76726C]">
                Drag a ticket here or use its status selector.
              </p>
            </div>
          )}
        </div>
      </SortableContext>
    </section>
  );
}
