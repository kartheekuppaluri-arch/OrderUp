import { useEffect } from 'react';
import { AlertTriangle, CloudOff } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { DialogActions, Modal } from '@/components/shared/Modal';
import type { Clash } from '@/data-layer/errors';
import { useClub } from '@/store/clubContext';
import { useKitchenStore } from '@/store/useKitchenStore';
import { formatShortDate } from '@/utils/dateUtils';

const FIELD: Record<string, string> = {
  title: 'Title',
  description: 'Notes',
  project_id: 'Project',
  assignee_id: 'Chef',
  is_offered: 'Offered',
  status: 'Status',
  priority: 'Priority',
  due_date: 'Deadline',
  is_blocked: "86'd",
  blocked_reason: 'Blocked because',
  blocked_note: 'Blocker note',
  name: 'Name',
  category: 'Category',
  start_date: 'Start date',
  deadline: 'Deadline',
  location: 'Location',
  latitude: 'Map position',
  longitude: 'Map position',
  venue: 'Venue',
  registration: 'Registration',
  is_outdoor_event: 'Outdoor event',
  specialty: 'Specialty',
  skills: 'Skills',
  is_available: 'Available',
  unavailability_reason: 'Away because',
  orders: 'Template orders',
  closed_dates: 'Closed dates',
  station_id: 'Station',
  needs_check: 'Needs a second look',
  at_pass: 'On The Pass',
  promise: 'Promise',
  text: 'Checklist line',
  done: 'Ticked',
  promises_on: 'Promises allowed',
  holiday_country: 'Holiday country',
  holiday_region: 'Holiday state',
};
const STATUS: Record<string, string> = { todo: 'To Do', 'in-progress': 'In Progress', served: 'Served' };

/** Says what has not reached the club yet, and lets people decide when two changes collide. */
export function ClubNotice() {
  const club = useClub()!;
  const { unsent, link, clashes } = club;

  useEffect(() => {
    if (unsent === 0) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsent]);

  const changes = `${unsent} change${unsent === 1 ? '' : 's'}`;
  const readAt = new Date(club.readAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <>
      {link !== 'ok' && (
        <section
          role="alert"
          className="no-print sticky top-2 z-30 mb-6 flex items-start gap-3 rounded-[6px] border border-[#292827] bg-[#F9EED6] p-4 text-sm shadow-[3px_3px_0px_#292827]"
        >
          <CloudOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              {link === 'signed-out' ? 'Your sign-in has ended' : 'The club cannot be reached'}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#54514C]">
              {unsent > 0
                ? `${changes} made here did not reach the others yet. Keep this tab open: ${
                    link === 'signed-out'
                      ? 'sign in again in a new tab and they will be sent.'
                      : 'they are sent as soon as the connection is back.'
                  }`
                : `You are looking at the kitchen as it was at ${readAt}.`}
            </p>
            <div className="mt-3">
              {link === 'signed-out' ? (
                <a href="/sign-in" target="_blank" rel="noopener">
                  <Button size="sm">Sign in again</Button>
                </a>
              ) : (
                <Button variant="outline" size="sm" onClick={club.retry}>
                  Try now
                </Button>
              )}
            </div>
          </div>
        </section>
      )}
      <ClashDialog clashes={clashes} settle={club.settle} />
    </>
  );
}

function ClashDialog({
  clashes,
  settle,
}: {
  clashes: Clash[] | null;
  settle: (keep: 'mine' | 'theirs') => void;
}) {
  const orders = useKitchenStore((state) => state.orders);
  const projects = useKitchenStore((state) => state.projects);
  const crew = useKitchenStore((state) => state.crew);
  const templates = useKitchenStore((state) => state.templates);

  const nameOf = (clash: Clash): string => {
    switch (clash.entity) {
      case 'order':
        return orders.find((o) => o.id === clash.id)?.title ?? 'An order';
      case 'project':
        return projects.find((p) => p.id === clash.id)?.name ?? 'A project';
      case 'member':
        return crew.find((c) => c.id === clash.id)?.name ?? 'A crew member';
      case 'template':
        return templates.find((t) => t.id === clash.id)?.name ?? "A Chef's Special";
      default:
        return 'Club settings';
    }
  };
  const say = (column: string, value: unknown): string => {
    if (value === null || value === undefined || value === '') return 'Nothing';
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    if (column === 'assignee_id') return crew.find((c) => c.id === value)?.name ?? 'Someone who left';
    if (column === 'project_id') return projects.find((p) => p.id === value)?.name ?? 'Another project';
    if (/date$|^deadline$/.test(column)) return formatShortDate(String(value));
    if (column === 'status') return STATUS[String(value)] ?? String(value);
    if (column === 'skills') return (value as string[]).join(', ');
    if (Array.isArray(value)) return `${value.length} in the list`;
    if (typeof value === 'object') {
      const thing = value as { name?: string; url?: string };
      return thing.name ?? thing.url ?? 'Changed';
    }
    return String(value);
  };

  const deletedOnly = clashes?.every((clash) => clash.deleted) ?? false;
  // Closing without choosing keeps what the others did: the choice that destroys nobody's work
  return (
    <Modal
      open={clashes !== null}
      onClose={() => settle('theirs')}
      title={deletedOnly ? 'That was deleted meanwhile' : 'Two people changed this at once'}
      subtitle="Nothing has been overwritten."
    >
      <ul className="space-y-3">
        {clashes?.map((clash, index) => (
          <li
            key={`${clash.id}-${index}`}
            className="rounded-[4px] border border-[#292827]/25 bg-[#F5EEDC] p-3 text-sm"
          >
            <p className="font-semibold break-words">{nameOf(clash)}</p>
            {clash.deleted ? (
              <p className="mt-1 text-[#54514C]">Someone deleted it before your change arrived.</p>
            ) : (
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                <dt className="col-span-2 font-mono text-[11px] uppercase tracking-wider text-[#66625C]">
                  {FIELD[clash.column] ?? clash.column}
                </dt>
                <dt className="text-[#54514C]">Theirs</dt>
                <dd className="font-medium break-words">{say(clash.column, clash.theirs)}</dd>
                <dt className="text-[#54514C]">Yours</dt>
                <dd className="font-medium break-words">{say(clash.column, clash.yours)}</dd>
              </dl>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-3 flex items-start gap-2 text-xs text-[#54514C]">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {deletedOnly
          ? 'Your change to it cannot be saved.'
          : 'Anything else you changed is saved either way.'}
      </p>
      <DialogActions>
        {deletedOnly ? (
          <Button size="sm" onClick={() => settle('theirs')}>
            All right
          </Button>
        ) : (
          <>
            <Button variant="outline" size="sm" onClick={() => settle('mine')}>
              Use mine
            </Button>
            <Button size="sm" onClick={() => settle('theirs')}>
              Keep theirs
            </Button>
          </>
        )}
      </DialogActions>
    </Modal>
  );
}
