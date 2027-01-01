import { useState } from 'react';
import { Flame } from 'lucide-react';
import { toast } from 'sonner';
import type { CrewMember, Order, Project } from '@/types';
import { Button } from '@/components/shared/Button';
import { useRights } from '@/store/clubContext';
import { useKitchenStore } from '@/store/useKitchenStore';
import { formatShortDate, getTodayIsoDate } from '@/utils/dateUtils';
import { heldUpBy, isBurnt } from '@/utils/eventWork';
import { daysBetween } from '@/utils/schedule';

interface RescueRailProps {
  orders: Order[];
  projects: Project[];
  crew: CrewMember[];
  onInspect: (order: Order) => void;
  onBlock: (order: Order) => void;
}

/** Burnt orders, each with the ways out. It says what is late and what that holds up, never who is to blame. */
export function RescueRail({ orders, projects, crew, onInspect, onBlock }: RescueRailProps) {
  const everyOrder = useKitchenStore((state) => state.orders);
  const today = getTodayIsoDate();
  const burnt = orders
    .filter((order) => isBurnt(order, today) && !order.atPass)
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
  if (burnt.length === 0) return null;

  return (
    <section aria-labelledby="rescue-heading" className="mt-8 border-t-2 border-[#C83E32] pt-4">
      <h2 id="rescue-heading" className="inline-flex items-center gap-2 font-editorial text-xl text-[#292827]">
        <Flame className="h-4 w-4 text-[#C83E32]" aria-hidden="true" />
        Rescue these
      </h2>
      <p className="mt-0.5 text-xs text-[#54514C]">Past their deadline. Pick the way out that fits.</p>
      <ul className="mt-3 divide-y divide-dashed divide-[#292827]/25 border-y border-[#292827]/40">
        {burnt.map((order) => (
          <Rescue
            key={order.id}
            order={order}
            project={projects.find((one) => one.id === order.projectId)}
            chef={crew.find((one) => one.id === order.assigneeId)}
            holds={heldUpBy(order, everyOrder).length}
            days={daysBetween(order.dueDate!, today)}
            onInspect={onInspect}
            onBlock={onBlock}
          />
        ))}
      </ul>
    </section>
  );
}

function Rescue({
  order,
  project,
  chef,
  holds,
  days,
  onInspect,
  onBlock,
}: {
  order: Order;
  project?: Project;
  chef?: CrewMember;
  holds: number;
  days: number;
  onInspect: (order: Order) => void;
  onBlock: (order: Order) => void;
}) {
  const rights = useRights();
  const updateOrder = useKitchenStore((state) => state.updateOrder);
  const [date, setDate] = useState('');
  const mine = order.assigneeId !== null && order.assigneeId === rights.me;
  const free = order.assigneeId === null;

  const assign = (to: string | null) => {
    updateOrder(order.id, to ? { assigneeId: to, isOffered: false } : { assigneeId: null });
    toast.success(to ? `${order.ticketNumber} is yours.` : `${order.ticketNumber} is free again.`);
  };
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 py-3">
      <div className="min-w-0 flex-1 basis-60">
        <button
          type="button"
          onClick={() => onInspect(order)}
          className="cursor-pointer text-left text-sm font-semibold break-words text-[#292827] hover:text-[#B03227]"
        >
          {order.title}
        </button>
        <p className="mt-0.5 text-xs text-[#54514C]">
          {[
            project?.name,
            `due ${formatShortDate(order.dueDate)}, ${days} day${days === 1 ? '' : 's'} ago`,
            chef ? `with ${chef.name}` : 'nobody has it',
            holds > 0 && `${holds} ${holds === 1 ? 'order waits' : 'orders wait'} for it`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {rights.plan(order) && (
          <form
            className="flex items-center gap-1.5"
            onSubmit={(event) => {
              event.preventDefault();
              if (!date) return;
              updateOrder(order.id, { dueDate: date });
              toast.success(`${order.ticketNumber} is due ${formatShortDate(date)} now.`);
            }}
          >
            <input
              type="date"
              required
              min={getTodayIsoDate()}
              value={date}
              aria-label={`New deadline for ${order.title}`}
              onChange={(event) => setDate(event.target.value)}
              className="min-h-8 rounded-[5px] border border-[#292827]/30 bg-[#FAF6EC] px-2 font-mono text-xs text-[#292827] max-lg:min-h-11"
            />
            <Button type="submit" variant="outline" size="sm">
              New date
            </Button>
          </form>
        )}
        {free && rights.me && (
          <Button size="sm" onClick={() => assign(rights.me)}>
            I&apos;ll take it
          </Button>
        )}
        {!free && (mine || rights.runs(order.projectId)) && (
          <Button variant="outline" size="sm" onClick={() => assign(null)}>
            {mine ? 'Let someone else' : 'Free it up'}
          </Button>
        )}
        {rights.work(order) && !order.isBlocked && (
          <Button variant="outline" size="sm" onClick={() => onBlock(order)}>
            Something is missing
          </Button>
        )}
      </div>
    </li>
  );
}
