import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Lines, OrderLine } from '@/components/club/event/OrderLine';
import { ForYou } from '@/components/club/ForYou';
import { ServiceToday } from '@/components/club/service/sections';
import { SponsorsToday } from '@/components/club/sponsors/parts';
import { PageHeader } from '@/components/layout/PageHeader';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { Button } from '@/components/shared/Button';
import { useSchedule } from '@/hooks/useSchedule';
import { useClub, useRights } from '@/store/clubContext';
import { useKitchenStore } from '@/store/useKitchenStore';
import type { Order } from '@/types';
import { agendaDays } from '@/utils/agenda';
import { cn } from '@/utils/cn';
import { formatRelativeTimestamp, getTodayIsoDate } from '@/utils/dateUtils';
import { openWaits } from '@/utils/eventWork';
import { getDateFlags, shiftIsoDate } from '@/utils/schedule';

const RANK = { urgent: 0, high: 1, medium: 2, low: 3 } as const;
/** Dated first and soonest first, then by priority. */
const byUrgency = (a: Order, b: Order) =>
  (a.dueDate ?? '9').localeCompare(b.dueDate ?? '9') || RANK[a.priority] - RANK[b.priority];

/** The line-up before service: what is on your hands, what waits for you, what changed, and the week. */
export function TodayPage() {
  const club = useClub()!;
  const rights = useRights();
  const path = useKitchenPath();
  const workspace = useKitchenStore((state) => state.workspace);
  const orders = useKitchenStore((state) => state.orders);
  const projects = useKitchenStore((state) => state.projects);
  const updateOrder = useKitchenStore((state) => state.updateOrder);
  const moveOrder = useKitchenStore((state) => state.moveOrder);

  const open = orders.filter((order) => order.status !== 'served').sort(byUrgency);
  const mine = open.filter((order) => order.assigneeId === club.me.id && !order.isOffered && !order.atPass);
  const live = new Set(projects.filter((one) => one.status === 'active' || one.status === 'planning').map((one) => one.id));
  const free = open.filter((order) => order.assigneeId === null && !order.isBlocked && live.has(order.projectId));

  const next = (order: Order) => {
    if (order.status === 'todo') {
      return { label: 'Start', act: () => moveOrder(order.id, 'in-progress') };
    }
    if (order.needsCheck && !rights.runs(order.projectId)) {
      return { label: 'To The Pass', act: () => updateOrder(order.id, { atPass: true }) };
    }
    return { label: 'Done', act: () => moveOrder(order.id, 'served') };
  };

  return (
    <div>
      <PageHeader
        eyebrow={new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
        title={workspace.name}
        actions={
          <Link to={path('/app/kitchen')}>
            <Button rightIcon={<ArrowRight className="h-4 w-4" />}>Open Kitchen</Button>
          </Link>
        }
      />
      <ForYou />
      <ServiceToday />
      <SponsorsToday />

      <div className="grid gap-x-12 gap-y-9 lg:grid-cols-[3fr_2fr]">
        <section aria-labelledby="hands-heading" className="min-w-0">
          <h2 id="hands-heading" className="font-editorial text-2xl">
            On your hands
          </h2>
          {mine.length > 0 ? (
            <div className="mt-3">
              <Lines>
                {mine.slice(0, 8).map((order) => {
                  const { label, act } = next(order);
                  const held = openWaits(order, orders).length > 0 || order.isBlocked;
                  return (
                    <OrderLine key={order.id} order={order}>
                      <Button size="sm" variant={held ? 'outline' : 'primary'} onClick={act}>
                        {label}
                        <span className="sr-only">: {order.title}</span>
                      </Button>
                    </OrderLine>
                  );
                })}
              </Lines>
              {mine.length > 8 && <p className="mt-2 text-xs text-[#54514C]">And {mine.length - 8} more in the Kitchen.</p>}
            </div>
          ) : (
            <p className="mt-1.5 text-sm text-[#54514C]">
              {free.length > 0
                ? 'Nothing right now. Take one of these and it is yours.'
                : projects.length === 0
                  ? rights.organiser
                    ? 'Nothing yet. Plan your first event and its orders appear here.'
                    : 'Nothing yet. An organiser plans the first event.'
                  : 'Nothing right now, and nothing is waiting for someone to take it.'}
            </p>
          )}
          {projects.length === 0 && rights.organiser && (
            <Link to={path('/app/events')} className="mt-3 inline-block">
              <Button size="sm">Plan an event</Button>
            </Link>
          )}

          {free.length > 0 && mine.length < 4 && (
            <div className="mt-6">
              <h3 className="text-sm font-semibold">Free to take</h3>
              <div className="mt-1.5">
                <Lines>
                  {free.slice(0, 5).map((order, index) => (
                    <OrderLine key={order.id} order={order}>
                      <Button
                        size="sm"
                        variant={mine.length === 0 && index === 0 ? 'primary' : 'outline'}
                        onClick={() => {
                          updateOrder(order.id, { assigneeId: club.me.id, isOffered: false });
                          toast.success(`${order.ticketNumber} is yours.`);
                        }}
                      >
                        Mine<span className="sr-only">: {order.title}</span>
                      </Button>
                    </OrderLine>
                  ))}
                </Lines>
              </div>
            </div>
          )}
        </section>

        <div className="min-w-0 space-y-9">
          <Week />
          <Since />
        </div>
      </div>
    </div>
  );
}

function Week() {
  const path = useKitchenPath();
  const projects = useKitchenStore((state) => state.projects);
  const orders = useKitchenStore((state) => state.orders);
  const schedule = useSchedule();
  const days = agendaDays(projects, orders);
  const today = getTodayIsoDate();
  return (
    <section aria-labelledby="week-heading">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="week-heading" className="font-editorial text-2xl">
          The week
        </h2>
        <Link to={path('/app/events?view=agenda')} className="tap text-sm font-semibold text-[#B03227] underline">
          Further ahead
        </Link>
      </div>
      <ol className="mt-3 border-t border-[#292827]/40">
        {Array.from({ length: 7 }, (_, index) => shiftIsoDate(today, index)).map((date) => {
          const day = days.get(date);
          const off = getDateFlags(date, schedule).find((flag) => flag.strong);
          const [year, month, number] = date.split('-').map(Number);
          const name = new Date(year, month - 1, number).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' });
          return (
            <li
              key={date}
              className={cn('flex min-h-9 items-baseline gap-4 border-b border-dashed border-[#292827]/25 px-1 py-1.5 text-sm', off && 'bg-[#EAE0C8]/80')}
            >
              <span className={cn('w-14 shrink-0 font-mono text-xs', date === today && 'font-semibold text-[#B03227]')}>
                {date === today ? 'Today' : name}
              </span>
              <span className="min-w-0 break-words">
                {day?.events.map((project) => (
                  <Link key={project.id} to={path(`/app/events/${project.id}`)} className="tap mr-2 font-semibold underline">
                    {project.name}
                  </Link>
                ))}
                {day && day.orders.length > 0 && <span>{day.orders.length} due </span>}
                {off && <span className="text-[#54514C]">{off.label}</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const visitKey = (club: string, member: string) => `orderup-seen-${club}-${member}`;

/** What others did since this person last had this page open, marked in pen. Read once, it is just history. */
function Since() {
  const club = useClub()!;
  const activity = useKitchenStore((state) => state.activity);
  const key = visitKey(club.id, club.me.id);
  const [all, setAll] = useState(false);
  const [lastVisit] = useState(() => {
    try {
      return window.localStorage.getItem(key) ?? '';
    } catch {
      return '';
    }
  });
  useEffect(() => {
    const leave = () => {
      try {
        window.localStorage.setItem(key, new Date().toISOString());
      } catch {
        // Without storage every visit is a first one: nothing is marked as new
      }
    };
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      leave();
    };
  }, [key]);

  const isNew = (entry: (typeof activity)[number]) =>
    lastVisit !== '' && Date.parse(entry.timestamp) > Date.parse(lastVisit) && entry.actorName !== club.me.name;
  const fresh = activity.filter(isNew);
  const shown = all ? activity : fresh.length > 0 ? fresh.slice(0, 5) : activity.slice(0, 5);
  return (
    <section aria-labelledby="since-heading">
      <h2 id="since-heading" className="font-editorial text-2xl">
        {fresh.length > 0 && !all ? 'Since you were last here' : 'What happened'}
      </h2>
      {shown.length === 0 ? (
        <p className="mt-1.5 text-sm text-[#54514C]">Nothing yet. Orders that are written, taken or moved show up here.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {shown.map((entry) => (
            <li key={entry.id} className={cn('border-l-2 pl-3 text-sm break-words', isNew(entry) ? 'border-[#C83E32]' : 'border-[#292827]/20')}>
              {isNew(entry) && <span className="sr-only">New: </span>}
              {entry.description}
              {entry.actorName && <span className="text-[#54514C]"> By {entry.actorName}.</span>}{' '}
              <span className="text-xs text-[#66625C]">{formatRelativeTimestamp(entry.timestamp)}</span>
            </li>
          ))}
        </ul>
      )}
      {(all || activity.length > shown.length) && (
        <button
          type="button"
          onClick={() => setAll(!all)}
          className="tap mt-2 min-h-9 cursor-pointer text-sm font-semibold text-[#B03227] underline"
        >
          {all ? 'Show less' : 'Show everything recent'}
        </button>
      )}
    </section>
  );
}
