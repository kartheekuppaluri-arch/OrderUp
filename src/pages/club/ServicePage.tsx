import { useEffect, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ShiftForm } from '@/components/club/service/forms';
import { useSignUps } from '@/components/club/guests/SignUpSection';
import { useService } from '@/components/club/service/sections';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { useClub, useRights } from '@/store/clubContext';
import { useKitchenStore } from '@/store/useKitchenStore';
import { formatShortDate } from '@/utils/dateUtils';
import { isBurnt } from '@/utils/eventWork';
import { dayOf, nowAndNext, timeOf, type Session } from '@/utils/service';

/** Keeps the screen on while it is being looked at. Browsers that cannot simply do not. */
function useAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let wanted = true;
    const hold = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock?.request('screen').then((got) => {
        if (wanted) lock = got;
        else void got.release();
      }, () => {});
    };
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => {
      wanted = false;
      document.removeEventListener('visibilitychange', hold);
      void lock?.release();
    };
  }, []);
}

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

const away = (minutes: number) => (minutes < 1 ? 'in less than a minute' : minutes < 60 ? `in ${minutes} min` : `in ${Math.floor(minutes / 60)} h ${minutes % 60} min`);
const LINK = 'inline-flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-4';

/** For the wall and for a phone at the side of the stage: what is on, what is next, what is burning. */
export function ServicePage() {
  const { event } = useParams();
  const path = useKitchenPath();
  const club = useClub()!;
  const runs = useRights().runs(event ?? '');
  const project = useKitchenStore((state) => state.projects.find((one) => one.id === event));
  const orders = useKitchenStore((state) => state.orders);
  const desk = useService();
  const now = useNow();
  const [late, setLate] = useState<Session | null>(null);
  useAwake();

  const sessions = desk.data?.sessions.filter((one) => one.project_id === event) ?? [];
  const { on, next } = nowAndNext(sessions, now);
  const burning = orders.filter((order) => order.projectId === event && order.status !== 'served' && (order.isBlocked || isBurnt(order)));
  const form = useSignUps().data?.forms.find((one) => one.project_id === event);
  const where = (one: Session) => [one.place, one.lead_id && desk.person(one.lead_id)].filter(Boolean).join(', ');
  const today = dayOf(new Date(now).toISOString());
  const day = (one: Session) => (dayOf(one.starts_at) === today ? '' : `${formatShortDate(dayOf(one.starts_at))}, `);
  const stale = desk.problem !== null || club.link === 'offline';

  return (
    <div className="flex min-h-dvh flex-col bg-[#1D1C1B] px-5 py-5 text-[#FAF6EC] sm:px-10 sm:py-8">
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-[#FAF6EC]/30 pb-3">
        <h1 className="min-w-0 font-editorial text-xl break-words sm:text-2xl">{project?.name ?? 'This event is not here'}</h1>
        <p className="font-mono text-2xl tabular-nums sm:text-4xl">{timeOf(new Date(now).toISOString())}</p>
      </header>
      {stale && <p role="alert" className="mt-3 border-l-4 border-[#F0B94B] pl-3 font-semibold">No connection. Times may have moved since it was lost.</p>}
      <main className="flex-1 py-6 sm:py-10">
        {!desk.data && !desk.problem && <p role="status">Looking it up</p>}
        {desk.data && sessions.length === 0 && <p className="text-lg">Nothing is planned by the hour yet. Add it on the event page.</p>}
        {sessions.length > 0 && (
          <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[3fr_2fr]">
            <Block title="Now">
              {on.length === 0 && <p className="font-editorial text-4xl sm:text-6xl">{next.length > 0 ? 'A pause' : 'That was everything'}</p>}
              {on.map((one) => (
                <div key={one.id} className="mb-7">
                  <p className="font-editorial text-4xl leading-tight break-words sm:text-6xl">{one.title}</p>
                  <p className="mt-2 text-lg sm:text-2xl">until <span className="font-mono tabular-nums">{timeOf(one.ends_at)}</span>{where(one) && `, ${where(one)}`}</p>
                  {one.notes && <p className="mt-2 max-w-prose whitespace-pre-line sm:text-lg">{one.notes}</p>}
                </div>
              ))}
            </Block>
            <Block title="Next">
              {next.length === 0 && <p className="text-lg">Nothing more.</p>}
              {next.map((one) => (
                <div key={one.id} className="mb-5">
                  <p className="font-editorial text-2xl leading-tight break-words sm:text-4xl">{one.title}</p>
                  <p className="mt-1 text-lg">
                    {day(one)}<span className="font-mono tabular-nums">{timeOf(one.starts_at)}</span>, {away(Math.ceil((Date.parse(one.starts_at) - now) / 60_000))}{where(one) && `. ${where(one)}`}
                  </p>
                  {one.notes && <p className="mt-1 whitespace-pre-line">{one.notes}</p>}
                </div>
              ))}
              {runs && next[0] && <button type="button" className={LINK} onClick={() => setLate(next[0])}>Running late</button>}
            </Block>
          </div>
        )}
        {form && form.going > 0 && <p className="mt-10 border-t border-[#FAF6EC]/30 pt-4 text-lg sm:text-2xl"><span className="font-mono tabular-nums">{form.inside}</span> of {form.going} guests inside</p>}
        {burning.length > 0 && (
          <section className="mt-10 border-t border-[#FAF6EC]/30 pt-4">
            <h2 className="font-semibold text-[#FF9A8D]">Burning: {burning.length}</h2>
            <ul className="mt-2 space-y-1 sm:text-lg">
              {burning.slice(0, 5).map((order) => (
                <li key={order.id}><Link to={path(`/app/kitchen?order=${order.id}`)} className="inline-flex min-h-11 items-center break-words underline underline-offset-4">{order.title}</Link>{order.isBlocked ? ", 86'd" : ', past its deadline'}</li>
              ))}
            </ul>
          </section>
        )}
      </main>
      <footer><Link to={path(project ? `/app/events/${project.id}` : '/app/events')} className={LINK}>Back to the event</Link></footer>
      {late && <ShiftForm desk={desk} session={late} onClose={() => setLate(null)} />}
    </div>
  );
}

const Block = ({ title, children }: { title: string; children: ReactNode }) => (
  <section aria-label={title} className="min-w-0"><h2 className="mb-3 text-sm font-semibold text-[#D8D1C2]">{title}</h2>{children}</section>
);
