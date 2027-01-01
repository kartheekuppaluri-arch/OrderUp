import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Order } from '@/types';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { useKitchenStore } from '@/store/useKitchenStore';
import { cn } from '@/utils/cn';
import { formatShortDate, getTodayIsoDate } from '@/utils/dateUtils';
import { isBurnt, openWaits } from '@/utils/eventWork';

/** One order as a line of text: what, for which event, until when, and what is in its way. */
export function OrderLine({ order, hideEvent, children }: { order: Order; hideEvent?: boolean; children?: ReactNode }) {
  const path = useKitchenPath();
  const orders = useKitchenStore((state) => state.orders);
  const project = useKitchenStore((state) => state.projects.find((one) => one.id === order.projectId));
  const chef = useKitchenStore((state) => state.crew.find((one) => one.id === order.assigneeId));
  const burnt = isBurnt(order);
  const waits = openWaits(order, orders);
  const due =
    order.dueDate === getTodayIsoDate()
      ? 'due today'
      : order.dueDate
        ? `${burnt ? 'was due' : 'due'} ${formatShortDate(order.dueDate)}`
        : 'no deadline';
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5">
      <div className="min-w-0 flex-1 basis-56">
        <Link
          to={path(`/app/kitchen?order=${order.id}`)}
          className="text-sm font-semibold break-words text-[#292827] hover:text-[#B03227] hover:underline max-lg:inline-flex max-lg:min-h-8 max-lg:items-center"
        >
          {order.title}
        </Link>
        <p className="text-xs text-[#54514C]">
          {!hideEvent && project && `${project.name} · `}
          <span className={cn(burnt && 'font-semibold text-[#B03227]')}>{due}</span>
          {chef && !children && ` · ${chef.name}${order.isOffered ? ' (offered)' : ''}`}
          {order.isBlocked && " · 86'd"}
          {order.atPass && ' · on The Pass'}
          {waits.length > 0 && ` · waits for ${waits.length === 1 ? waits[0].title : `${waits.length} orders`}`}
        </p>
      </div>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </li>
  );
}

export const Lines = ({ children }: { children: ReactNode }) => (
  <ul className="divide-y divide-dashed divide-[#292827]/25 border-y border-[#292827]/40">{children}</ul>
);
