import { useEffect } from 'react';
import { CalendarDays } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/shared/Badge';
import { Button } from '@/components/shared/Button';
import { Card } from '@/components/shared/Card';
import { ERROR_CLASS, FIELD_CLASS, LABEL_CLASS } from '@/components/shared/fieldStyles';
import { getGoogleClientId, loadGoogleSignIn } from '@/services/googleCalendarService';
import { useCalendarStore } from '@/store/useCalendarStore';

export function CalendarCard() {
  const { status, error, calendars, calendarId, connect, disconnect, chooseCalendar } = useCalendarStore();
  const canConnect = getGoogleClientId() !== null;
  const connected = status === 'connected' || status === 'sending';

  useEffect(() => {
    if (canConnect) loadGoogleSignIn().catch(() => undefined);
  }, [canConnect]);

  return (
    <Card variant="editorial" id="calendar" className="scroll-mt-20 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#292827]/20 pb-4">
        <div className="flex items-center gap-2.5">
          <CalendarDays className="h-4 w-4 text-[#C83E32]" aria-hidden="true" />
          <h2 className="font-editorial text-xl text-[#292827]">Google Calendar</h2>
        </div>
        <Badge key={status} variant={connected ? 'herb' : 'neutral'} mono className={connected ? 're-ink' : undefined}>
          {connected ? 'Connected' : canConnect ? 'Not connected' : 'Not set up'}
        </Badge>
      </div>

      {canConnect ? (
        <div className="mt-4 space-y-4">
          <p className="text-sm leading-relaxed text-[#54514C]">
            Send event days and deadlines to a Google calendar you own. It goes one way: changes made
            in Google do not come back to ORDER UP.
          </p>
          {connected && (
            <div>
              <label htmlFor="google-calendar" className={LABEL_CLASS}>
                Send events to
              </label>
              <select
                id="google-calendar"
                value={calendarId ?? ''}
                disabled={status === 'sending'}
                onChange={(event) => chooseCalendar(event.target.value)}
                className={FIELD_CLASS}
              >
                {calendars.map((calendar) => (
                  <option key={calendar.id} value={calendar.id}>
                    {calendar.name}
                    {calendar.primary ? ' (main)' : ''}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-xs text-[#54514C]">
                Events already sent stay in the calendar they went to. Send a schedule from a
                project&apos;s Event details.
              </p>
            </div>
          )}
          {error && <p role="alert" className={ERROR_CLASS}>{error}</p>}
          {connected ? (
            <Button
              variant="outline"
              size="sm"
              disabled={status === 'sending'}
              onClick={() => {
                disconnect();
                toast.success('Google Calendar disconnected. Events already sent stay in Google.');
              }}
            >
              Disconnect
            </Button>
          ) : (
            <Button size="sm" loading={status === 'connecting'} onClick={() => void connect()}>
              Connect Google Calendar
            </Button>
          )}
          <p className="text-xs leading-relaxed text-[#54514C]">
            ORDER UP asks to see your list of calendars and to manage events on calendars you own. The
            connection lasts up to an hour, ends when you reload, and is never saved.
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-2 text-sm leading-relaxed text-[#54514C]">
          <p>
            Direct sending to Google Calendar is not set up on this site. Whoever runs it needs to add
            a Google client ID; the steps are in the README.
          </p>
          <p>
            You can still add an event to Google with one click, or download the whole schedule as a
            calendar file. Both are in a project&apos;s Event details.
          </p>
        </div>
      )}
    </Card>
  );
}
