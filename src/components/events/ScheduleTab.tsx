import { Link } from 'react-router-dom';
import type { Project } from '@/types';
import { Badge } from '@/components/shared/Badge';
import { DateNote } from '@/components/shared/DateNote';
import { useHolidayStatus, useSchedule } from '@/hooks/useSchedule';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { Button } from '@/components/shared/Button';
import { useKitchenStore } from '@/store/useKitchenStore';
import { formatShortDate, getTodayIsoDate } from '@/utils/dateUtils';
import {
  formatDateRange,
  getDeadlineClashes,
  getNearbyDates,
  getRunUp,
  shiftIsoDate,
} from '@/utils/schedule';

const MAX_CLASHES = 5;

export function ScheduleTab({ project, onLeave }: { project: Project; onLeave: () => void }) {
  const path = useKitchenPath();
  const context = useSchedule();
  const orders = useKitchenStore((state) => state.orders);
  const { status, retry } = useHolidayStatus();

  const isPast = project.deadline < getTodayIsoDate();
  const runUp = getRunUp(project.deadline, context);
  const allNearby = getNearbyDates(project.deadline, context);
  const nearby = allNearby.filter((entry) => !entry.regional);
  // Country-wide lookups can hold a festival per state: count them, and point to the state setting
  const regionalCount = allNearby.length - nearby.length;
  const clashes = getDeadlineClashes(
    orders.filter((order) => order.projectId === project.id),
    context,
  );

  return (
    <div className="space-y-6">
      <section aria-label="Event date" className="rounded-[4px] border border-[#292827]/20 bg-[#F5EEDC] p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="font-editorial text-2xl text-[#292827]">{formatShortDate(project.deadline)}</p>
          <p className="font-mono text-xs text-[#54514C] tabular-nums">
            {isPast
              ? 'This date has passed'
              : runUp.daysLeft === 0
                ? 'Today'
                : `${runUp.daysLeft} day${runUp.daysLeft === 1 ? '' : 's'} away, ${runUp.usableDays} working`}
          </p>
        </div>
        <DateNote date={project.deadline} />
      </section>

      <section aria-labelledby="nearby-heading">
        <h3 id="nearby-heading" className="font-editorial text-lg text-[#292827]">
          Around the event
        </h3>
        {nearby.length > 0 ? (
          <ul className="mt-2 divide-y divide-dashed divide-[#292827]/20">
            {nearby.map((entry) => (
              <li key={entry.key} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm">
                <span className="min-w-0 break-words text-[#292827]">{entry.label}</span>
                <span className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-[#54514C]">
                  {formatDateRange(entry.startDate, entry.endDate)}
                  <Badge variant={entry.kind === 'closed' ? 'mustard' : 'neutral'} mono>
                    {entry.kind === 'closed' ? 'Closed' : 'Holiday'}
                  </Badge>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1.5 text-sm text-[#54514C]">
            No known holidays or closed dates from {formatShortDate(shiftIsoDate(project.deadline, -7))} to{' '}
            {formatShortDate(shiftIsoDate(project.deadline, 7))}.
          </p>
        )}
        <p className="mt-2 text-xs leading-relaxed text-[#54514C]">
          {regionalCount > 0 &&
            `${regionalCount} more ${regionalCount === 1 ? 'is a holiday' : 'are holidays'} in some states only. Choose yours in Settings to see which apply. `}
          {status === 'loading' && 'Looking up public holidays. '}
          {status === 'stale' && 'Showing saved holidays, because the service could not be reached. '}
          {status === 'no_data' &&
            'There are no public holidays on file for your place, so only your own dates are checked. '}
          {status === 'error' && 'Public holidays could not be loaded, so only your own dates are checked. '}
          <Link
            to={path('/app/settings#closed-dates')}
            onClick={onLeave}
            className="font-semibold text-[#B03227] underline"
          >
            Add college holidays and exams
          </Link>
        </p>
        {(status === 'error' || status === 'stale') && (
          <Button variant="outline" size="sm" className="mt-2" onClick={retry}>
            Try again
          </Button>
        )}
      </section>

      {clashes.length > 0 && (
        <section aria-labelledby="clashes-heading">
          <h3 id="clashes-heading" className="font-editorial text-lg text-[#292827]">
            Deadlines to double-check
          </h3>
          <ul className="mt-2 space-y-2">
            {clashes.slice(0, MAX_CLASHES).map(({ order, flags }) => (
              <li key={order.id} className="text-sm">
                <span className="break-words text-[#292827]">{order.title}</span>
                <span className="block font-mono text-[11px] text-[#54514C]">
                  {formatShortDate(order.dueDate)}: {flags.map((flag) => flag.label).join(', ')}
                </span>
              </li>
            ))}
          </ul>
          {clashes.length > MAX_CLASHES && (
            <p className="mt-2 text-xs text-[#54514C]">And {clashes.length - MAX_CLASHES} more.</p>
          )}
        </section>
      )}

    </div>
  );
}
