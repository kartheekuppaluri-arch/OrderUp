import { useState, type ReactNode } from 'react';
import { Button } from '@/components/shared/Button';
import { ConfirmationDialog } from '@/components/shared/ConfirmationDialog';
import { FIELD_CLASS, LABEL_CLASS } from '@/components/shared/fieldStyles';
import { DialogActions, Modal } from '@/components/shared/Modal';
import { approveExpense, withdrawExpense } from '@/data-layer/till';
import { useClub } from '@/store/clubContext';
import { cn } from '@/utils/cn';
import { formatShortDate } from '@/utils/dateUtils';
import { formatPaise, looksLike, owedFor, STATUS_LABEL, type Expense, type LedgerEntry } from '@/utils/till';
import { ExpenseForm, ReasonForm, RepaymentForm } from './forms';
import { Receipt } from './Receipt';
import type { TillDesk } from './useTill';

export const STATUS_TONE: Record<Expense['status'], string> = {
  submitted: 'border-[#875C0C] text-[#875C0C]',
  approved: 'border-[#2F6F4E] text-[#22543A]',
  rejected: 'border-[#C83E32] text-[#9E2A20]',
  withdrawn: 'border-[#66625C] text-[#54514C]',
};
export const Status = ({ expense, owed }: { expense: Expense; owed: number }) => (
  <span className={cn('inline-block rounded-[3px] border px-2 py-0.5 text-xs font-semibold whitespace-nowrap', STATUS_TONE[expense.status])}>
    {expense.status === 'approved' && !expense.from_club ? (owed > 0 ? 'Approved, to be paid back' : 'Paid back') : STATUS_LABEL[expense.status]}
  </span>
);

/** One expense: the receipt, what was decided, and every rupee that followed from it. */
export function Docket({ desk, expense, onClose, onOpen }: { desk: TillDesk; expense: Expense; onClose: () => void; onOpen: (id: string) => void }) {
  const club = useClub()!;
  const till = desk.till!;
  const [step, setStep] = useState<'edit' | 'reject' | 'repay' | 'withdraw' | null>(null);
  const [reversing, setReversing] = useState<LedgerEntry | null>(null);
  const [line, setLine] = useState('');
  const [entryId] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);

  const owed = owedFor(expense.id, till.entries);
  const own = [expense.member_id, expense.submitted_by].includes(club.me.id);
  const exception = own && till.own_approval && till.keyholders === 1;
  const maySettle = till.holder && (!own || exception);
  const open = expense.status === 'submitted' || expense.status === 'rejected';
  const twins = till.holder && expense.status === 'submitted' ? looksLike(expense, till.expenses) : [];
  const lines = till.lines.filter((one) => one.project_id === null || one.project_id === expense.project_id);

  return (
    <>
      <Modal open={step === null && reversing === null} onClose={onClose} title={expense.description}
        subtitle={`Expense ${expense.number} · ${desk.event(expense.project_id)}`}>
        <div className="border border-l-[6px] border-[#2F4E6B] bg-[#E3EAF0] px-4 py-3 text-[#22394F]">
          <p className="font-mono text-3xl tabular-nums">{formatPaise(expense.amount_paise)}</p>
          <p className="mt-1 text-sm">
            Paid by {expense.from_club ? 'the club itself' : desk.person(expense.member_id)} on {formatShortDate(expense.spent_on)}
            {expense.vendor && ` at ${expense.vendor}`}
          </p>
        </div>
        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <Status expense={expense} owed={owed} />
          {owed > 0 && <span>{formatPaise(owed)} still owed</span>}
          {expense.own_approval && <span className="text-[#54514C]">Approved by the person who paid, as the only keyholder.</span>}
        </p>
        {twins.length > 0 && (
          <p className="mt-3 border-l-2 border-[#875C0C] pl-3 text-sm">
            Perhaps sent in twice: the same amount, within three days.{' '}
            {twins.map((twin) => (
              <button key={twin.id} type="button" onClick={() => onOpen(twin.id)} className="tap mr-2 cursor-pointer font-semibold text-[#B03227] underline">
                Expense {twin.number}
              </button>
            ))}
          </p>
        )}

        <h3 className="mt-5 mb-2 text-sm font-semibold">Receipts</h3>
        {expense.receipts.length === 0 ? (
          <p className="text-sm text-[#54514C]">None was added.</p>
        ) : (
          <div className="flex flex-wrap gap-3">
            {expense.receipts.map((path, index) => (
              <Receipt key={path} path={path} label={`Receipt ${index + 1}`} />
            ))}
          </div>
        )}

        <h3 className="mt-5 mb-2 text-sm font-semibold">Follow the money</h3>
        <Trail desk={desk} expense={expense} onReverse={maySettle ? setReversing : undefined} />

        {maySettle && expense.status === 'submitted' && lines.length > 0 && (
          <label className="mt-5 block">
            <span className={LABEL_CLASS}>Budget line</span>
            <select value={line} onChange={(event) => setLine(event.target.value)} className={FIELD_CLASS}>
              <option value="">None</option>
              {lines.map((one) => (
                <option key={one.id} value={one.id}>
                  {one.name}{one.project_id === null ? ' (whole club)' : ''}
                </option>
              ))}
            </select>
          </label>
        )}
        {till.holder && own && !exception && (open || owed > 0) && expense.status !== 'rejected' && (
          <p className="mt-5 text-sm text-[#54514C]">This is your own expense, so someone else with the Till key settles it.</p>
        )}

        <DialogActions>
          {own && open && (
            <>
              <Button variant="ghost" size="sm" onClick={() => setStep('withdraw')}>Take back</Button>
              <Button variant={expense.status === 'rejected' ? 'primary' : 'outline'} size="sm" onClick={() => setStep('edit')}>Correct it</Button>
            </>
          )}
          {maySettle && expense.status === 'submitted' && (
            <>
              <Button variant="outline" size="sm" onClick={() => setStep('reject')}>Reject</Button>
              <Button size="sm" loading={busy} onClick={async () => {
                setBusy(true);
                await desk.act(() => approveExpense(expense.id, expense.revision, line || null, entryId), `Expense ${expense.number} approved.`);
                setBusy(false);
              }}>
                Approve {formatPaise(expense.amount_paise)}
              </Button>
            </>
          )}
          {maySettle && owed > 0 && <Button size="sm" onClick={() => setStep('repay')}>Record paying it back</Button>}
          {!own && !maySettle && <Button variant="outline" size="sm" onClick={onClose}>Close</Button>}
        </DialogActions>
      </Modal>

      {step === 'edit' && <ExpenseForm desk={desk} expense={expense} onClose={() => setStep(null)} />}
      {step === 'reject' && <ReasonForm desk={desk} about={{ reject: expense }} onClose={() => setStep(null)} />}
      {step === 'repay' && <RepaymentForm desk={desk} expense={expense} owed={owed} onClose={() => setStep(null)} />}
      {reversing && <ReasonForm desk={desk} about={{ reverse: reversing }} onClose={() => setReversing(null)} />}
      <ConfirmationDialog open={step === 'withdraw'} onClose={() => setStep(null)} title="Take this expense back?"
        description="It stays on record as taken back, and nobody will pay it. You can send in a new one."
        confirmLabel="Take it back" onConfirm={() => void desk.act(() => withdrawExpense(expense.id), 'Expense taken back.')} />
    </>
  );
}

