import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { useHolidayStatus, useSchedule } from '@/hooks/useSchedule';
import { useKitchenStore } from '@/store/useKitchenStore';
import { agendaDays, monthGrid, shiftMonth, type AgendaDay } from '@/utils/agenda';
import { cn } from '@/utils/cn';
import { getTodayIsoDate } from '@/utils/dateUtils';
import { daysBetween, getDateFlags } from '@/utils/schedule';
import { Lines, OrderLine } from './OrderLine';

const dateOf = (iso: string) => {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
};
const longDay = (iso: string) =>
  dateOf(iso).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const monthName = (month: string) => dateOf(`${month}-01`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function useDays(mine: string | null) {
  const projects = useKitchenStore((state) => state.projects);
  const orders = useKitchenStore((state) => state.orders);
  return useMemo(() => agendaDays(projects, orders, mine), [projects, orders, mine]);
}

function DayList({ day }: { day: AgendaDay | undefined }) {
  const path = useKitchenPath();
  if (!day) return <p className="text-sm text-[#54514C]">Nothing is planned or due.</p>;
  return (
    <Lines>
      {day.events.map((project) => (
        <li key={project.id} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5">
          <Link to={path(`/app/events/${project.id}`)} className="font-editorial text-lg break-words hover:text-[#B03227] hover:underline">
            {project.name}
          </Link>
          <span className="text-xs text-[#54514C]">The event itself</span>
        </li>
      ))}
      {day.orders.map((order) => (
        <OrderLine key={order.id} order={order} />
      ))}
    </Lines>
  );
}

export function MonthView({ mine }: { mine: string | null }) {
  const today = getTodayIsoDate();
  const days = useDays(mine);
  const schedule = useSchedule();
  const { status } = useHolidayStatus();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [picked, setPicked] = useState(today);
  const flags = getDateFlags(picked, schedule).filter((flag) => flag.kind !== 'weekend');
  const go = (by: number) => {
    const next = shiftMonth(month, by);
    setMonth(next);
    setPicked(next === today.slice(0, 7) ? today : `${next}-01`);
  };
  const arrow =
    'inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-[5px] border border-[#292827]/40 hover:bg-[#EAE0C8] max-lg:h-11 max-lg:w-11';
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 aria-live="polite" className="font-editorial text-2xl">
          {monthName(month)}
        </h2>
        <div className="flex gap-2">
          <button type="button" aria-label="Previous month" className={arrow} onClick={() => go(-1)}>
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" aria-label="Next month" className={arrow} onClick={() => go(1)}>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="border-t border-l border-[#292827]/40">
        <div aria-hidden="true" className="grid grid-cols-7">
          {WEEKDAYS.map((name) => (
            <span key={name} className="border-r border-b border-[#292827]/25 py-1.5 text-center font-mono text-[11px] text-[#54514C]">
              {name}
            </span>
          ))}
        </div>
        {monthGrid(month).map((week) => (
          <div key={week[0]} className="grid grid-cols-7">
            {week.map((date) => {
              const day = days.get(date);
              const off = getDateFlags(date, schedule).find((flag) => flag.strong);
              const events = day?.events ?? [];
              const due = day?.orders.length ?? 0;
              return (
                <button
                  key={date}
                  type="button"
                  aria-pressed={picked === date}
                  aria-label={[
                    longDay(date),
                    off?.label,
                    ...events.map((project) => `event ${project.name}`),
                    due > 0 && `${due} due`,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  onClick={() => setPicked(date)}
                  className={cn(
                    'flex min-h-16 min-w-0 cursor-pointer flex-col items-start gap-0.5 border-r border-b border-[#292827]/25 p-1 text-left hover:bg-[#EAE0C8] sm:min-h-20 sm:p-1.5',
                    off && 'bg-[#EAE0C8]/80',
                    !date.startsWith(month) && 'text-[#66625C]',
                    picked === date && 'outline-2 -outline-offset-2 outline-[#292827]',
                  )}
                >
                  <span
                    className={cn(
                      'font-mono text-xs tabular-nums',
                      date === today && 'rounded-[2px] bg-[#C83E32] px-1 font-semibold text-[#FAF6EC]',
                    )}
                  >
                    {Number(date.slice(8))}
                  </span>
                  {events.map((project) => (
                    <span key={project.id} className="w-full truncate bg-[#292827] px-1 text-[11px] font-semibold text-[#FAF6EC]">
                      {project.name}
                    </span>
                  ))}
                  {due > 0 && <span className="text-[11px] font-medium">{due} due</span>}
                  {off && <span className="w-full truncate text-[11px] text-[#54514C] max-sm:hidden">{off.label}</span>}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-[#54514C]">
        Shaded days are public holidays or your own closed dates.
        {status === 'error' && ' Public holidays could not be loaded, so only your closed dates are shaded.'}
      </p>
      <section aria-live="polite" className="mt-6">
        <h3 className="font-editorial text-xl">{longDay(picked)}</h3>
        {flags.length > 0 && <p className="mt-0.5 text-sm text-[#54514C]">{flags.map((flag) => flag.label).join(', ')}</p>}
        <div className="mt-2">
          <DayList day={days.get(picked)} />
        </div>
      </section>
    </div>
  );
}

const PAGE = 15;

export function AgendaView({ mine }: { mine: string | null }) {
  const today = getTodayIsoDate();
  const days = useDays(mine);
  const schedule = useSchedule();
  const [shown, setShown] = useState(PAGE);
  const all = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  const late = all.filter((day) => day.date < today).flatMap((day) => day.orders);
  const ahead = all.filter((day) => day.date >= today);
  if (late.length === 0 && ahead.length === 0) {
    return <p className="text-sm text-[#54514C]">{mine ? 'Nothing of yours has a date ahead.' : 'Nothing has a date ahead.'}</p>;
  }
  return (
    <div className="space-y-6">
      {late.length > 0 && (
        <section>
          <h3 className="mb-1.5 font-editorial text-xl text-[#B03227]">From before today</h3>
          <Lines>
            {late.map((order) => (
              <OrderLine key={order.id} order={order} />
            ))}
          </Lines>
        </section>
      )}
      {ahead.slice(0, shown).map((day) => {
        const away = daysBetween(today, day.date);
        const off = getDateFlags(day.date, schedule).find((flag) => flag.strong);
        return (
          <section key={day.date}>
            <h3 className="font-editorial text-xl">{longDay(day.date)}</h3>
            <p className="mb-1.5 text-xs text-[#54514C]">
              {away === 0 ? 'Today' : away === 1 ? 'Tomorrow' : `In ${away} days`}
              {off && ` · ${off.label}`}
            </p>
            <DayList day={day} />
          </section>
        );
      })}
      {ahead.length > shown && (
        <button
          type="button"
          onClick={() => setShown(shown + PAGE)}
          className="min-h-11 cursor-pointer text-sm font-semibold text-[#B03227] underline"
        >
          Show later days
        </button>
      )}
    </div>
  );
}
