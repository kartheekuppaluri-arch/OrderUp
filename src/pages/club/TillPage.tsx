import { useState, type ReactNode } from 'react';
import { Download, Plus } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Docket, Status } from '@/components/club/till/Docket';
import { ExpenseForm, IncomeForm, LineForm, ReasonForm, RepaymentForm } from '@/components/club/till/forms';
import { useTill, type TillDesk } from '@/components/club/till/useTill';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/shared/Button';
import { ConfirmationDialog } from '@/components/shared/ConfirmationDialog';
import { removeBudgetLine, setOwnApproval } from '@/data-layer/till';
import { useClub } from '@/store/clubContext';
import { cn } from '@/utils/cn';
import { formatShortDate, getTodayIsoDate } from '@/utils/dateUtils';
import { downloadTextFile } from '@/utils/download';
import {
  budgets, debts, effectOf, expensesSheet, formatPaise, KIND_LABEL, ledgerSheet, owedFor, runningLedger, totals,
  type BudgetLine, type Expense, type LedgerEntry, type Till,
} from '@/utils/till';

const VIEWS = [
  { id: 'expenses', label: 'Expenses' },
  { id: 'owed', label: 'Owed' },
  { id: 'ledger', label: 'Ledger' },
  { id: 'budget', label: 'Budget' },
] as const;
const LIST = 'divide-y divide-dashed divide-[#292827]/25 border-y border-[#292827]/40';
const LINK = 'cursor-pointer text-left font-semibold text-[#292827] underline decoration-[#292827]/30 hover:text-[#B03227] max-lg:min-h-11';

/** What the club spent, owes and has. It writes money down and never moves it. */
export function TillPage() {
  const desk = useTill();
  const { till } = desk;
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState<'income' | null>(null);
  const view = VIEWS.find((one) => one.id === params.get('view'))?.id ?? 'expenses';
  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value === null) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };
  const open = (id: string) => set('expense', id);
  const chosen = till?.expenses.find((one) => one.id === params.get('expense'));
  const adding = params.get('new');

  return (
    <div>
      <PageHeader
        eyebrow="Money"
        title="The Till"
        description={till && !till.holder ? 'What you paid for the club, and whether you got it back.' : 'What came in, what was spent, and who is still owed. It writes money down and never moves it.'}
        actions={
          <>
            {till?.holder && <Button variant="outline" onClick={() => setForm('income')}>Money came in</Button>}
            <Button leftIcon={<Plus className="h-4 w-4" />} disabled={!till} onClick={() => set('new', '')}>Add an expense</Button>
          </>
        }
      />
      {desk.problem && (
        <div role="alert" className="mb-6 flex flex-wrap items-center gap-3 border-l-2 border-[#C83E32] pl-3 text-sm">
          <span>{desk.problem} {till ? 'What you see may be out of date.' : 'The Till needs a connection.'}</span>
          <Button variant="outline" size="sm" onClick={() => void desk.reload()}>Try again</Button>
        </div>
      )}
      {!till && !desk.problem && <p role="status" className="text-sm text-[#54514C]">Opening the Till</p>}

      {till && !till.holder && (
        till.expenses.length > 0
          ? <ExpenseList desk={desk} till={till} expenses={till.expenses} onOpen={open} />
          : <p className="max-w-prose text-sm text-[#54514C]">You have not sent in any expenses. When you pay for something the club needs, add it here with a photo of the receipt. Only you and the people with the Till key can see it.</p>
      )}

      {till?.holder && (
        <>
          <Totals till={till} />
          <div role="group" aria-label="View" className="my-6 inline-flex max-w-full overflow-x-auto rounded-[6px] border border-[#292827]/40 p-0.5">
            {VIEWS.map(({ id, label }) => (
              <button key={id} type="button" aria-pressed={view === id} onClick={() => set('view', id === 'expenses' ? null : id)}
                className={cn('min-h-9 cursor-pointer rounded-[4px] px-3.5 text-sm font-medium max-lg:min-h-11 sm:px-4', view === id ? 'bg-[#292827] text-[#F5EEDC]' : 'hover:bg-[#EAE0C8]')}>
                {label}
              </button>
            ))}
          </div>
          {view === 'expenses' && <Expenses desk={desk} till={till} onOpen={open} />}
          {view === 'owed' && <Owed desk={desk} till={till} onOpen={open} />}
          {view === 'ledger' && <Ledger desk={desk} till={till} onOpen={open} />}
          {view === 'budget' && <Budget desk={desk} till={till} />}
          <OwnApproval desk={desk} till={till} />
        </>
      )}

      {till && adding !== null && <ExpenseForm desk={desk} event={adding} onClose={() => set('new', null)} />}
      {till && form === 'income' && <IncomeForm desk={desk} onClose={() => setForm(null)} />}
      {till && chosen && <Docket key={chosen.id} desk={desk} expense={chosen} onClose={() => set('expense', null)} onOpen={open} />}
    </div>
  );
}

