import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarPlus, Download, ExternalLink, Send } from 'lucide-react';
import { toast } from 'sonner';
import type { Project } from '@/types';
import { Badge } from '@/components/shared/Badge';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { Button } from '@/components/shared/Button';
import { ERROR_CLASS, FIELD_CLASS, LABEL_CLASS } from '@/components/shared/fieldStyles';
import { getGoogleClientId, loadGoogleSignIn } from '@/services/googleCalendarService';
import { useCalendarStore } from '@/store/useCalendarStore';
import { useKitchenStore } from '@/store/useKitchenStore';
import {
  buildCalendarItems,
  buildIcsFile,
  googleCalendarLink,
  type DeadlineChoice,
} from '@/utils/calendarEvents';
import { formatRelativeTimestamp } from '@/utils/dateUtils';
import { downloadTextFile, toFileSlug } from '@/utils/download';

interface CalendarExportProps {
  project: Project;
  onLeave: () => void;
}

export function CalendarExport({ project, onLeave }: CalendarExportProps) {
  const path = useKitchenPath();
  const orders = useKitchenStore((state) => state.orders);
  const crew = useKitchenStore((state) => state.crew);
  const { status, error, calendars, calendarId, lastSent, connect, send } = useCalendarStore();
  const [deadlines, setDeadlines] = useState<DeadlineChoice>('important');
  const canConnect = getGoogleClientId() !== null;
  const connected = status === 'connected' || status === 'sending';

  // Ready before the click, because browsers block a sign-in window that opens too late
  useEffect(() => {
    if (canConnect) loadGoogleSignIn().catch(() => undefined);
  }, [canConnect]);

  const items = useMemo(
    () => buildCalendarItems(project, orders, crew, deadlines),
    [project, orders, crew, deadlines],
  );
  const dueCount = items.filter((item) => item.kind === 'deadline').length;
  const sent = lastSent[project.id];
  const calendarName = calendars.find((calendar) => calendar.id === calendarId)?.name;

  const handleDownload = () => {
    downloadTextFile(`${toFileSlug(project.name)}-schedule.ics`, buildIcsFile(items), 'text/calendar');
    toast.success(`Downloaded ${items.length} calendar entries.`);
  };

  const handleSend = async () => {
    const summary = await send(project.id, items);
    if (!summary) return;
    const changed = summary.created + summary.updated + summary.removed;
    toast.success(
      changed === 0
        ? 'Google Calendar already matches this schedule.'
        : `Google Calendar: ${summary.created} added, ${summary.updated} updated, ${summary.removed} removed.`,
    );
  };

  return (
    <section aria-labelledby="calendar-export-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="calendar-export-heading" className="font-editorial text-xl text-[#292827]">
          Put it on a calendar
        </h3>
        <Badge variant={connected ? 'herb' : 'neutral'}>
          {connected ? 'Google connected' : canConnect ? 'Google not connected' : 'Google sending not set up'}
        </Badge>
      </div>

      <div>
        <label htmlFor="calendar-deadlines" className={LABEL_CLASS}>
          Deadlines to include
        </label>
        <select
          id="calendar-deadlines"
          value={deadlines}
          onChange={(event) => setDeadlines(event.target.value as DeadlineChoice)}
          className={FIELD_CLASS}
        >
          <option value="important">Urgent and high priority</option>
          <option value="all">Every open order</option>
          <option value="none">None, just the event</option>
        </select>
        <p className="mt-1.5 text-xs text-[#54514C]">
          {items.length} all-day entries: the event
          {items.some((item) => item.kind === 'milestone') && ', the planning start'}
          {dueCount > 0 && ` and ${dueCount} deadline${dueCount === 1 ? '' : 's'}`}.
        </p>
      </div>

      <div className="flex flex-wrap gap-2.5 max-sm:flex-col">
        {connected ? (
          <Button
            size="sm"
            loading={status === 'sending'}
            leftIcon={<Send className="h-3.5 w-3.5" />}
            onClick={() => void handleSend()}
          >
            {sent ? 'Update Google Calendar' : 'Send to Google Calendar'}
          </Button>
        ) : (
          canConnect && (
            <Button
              size="sm"
              loading={status === 'connecting'}
              leftIcon={<CalendarPlus className="h-3.5 w-3.5" />}
              onClick={() => void connect()}
            >
              Connect Google Calendar
            </Button>
          )
        )}
        <a
          href={googleCalendarLink(items[0])}
          target="_blank"
          rel="noopener noreferrer"
          className="press inline-flex min-h-8 items-center justify-center gap-1.5 rounded-[5px] border border-[#292827] bg-[#FAF6EC] px-3 py-1 text-xs font-medium text-[#292827] hover:bg-[#EAE0C8] max-lg:min-h-11 max-lg:text-sm"
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          Add event day in Google
        </a>
        <Button
          variant="outline"
          size="sm"
          leftIcon={<Download className="h-3.5 w-3.5" />}
          onClick={handleDownload}
        >
          Download calendar file
        </Button>
      </div>

      {error && (
        <p role="alert" className={ERROR_CLASS}>
          {error}
        </p>
      )}
      <p className="text-xs leading-relaxed text-[#54514C]">
        {connected ? (
          <>
            Goes to <strong className="break-words">{calendarName}</strong>
            {sent && `, last sent ${formatRelativeTimestamp(sent.at).toLowerCase()}`}. Sending again
            updates the same entries and removes ones that are served or deleted. Changes made in
            Google do not come back here.
          </>
        ) : (
          <>
            The file holds the whole schedule and opens in Google, Apple or Outlook calendars. It is
            a copy: later changes here will not reach it.
            {!canConnect && (
              <>
                {' '}
                <Link
                  to={path('/app/settings#calendar')}
                  onClick={onLeave}
                  className="font-semibold text-[#B03227] underline"
                >
                  About connecting Google
                </Link>
              </>
            )}
          </>
        )}
      </p>
    </section>
  );
}
