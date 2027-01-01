import { useState } from 'react';
import { FIELD_CLASS } from '@/components/shared/fieldStyles';
import { Modal } from '@/components/shared/Modal';
import { add, change, shiftSessions } from '@/data-layer/service';
import { useClub, useRights } from '@/store/clubContext';
import type { Project } from '@/types';
import { getTodayIsoDate } from '@/utils/dateUtils';
import { BOOKING_LABEL, dayOf, spanOf, timeOf, type Booking, type BookingStage, type Loan, type Service, type Session } from '@/utils/service';
import { Actions, EventChoice, Field, useSending } from '../formParts';
import type { Desk } from '../useDesk';

interface FormProps {
  desk: Desk<Service>;
  onClose: () => void;
}
const useKnownId = (known?: string) => useState(() => known ?? crypto.randomUUID())[0];
const WHEN = 'Choose the day, the start and the end.';

function PersonChoice({ value, onChange, nobody }: { value: string; onChange: (id: string) => void; nobody: string }) {
  const people = useClub()!.people.filter((one) => one.status === 'active' || one.id === value);
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)} className={FIELD_CLASS}>
      <option value="">{nobody}</option>
      {people.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
    </select>
  );
}

function When({ value, onChange, wrong, optional = false }: { value: [string, string, string]; onChange: (next: [string, string, string]) => void; wrong: boolean; optional?: boolean }) {
  const [day, from, to] = value;
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
      <div className="max-sm:col-span-2">
        <Field label={optional ? 'Day (optional)' : 'Day'} error={wrong && WHEN}>
          <input type="date" value={day} onChange={(event) => onChange([event.target.value, from, to])} className={FIELD_CLASS} />
        </Field>
      </div>
      <Field label="From"><input type="time" value={from} onChange={(event) => onChange([day, event.target.value, to])} className={FIELD_CLASS} /></Field>
      <Field label="Until" hint={from && to && to <= from ? 'Ends the next day.' : undefined}>
        <input type="time" value={to} onChange={(event) => onChange([day, from, event.target.value])} className={FIELD_CLASS} />
      </Field>
    </div>
  );
}

export function SessionForm({ desk, project, session, onClose }: FormProps & { project: Project; session?: Session }) {
  const club = useClub()!;
  const id = useKnownId(session?.id);
  const all = desk.data?.sessions.filter((one) => one.project_id === project.id) ?? [];
  const last = all.at(-1);
  const [title, setTitle] = useState(session?.title ?? '');
  // The next one usually starts when the last one ends
  const [when, setWhen] = useState<[string, string, string]>(session
    ? [dayOf(session.starts_at), timeOf(session.starts_at), timeOf(session.ends_at)]
    : [last ? dayOf(last.ends_at) : project.deadline, last ? timeOf(last.ends_at) : '', '']);
  const [place, setPlace] = useState(session?.place ?? '');
  const [lead, setLead] = useState(session?.lead_id ?? '');
  const [notes, setNotes] = useState(session?.notes ?? '');
  const [tried, setTried] = useState(false);
  const { busy, send } = useSending(onClose);
  const places = new Set([...(desk.data?.bookings ?? []), ...all].filter((one) => one.project_id === project.id && one.place).map((one) => one.place));
  const timed = when.every(Boolean);
  return (
    <Modal open onClose={onClose} title={session ? 'Change this part of the day' : 'What happens?'}>
      <form noValidate className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (!title.trim() || !timed) return;
        const set = { title: title.trim(), ...spanOf(...when), place: place.trim(), lead_id: lead || null, notes: notes.trim() };
        void send(() => desk.act(() => (session ? change('sessions', session, set) : add('sessions', club.id, id, { project_id: project.id, ...set })), 'Saved.'));
      }}>
        <Field label="What" error={tried && !title.trim() && 'Write what happens.'}>
          <input value={title} maxLength={120} placeholder="Doors open" onChange={(event) => setTitle(event.target.value)} className={FIELD_CLASS} />
        </Field>
        <When value={when} onChange={setWhen} wrong={tried && !timed} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Where (optional)">
            <input value={place} maxLength={120} list={`places-${id}`} onChange={(event) => setPlace(event.target.value)} className={FIELD_CLASS} />
          </Field>
          <datalist id={`places-${id}`}>{[...places].map((one) => <option key={one} value={one} />)}</datalist>
          <Field label="Who runs it (optional)"><PersonChoice value={lead} onChange={setLead} nobody="Nobody yet" /></Field>
        </div>
        <Field label="Cues and notes (optional)" hint="The whole crew can read this.">
          <textarea value={notes} rows={2} maxLength={1000} placeholder="Lights down, play the opening video" onChange={(event) => setNotes(event.target.value)} className={FIELD_CLASS} />
        </Field>
        <Actions busy={busy} label="Save" onClose={onClose} />
      </form>
    </Modal>
  );
}

