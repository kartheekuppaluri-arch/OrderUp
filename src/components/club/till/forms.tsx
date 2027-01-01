import { useState, type FormEvent, type ReactNode } from 'react';
import { Camera, X } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { ERROR_CLASS, FIELD_CLASS, LABEL_CLASS } from '@/components/shared/fieldStyles';
import { DialogActions, Modal } from '@/components/shared/Modal';
import { messageOf } from '@/data-layer/errors';
import {
  dropReceipts, prepareReceipt, receiptPath, recordIncome, recordRepayment, rejectExpense, reverseEntry,
  saveBudgetLine, saveExpense, uploadReceipt,
} from '@/data-layer/till';
import { useClub } from '@/store/clubContext';
import { useKitchenStore } from '@/store/useKitchenStore';
import { getTodayIsoDate } from '@/utils/dateUtils';
import { formatPaise, parseRupees, plainRupees, type BudgetLine, type Expense, type LedgerEntry } from '@/utils/till';
import type { TillDesk } from './useTill';

const AMOUNT = 'Write an amount in rupees, such as 450 or 1,250.50.';
const MOST_RECEIPTS = 6;

export function Field({ label, error, hint, children }: { label: string; error?: string | false; hint?: string; children: ReactNode }) {
  return (
    <div>
      <label className="block">
        <span className={LABEL_CLASS}>{label}</span>
        {children}
      </label>
      {hint && !error && <p className="mt-1 text-xs text-[#54514C]">{hint}</p>}
      {error && <p role="alert" className={ERROR_CLASS}>{error}</p>}
    </div>
  );
}

function EventChoice({ value, onChange, club = 'No event, for the club itself' }: { value: string; onChange: (id: string) => void; club?: string }) {
  const projects = useKitchenStore((state) => state.projects);
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)} className={FIELD_CLASS}>
      <option value="">{club}</option>
      {projects.map((project) => (
        <option key={project.id} value={project.id}>
          {project.name}
        </option>
      ))}
    </select>
  );
}

const Money = ({ value, onChange }: { value: string; onChange: (text: string) => void }) => (
  <input inputMode="decimal" autoComplete="off" value={value} onChange={(event) => onChange(event.target.value)} className={`${FIELD_CLASS} font-mono`} />
);

const Actions = ({ busy, label, onClose }: { busy: boolean; label: string; onClose: () => void }) => (
  <DialogActions>
    <Button variant="outline" size="sm" onClick={onClose}>
      Cancel
    </Button>
    <Button type="submit" size="sm" loading={busy}>
      {label}
    </Button>
  </DialogActions>
);

/** Sends once at a time, and closes only when it worked, so nothing typed is lost. */
function useSending(onClose: () => void) {
  const [busy, setBusy] = useState(false);
  return {
    busy,
    send: async (work: () => Promise<boolean>) => {
      if (busy) return;
      setBusy(true);
      const worked = await work();
      setBusy(false);
      if (worked) onClose();
    },
  };
}

interface FormProps {
  desk: TillDesk;
  onClose: () => void;
}

interface Attached {
  path: string;
  /** Null once the club has it. */
  file: Blob | null;
  name: string;
}

