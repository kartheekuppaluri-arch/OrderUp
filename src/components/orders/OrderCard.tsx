import { useEffect, useState } from 'react';
import { useDraggable } from '@dnd-kit/core';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Calendar,
  CalendarX2,
  Flame,
  GripVertical,
  Minus,
} from 'lucide-react';
import type { CrewMember, Order, OrderPriority, OrderStatus, Project } from '@/types';
import { Avatar } from '@/components/shared/Avatar';
import { Badge, type BadgeVariant } from '@/components/shared/Badge';
import { InkStamp } from '@/components/shared/InkStamp';
import { forgetDropped, forgetServed, wasJustDropped, wasJustServed } from '@/store/orderMoments';
import { getInitials } from '@/utils/calculations';
import { formatShortDate, isOrderDueToday, isOrderOverdue } from '@/utils/dateUtils';
import { getDateFlags } from '@/utils/schedule';
import { useRights } from '@/store/clubContext';
import { useSchedule } from '@/hooks/useSchedule';
import { cn } from '@/utils/cn';
import { DURATION, EASE_PAPER, printDelay, settle, useCalmMotion } from '@/utils/motion';

interface OrderCardProps {
  order: Order;
  project?: Project;
  assignee?: CrewMember;
  onInspect: (order: Order) => void;
  onMoveStatus: (orderId: string, status: OrderStatus) => void;
  /** Takes a free order, or says yes to an offered one. Only in a shared club. */
  onTake?: (order: Order) => void;
  isDragOverlay?: boolean;
  /** What else the crew should see at a glance, such as its station or what it waits for. */
  facts?: string[];
  /** Place in the printer queue while this ticket is being printed, otherwise -1. */
  printIndex?: number;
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

/** The usual next step, offered as one tap on phones where dragging is not practical. */
const NEXT_STEP: Partial<Record<OrderStatus, { status: OrderStatus; label: string }>> = {
  todo: { status: 'in-progress', label: 'Start cooking' },
  'in-progress': { status: 'served', label: 'Mark served' },
};

export function OrderCard({
  order,
  project,
  assignee,
  onInspect,
  onMoveStatus,
  onTake,
  isDragOverlay = false,
  facts = [],
  printIndex = -1,
}: OrderCardProps) {
  const calm = useCalmMotion();
  const rights = useRights();
  const mayMove = rights.work(order);
  const isOffer = Boolean(order.isOffered) && Boolean(order.assigneeId);
  const mayTake =
    Boolean(onTake) &&
    !isDragOverlay &&
    order.status !== 'served' &&
    (order.assigneeId === null || (isOffer && order.assigneeId === rights.me));
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({
    id: isDragOverlay ? `${order.id}-overlay` : order.id,
    disabled: isDragOverlay || !mayMove,
    data: { status: order.status },
  });

  // What brought this ticket onto the board, read once when it appears
  const [arrival] = useState(() => ({
    printIndex: calm ? -1 : printIndex,
    dropped: !calm && wasJustDropped(order.id),
    served: wasJustServed(order.id),
    status: order.status,
    priority: order.priority,
  }));
  const [arriving, setArriving] = useState(arrival.printIndex >= 0 || arrival.dropped);

  useEffect(() => {
    if (isDragOverlay) return;
    forgetServed(order.id);
    forgetDropped(order.id);
  }, [order.id, order.status, isDragOverlay]);

  const priority = PRIORITY_META[order.priority];
  const PriorityIcon = priority.icon;
  const overdue = isOrderOverdue(order);
  const dueToday = isOrderDueToday(order);
  const isServed = order.status === 'served';
  // Holidays and closed dates get a small mark; weekends would only be noise on the board
  const schedule = useSchedule();
  const dateFlag =
    isServed || overdue
      ? undefined
      : getDateFlags(order.dueDate, schedule).find((flag) => flag.strong);
  const isBlocked = Boolean(order.isBlocked) && !isServed;
  // Finished work that asks for a second look goes to The Pass, unless this person gives those looks
  const viaPass = Boolean(order.needsCheck) && !rights.runs(order.projectId);
  const nextStep =
    viaPass && order.status === 'in-progress'
      ? { status: 'served' as const, label: 'To The Pass' }
      : NEXT_STEP[order.status];
  const isHeldUp = overdue && Boolean(order.excused);
  const isPrinted = arrival.printIndex >= 0;

  const enterFrom = isDragOverlay
    ? { scale: 1, rotate: 0 }
    : isPrinted
      ? { clipPath: 'inset(0% -8px 100% -8px)', y: -30, opacity: 0.5 }
      : arrival.dropped
        ? { scale: 1.03, rotate: 1.2 }
        : false;

  return (
    <motion.article
      ref={setNodeRef}
      // Grab the ticket anywhere with a mouse or finger; the grip button is the keyboard handle
      {...listeners}
      layout={isDragOverlay || calm ? false : 'position'}
      layoutId={isDragOverlay || calm ? undefined : order.id}
      initial={enterFrom}
      animate={{
        opacity: isDragging && !isDragOverlay ? 0.35 : 1,
        scale: isDragOverlay ? 1.03 : 1,
        rotate: isDragOverlay ? 1.5 : 0,
        ...(isPrinted && {
          y: 0,
          clipPath: 'inset(0% -8px -8px -8px)',
          transitionEnd: { clipPath: 'none' },
        }),
      }}
      transition={{
        duration: isPrinted && arriving ? DURATION.print : DURATION.quick,
        delay: isPrinted && arriving ? printDelay(arrival.printIndex) : 0,
        ease: EASE_PAPER,
        // A dropped ticket is already where the pointer left it: no second flight
        layout: arrival.dropped && arriving ? { duration: 0 } : settle,
      }}
      onAnimationComplete={() => setArriving(false)}
      className={cn(
        'paper-slip group relative rounded-[3px] border p-3.5 transition-shadow duration-150 select-none [-webkit-touch-callout:none]',
        mayMove && 'cursor-grab',
        isDragging && !isDragOverlay ? 'border-dashed' : '',
        isDragOverlay
          ? 'border-[#292827] shadow-[8px_9px_0px_rgba(41,40,39,0.85)] cursor-grabbing'
          : isBlocked
            ? 'border-[#292827] shadow-[3px_3px_0px_rgba(41,40,39,0.45)]'
            : overdue && !isHeldUp
              ? 'border-[#C83E32] shadow-[3px_3px_0px_#C83E32]'
              : isServed
                ? 'border-[#292827]/60 shadow-[2px_2px_0px_rgba(41,40,39,0.35)]'
                : 'border-[#292827] shadow-[3px_3px_0px_#292827]',
      )}
    >
      {/* Top ticket rail: handle + ticket number + status stamps + priority */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          {!isDragOverlay && mayMove && (
            <button
              ref={setActivatorNodeRef}
              type="button"
              {...attributes}
              aria-label={`Drag order ${order.ticketNumber}`}
              className="tap -my-1 -ml-1 inline-flex h-7 w-6 shrink-0 items-center justify-center rounded-[3px] max-lg:-my-2.5 max-lg:-ml-3 text-[#66625C] hover:bg-[#EAE0C8] hover:text-[#292827] cursor-grab active:cursor-grabbing touch-none"
            >
              <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <span className="font-mono text-[11px] font-semibold tracking-wider text-[#54514C] tabular-nums">
            {order.ticketNumber}
          </span>

          {/* initial={false}: stamps already on the paper stay still, only a new one lands */}
          <AnimatePresence initial={false}>
            {isBlocked && (
              <InkStamp key="86" size="sm" tone="charcoal" rotate={-4} land shake>
                86&apos;D
              </InkStamp>
            )}
          </AnimatePresence>

          {isHeldUp && (
            <span className="inline-flex items-center rounded-[2px] border border-[#875C0C] bg-[#F9EED6] px-1.5 py-0.5 font-mono text-[11px] font-bold tracking-[0.12em] text-[#875C0C] uppercase">
              Held up
            </span>
          )}

          {overdue && !isHeldUp && (
            <span
              className="inline-flex items-center -rotate-2 rounded-[2px] border border-[#C83E32] bg-[#F7E1DE] px-1.5 py-0.5 font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[#9E2A20]"
              aria-label="Overdue order"
            >
              LATE
            </span>
          )}
        </div>

        <Badge
          key={order.priority}
          variant={priority.variant}
          mono
          className={cn('shrink-0', order.priority !== arrival.priority && 're-ink')}
        >
          <PriorityIcon className="h-2.5 w-2.5" aria-hidden="true" />
          {priority.label}
        </Badge>
      </div>

      {/* Clickable title to open detail modal (no nested buttons) */}
      <button
        type="button"
        onClick={() => onInspect(order)}
        className="w-full text-left cursor-pointer rounded-[2px] max-lg:min-h-11"
      >
        <h3
          className={cn(
            'text-[15px] lg:text-sm font-semibold text-[#292827] leading-snug group-hover:text-[#B03227] transition-colors',
            isServed && 'line-through decoration-[#C83E32]/70',
          )}
        >
          {order.title}
        </h3>
      </button>

      <div className="mt-1 flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-xs font-medium text-[#66625C]">
          {project?.name ?? 'Unknown Project'}
        </p>
        {isServed && (
          <span className="pointer-events-none -my-2 shrink-0 translate-y-1" aria-hidden="true">
            <InkStamp land={arrival.served || arrival.status !== 'served'} rotate={-7}>
              Served
            </InkStamp>
          </span>
        )}
      </div>

      {facts.length > 0 && !isServed && (
        <p className="mt-1.5 text-[11px] leading-relaxed text-[#54514C]">{facts.join(' · ')}</p>
      )}

      {isBlocked && order.blockedReason && (
        <p className="mt-1.5 rounded-[3px] border border-dashed border-[#292827]/25 bg-[#EAE0C8]/75 px-2 py-1 text-[11px] font-medium text-[#292827]">
          Blocked: {order.blockedReason}
        </p>
      )}

      {/* Assignee & Deadline row with Grease-Pencil overdue underline */}
      <div className="perforation mt-3" aria-hidden="true" />
      <div className="pt-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {assignee ? (
            <>
              <Avatar
                initials={getInitials(assignee.name)}
                name={assignee.name}
                size="xs"
                tone={isServed ? 'cream' : 'charcoal'}
              />
              <span className="text-xs text-[#292827] truncate">
                {assignee.name}
                {isOffer && <span className="text-[#54514C] italic"> (offered)</span>}
              </span>
            </>
          ) : (
            <span className="font-mono text-[11px] text-[#66625C] italic">Unassigned</span>
          )}
        </div>

        <div className="relative inline-flex flex-col items-end shrink-0">
          <span
            title={dateFlag ? `Falls on ${dateFlag.label}` : undefined}
            className={cn(
              'inline-flex items-center gap-1 font-mono text-xs lg:text-[11px] tabular-nums',
              overdue
                ? 'text-[#B03227] font-bold'
                : dueToday || dateFlag
                  ? 'text-[#875C0C] font-semibold'
                  : 'text-[#54514C]',
            )}
          >
            {dateFlag ? (
              <CalendarX2 className="h-3 w-3 shrink-0" aria-hidden="true" />
            ) : (
              <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
            )}
            {dateFlag && <span className="sr-only">Falls on {dateFlag.label}: </span>}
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
                initial={calm ? { pathLength: 1 } : { pathLength: 0 }}
                whileInView={{ pathLength: 1 }}
                viewport={{ once: true }}
                transition={{ duration: calm ? 0 : 0.7, ease: 'easeOut' }}
              />
            </svg>
          )}
        </div>
      </div>

      {/* The stub: torn off by whoever takes the order */}
      <AnimatePresence initial={false}>
        {mayTake && (
          <motion.div
            key="stub"
            className="mt-2.5"
            exit={calm ? { opacity: 0, transition: { duration: 0 } } : { x: 36, y: 10, rotate: 7, opacity: 0 }}
            transition={{ duration: DURATION.quick, ease: EASE_PAPER }}
            onMouseDown={(event) => event.stopPropagation()}
            onTouchStart={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => onTake!(order)}
              className="tap press flex min-h-9 w-full cursor-pointer items-center justify-center rounded-[3px] border border-dashed border-[#292827]/60 bg-[#F5EEDC] font-mono text-xs font-semibold tracking-[0.12em] text-[#292827] uppercase hover:border-solid hover:bg-[#292827] hover:text-[#F5EEDC] max-lg:min-h-11"
            >
              {order.assigneeId ? 'Take it' : 'Mine'}
              <span className="sr-only">: {order.title}</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Accessible status selector for keyboard/touch users */}
      {!isDragOverlay && mayMove && (
        <div
          className="mt-2.5 pt-2 border-t border-[#292827]/10 flex items-center justify-between gap-2"
          onMouseDown={(event) => event.stopPropagation()}
          onTouchStart={(event) => event.stopPropagation()}
        >
          <label htmlFor={`status-${order.id}`} className="sr-only">
            Change status for {order.title}
          </label>
          <select
            id={`status-${order.id}`}
            value={order.status}
            onChange={(e) => onMoveStatus(order.id, e.target.value as OrderStatus)}
            className="min-w-0 flex-1 rounded-[4px] border border-[#292827]/20 bg-[#F5EEDC] px-2 py-1 text-xs font-medium text-[#292827] hover:border-[#292827]/45 focus:border-[#C83E32] cursor-pointer"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                Move: {viaPass && opt.value === 'served' ? 'The Pass' : opt.label}
              </option>
            ))}
          </select>
          {nextStep && (
            <button
              type="button"
              onClick={() => onMoveStatus(order.id, nextStep.status)}
              className="press inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-[4px] border border-[#292827] bg-[#292827] px-3 text-xs font-semibold text-[#F5EEDC] lg:hidden"
            >
              {nextStep.label}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </motion.article>
  );
}