/** Moves the rest of the day in one go, so nobody edits ten times in the middle of an event. */
export function ShiftForm({ desk, session, onClose }: FormProps & { session: Session }) {
  const [minutes, setMinutes] = useState(10);
  const { busy, send } = useSending(onClose);
  const start = timeOf(new Date(Date.parse(session.starts_at) + minutes * 60_000).toISOString());
  return (
    <Modal open onClose={onClose} title="Running late?" subtitle={`"${session.title}" and everything after it that day move together.`}>
      <form className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        void send(() => desk.act(() => shiftSessions(session, minutes), 'The rest of the day has moved.'));
      }}>
        <Field label="By how much?">
          <select value={minutes} onChange={(event) => setMinutes(Number(event.target.value))} className={FIELD_CLASS}>
            {[5, 10, 15, 20, 30, 45, 60, 90].map((one) => <option key={one} value={one}>{one} minutes later</option>)}
            {[-5, -10, -15, -30].map((one) => <option key={one} value={one}>{-one} minutes earlier</option>)}
          </select>
        </Field>
        <p className="text-sm">"{session.title}" then starts at <strong className="font-mono font-semibold">{start}</strong> instead of {timeOf(session.starts_at)}.</p>
        <Actions busy={busy} label="Move the day" onClose={onClose} />
      </form>
    </Modal>
  );
}

