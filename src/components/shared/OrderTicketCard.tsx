import { AnimatePresence } from 'motion/react';
import { Calendar, ArrowRight } from 'lucide-react';
import type { DemoOrder, DemoOrderPriority, DemoOrderStatus } from '@/types';
import { Avatar } from './Avatar';
import { Badge, type BadgeVariant } from './Badge';
import { InkStamp } from './InkStamp';
import { cn } from '@/utils/cn';

interface OrderTicketCardProps {
  order: DemoOrder;
  compact?: boolean;
  interactive?: boolean;
  /** Marked served a moment ago, so the stamp should land. */
  justServed?: boolean;
  onAdvanceStatus?: (orderId: string) => void;
  className?: string;
}

const PRIORITY_MAP: Record<DemoOrderPriority, { label: string; variant: BadgeVariant }> = {
  urgent: { label: 'Rush', variant: 'tomato' },
  high: { label: 'High', variant: 'mustard' },
  normal: { label: 'Normal', variant: 'neutral' },
};

const NEXT_STATUS_LABEL: Record<DemoOrderStatus, string> = {
  todo: 'Start cooking',
  in_progress: 'Mark served',
  served: 'Reopen order',
};

export function OrderTicketCard({
  order,
  compact = false,
  interactive = false,
  justServed = false,
  onAdvanceStatus,
  className,
}: OrderTicketCardProps) {
  const priorityInfo = PRIORITY_MAP[order.priority];
  const isServed = order.status === 'served';

  return (
    <article
      className={cn(
        'paper-slip group relative border border-[#292827] rounded-[3px] transition-all duration-150',
        isServed ? 'shadow-[2px_2px_0px_rgba(41,40,39,0.45)]' : 'shadow-[3px_3px_0px_#292827]',
        interactive && 'hover:-translate-y-0.5',
        compact ? 'p-3' : 'p-3.5',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="font-mono text-[11px] font-semibold tracking-wider text-[#54514C]">
          {order.ticketCode}
        </span>
        <Badge variant={priorityInfo.variant} mono>
          {priorityInfo.label}
        </Badge>
      </div>

      <h4
        className={cn(
          'text-sm font-semibold text-[#292827] leading-snug',
          isServed && 'line-through decoration-[#C83E32]/70',
        )}
      >
        {order.title}
      </h4>

      <div className="mt-1 flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-xs font-medium text-[#66625C]">{order.project}</p>
        <AnimatePresence initial={false}>
          {order.blockedReason && (
            <InkStamp key="blocked" size="sm" tone="charcoal" rotate={-5} land shake className="shrink-0">
              86&apos;d
            </InkStamp>
          )}
        </AnimatePresence>
        {isServed && (
          <span className="-my-2 shrink-0 translate-y-1" aria-hidden="true">
            <InkStamp land={justServed} rotate={-7}>
              Served
            </InkStamp>
          </span>
        )}
      </div>

      {order.blockedReason && (
        <p className="mt-2 rounded-[3px] border border-dashed border-[#292827]/40 bg-[#EAE0C8]/60 px-2 py-1 text-xs text-[#292827]">
          Blocked: {order.blockedReason}
        </p>
      )}

      <div className="perforation mt-3" aria-hidden="true" />
      <div className="pt-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Avatar
            initials={order.assignee.initials}
            name={order.assignee.name}
            size="xs"
            tone={isServed ? 'cream' : 'charcoal'}
          />
          <span className="text-xs text-[#292827] truncate">{order.assignee.name}</span>
        </div>

        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#54514C] shrink-0">
          <Calendar className="h-3 w-3 text-[#C83E32]" aria-hidden="true" />
          {order.deadline}
        </span>
      </div>

      {interactive && onAdvanceStatus && (
        <button
          type="button"
          onClick={() => onAdvanceStatus(order.id)}
          className="tap press mt-2.5 w-full inline-flex items-center justify-between px-2.5 py-1.5 rounded-[4px] bg-[#EAE0C8]/70 hover:bg-[#C83E32] text-[#292827] hover:text-[#F5EEDC] text-xs font-medium cursor-pointer"
        >
          <span>{order.blockedReason ? 'Clear the blocker' : NEXT_STATUS_LABEL[order.status]}</span>
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </button>
      )}
    </article>
  );
}
