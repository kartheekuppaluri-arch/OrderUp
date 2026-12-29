import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  Ban,
  Calendar,
  Flame,
  GripVertical,
  Minus,
} from 'lucide-react';
import type { CrewMember, Order, OrderPriority, OrderStatus, Project } from '@/types';
import { Avatar } from '@/components/shared/Avatar';
import { Badge, type BadgeVariant } from '@/components/shared/Badge';
import { getInitials } from '@/utils/calculations';
import { formatShortDate, isOrderDueToday, isOrderOverdue } from '@/utils/dateUtils';
import { cn } from '@/utils/cn';

interface OrderCardProps {
  order: Order;
  project?: Project;
  assignee?: CrewMember;
  onInspect: (order: Order) => void;
  onMoveStatus: (orderId: string, status: OrderStatus) => void;
  isDragOverlay?: boolean;
}

const PRIORITY_META: Record<
  OrderPriority,
  { label: string; variant: BadgeVariant; icon: typeof Flame }
> = {
  urgent: { label: 'Urgent', variant: 'tomato', icon: Flame },
  high: { label: 'High', variant: 'mustard', icon: ArrowUp },
  medium: { label: 'Medium', variant: 'neutral', icon: Minus },
  low: { label: 'Low', variant: 'outline', icon: ArrowDown },
};

const STATUS_OPTIONS: Array<{ value: OrderStatus; label: string }> = [
  { value: 'todo', label: 'To Do' },
  { value: 'in-progress', label: 'In Progress' },
  { value: 'served', label: 'Served' },
];