export function BookingForm({ desk, project, booking, onClose }: FormProps & { project: Project; booking?: Booking }) {
  const club = useClub()!;
  const id = useKnownId(booking?.id);
  const [place, setPlace] = useState(booking?.place ?? (desk.data?.bookings.some((one) => one.project_id === project.id) ? '' : (project.venue?.name ?? project.location ?? '')));
  const [stage, setStage] = useState<BookingStage>(booking?.stage ?? 'idea');
  const [when, setWhen] = useState<[string, string, string]>(booking?.starts_at
    ? [dayOf(booking.starts_at), timeOf(booking.starts_at), timeOf(booking.ends_at!)] : [project.deadline, '', '']);
  const [capacity, setCapacity] = useState(booking?.capacity?.toString() ?? '');
  const [access, setAccess] = useState(booking?.access ?? '');
  const [proof, setProof] = useState(booking?.proof ?? '');
  const [step, setStep] = useState(booking?.next_step ?? '');
  const [followUp, setFollowUp] = useState(booking?.follow_up_on ?? '');
  const [owner, setOwner] = useState(booking ? (booking.owner_id ?? '') : club.me.id);
  const [tried, setTried] = useState(false);
  const { busy, send } = useSending(onClose);
  const booked = stage === 'confirmed';
  const timed = when.every(Boolean);
  const halfTimed = !timed && Boolean(when[1] || when[2]);
  const people = capacity.trim() === '' ? null : Number(capacity);
  const peopleBad = people !== null && !(Number.isInteger(people) && people > 0 && people <= 100_000);
  return (
    <Modal open onClose={onClose} title={booking ? `Change ${booking.place}` : 'A place to ask for'}>
      <form noValidate className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (!place.trim() || peopleBad || halfTimed || (booked && (!timed || !proof.trim()))) return;
        const set = {
          place: place.trim(), stage, ...(timed ? spanOf(...when) : { starts_at: null, ends_at: null }), capacity: people, access: access.trim(),
          proof: proof.trim(), next_step: step.trim(), follow_up_on: followUp || null, owner_id: owner || null,
        };
        void send(() => desk.act(() => (booking ? change('bookings', booking, set) : add('bookings', club.id, id, { project_id: project.id, ...set })), 'Saved.'));
      }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Place" error={tried && !place.trim() && 'Write which place.'}>
            <input value={place} maxLength={120} onChange={(event) => setPlace(event.target.value)} className={FIELD_CLASS} />
          </Field>
          <Field label="Where it stands">
            <select value={stage} onChange={(event) => setStage(event.target.value as BookingStage)} className={FIELD_CLASS}>
              {Object.entries(BOOKING_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </Field>
        </div>
        <When value={when} onChange={setWhen} wrong={tried && (booked ? !timed : halfTimed)} optional={!booked} />
        {(booked || proof) && (
          <Field label="Who confirmed it, and how?" error={tried && booked && !proof.trim() && 'Write who said yes, so nobody has to guess on the day.'}>
            <input value={proof} maxLength={300} placeholder="Email from the estate office, 4 January" onChange={(event) => setProof(event.target.value)} className={FIELD_CLASS} />
          </Field>
        )}
        {!booked && stage !== 'declined' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Next step (optional)"><input value={step} maxLength={200} onChange={(event) => setStep(event.target.value)} className={FIELD_CLASS} /></Field>
            <Field label="Ask again on (optional)"><input type="date" value={followUp} onChange={(event) => setFollowUp(event.target.value)} className={FIELD_CLASS} /></Field>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Room for how many? (optional)" error={tried && peopleBad && 'Write a whole number.'}>
            <input inputMode="numeric" value={capacity} onChange={(event) => setCapacity(event.target.value)} className={FIELD_CLASS} />
          </Field>
          <Field label="Who asks"><PersonChoice value={owner} onChange={setOwner} nobody="Nobody yet" /></Field>
        </div>
        <Field label="Getting in (optional)" hint="Steps, ramps, lifts, accessible toilets, gate times.">
          <input value={access} maxLength={300} onChange={(event) => setAccess(event.target.value)} className={FIELD_CLASS} />
        </Field>
        <Actions busy={busy} label="Save" onClose={onClose} />
      </form>
    </Modal>
  );
}

const wholeFrom = (text: string, least: number) => (/^\d{1,5}$/.test(text.trim()) && Number(text) >= least ? Number(text) : null);

export function LoanForm({ desk, project, loan, onClose }: FormProps & { project?: Project; loan?: Loan }) {
  const club = useClub()!;
  const rights = useRights();
  const id = useKnownId(loan?.id);
  const [item, setItem] = useState(loan?.item ?? '');
  const [count, setCount] = useState(String(loan?.quantity ?? 1));
  const [lender, setLender] = useState(loan?.lender ?? '');
  const [condition, setCondition] = useState(loan?.condition ?? '');
  const [due, setDue] = useState(loan?.due_on ?? '');
  const [holder, setHolder] = useState(loan ? (loan.holder_id ?? '') : club.me.id);
  const [event, setEvent] = useState(loan?.project_id ?? project?.id ?? '');
  const [tried, setTried] = useState(false);
  const { busy, send } = useSending(onClose);
  const quantity = wholeFrom(count, Math.max(1, loan?.returned ?? 1));
  const mayGive = loan !== undefined || rights.organiser || (event !== '' && rights.runs(event));
  return (
    <Modal open onClose={onClose} title={loan ? `Change ${loan.item}` : 'What did you borrow?'}>
      <form noValidate className="space-y-4" onSubmit={(submitted) => {
        submitted.preventDefault();
        setTried(true);
        if (!item.trim() || !lender.trim() || !due || quantity === null) return;
        const set = { item: item.trim(), quantity, lender: lender.trim(), condition: condition.trim(), due_on: due, holder_id: mayGive ? holder || null : club.me.id };
        void send(() => desk.act(() => (loan ? change('loans', loan, set) : add('loans', club.id, id, { project_id: event || null, ...set })), 'Saved.'));
      }}>
        <div className="grid gap-4 sm:grid-cols-[3fr_1fr]">
          <Field label="What" error={tried && !item.trim() && 'Write what it is.'}>
            <input value={item} maxLength={120} placeholder="Extension boards" onChange={(change_) => setItem(change_.target.value)} className={FIELD_CLASS} />
          </Field>
          <Field label="How many" error={tried && quantity === null && 'A whole number.'}>
            <input inputMode="numeric" value={count} onChange={(change_) => setCount(change_.target.value)} className={FIELD_CLASS} />
          </Field>
          <Field label="From whom" error={tried && !lender.trim() && 'Write whose it is.'}>
            <input value={lender} maxLength={120} placeholder="Physics lab" onChange={(change_) => setLender(change_.target.value)} className={FIELD_CLASS} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Goes back on" error={tried && !due && 'Choose a day.'}>
            <input type="date" value={due} onChange={(change_) => setDue(change_.target.value)} className={FIELD_CLASS} />
          </Field>
          {mayGive && <Field label="Who looks after it"><PersonChoice value={holder} onChange={setHolder} nobody="Nobody yet" /></Field>}
        </div>
        {!loan && !project && <Field label="For which event?"><EventChoice value={event} onChange={setEvent} /></Field>}
        <Field label="How did it look? (optional)" hint="Scratches and missing parts, written down now, save an argument later.">
          <input value={condition} maxLength={300} onChange={(change_) => setCondition(change_.target.value)} className={FIELD_CLASS} />
        </Field>
        <Actions busy={busy} label="Save" onClose={onClose} />
      </form>
    </Modal>
  );
}

export function ReturnForm({ desk, loan, onClose }: FormProps & { loan: Loan }) {
  const [count, setCount] = useState(String(loan.quantity));
  const [outcome, setOutcome] = useState(loan.outcome);
  const [tried, setTried] = useState(false);
  const { busy, send } = useSending(onClose);
  const back = wholeFrom(count, 0);
  const short = back !== null && back < loan.quantity;
  const wrong = back === null || back > loan.quantity;
  return (
    <Modal open onClose={onClose} title={`${loan.item}, back to ${loan.lender}`}>
      <form noValidate className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (wrong || (short && !outcome.trim())) return;
        void send(() => desk.act(() => change('loans', loan, { returned: back, returned_on: getTodayIsoDate(), outcome: outcome.trim() }), 'Given back.'));
      }}>
        {loan.condition && <p className="border-l-2 border-[#292827]/30 pl-3 text-sm">When it was borrowed: {loan.condition}</p>}
        <Field label={`How many of ${loan.quantity} went back?`} error={tried && wrong && `A whole number, up to ${loan.quantity}.`}>
          <input inputMode="numeric" value={count} onChange={(event) => setCount(event.target.value)} className={FIELD_CLASS} />
        </Field>
        <Field label={short ? 'What happened to the rest?' : 'Anything broken or owed? (optional)'} error={tried && short && !outcome.trim() && 'Write what happened, and what you agreed with them.'}>
          <input value={outcome} maxLength={300} onChange={(event) => setOutcome(event.target.value)} className={FIELD_CLASS} />
        </Field>
        <Actions busy={busy} label="It is back" onClose={onClose} />
      </form>
    </Modal>
  );
}
