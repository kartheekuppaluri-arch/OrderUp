import { useRef, useState } from 'react';
import { motion, useInView, useTransform } from 'motion/react';
import { CalendarCheck, CalendarX2, CloudSun, MapPin } from 'lucide-react';
import {
  SAMPLE_CONTEXT,
  SAMPLE_EVENT_DATE,
  SAMPLE_MONTH,
  SAMPLE_TODAY,
} from '@/data/landingEventData';
import { useSceneProgress } from '@/hooks/useSceneProgress';
import { cn } from '@/utils/cn';
import { getDateFlags, getRunUp } from '@/utils/schedule';
import { settle, useCalmMotion } from '@/utils/motion';
import { SectionMark } from './SectionMark';
import { TryItLink } from './TryItLink';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const TITLE = 'font-editorial text-[1.9rem] leading-[1.05] tracking-[-0.025em] text-[#292827] lg:text-[clamp(2.1rem,2.8vw,3rem)]';
const COPY = 'mt-4 max-w-md text-base leading-[1.6] text-[#54514C] lg:text-lg';

/** The app's own date checks, run on a sample month: move the event and see what it runs into. */
function DateDemo() {
  const calm = useCalmMotion();
  const [date, setDate] = useState(SAMPLE_EVENT_DATE);
  const flag = getDateFlags(date, SAMPLE_CONTEXT).find((item) => item.strong);
  const { daysLeft, usableDays } = getRunUp(date, SAMPLE_CONTEXT, SAMPLE_TODAY);
  const day = Number(date.slice(-2));

  return (
    <div className="paper-slip border border-[#292827] shadow-[6px_6px_0px_#292827] lg:shadow-[8px_8px_0px_#292827]">
      <div className="flex items-baseline justify-between gap-3 bg-[#C83E32] px-4 py-3 text-[#FAF6EC] sm:px-6">
        <p className="shrink-0 font-editorial text-xl sm:text-2xl">{SAMPLE_MONTH.label}</p>
        <p className="text-right text-xs sm:text-sm">Tap a day to move the event</p>
      </div>
      <div className="p-2 sm:p-5">
        <div className="grid grid-cols-7" aria-hidden="true">
          {WEEKDAYS.map((name) => (
            <span key={name} className="pb-2 text-center text-xs font-medium text-[#66625C] sm:text-left sm:pl-2.5">
              {name}
            </span>
          ))}
        </div>
        <div
          role="group"
          aria-label="Choose a day for the sample event"
          className="grid grid-cols-7 border-t border-l border-[#292827]/15"
        >
          <span style={{ gridColumn: `span ${SAMPLE_MONTH.blanks}` }} className="border-r border-b border-[#292827]/15" />
          {Array.from({ length: SAMPLE_MONTH.days }, (_, index) => {
            const iso = `${SAMPLE_MONTH.prefix}${String(index + 1).padStart(2, '0')}`;
            const mark = getDateFlags(iso, SAMPLE_CONTEXT).find((item) => item.strong);
            const chosen = iso === date;
            return (
              <button
                key={iso}
                type="button"
                disabled={iso <= SAMPLE_TODAY}
                aria-pressed={chosen}
                aria-label={`${index + 1} January${mark ? `, ${mark.label}` : ''}`}
                onClick={() => setDate(iso)}
                className={cn(
                  'relative flex min-h-12 min-w-0 cursor-pointer flex-col items-center justify-start border-r border-b border-[#292827]/15 pt-2 text-[#292827] transition-colors hover:bg-[#EAE0C8] disabled:cursor-default disabled:text-[#292827]/35 disabled:hover:bg-transparent sm:min-h-[4.6rem] sm:items-start sm:pt-2.5 sm:pl-2.5 xl:min-h-[5.2rem]',
                  mark?.kind === 'holiday' && 'bg-[#F7E1DE]',
                  mark?.kind === 'closed' && 'bg-[#F9EED6]',
                )}
              >
                {chosen && (
                  <motion.span
                    layoutId="sample-event-day"
                    transition={calm ? { duration: 0 } : settle}
                    className="absolute -inset-px z-10 border-[3px] border-[#292827]"
                    aria-hidden="true"
                  />
                )}
                <span className={cn('text-sm tabular-nums sm:text-base', chosen && 'font-bold')}>{index + 1}</span>
                {mark && (
                  <>
                    <span
                      className={cn(
                        'mt-1 hidden max-w-full truncate pr-1 text-xs sm:block',
                        mark.kind === 'holiday' ? 'text-[#9E2A20]' : 'text-[#875C0C]',
                      )}
                    >
                      {mark.label}
                    </span>
                    <span
                      className={cn(
                        'mt-1 h-1.5 w-1.5 rounded-full sm:hidden',
                        mark.kind === 'holiday' ? 'bg-[#C83E32]' : 'bg-[#C48A1E]',
                      )}
                      aria-hidden="true"
                    />
                  </>
                )}
              </button>
            );
          })}
        </div>
        {/* As tall as its longest answer, so choosing a day never moves the page */}
        <div
          role="status"
          className="flex min-h-[7.25rem] items-start gap-3 px-2 pt-4 pb-2 sm:min-h-[4.75rem] sm:px-1"
        >
          {flag ? (
            <CalendarX2 className="mt-0.5 h-5 w-5 shrink-0 text-[#C83E32]" aria-hidden="true" />
          ) : (
            <CalendarCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#2F6F4E]" aria-hidden="true" />
          )}
          <p className="text-base leading-snug text-[#54514C]">
            <span className="font-semibold text-[#292827]">
              {flag
                ? `${day} January is ${flag.label}. Check the room and guests first.`
                : `${day} January is clear.`}
            </span>{' '}
            {daysLeft} {daysLeft === 1 ? 'day' : 'days'} away, {usableDays} of them working.
          </p>
        </div>
      </div>
    </div>
  );
}

