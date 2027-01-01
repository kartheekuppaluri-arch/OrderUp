import { useDroppable } from '@dnd-kit/core';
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
  onTakeOrder?: (order: Order) => void;
  factsOf?: (order: Order) => string[];
  /** IDs coming out of the printer right now, first one first. */
  printing: string[];
  /** Phones show one column at a time and drop onto the selector above it instead. */
  compact: boolean;
}

/** Sits at the top of To Do; new tickets come out from under it. */
function TicketPrinter({ busy }: { busy: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="relative z-10 mb-2 overflow-hidden rounded-[4px] border border-[#1C1B1A] bg-[#292827] px-2.5 pt-1 pb-1.5"
    >
      <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-[#F5EEDC]/80">
        <span>Ticket printer</span>
        <span className="inline-flex items-center gap-1.5">
          {busy ? 'Printing' : 'Ready'}
          <span
            className={cn('h-1.5 w-1.5 rounded-full', busy ? 'bg-[#E3A93B]' : 'bg-[#6FB48F]')}
          />
        </span>
      </div>
      {/* Paper slot */}
      <div className="mt-1 h-[3px] overflow-hidden rounded-full bg-[#0F0E0E]">
        {busy && <div className="h-full w-full animate-[feed_420ms_linear_2] bg-[#F5EEDC]/70" />}
      </div>
    </div>
  );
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
  onTakeOrder,
  factsOf,
  printing,
  compact,
}: OrderColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: compact ? `shown-${status}` : status,
    disabled: compact,
  });

  return (
    <section
      ref={setNodeRef}
      aria-label={`${title} column`}
      className={cn(
        'rounded-[8px] border p-3 sm:p-4 flex flex-col min-h-[260px] transition-[background-color,border-color,box-shadow] duration-150',
        compact && 'pop-in',
        isOver
          ? 'border-[#C83E32] bg-[#F7E1DE]/45 shadow-[inset_0_0_0_1px_#C83E32]'
          : 'border-[#292827]/18 bg-[#F1E8D3]',
      )}
    >
      <div className="flex items-start justify-between gap-2 pb-3 mb-3 border-b border-[#292827]/12 max-lg:hidden">
        <div>
          <span
            className={cn(
              'inline-flex items-center rounded-[4px] px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider',
              HEADER_ACCENT[status],
            )}
          >
            {title}
          </span>
          <p className="mt-1 text-[11px] text-[#66625C]">{subtitle}</p>
        </div>

        <span className="font-mono text-xs font-semibold tabular-nums rounded-[4px] border border-[#292827]/15 bg-[#F5EEDC] px-2 py-0.5 text-[#292827]">
          {orders.length}
        </span>
      </div>

      {status === 'todo' && <TicketPrinter busy={printing.length > 0} />}

      <div
        className={cn(
          'flex-1',
          compact ? 'grid grid-cols-1 content-start gap-3 sm:grid-cols-2' : 'space-y-3',
        )}
      >
        {orders.length > 0 ? (
          orders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              project={projectMap.get(order.projectId)}
              assignee={order.assigneeId ? crewMap.get(order.assigneeId) : undefined}
              onInspect={onInspectOrder}
              onMoveStatus={onMoveOrder}
              onTake={onTakeOrder}
              facts={factsOf?.(order)}
              printIndex={printing.indexOf(order.id)}
            />
          ))
        ) : (
          <div className="rounded-[5px] border border-dashed border-[#292827]/20 bg-[#FAF6EC]/60 py-10 px-4 text-center sm:col-span-2">
            <p className="text-xs font-medium text-[#54514C]">No orders in {title}</p>
            <p className="mt-0.5 text-xs text-[#66625C]">
              {compact
                ? 'Change a ticket’s status to move it here.'
                : 'Drag a ticket here or use its status selector.'}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