export function OrderCard({
  order,
  project,
  assignee,
  onInspect,
  onMoveStatus,
  isDragOverlay = false,
}: OrderCardProps) {
  const shouldReduceMotion = useReducedMotion();
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: order.id,
    data: { type: 'order', order },
    disabled: isDragOverlay,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const priority = PRIORITY_META[order.priority];
  const PriorityIcon = priority.icon;
  const overdue = isOrderOverdue(order);
  const dueToday = isOrderDueToday(order);
  const isServed = order.status === 'served';
  const isBlocked = Boolean(order.isBlocked) && !isServed;

  return (
    <motion.article
      ref={setNodeRef}
      style={style}
      layout={!isDragOverlay && !shouldReduceMotion}
      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
      className={cn(
        'group relative rounded-[3px] border bg-[#FAF6EC] p-3.5 transition-shadow duration-150',
        isDragging && !isDragOverlay ? 'opacity-35 border-dashed border-[#292827]' : '',
        isDragOverlay
          ? 'border-2 border-[#292827] shadow-[6px_6px_0px_#C83E32] rotate-[1deg]'
          : isBlocked
            ? 'border-[#292827] bg-[#F5EEDC]/90 shadow-[3px_3px_0px_#292827]'
            : overdue
              ? 'border-[#C83E32] shadow-[3px_3px_0px_#C83E32]'
              : isServed
                ? 'border-[#292827]/65 opacity-90 shadow-[2px_2px_0px_rgba(41,40,39,0.4)]'
                : 'border-[#292827] shadow-[3px_3px_0px_#292827]',
      )}
    >
      {/* Top ticket rail: handle + ticket number + status stamps + priority */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          {!isDragOverlay && (
            <button
              type="button"
              {...attributes}
              {...listeners}
              aria-label={`Drag order ${order.ticketNumber}`}
              className="inline-flex h-6 w-5 shrink-0 items-center justify-center rounded-[3px] text-[#76726C] hover:bg-[#EAE0C8] hover:text-[#292827] cursor-grab active:cursor-grabbing touch-none"
            >
              <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <span className="font-mono text-[11px] font-semibold tracking-wider text-[#54514C] tabular-nums">
            {order.ticketNumber}
          </span>

          {isBlocked && (
            <span className="inline-flex items-center gap-1 rounded-[3px] bg-[#292827] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#F5EEDC]">
              <Ban className="h-2.5 w-2.5 text-[#C83E32]" aria-hidden="true" />
              86&apos;D
            </span>
          )}

          {overdue && (
            <span
              className="inline-flex items-center -rotate-2 rounded-[2px] border border-[#C83E32] bg-[#F7E1DE] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#C83E32]"
              aria-label="Overdue order"
            >
              LATE
            </span>
          )}
        </div>

        <Badge variant={priority.variant} mono>
          <PriorityIcon className="h-2.5 w-2.5" aria-hidden="true" />
          {priority.label}
        </Badge>
      </div>

      {/* Clickable title to open detail modal (no nested buttons) */}
      <button
        type="button"
        onClick={() => onInspect(order)}
        className="w-full text-left cursor-pointer rounded-[2px] focus-visible:outline-2 focus-visible:outline-[#C83E32]"
      >
        <h3
          className={cn(
            'text-sm font-semibold text-[#292827] leading-snug group-hover:text-[#C83E32] transition-colors',
            isServed && 'line-through decoration-[#C83E32]/70',
          )}
        >
          {order.title}
        </h3>
      </button>

      <p className="mt-1 text-[11px] font-medium text-[#76726C] truncate">
        {project?.name ?? 'Unknown Project'}
      </p>

      {isBlocked && order.blockedReason && (
        <p className="mt-1.5 rounded-[3px] border border-dashed border-[#292827]/25 bg-[#EAE0C8]/75 px-2 py-1 text-[11px] font-medium text-[#292827]">
          Blocked: {order.blockedReason}
        </p>
      )}

      {/* Assignee & Deadline row with Grease-Pencil overdue underline */}
      <div className="mt-3 pt-2.5 border-t border-dashed border-[#292827]/20 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {assignee ? (
            <>
              <Avatar
                initials={getInitials(assignee.name)}
                name={assignee.name}
                size="xs"
                tone={isServed ? 'cream' : 'charcoal'}
              />
              <span className="text-xs text-[#292827] truncate">{assignee.name}</span>
            </>
          ) : (
            <span className="font-mono text-[11px] text-[#76726C] italic">Unassigned</span>
          )}
        </div>

        <div className="relative inline-flex flex-col items-end shrink-0">
          <span
            className={cn(
              'inline-flex items-center gap-1 font-mono text-[11px] tabular-nums',
              overdue
                ? 'text-[#C83E32] font-bold'
                : dueToday
                  ? 'text-[#875C0C] font-semibold'
                  : 'text-[#54514C]',
            )}
          >
            <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
            {dueToday ? 'Today' : formatShortDate(order.dueDate)}
          </span>

          {overdue && (
            <svg
              viewBox="0 0 80 6"
              className="w-full h-1.5 -mt-0.5 text-[#C83E32]"
              fill="none"
              aria-hidden="true"
            >
              <motion.path
                d="M2 4 C 22 1.5, 52 5, 78 2"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                initial={shouldReduceMotion ? { pathLength: 1 } : { pathLength: 0 }}
                whileInView={{ pathLength: 1 }}
                viewport={{ once: true }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.45, ease: 'easeOut' }}
              />
            </svg>
          )}
        </div>
      </div>

      {/* Accessible status selector for keyboard/touch users */}
      {!isDragOverlay && (
        <div className="mt-2.5 pt-2 border-t border-[#292827]/10 flex items-center justify-between gap-2">
          <label htmlFor={`status-${order.id}`} className="sr-only">
            Change status for {order.title}
          </label>
          <select
            id={`status-${order.id}`}
            value={order.status}
            onChange={(e) => onMoveStatus(order.id, e.target.value as OrderStatus)}
            className="w-full rounded-[4px] border border-[#292827]/20 bg-[#F5EEDC] px-2 py-1 text-[11px] font-medium text-[#292827] hover:border-[#292827]/45 focus:border-[#C83E32] focus:outline-none cursor-pointer"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                Move: {opt.label}
              </option>
            ))}
          </select>
        </div>
      )}
    </motion.article>
  );
}