function Totals({ till }: { till: Till }) {
  const all = totals(till.entries);
  const waiting = till.expenses.filter((one) => one.status === 'submitted').reduce((total, one) => total + one.amount_paise, 0);
  const rows: Array<[string, number, string]> = [
    ['In the Till', all.inTill, 'what came in, less what was paid out'],
    ['Came in', all.cameIn, ''],
    ['Spent', all.spent, 'approved expenses'],
    ['Still owed', all.owed, 'to people who paid themselves'],
    ['Waiting', waiting, 'not approved yet, and not counted above'],
  ];
  return (
    <dl className="grid grid-cols-2 border-y border-[#292827] sm:grid-cols-5 sm:divide-x sm:divide-dashed sm:divide-[#292827]/30">
      {rows.map(([name, amount, hint], index) => (
        <div key={name} className={cn('py-3 sm:px-4 sm:first:pl-0', index === 0 && 'max-sm:col-span-2')}>
          <dt className="text-sm font-semibold">{name}</dt>
          <dd className={cn('mt-1 font-mono text-xl tabular-nums', amount < 0 && 'text-[#B03227]')}>{formatPaise(amount)}</dd>
          {hint && <dd className="mt-0.5 text-xs text-[#54514C]">{hint}</dd>}
        </div>
      ))}
    </dl>
  );
}