export function FrontOfHouseSection() {
  const posterRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const calm = useCalmMotion();
  // One idea for this section: things being put up. The poster swings on its pin, the venue pin drops.
  const { progress, reach } = useSceneProgress(posterRef, ['start end', 'center 0.5']);
  const swing = useTransform(progress, [0, 1], [-2 - 9 * reach, -2]);
  const pinned = useInView(mapRef, { once: true, amount: 0.45 }) || calm;

  return (
    <section
      id="front-of-house"
      className="overflow-x-clip border-b border-[#292827]/15 py-16 sm:py-24 lg:py-32"
    >
      <div className="page-x">
        <div className="grid gap-x-12 gap-y-5 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-8">
            <SectionMark number="05">Front of house</SectionMark>
            <h2 className="font-editorial text-[clamp(2.1rem,9vw,3rem)] leading-[1.02] tracking-[-0.03em] text-[#292827] lg:text-[clamp(3rem,4.2vw,4.75rem)]">
              The work is half of it. Then there is the event.
            </h2>
          </div>
          <p className="max-w-md text-base leading-[1.6] text-[#54514C] lg:col-span-4 lg:text-lg">
            Every project carries its date, its place and its registrations, right beside the orders
            that get it ready.
          </p>
        </div>

        {/* When */}
        <div className="mt-12 grid items-center gap-x-16 gap-y-8 lg:mt-20 lg:grid-cols-12">
          <div className="min-w-0 lg:order-2 lg:col-span-4">
            <h3 className={TITLE}>Pick a day that is really free.</h3>
            <p className={COPY}>
              ORDER UP knows the public holidays in your state and the exam weeks you add. It warns you
              when a date or deadline lands on one, and never moves anything for you.
            </p>
            <p className={COPY}>
              Then put it all on your calendar: one click for the event day in Google, or a file with
              every deadline for any calendar app.
            </p>
            <TryItLink to="/app" state={{ eventTab: 'schedule' }}>
              Check the demo event&apos;s dates
            </TryItLink>
          </div>
          <div className="min-w-0 lg:col-span-8">
            <DateDemo />
          </div>
        </div>

        {/* Where, and who is coming: the map runs off the page with the poster pinned across its edge */}
        <div className="mt-16 grid gap-x-16 gap-y-12 lg:mt-32 lg:grid-cols-12">
          <div className="lg:col-span-4 lg:pt-6">
            <h3 className={TITLE}>One link in. A poster out.</h3>
            <p className={COPY}>
              Paste your sign-up form once. ORDER UP makes a QR code, checks that it scans, and lays
              out a poster with the event name and instructions, ready to print.
            </p>
            <TryItLink to="/app" state={{ eventTab: 'registration' }}>
              Make a code for the demo event
            </TryItLink>
            <motion.div
              ref={posterRef}
              style={{ rotate: swing }}
              className="relative z-10 mx-auto mt-10 max-w-[19rem] origin-top border border-[#292827] bg-[#FAF6EC] px-6 pt-9 pb-6 text-center shadow-[6px_6px_0px_#292827] lg:ml-0 lg:max-w-[21rem] xl:ml-10"
            >
              <span
                className="absolute top-3 left-1/2 h-3.5 w-3.5 -translate-x-1/2 rounded-full border border-[#292827] bg-[#C83E32]"
                aria-hidden="true"
              />
              <p className="font-editorial text-4xl leading-none text-[#292827]">TechFest &apos;26</p>
              <p className="mt-2 text-sm text-[#54514C]">23 January, Anna Auditorium</p>
              <img
                src="/landing/sample-qr.svg"
                alt="Sample QR code. It opens a short note, not a real form."
                width={220}
                height={220}
                loading="lazy"
                className="mx-auto mt-5 h-auto w-[78%]"
              />
              <p className="mt-5 text-lg font-semibold text-[#292827]">Scan to register</p>
              <p className="text-sm text-[#54514C]">Bring your college ID.</p>
            </motion.div>
          </div>

          <div className="min-w-0 lg:col-span-8">
            <div
              ref={mapRef}
              className="bleed-right relative border-y border-l border-[#292827] max-lg:ml-[calc(var(--edge)*-1)]"
            >
              <div className="overflow-hidden">
                <img
                  src="/landing/venue-map.svg"
                  alt="Map of the VIT Vellore campus with a pin on Anna Auditorium"
                  width={1000}
                  height={495}
                  loading="lazy"
                  className="h-auto w-full max-sm:w-[160%] max-sm:max-w-none"
                />
              </div>
              <motion.span
                initial={false}
                animate={pinned ? { y: 0, opacity: 1 } : { y: -46, opacity: 0 }}
                transition={calm ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 19, delay: 0.15 }}
                className="absolute top-[48.1%] left-[36.6%] -mt-10 -ml-5 max-sm:left-[58.5%]"
                aria-hidden="true"
              >
                <MapPin className="h-10 w-10 fill-[#C83E32] text-[#292827]" strokeWidth={1.4} />
              </motion.span>
            </div>
            <div className="mt-3 flex flex-wrap items-start justify-between gap-x-10 gap-y-3 text-sm text-[#54514C]">
              <p className="flex items-center gap-2 text-base text-[#292827]">
                <CloudSun className="h-5 w-5 text-[#C48A1E]" aria-hidden="true" />
                Example forecast: 19 to 31°C, 6% chance of rain
              </p>
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noopener noreferrer"
                className="tap underline"
              >
                © OpenStreetMap contributors
              </a>
            </div>
            <div className="mt-8 lg:mt-10 lg:max-w-lg">
              <h3 className={TITLE}>Know the place before you get there.</h3>
              <p className={COPY}>
                Search for the campus or hall and pin it to the event. The address, the map and the
                event-day weather stay together, for everyone on the crew.
              </p>
              <TryItLink to="/app" state={{ eventTab: 'venue' }}>
                Find a venue in the demo
              </TryItLink>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