/** One thread from the receipt to the last repayment, readable as a plain list. */
function Trail({ desk, expense, onReverse }: { desk: TillDesk; expense: Expense; onReverse?: (entry: LedgerEntry) => void }) {
  const till = desk.till!;
  const entries = till.entries.filter((entry) => entry.expense_id === expense.id).sort((a, b) => a.number - b.number);
  const reversed = new Set(entries.map((entry) => entry.reverses_id));
  const steps: Array<{ id: string; at: string; text: ReactNode; note?: string; entry?: LedgerEntry }> = [
    { id: 'sent', at: expense.created_at, text: <>Sent in by {desk.person(expense.submitted_by)}</> },
    ...entries.map((entry) => {
      const original = entries.find((one) => one.id === entry.reverses_id);
      return {
        id: entry.id,
        at: entry.created_at,
        entry,
        note: original || entry.kind === 'repayment' ? entry.text : undefined,
        text: original ? (
          <>Entry {original.number} reversed by {desk.person(entry.recorded_by)}</>
        ) : entry.kind === 'expense' ? (
          <>Approved by {desk.person(entry.recorded_by)}: {formatPaise(entry.amount_paise)}{entry.from_club ? ' from the club’s money' : ` owed to ${desk.person(entry.member_id)}`}</>
        ) : (
          <>{formatPaise(entry.amount_paise)} paid back by {desk.person(entry.recorded_by)}</>
        ),
      };
    }),
  ];
  if (expense.status === 'rejected' && expense.decided_at && !entries.some((entry) => entry.created_at === expense.decided_at)) {
    steps.push({ id: 'no', at: expense.decided_at, text: <>Rejected by {desk.person(expense.decided_by)}</>, note: expense.decision_note });
  }
  if (expense.status === 'withdrawn') steps.push({ id: 'back', at: '9', text: 'Taken back' });
  steps.sort((a, b) => a.at.localeCompare(b.at));
  return (
    <ol className="ml-1.5 border-l-2 border-[#2F4E6B]">
      {steps.map(({ id, at, text, note, entry }) => (
        <li key={id} className="relative pb-3 pl-5 text-sm last:pb-0">
          <span aria-hidden="true" className="absolute top-1.5 -left-[6px] h-2.5 w-2.5 rounded-full border-2 border-[#2F4E6B] bg-[#FAF6EC]" />
          <span className={cn(entry && reversed.has(entry.id) && 'text-[#66625C] line-through')}>{text}</span>
          {note && <span className="block text-xs break-words text-[#54514C]">{note}</span>}
          <span className="block text-xs text-[#66625C]">
            {at !== '9' && formatShortDate(at.slice(0, 10))}
            {entry && ` · ledger entry ${entry.number}`}
          </span>
          {entry && onReverse && !entry.reverses_id && !reversed.has(entry.id) && (
            <button type="button" onClick={() => onReverse(entry)} className="min-h-8 cursor-pointer text-xs font-semibold text-[#B03227] underline max-lg:min-h-11">
              Reverse<span className="sr-only"> entry {entry.number}</span>
            </button>
          )}
        </li>
      ))}
    </ol>
  );
}