export function ExpenseForm({ desk, expense, event, onClose }: FormProps & { expense?: Expense; event?: string }) {
  const club = useClub()!;
  const holder = desk.till?.holder ?? false;
  const [id] = useState(() => expense?.id ?? crypto.randomUUID());
  const [amount, setAmount] = useState(expense ? plainRupees(expense.amount_paise) : '');
  const [what, setWhat] = useState(expense?.description ?? '');
  const [vendor, setVendor] = useState(expense?.vendor ?? '');
  const [on, setOn] = useState(expense?.spent_on ?? getTodayIsoDate());
  const [project, setProject] = useState(expense ? (expense.project_id ?? '') : (event ?? ''));
  const [payer, setPayer] = useState(expense ? (expense.from_club ? 'club' : expense.member_id) : club.me.id);
  const [files, setFiles] = useState<Attached[]>(() =>
    (expense?.receipts ?? []).map((path, index) => ({ path, file: null, name: `Receipt ${index + 1}` })),
  );
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const { busy, send } = useSending(onClose);
  const paise = parseRupees(amount);

  const attach = async (picked: FileList | null) => {
    setFileProblem(null);
    for (const one of [...(picked ?? [])].slice(0, MOST_RECEIPTS - files.length)) {
      try {
        const file = await prepareReceipt(one);
        setFiles((list) => [...list, { path: receiptPath(club.id, club.me.id, id, file), file, name: one.name }]);
      } catch (error) {
        setFileProblem(messageOf(error));
      }
    }
  };

  const submit = (pressed: FormEvent) => {
    pressed.preventDefault();
    setTried(true);
    if (!paise || !what.trim() || !on || on > getTodayIsoDate()) return;
    void send(async () => {
      const worked = await desk.act(async () => {
        for (const one of files) {
          if (!one.file) continue;
          await uploadReceipt(one.path, one.file);
          one.file = null;
        }
        await saveExpense(club.id, id, {
          member_id: expense?.member_id ?? (payer === 'club' ? club.me.id : payer),
          project_id: project || null, amount_paise: paise, spent_on: on, description: what.trim(),
          vendor: vendor.trim(), from_club: payer === 'club', receipts: files.map((one) => one.path),
        }, expense?.revision ?? null);
      }, 'Sent in. Someone with the Till key looks at it next.');
      const gone = (expense?.receipts ?? []).filter((path) => !files.some((one) => one.path === path));
      if (worked) void dropReceipts(gone).catch(() => {});
      return worked;
    });
  };

  const payers = club.people.filter((person) => person.status === 'active');
  return (
    <Modal open onClose={onClose} title={expense ? `Correct expense ${expense.number}` : 'Add an expense'}
      subtitle="You and the people with the Till key can see this. Nobody else.">
      <form onSubmit={submit} noValidate className="space-y-4">
        {expense?.status === 'rejected' && (
          <p className="border-l-2 border-[#C83E32] pl-3 text-sm">
            <strong className="font-semibold">Rejected:</strong> {expense.decision_note}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount in rupees" error={tried && !paise && AMOUNT}>
            <Money value={amount} onChange={setAmount} />
          </Field>
          <Field label="Day you paid" error={tried && (!on || on > getTodayIsoDate()) && 'Choose today or an earlier day.'}>
            <input type="date" value={on} max={getTodayIsoDate()} onChange={(change) => setOn(change.target.value)} className={FIELD_CLASS} />
          </Field>
        </div>
        <Field label="What was it for?" error={tried && !what.trim() && 'Say what it was for.'}>
          <input value={what} maxLength={200} onChange={(change) => setWhat(change.target.value)} className={FIELD_CLASS} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Shop or vendor (optional)">
            <input value={vendor} maxLength={120} onChange={(change) => setVendor(change.target.value)} className={FIELD_CLASS} />
          </Field>
          <Field label="Event">
            <EventChoice value={project} onChange={setProject} />
          </Field>
        </div>
        {holder && !expense && (
          <Field label="Who paid?" hint={payer === 'club' ? 'Nobody will be owed anything.' : 'This person will be owed the money once it is approved.'}>
            <select value={payer} onChange={(change) => setPayer(change.target.value)} className={FIELD_CLASS}>
              {payers.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.id === club.me.id ? `${person.name} (you)` : person.name}
                </option>
              ))}
              <option value="club">The club&apos;s own money</option>
            </select>
          </Field>
        )}
        <fieldset>
          <legend className={LABEL_CLASS}>Receipts</legend>
          {files.length > 0 && (
            <ul className="mb-2 divide-y divide-dashed divide-[#292827]/25 border-y border-[#292827]/25">
              {files.map((one) => (
                <li key={one.path} className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate">{one.name}</span>
                  <button type="button" aria-label={`Remove ${one.name}`} className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center"
                    onClick={() => setFiles(files.filter((other) => other !== one))}>
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {files.length < MOST_RECEIPTS && (
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[6px] border border-dashed border-[#292827]/60 px-4 text-sm font-medium focus-within:outline-2 focus-within:outline-[#C83E32] hover:bg-[#EAE0C8]">
              <Camera className="h-4 w-4" aria-hidden="true" />
              Add a photo or PDF
              <input type="file" multiple accept="image/*,application/pdf" className="sr-only"
                onChange={(change) => {
                  void attach(change.target.files);
                  change.target.value = '';
                }} />
            </label>
          )}
          {files.length === 0 && <p className="mt-1 text-xs text-[#54514C]">Without one, whoever approves this has to take your word for it.</p>}
          {fileProblem && <p role="alert" className={ERROR_CLASS}>{fileProblem}</p>}
        </fieldset>
        <Actions busy={busy} label="Send in" onClose={onClose} />
      </form>
    </Modal>
  );
}

export function IncomeForm({ desk, onClose }: FormProps) {
  const club = useClub()!;
  const [id] = useState(() => crypto.randomUUID());
  const [amount, setAmount] = useState('');
  const [from, setFrom] = useState('');
  const [on, setOn] = useState(getTodayIsoDate());
  const [project, setProject] = useState('');
  const [tried, setTried] = useState(false);
  const { busy, send } = useSending(onClose);
  const paise = parseRupees(amount);
  return (
    <Modal open onClose={onClose} title="Money came in" subtitle="Only write down money the club really has. This records it and moves nothing.">
      <form noValidate className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (paise && from.trim() && on) void send(() => desk.act(() => recordIncome(club.id, id, paise, on, from.trim(), project || null), 'Written into the ledger.'));
      }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount in rupees" error={tried && !paise && AMOUNT}>
            <Money value={amount} onChange={setAmount} />
          </Field>
          <Field label="Day it arrived" error={tried && !on && 'Choose a day.'}>
            <input type="date" value={on} max={getTodayIsoDate()} onChange={(event) => setOn(event.target.value)} className={FIELD_CLASS} />
          </Field>
        </div>
        <Field label="Where from?" hint="Such as ticket money, a college grant, or what was in the box to begin with." error={tried && !from.trim() && 'Say where it came from.'}>
          <input value={from} maxLength={200} onChange={(event) => setFrom(event.target.value)} className={FIELD_CLASS} />
        </Field>
        <Field label="Event">
          <EventChoice value={project} onChange={setProject} />
        </Field>
        <Actions busy={busy} label="Write it down" onClose={onClose} />
      </form>
    </Modal>
  );
}

export function RepaymentForm({ desk, expense, owed, onClose }: FormProps & { expense: Expense; owed: number }) {
  const [id] = useState(() => crypto.randomUUID());
  const [amount, setAmount] = useState(plainRupees(owed));
  const [on, setOn] = useState(getTodayIsoDate());
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const { busy, send } = useSending(onClose);
  const paise = parseRupees(amount);
  const fits = paise !== null && paise > 0 && paise <= owed;
  return (
    <Modal open onClose={onClose} title={`Pay back ${desk.person(expense.member_id)}`}
      subtitle={`Expense ${expense.number}: ${formatPaise(owed)} is still owed. Pay first, then write it down here.`}>
      <form noValidate className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (fits && on) void send(() => desk.act(() => recordRepayment(expense.id, id, paise, on, note.trim()), 'Written down as paid back.'));
      }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount in rupees" error={tried && !fits && `Write an amount up to ${formatPaise(owed)}.`}>
            <Money value={amount} onChange={setAmount} />
          </Field>
          <Field label="Day you paid" error={tried && !on && 'Choose a day.'}>
            <input type="date" value={on} max={getTodayIsoDate()} onChange={(event) => setOn(event.target.value)} className={FIELD_CLASS} />
          </Field>
        </div>
        <Field label="How (optional)" hint="Such as UPI or cash. Do not write account numbers here.">
          <input value={note} maxLength={200} onChange={(event) => setNote(event.target.value)} className={FIELD_CLASS} />
        </Field>
        <Actions busy={busy} label="I have paid this" onClose={onClose} />
      </form>
    </Modal>
  );
}

export function LineForm({ desk, line, project: start, onClose }: FormProps & { line?: BudgetLine; project?: string | null }) {
  const club = useClub()!;
  const [id] = useState(() => line?.id ?? crypto.randomUUID());
  const [name, setName] = useState(line?.name ?? '');
  const [amount, setAmount] = useState(line ? plainRupees(line.planned_paise) : '');
  const [project, setProject] = useState(line?.project_id ?? start ?? '');
  const [tried, setTried] = useState(false);
  const { busy, send } = useSending(onClose);
  const paise = parseRupees(amount);
  return (
    <Modal open onClose={onClose} title={line ? 'Change budget line' : 'New budget line'}>
      <form noValidate className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (paise !== null && name.trim()) {
          void send(() => desk.act(() => saveBudgetLine(club.id, id, name.trim(), paise, project || null, line?.revision ?? null), 'The budget is saved.'));
        }
      }}>
        {!line && (
          <Field label="Event">
            <EventChoice value={project} onChange={setProject} />
          </Field>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="What for?" error={tried && !name.trim() && 'Give it a name.'}>
            <input value={name} maxLength={80} placeholder="Food, Sound, Printing" onChange={(event) => setName(event.target.value)} className={FIELD_CLASS} />
          </Field>
          <Field label="Planned, in rupees" error={tried && paise === null && AMOUNT}>
            <Money value={amount} onChange={setAmount} />
          </Field>
        </div>
        <Actions busy={busy} label="Save" onClose={onClose} />
      </form>
    </Modal>
  );
}

/** Rejecting and reversing both need a reason that the person concerned will read. */
export function ReasonForm({ desk, about, onClose }: FormProps & { about: { reject: Expense } | { reverse: LedgerEntry } }) {
  const [id] = useState(() => crypto.randomUUID());
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const { busy, send } = useSending(onClose);
  const rejecting = 'reject' in about;
  const title = rejecting ? `Reject expense ${about.reject.number}` : `Reverse entry ${about.reverse.number}`;
  return (
    <Modal open onClose={onClose} title={title} maxWidthClass="max-w-md"
      subtitle={rejecting ? 'The person can correct it and send it in again.' : 'Both entries stay in the ledger, and together they count for nothing.'}>
      <form noValidate className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (!reason.trim()) return;
        void send(() => rejecting
          ? desk.act(() => rejectExpense(about.reject.id, about.reject.revision, reason.trim()), 'Expense rejected.')
          : desk.act(() => reverseEntry(about.reverse.id, id, reason.trim()), 'Entry reversed.'));
      }}>
        <Field label="Why?" error={tried && !reason.trim() && 'Say why.'}>
          <textarea value={reason} rows={3} maxLength={500} onChange={(event) => setReason(event.target.value)} className={FIELD_CLASS} />
        </Field>
        <Actions busy={busy} label={rejecting ? 'Reject expense' : 'Reverse entry'} onClose={onClose} />
      </form>
    </Modal>
  );
}