function ExpenseList({ desk, till, expenses, onOpen }: { desk: TillDesk; till: Till; expenses: Expense[]; onOpen: (id: string) => void }) {
  return (
    <ul className={LIST}>
      {expenses.map((expense) => (
        <li key={expense.id} className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1.5 py-3">
          <div className="min-w-0 flex-1 basis-56">
            <button type="button" onClick={() => onOpen(expense.id)} className={cn(LINK, 'break-words')}>{expense.description}</button>
            <p className="text-xs text-[#54514C]">
              {[`No. ${expense.number}`, expense.from_club ? 'The club' : desk.person(expense.member_id), desk.event(expense.project_id),
                formatShortDate(expense.spent_on), expense.receipts.length === 0 && 'no receipt'].filter(Boolean).join(' · ')}
            </p>
          </div>
          <div className="flex items-center justify-between gap-5 max-sm:w-full">
            <Status expense={expense} owed={owedFor(expense.id, till.entries)} />
            <span className="min-w-24 text-right font-mono text-sm tabular-nums">{formatPaise(expense.amount_paise)}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

interface ViewProps {
  desk: TillDesk;
  till: Till;
  onOpen: (id: string) => void;
}
const Heading = ({ children, action }: { children: ReactNode; action?: ReactNode }) => (
  <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
    <h2 className="font-editorial text-2xl">{children}</h2>
    {action}
  </div>
);
const SaveSheet = ({ name, text }: { name: string; text: () => string }) => (
  <Button variant="outline" size="sm" leftIcon={<Download className="h-3.5 w-3.5" />}
    onClick={() => downloadTextFile(`${name}-${getTodayIsoDate()}.csv`, text(), 'text/csv;charset=utf-8')}>
    Save as spreadsheet
  </Button>
);

function Expenses({ desk, till, onOpen }: ViewProps) {
  const club = useClub()!;
  const [search, setSearch] = useState('');
  const waiting = till.expenses.filter((one) => one.status === 'submitted').reverse();
  const words = search.trim().toLowerCase();
  const others = till.expenses.filter((one) => one.status !== 'submitted' && (!words ||
    [one.number, one.description, one.vendor, desk.person(one.member_id), desk.event(one.project_id)].join(' ').toLowerCase().includes(words)));
  return (
    <div className="space-y-9">
      <section>
        <Heading>Waiting for approval</Heading>
        {waiting.length > 0
          ? <ExpenseList desk={desk} till={till} expenses={waiting} onOpen={onOpen} />
          : <p className="text-sm text-[#54514C]">Nothing is waiting. Expenses people send in appear here.</p>}
      </section>
      {till.expenses.length > waiting.length && (
        <section>
          <Heading action={<SaveSheet name={`${club.slug}-expenses`} text={() => expensesSheet(till, desk)} />}>Decided</Heading>
          <label className="mb-3 block max-w-sm">
            <span className="sr-only">Search decided expenses</span>
            <input type="search" placeholder="Search by person, shop, event or number" value={search} onChange={(event) => setSearch(event.target.value)}
              className="min-h-11 w-full rounded-[5px] border border-[#292827]/40 bg-[#FAF6EC] px-3 text-sm" />
          </label>
          {others.length > 0 ? <ExpenseList desk={desk} till={till} expenses={others} onOpen={onOpen} /> : <p className="text-sm text-[#54514C]">Nothing matches.</p>}
        </section>
      )}
    </div>
  );
}

function Owed({ desk, till, onOpen }: ViewProps) {
  const club = useClub()!;
  const [paying, setPaying] = useState<{ expense: Expense; owed: number } | null>(null);
  const list = debts(till);
  const exception = till.own_approval && till.keyholders === 1;
  return (
    <section>
      <Heading>Who is owed what</Heading>
      {list.length === 0 && <p className="text-sm text-[#54514C]">Nobody is waiting for money.</p>}
      <div className="space-y-7">
        {list.map(({ member, owed, expenses }) => (
          <section key={member}>
            <h3 className="flex items-baseline justify-between gap-4 font-editorial text-xl">
              <span className="min-w-0 break-words">{desk.person(member)}</span>
              <span className="font-mono text-lg tabular-nums">{formatPaise(owed)}</span>
            </h3>
            <ul className={cn('mt-1.5', LIST)}>
              {expenses.map((one) => (
                <li key={one.expense.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 text-sm">
                  <button type="button" onClick={() => onOpen(one.expense.id)} className={cn(LINK, 'min-w-0 flex-1 basis-48 break-words')}>{one.expense.description}</button>
                  <span className="font-mono tabular-nums">{formatPaise(one.owed)}</span>
                  {(exception || ![one.expense.member_id, one.expense.submitted_by].includes(club.me.id))
                    ? <Button variant="outline" size="sm" onClick={() => setPaying(one)}>Record paying it back</Button>
                    : <span className="text-xs text-[#54514C]">Someone else has to settle this</span>}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {paying && <RepaymentForm desk={desk} expense={paying.expense} owed={paying.owed} onClose={() => setPaying(null)} />}
    </section>
  );
}

function Ledger({ desk, till, onOpen }: ViewProps) {
  const club = useClub()!;
  const [reversing, setReversing] = useState<LedgerEntry | null>(null);
  const rows = runningLedger(till.entries).reverse();
  if (rows.length === 0) return <p className="text-sm text-[#54514C]">Nothing is written down yet. Start with what the club has now, through “Money came in”.</p>;
  const amount = 'px-2 py-2.5 text-right font-mono tabular-nums whitespace-nowrap';
  return (
    <section>
      <Heading action={<SaveSheet name={`${club.slug}-ledger`} text={() => ledgerSheet(till, desk)} />}>Ledger</Heading>
      <p className="mb-3 max-w-prose text-sm text-[#54514C]">Nothing in here can be changed or removed. A mistake is put right by an entry that reverses it.</p>
      <div tabIndex={0} role="region" aria-label="Ledger" className="overflow-x-auto border-y border-[#292827]">
        <table className="w-full min-w-[44rem] text-left text-sm">
          <thead className="border-b border-[#292827]/50 text-xs">
            <tr>
              {['No.', 'Date', 'What'].map((name) => <th key={name} scope="col" className="px-2 py-2 font-semibold first:pl-0">{name}</th>)}
              {['Amount', 'Change in Till', 'Till after'].map((name) => <th key={name} scope="col" className="px-2 py-2 text-right font-semibold">{name}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-dashed divide-[#292827]/25">
            {rows.map(({ entry, after, reversedBy }) => {
              const original = till.entries.find((one) => one.id === entry.reverses_id);
              const change = effectOf(entry);
              return (
                <tr key={entry.id} className={cn('align-top', (reversedBy || original) && 'text-[#66625C]')}>
                  <td className="px-2 py-2.5 pl-0 font-mono text-xs">{entry.number}</td>
                  <td className="px-2 py-2.5 whitespace-nowrap">{formatShortDate(entry.happened_on)}</td>
                  <td className="px-2 py-2.5">
                    {entry.expense_id
                      ? <button type="button" onClick={() => onOpen(entry.expense_id!)} className={cn(LINK, 'break-words')}>{till.expenses.find((one) => one.id === entry.expense_id)?.description}</button>
                      : <span className="font-semibold break-words">{entry.text}</span>}
                    <span className="block text-xs text-[#54514C]">
                      {[original ? `Reverses entry ${original.number}` : KIND_LABEL[entry.kind],
                        entry.kind === 'expense' && !entry.from_club && `paid by ${desk.person(entry.member_id)}`,
                        entry.kind === 'repayment' && desk.person(entry.member_id),
                        entry.expense_id && (original || entry.kind === 'repayment') && entry.text,
                        desk.event(entry.project_id), `written by ${desk.person(entry.recorded_by)}`,
                        reversedBy && `reversed by entry ${reversedBy.number}`].filter(Boolean).join(' · ')}
                    </span>
                    {entry.kind === 'income' && !original && !reversedBy && (
                      <button type="button" onClick={() => setReversing(entry)} className="min-h-8 cursor-pointer text-xs font-semibold text-[#B03227] underline max-lg:min-h-11">
                        Reverse<span className="sr-only"> entry {entry.number}</span>
                      </button>
                    )}
                  </td>
                  <td className={cn(amount, reversedBy && 'line-through')}>{formatPaise(entry.amount_paise)}</td>
                  <td className={amount}>{change === 0 ? 'none' : `${change > 0 ? '+' : ''}${formatPaise(change)}`}</td>
                  <td className={cn(amount, 'pr-0')}>{formatPaise(after)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {reversing && <ReasonForm desk={desk} about={{ reverse: reversing }} onClose={() => setReversing(null)} />}
    </section>
  );
}

function Budget({ desk, till }: { desk: TillDesk; till: Till }) {
  const [form, setForm] = useState<{ line?: BudgetLine; project?: string | null } | null>(null);
  const [removing, setRemoving] = useState<BudgetLine | null>(null);
  const groups = budgets(till);
  const cell = 'py-2.5 pl-3 text-right font-mono tabular-nums whitespace-nowrap';
  const left = (paise: number) => (paise < 0 ? <span className="font-semibold text-[#B03227]">{formatPaise(-paise)} over</span> : formatPaise(paise));
  return (
    <section>
      <Heading action={<Button size="sm" variant="outline" onClick={() => setForm({})}>New budget line</Button>}>Budget</Heading>
      {groups.length === 0 && <p className="text-sm text-[#54514C]">No budget yet. Add a line for each thing an event will cost, and approved expenses are set against it.</p>}
      <div className="space-y-9">
        {groups.map((group) => (
          <section key={group.project ?? 'club'}>
            <h3 className="font-editorial text-xl break-words">{desk.event(group.project)}</h3>
            <div tabIndex={0} role="region" aria-label={`Budget of ${desk.event(group.project)}`} className="mt-1.5 overflow-x-auto border-y border-[#292827]/50">
              <table className="w-full text-sm">
                <thead className="text-xs">
                  <tr className="border-b border-[#292827]/30">
                    <th scope="col" className="py-2 text-left font-semibold">Line</th>
                    {['Planned', 'Spent', 'Left'].map((name) => <th key={name} scope="col" className="py-2 pl-3 text-right font-semibold">{name}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-dashed divide-[#292827]/25">
                  {group.lines.map(({ line, spent, left: rest }) => (
                    <tr key={line.id}>
                      <th scope="row" className="py-2.5 text-left font-normal">
                        <button type="button" onClick={() => setForm({ line })} className={cn(LINK, 'break-words')}>{line.name}<span className="sr-only">, change</span></button>
                        {!till.entries.some((entry) => entry.line_id === line.id) && (
                          <button type="button" onClick={() => setRemoving(line)} className="ml-3 cursor-pointer text-xs text-[#B03227] underline max-lg:min-h-11">
                            Remove<span className="sr-only"> {line.name}</span>
                          </button>
                        )}
                      </th>
                      <td className={cell}>{formatPaise(line.planned_paise)}</td>
                      <td className={cell}>{formatPaise(spent)}</td>
                      <td className={cell}>{left(rest)}</td>
                    </tr>
                  ))}
                  {group.unplanned !== 0 && (
                    <tr>
                      <th scope="row" className="py-2.5 text-left font-normal text-[#54514C]">Not on any line</th>
                      <td className={cell} /><td className={cell}>{formatPaise(group.unplanned)}</td><td className={cell} />
                    </tr>
                  )}
                </tbody>
                <tfoot className="border-t border-[#292827]/50 font-semibold">
                  <tr>
                    <th scope="row" className="py-2.5 text-left">Together</th>
                    <td className={cell}>{formatPaise(group.planned)}</td><td className={cell}>{formatPaise(group.spent)}</td><td className={cell}>{left(group.planned - group.spent)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            {group.waiting > 0 && <p className="mt-1.5 text-xs text-[#54514C]">{formatPaise(group.waiting)} more is waiting for approval and not counted here.</p>}
          </section>
        ))}
      </div>
      {form && <LineForm desk={desk} {...form} onClose={() => setForm(null)} />}
      <ConfirmationDialog open={removing !== null} onClose={() => setRemoving(null)} title="Remove this budget line?" description="Nothing was booked on it, so no money is affected."
        confirmLabel="Remove line" onConfirm={() => removing && void desk.act(() => removeBudgetLine(removing.id), 'Budget line removed.')} />
    </section>
  );
}

/** A club with one treasurer would be stuck with that person's own expenses. Only the owner may allow it. */
function OwnApproval({ desk, till }: { desk: TillDesk; till: Till }) {
  const club = useClub()!;
  if (club.me.role !== 'owner' || (till.keyholders > 1 && !till.own_approval)) return null;
  return (
    <section className="mt-12 max-w-prose border-t border-dashed border-[#292827]/40 pt-4">
      <h2 className="text-sm font-semibold">You are the only one with the Till key</h2>
      <p className="mt-1 text-sm text-[#54514C]">
        Nobody can approve their own expenses. Best is to give a second person the key, under People &amp; Access. If that is not possible, you can allow it for yourself. Each such expense is then marked for everyone with the key, now and later.
      </p>
      <label className="mt-2 inline-flex min-h-11 cursor-pointer items-center gap-3 text-sm">
        <input type="checkbox" checked={till.own_approval} className="h-4 w-4 accent-[#C83E32]"
          onChange={(event) => void desk.act(() => setOwnApproval(club.id, event.target.checked), event.target.checked ? 'Allowed, and written down.' : 'No longer allowed.')} />
        I may approve my own expenses
      </label>
    </section>
  );
}
