import type { ReactNode } from 'react';
import { CalendarDays, MapPin, QrCode, type LucideIcon } from 'lucide-react';
import type { Project } from '@/types';
import { Button } from '@/components/shared/Button';
import { useHolidayStatus, useSchedule } from '@/hooks/useSchedule';
import { formatShortDate } from '@/utils/dateUtils';
import { formatDateRange, getDateFlags, getNearbyDates, getRunUp } from '@/utils/schedule';
import type { EventTab } from './EventDetailsModal';

function Station({
  icon: Icon,
  label,
  fact,
  note,
  children,
}: {
  icon: LucideIcon;
  label: string;
  fact: string;
  note: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col p-4 sm:p-5">
      <h3 className="flex items-center gap-2 text-xs font-semibold text-[#54514C]">
        <Icon className="h-3.5 w-3.5 text-[#C83E32]" aria-hidden="true" />
        {label}
      </h3>
      <p className="mt-2 line-clamp-2 font-editorial text-xl leading-snug break-words text-[#292827]">
        {fact}
      </p>
      <div className="mt-1 mb-4 text-xs leading-relaxed break-words text-[#54514C]">{note}</div>
      <div className="mt-auto flex flex-wrap gap-2 max-sm:[&>button]:flex-1">{children}</div>
    </div>
  );
}

function linkHost(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return url;
  }
}

interface EventDeskProps {
  project: Project;
  /** Instead of "Next up", where the page already names the event. */
  title?: string;
  onOpen: (tab: EventTab) => void;
}

/** The nearest event's date, place and sign-up side by side, each with the next thing to do. */
export function EventDesk({ project, title, onOpen }: EventDeskProps) {
  const context = useSchedule();
  const { status } = useHolidayStatus();
  const { venue, registration } = project;

  const { daysLeft, usableDays } = getRunUp(project.deadline, context);
  const onTheDay = getDateFlags(project.deadline, context).find((flag) => flag.strong);
  const nearby = getNearbyDates(project.deadline, context).filter((entry) => !entry.regional);
  const countdown =
    daysLeft === 0
      ? 'Today'
      : `${daysLeft} day${daysLeft === 1 ? '' : 's'} away, ${usableDays} to work with`;

  return (
    <section
      aria-labelledby="event-desk-heading"
      className="rounded-[2px] border border-[#292827] bg-[#FAF6EC]"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-[#292827] px-4 py-3 sm:px-5">
        <h2 id="event-desk-heading" className="font-editorial text-2xl break-words text-[#292827]">
          {title ?? `Next up: ${project.name}`}
        </h2>
        <p className="font-mono text-xs tabular-nums text-[#54514C]">{countdown}</p>
      </div>
      <div className="grid divide-dashed divide-[#292827]/25 max-md:divide-y md:grid-cols-3 md:divide-x">
        <Station
          icon={CalendarDays}
          label="When"
          fact={formatShortDate(project.deadline)}
          note={
            onTheDay ? (
              <span className="font-semibold text-[#875C0C]">Lands on {onTheDay.label}.</span>
            ) : nearby.length > 0 ? (
              <>
                Close by: {nearby[0].label}, {formatDateRange(nearby[0].startDate, nearby[0].endDate)}
                {nearby.length > 1 && `, and ${nearby.length - 1} more`}.
              </>
            ) : status === 'ok' || status === 'stale' ? (
              'No holidays or closed dates within a week.'
            ) : status === 'loading' ? (
              'Checking public holidays.'
            ) : (
              'Only your own closed dates are checked right now.'
            )
          }
        >
          <Button size="sm" variant="outline" onClick={() => onOpen('schedule')}>
            Check holidays
          </Button>
          <Button size="sm" variant="outline" onClick={() => onOpen('calendar')}>
            Add to calendar
          </Button>
        </Station>
        <Station
          icon={MapPin}
          label="Where"
          fact={venue?.name ?? project.location ?? 'No venue yet'}
          note={venue ? venue.address : 'Find it on the map to get its address and event-day weather.'}
        >
          <Button size="sm" variant="outline" onClick={() => onOpen('venue')}>
            {venue ? 'Map and weather' : 'Find the venue'}
          </Button>
        </Station>
        <Station
          icon={QrCode}
          label="Sign-ups"
          fact={registration ? linkHost(registration.url) : 'No sign-up link yet'}
          note={
            registration
              ? 'Ready for a QR code and a printed poster.'
              : 'Add the form once, then print a QR poster from it.'
          }
        >
          <Button size="sm" variant="outline" onClick={() => onOpen('registration')}>
            {registration ? 'Generate QR code' : 'Add sign-up link'}
          </Button>
        </Station>
      </div>
    </section>
  );
}
