import { useState, type ReactNode } from 'react';
import { MonitorPlay, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { Button } from '@/components/shared/Button';
import { ConfirmationDialog } from '@/components/shared/ConfirmationDialog';
import { change, loadService, remove } from '@/data-layer/service';
import { useClub, useRights } from '@/store/clubContext';
import { useKitchenStore } from '@/store/useKitchenStore';
import type { Project } from '@/types';
import { cn } from '@/utils/cn';
import { formatShortDate, getTodayIsoDate } from '@/utils/dateUtils';
import { BOOKING_LABEL, bookingTrouble, dayOf, loanState, sessionTrouble, timeOf, type Booking, type Loan, type LoanState, type Service, type Session } from '@/utils/service';
import { useDesk, type Desk } from '../useDesk';
import { BookingForm, LoanForm, ReturnForm, SessionForm, ShiftForm } from './forms';

export const useService = (wanted = true) => useDesk(loadService, null, wanted);
export const LIST = 'divide-y divide-dashed divide-[#292827]/25 border-y border-[#292827]/40';
const SMALL = 'min-h-8 cursor-pointer text-xs font-semibold text-[#B03227] underline max-lg:min-h-11';
const QUIET = 'text-sm text-[#54514C]';

const Warning = ({ children }: { children: ReactNode }) => (
  <p className="mt-0.5 flex gap-1.5 text-xs font-semibold text-[#9E2A20]"><TriangleAlert className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />{children}</p>
);

function Section({ id, title, action, children }: { id: string; title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id={id} className="font-editorial text-2xl">{title}</h2>
        {action && <div className="flex flex-wrap gap-2.5">{action}</div>}
      </div>
      {children}
    </section>
  );
}

/** Nothing yet, or nothing because the connection is gone: never the same words. */
function Missing({ desk }: { desk: Desk<Service> }) {
  if (!desk.problem) return <p role="status" className={QUIET}>Looking it up</p>;
  return <p role="alert" className="text-sm">{desk.problem} <button type="button" className={SMALL} onClick={() => void desk.reload()}>Try again</button></p>;
}

export function RunOfShow({ desk, project }: { desk: Desk<Service>; project: Project }) {
  const path = useKitchenPath();
  const runs = useRights().runs(project.id);
  const [form, setForm] = useState<{ kind: 'edit' | 'shift' | 'remove'; session?: Session } | null>(null);
  const close = () => setForm(null);
  const sessions = desk.data?.sessions.filter((one) => one.project_id === project.id) ?? [];
  const days = [...new Set(sessions.map((one) => dayOf(one.starts_at)))];
  return (
    <Section id="show-heading" title="Run of show" action={
      <>
        {sessions.length > 0 && (
          <Link to={path(`/app/events/${project.id}/service`)}><Button variant="outline" size="sm" leftIcon={<MonitorPlay className="h-3.5 w-3.5" />}>Service screen</Button></Link>
        )}
        {runs && desk.data && <Button size="sm" variant="outline" onClick={() => setForm({ kind: 'edit' })}>Add a part</Button>}
      </>
    }>
      {!desk.data && <Missing desk={desk} />}
      {desk.data && sessions.length === 0 && <p className={QUIET}>{runs ? 'What happens when? Start with doors opening and the last person leaving.' : 'The day has not been planned by the hour yet.'}</p>}
      {days.map((day) => (
        <div key={day} className="mb-5">
          {(days.length > 1 || day !== project.deadline) && <h3 className="mb-1.5 text-sm font-semibold">{formatShortDate(day)}</h3>}
          <ol className={LIST}>
            {sessions.filter((one) => dayOf(one.starts_at) === day).map((one) => (
              <li key={one.id} className="flex flex-wrap items-start gap-x-5 gap-y-1 py-3 text-sm">
                <span className="w-24 shrink-0 font-mono tabular-nums">{timeOf(one.starts_at)}<span className="text-[#54514C]"> to {timeOf(one.ends_at)}</span></span>
                <div className="min-w-0 flex-1 basis-52">
                  <p className="font-semibold break-words">{one.title}</p>
                  <p className="break-words text-[#54514C]">{[one.place, one.lead_id && desk.person(one.lead_id)].filter(Boolean).join(', ') || 'No place or person yet'}</p>
                  {one.notes && <p className="break-words whitespace-pre-line">{one.notes}</p>}
                  {sessionTrouble(one, desk.data!, desk.person).map((text) => <Warning key={text}>{text}</Warning>)}
                </div>
                {runs && (
                  <p className="flex gap-4">
                    <button type="button" className={SMALL} onClick={() => setForm({ kind: 'shift', session: one })}>Running late<span className="sr-only">: {one.title}</span></button>
                    <button type="button" className={SMALL} onClick={() => setForm({ kind: 'edit', session: one })}>Change<span className="sr-only"> {one.title}</span></button>
                    <button type="button" className={SMALL} onClick={() => setForm({ kind: 'remove', session: one })}>Remove<span className="sr-only"> {one.title}</span></button>
                  </p>
                )}
              </li>
            ))}
          </ol>
        </div>
      ))}
      {form?.kind === 'edit' && <SessionForm desk={desk} project={project} session={form.session} onClose={close} />}
      {form?.kind === 'shift' && <ShiftForm desk={desk} session={form.session!} onClose={close} />}
      <ConfirmationDialog open={form?.kind === 'remove'} onClose={close} title={`Remove "${form?.session?.title}"?`} description="It leaves the run of show for everyone. Nothing else moves."
        confirmLabel="Remove" onConfirm={() => void desk.act(() => remove('sessions', form!.session!), 'Removed.')} />
    </Section>
  );
}

const STAGE_TONE: Record<Booking['stage'], string> = {
  confirmed: 'border-[#2F6F4E] text-[#22543A]', asked: 'border-[#875C0C] text-[#875C0C]', idea: 'border-[#66625C] text-[#54514C]', declined: 'border-[#66625C] text-[#54514C]',
};

export function Places({ desk, project }: { desk: Desk<Service>; project: Project }) {
  const runs = useRights().runs(project.id);
  const projects = useKitchenStore((state) => state.projects);
  const [form, setForm] = useState<{ kind: 'edit' | 'remove'; booking?: Booking } | null>(null);
  const close = () => setForm(null);
  const bookings = desk.data?.bookings.filter((one) => one.project_id === project.id) ?? [];
  return (
    <Section id="places-heading" title="Is the place booked?" action={runs && desk.data && <Button size="sm" variant="outline" onClick={() => setForm({ kind: 'edit' })}>Add a place</Button>}>
      {!desk.data && <Missing desk={desk} />}
      {desk.data && bookings.length === 0 && <p className={QUIET}>Nothing has been asked for. Finding a venue on the map does not book it.</p>}
      {bookings.length > 0 && (
        <ul className={LIST}>
          {bookings.map((one) => {
            const other = bookingTrouble(one, desk.data!.bookings);
            return (
              <li key={one.id} className="flex flex-wrap items-start gap-x-5 gap-y-1 py-3 text-sm">
                <span className={cn('w-36 shrink-0 rounded-[3px] border px-2 py-0.5 text-xs font-semibold', STAGE_TONE[one.stage])}>{BOOKING_LABEL[one.stage]}</span>
                <div className="min-w-0 flex-1 basis-52">
                  <p className="font-semibold break-words">{one.place}</p>
                  <p className="break-words text-[#54514C]">
                    {[one.starts_at && `${formatShortDate(dayOf(one.starts_at))}, ${timeOf(one.starts_at)} to ${timeOf(one.ends_at!)}`, one.capacity && `room for ${one.capacity}`, one.stage === 'confirmed' && one.proof,
                      one.stage !== 'confirmed' && one.next_step, one.stage !== 'confirmed' && one.follow_up_on && `ask again on ${formatShortDate(one.follow_up_on)}`].filter(Boolean).join(' · ')}
                  </p>
                  {one.access && <p className="break-words text-[#54514C]">Getting in: {one.access}</p>}
                  {other && <Warning>{projects.find((each) => each.id === other.project_id)?.name ?? 'Another event'} wants it at the same time.</Warning>}
                </div>
                {runs && (
                  <p className="flex gap-4">
                    <button type="button" className={SMALL} onClick={() => setForm({ kind: 'edit', booking: one })}>Change<span className="sr-only"> {one.place}</span></button>
                    <button type="button" className={SMALL} onClick={() => setForm({ kind: 'remove', booking: one })}>Remove<span className="sr-only"> {one.place}</span></button>
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {form?.kind === 'edit' && <BookingForm desk={desk} project={project} booking={form.booking} onClose={close} />}
      <ConfirmationDialog open={form?.kind === 'remove'} onClose={close} title={`Remove ${form?.booking?.place}?`} description="It only leaves this list. If it was booked, tell them that you do not need it."
        confirmLabel="Remove" onConfirm={() => void desk.act(() => remove('bookings', form!.booking!), 'Removed.')} />
    </Section>
  );
}

const LOAN_WORD: Record<LoanState, [string, string]> = {
  late: ['Late', 'border-[#C83E32] text-[#9E2A20]'], today: ['Due today', 'border-[#875C0C] text-[#875C0C]'], out: ['With us', 'border-[#66625C] text-[#54514C]'],
  back: ['Back', 'border-[#2F6F4E] text-[#22543A]'], short: ['Back, not all', 'border-[#875C0C] text-[#875C0C]'],
};

/** With an event: only what was borrowed for it. Without: everything the club has to give back. */
export function Borrowed({ desk, project }: { desk: Desk<Service>; project?: Project }) {
  const club = useClub()!;
  const rights = useRights();
  const projects = useKitchenStore((state) => state.projects);
  const [form, setForm] = useState<{ kind: 'edit' | 'return' | 'remove'; loan?: Loan } | null>(null);
  const close = () => setForm(null);
  const all = desk.data?.loans.filter((one) => !project || one.project_id === project.id) ?? [];
  const loans = [...all.filter((one) => !one.returned_on), ...all.filter((one) => one.returned_on)];
  const mayChange = (loan: Loan) => loan.holder_id === club.me.id || (loan.project_id ? rights.runs(loan.project_id) : rights.organiser);
  return (
    <Section id="borrowed-heading" title={project ? 'Borrowed for it' : 'On loan'} action={desk.data && <Button size="sm" variant="outline" onClick={() => setForm({ kind: 'edit' })}>Write down a loan</Button>}>
      {!desk.data && <Missing desk={desk} />}
      {desk.data && loans.length === 0 && <p className={QUIET}>Nothing is on loan. Write things down when you fetch them, so they find their way back.</p>}
      {loans.length > 0 && (
        <ul className={LIST}>
          {loans.map((one) => {
            const [word, tone] = LOAN_WORD[loanState(one)];
            return (
              <li key={one.id} className="flex flex-wrap items-start gap-x-5 gap-y-1 py-3 text-sm">
                <span className={cn('w-24 shrink-0 rounded-[3px] border px-2 py-0.5 text-xs font-semibold', tone)}>{word}</span>
                <div className="min-w-0 flex-1 basis-52">
                  <p className="break-words"><strong className="font-semibold">{one.quantity > 1 && `${one.quantity} `}{one.item}</strong> from {one.lender}</p>
                  <p className="break-words text-[#54514C]">
                    {[one.returned_on ? `${one.returned} of ${one.quantity} back on ${formatShortDate(one.returned_on)}` : `goes back on ${formatShortDate(one.due_on)}`, one.holder_id ? `with ${desk.person(one.holder_id)}` : 'nobody looks after it',
                      !project && projects.find((each) => each.id === one.project_id)?.name, one.returned_on ? one.outcome : one.condition].filter(Boolean).join(' · ')}
                  </p>
                </div>
                {mayChange(one) && (
                  <p className="flex gap-4">
                    {one.returned_on
                      ? <button type="button" className={SMALL} onClick={() => void desk.act(() => change('loans', one, { returned_on: null, returned: 0 }), 'Marked as still with us.')}>Not back after all<span className="sr-only">: {one.item}</span></button>
                      : <>
                          <button type="button" className={SMALL} onClick={() => setForm({ kind: 'return', loan: one })}>It went back<span className="sr-only">: {one.item}</span></button>
                          <button type="button" className={SMALL} onClick={() => setForm({ kind: 'edit', loan: one })}>Change<span className="sr-only"> {one.item}</span></button>
                          <button type="button" className={SMALL} onClick={() => setForm({ kind: 'remove', loan: one })}>Remove<span className="sr-only"> {one.item}</span></button>
                        </>}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {form?.kind === 'edit' && <LoanForm desk={desk} project={project} loan={form.loan} onClose={close} />}
      {form?.kind === 'return' && <ReturnForm desk={desk} loan={form.loan!} onClose={close} />}
      <ConfirmationDialog open={form?.kind === 'remove'} onClose={close} title={`Remove ${form?.loan?.item}?`} description="Only for something written down by mistake. If it went back, say so instead."
        confirmLabel="Remove" onConfirm={() => void desk.act(() => remove('loans', form!.loan!), 'Removed.')} />
    </Section>
  );
}

/** On Today: the day by the hour when an event is on, and what has to go back. */
export function ServiceToday() {
  const path = useKitchenPath();
  const me = useClub()!.me.id;
  const projects = useKitchenStore((state) => state.projects);
  const { data, person } = useService();
  const today = getTodayIsoDate();
  if (!data) return null;
  const shows = projects.filter((project) => data.sessions.some((one) => one.project_id === project.id && (dayOf(one.starts_at) === today || dayOf(one.ends_at) === today)));
  const mine = data.sessions.filter((one) => one.lead_id === me && dayOf(one.starts_at) === today);
  const due = data.loans.filter((one) => ['late', 'today'].includes(loanState(one, today)));
  if (shows.length === 0 && due.length === 0) return null;
  return (
    <section aria-labelledby="service-today" className="mb-8">
      <h2 id="service-today" className="mb-3 font-editorial text-2xl">{shows.length > 0 ? 'Service today' : 'Has to go back'}</h2>
      <ul className={LIST}>
        {shows.map((project) => (
          <li key={project.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 text-sm">
            <span className="min-w-0 break-words">
              <strong className="font-semibold">{project.name}</strong>
              {mine.filter((one) => one.project_id === project.id).map((one) => <span key={one.id} className="block">You run "{one.title}" at {timeOf(one.starts_at)}{one.place && `, ${one.place}`}.</span>)}
            </span>
            <Link to={path(`/app/events/${project.id}/service`)}><Button size="sm" leftIcon={<MonitorPlay className="h-3.5 w-3.5" />}>Service screen</Button></Link>
          </li>
        ))}
        {due.map((one) => (
          <li key={one.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 text-sm">
            <span className="min-w-0 break-words">
              <strong className="font-semibold">{one.item}</strong> {one.due_on < today ? `should have gone back to ${one.lender} on ${formatShortDate(one.due_on)}` : `goes back to ${one.lender} today`}
              {one.holder_id === me ? '. You have it.' : one.holder_id ? `. ${person(one.holder_id)} has it.` : '. Nobody looks after it.'}
            </span>
            <Link to={path('/app/borrowed')} className={`${SMALL} inline-flex items-center`}>All loans</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
