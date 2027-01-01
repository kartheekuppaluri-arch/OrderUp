import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { Order, Project } from '@/types';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { useIsCompact } from '@/hooks/useMediaQuery';
import { useKitchenStore } from '@/store/useKitchenStore';
import { cn } from '@/utils/cn';
import { formatShortDate, getTodayIsoDate } from '@/utils/dateUtils';
import { heldUpBy } from '@/utils/eventWork';
import { layOutPrepSheet, PREP_COLUMNS } from '@/utils/prepSheet';
import { Lines, OrderLine } from './OrderLine';

/** What has to be done by when. The paper is torn at today: unfinished work left of it hangs over. */
export function PrepSheet({ project }: { project: Project }) {
  const compact = useIsCompact();
  const allOrders = useKitchenStore((state) => state.orders);
  const stations = useKitchenStore((state) => state.workspace.stations);
  const today = getTodayIsoDate();
  const sheet = useMemo(
    () => layOutPrepSheet(project, allOrders, stations ?? [], today),
    [project, allOrders, stations, today],
  );
  if (sheet.rows.length === 0 && sheet.undated.length === 0) {
    return <p className="text-sm text-[#54514C]">Orders with a deadline appear here, laid out up to the day of the event.</p>;
  }
  return (
    <>
      {sheet.rows.length > 0 && (compact ? <ByTime sheet={sheet} today={today} /> : <Sheet project={project} sheet={sheet} today={today} />)}
      {sheet.undated.some((order) => order.status !== 'served') && (
        <div className="mt-5">
          <h3 className="text-sm font-semibold">No deadline yet</h3>
          <div className="mt-1.5">
            <Lines>
              {sheet.undated.filter((order) => order.status !== 'served').map((order) => (
                <OrderLine key={order.id} order={order} hideEvent />
              ))}
            </Lines>
          </div>
        </div>
      )}
    </>
  );
}

type Laid = ReturnType<typeof layOutPrepSheet>;

/** A ragged edge down the whole sheet, drawn once and stretched. */
const TORN = `M4 0 ${Array.from({ length: 40 }, (_, i) => `L${[1, 7, 3, 8, 2, 6][i % 6]} ${(i + 1) * 2.5}`).join(' ')}`;

function Sheet({ project, sheet, today }: { project: Project; sheet: Laid; today: string }) {
  const NAME = '7.5rem';
  return (
    <div className="relative rounded-[2px] border border-r-[6px] border-[#292827] bg-[#FAF6EC]">
      {/* The time axis, and the tear, lie over the part right of the station names */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0" style={{ left: NAME }}>
        {sheet.tear !== null && (
          <>
            <div className="absolute inset-y-0 left-0 bg-[#EAE0C8]/70" style={{ width: `${sheet.tear * 100}%` }} />
            <svg
              viewBox="0 0 10 100"
              preserveAspectRatio="none"
              className="absolute inset-y-0 h-full w-2.5 -translate-x-1/2 text-[#C83E32]"
              style={{ left: `${sheet.tear * 100}%` }}
            >
              <path d={TORN} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            </svg>
          </>
        )}
      </div>
      <div className="relative flex items-end border-b border-[#292827]/40 font-mono text-[11px] text-[#54514C]">
        <span className="shrink-0 px-3 py-2" style={{ width: NAME }}>
          Station
        </span>
        <div className="relative h-9 flex-1">
          {sheet.marks
            .filter((mark) => sheet.tear === null || Math.abs(mark.at - sheet.tear) > 0.07)
            .map((mark) => (
              <span key={mark.date} className="absolute bottom-2 -translate-x-1/2" style={{ left: `${mark.at * 100}%` }}>
                {formatShortDate(mark.date)}
              </span>
            ))}
          {sheet.tear !== null && sheet.tear < 0.86 && (
            <span
              className="absolute bottom-1.5 -translate-x-1/2 rounded-[2px] bg-[#C83E32] px-1.5 py-0.5 font-semibold text-[#FAF6EC]"
              style={{ left: `${Math.max(0.04, sheet.tear) * 100}%` }}
            >
              Today
            </span>
          )}
          <span className="absolute right-2 bottom-2 font-semibold text-[#292827]">{formatShortDate(project.deadline)}</span>
        </div>
      </div>
      {sheet.rows.map((row) => (
        <section key={row.id} aria-label={row.name} className="relative flex border-b border-dashed border-[#292827]/25 last:border-b-0">
          <h3 className="shrink-0 px-3 py-3 text-sm font-semibold break-words" style={{ width: NAME }}>
            {row.name}
          </h3>
          <ul
            className="grid flex-1 auto-rows-min gap-y-1.5 py-2.5"
            style={{ gridTemplateColumns: `repeat(${PREP_COLUMNS}, minmax(0, 1fr))`, gridAutoFlow: 'row dense' }}
          >
            {row.tickets.map(({ order, from, to }) => (
              <li key={order.id} className="min-w-0 px-px" style={{ gridColumn: `${from} / ${to}` }}>
                <PrepTicketLink order={order} today={today} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function PrepTicketLink({ order, today }: { order: Order; today: string }) {
  const path = useKitchenPath();
  const orders = useKitchenStore((state) => state.orders);
  const chef = useKitchenStore((state) => state.crew.find((one) => one.id === order.assigneeId));
  const served = order.status === 'served';
  const hanging = !served && order.dueDate! < today;
  const holds = hanging ? heldUpBy(order, orders).length : 0;
  const state = served
    ? 'served'
    : hanging
      ? `${order.excused ? 'held up' : 'hangs over'}${holds > 0 ? `, ${holds} waiting` : ''}`
      : order.isBlocked
        ? "86'd"
        : (chef?.name ?? 'nobody yet');
  return (
    <Link
      to={path(`/app/kitchen?order=${order.id}`)}
      title={`${order.title}, due ${formatShortDate(order.dueDate)}`}
      className={cn(
        'block rounded-[2px] border border-r-[3px] bg-[#FAF6EC] px-2 py-1 leading-tight hover:bg-[#F5EEDC]',
        hanging ? 'border-[#C83E32]' : served ? 'border-[#2F6F4E]/60' : 'border-[#292827]',
      )}
    >
      <span className={cn('block truncate text-xs font-semibold', served && 'text-[#54514C] line-through')}>{order.title}</span>
      <span className={cn('block truncate text-[11px]', hanging ? 'font-semibold text-[#B03227]' : 'text-[#54514C]')}>
        {state}
        <span className="sr-only">, due {formatShortDate(order.dueDate)}</span>
      </span>
    </Link>
  );
}

/** The same sheet for narrow screens: one line after another, with the tear across instead of down. */
function ByTime({ sheet, today }: { sheet: Laid; today: string }) {
  const tickets = sheet.rows.flatMap((row) => row.tickets.map((ticket) => ticket.order));
  const open = tickets.filter((order) => order.status !== 'served').sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
  const hanging = open.filter((order) => order.dueDate! < today);
  const ahead = open.filter((order) => order.dueDate! >= today);
  const served = tickets.length - open.length;
  return (
    <div>
      {hanging.length > 0 && (
        <>
          <h3 className="text-sm font-semibold text-[#B03227]">Hanging over from before today</h3>
          <div className="mt-1.5">
            <Lines>
              {hanging.map((order) => (
                <OrderLine key={order.id} order={order} hideEvent />
              ))}
            </Lines>
          </div>
        </>
      )}
      <p className="my-4 flex items-center gap-3 font-mono text-[11px] font-semibold text-[#B03227]">
        Today
        <span aria-hidden="true" className="h-0 flex-1 border-t-2 border-dashed border-[#C83E32]" />
      </p>
      {ahead.length > 0 ? (
        <Lines>
          {ahead.map((order) => (
            <OrderLine key={order.id} order={order} hideEvent />
          ))}
        </Lines>
      ) : (
        <p className="text-sm text-[#54514C]">Nothing else has a deadline ahead.</p>
      )}
      {served > 0 && <p className="mt-2 text-xs text-[#54514C]">{served} already served.</p>}
    </div>
  );
}
