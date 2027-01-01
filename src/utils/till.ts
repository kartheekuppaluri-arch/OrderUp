/** The Till's arithmetic. Whole paise throughout, and every total is a sum over the ledger. */

export type ExpenseStatus = 'submitted' | 'approved' | 'rejected' | 'withdrawn';

export interface Expense {
  id: string;
  number: number;
  member_id: string;
  submitted_by: string;
  project_id: string | null;
  amount_paise: number;
  spent_on: string;
  description: string;
  vendor: string;
  /** Paid with the club's money, so nobody is owed anything. */
  from_club: boolean;
  receipts: string[];
  status: ExpenseStatus;
  decided_by: string | null;
  decided_at: string | null;
  decision_note: string;
  own_approval: boolean;
  revision: number;
  created_at: string;
}

export interface LedgerEntry {
  id: string;
  number: number;
  kind: 'income' | 'expense' | 'repayment';
  /** Below zero only when it reverses another entry. */
  amount_paise: number;
  from_club: boolean;
  happened_on: string;
  text: string;
  project_id: string | null;
  line_id: string | null;
  expense_id: string | null;
  member_id: string | null;
  reverses_id: string | null;
  recorded_by: string;
  created_at: string;
}

export interface BudgetLine {
  id: string;
  project_id: string | null;
  name: string;
  planned_paise: number;
  revision: number;
}

export interface Till {
  /** False: this holds the reader's own expenses and nothing else. */
  holder: boolean;
  own_approval: boolean;
  keyholders: number;
  expenses: Expense[];
  entries: LedgerEntry[];
  lines: BudgetLine[];
  events: Array<{ id: string; name: string; deleted: boolean }>;
  history: Array<{ id: number; about: string; text: string; actor_id: string | null; at: string }>;
}

const MOST_PAISE = 100_000_000_000;

/** "1,250.50" and "₹ 1250" become paise. Null when it is not an amount, or has parts of a paisa. */
export function parseRupees(text: string): number | null {
  const match = text.replace(/^\s*(?:₹|rs\.?|inr)/i, '').replaceAll(/[\s,]/g, '').match(/^(\d{1,9})(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  const paise = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return paise <= MOST_PAISE ? paise : null;
}

const parts = (paise: number) => {
  const size = Math.abs(paise);
  return { sign: paise < 0 ? '-' : '', rupees: Math.floor(size / 100), rest: String(size % 100).padStart(2, '0') };
};

/** ₹1,23,456.50. Whole rupees are written without paise. */
export function formatPaise(paise: number): string {
  const { sign, rupees, rest } = parts(paise);
  return `${sign}₹${rupees.toLocaleString('en-IN')}${rest === '00' ? '' : `.${rest}`}`;
}

/** 123456.50, for spreadsheets and for filling in a field again. */
export function plainRupees(paise: number): string {
  const { sign, rupees, rest } = parts(paise);
  return `${sign}${rupees}.${rest}`;
}

const sum = (entries: LedgerEntry[], of: (entry: LedgerEntry) => number = (entry) => entry.amount_paise) =>
  entries.reduce((total, entry) => total + of(entry), 0);
const costs = (entries: LedgerEntry[]) => entries.filter((entry) => entry.kind === 'expense');

/** What an entry does to the club's money. A cost someone else paid does nothing until it is paid back. */
export const effectOf = (entry: LedgerEntry): number => {
  if (entry.kind === 'income') return entry.amount_paise;
  return entry.kind === 'repayment' || entry.from_club ? 0 - entry.amount_paise : 0;
};
const debtOf = (entry: LedgerEntry): number => {
  if (entry.kind === 'repayment') return 0 - entry.amount_paise;
  return entry.kind === 'expense' && !entry.from_club ? entry.amount_paise : 0;
};

export function totals(entries: LedgerEntry[]) {
  return {
    inTill: sum(entries, effectOf),
    cameIn: sum(entries.filter((entry) => entry.kind === 'income')),
    spent: sum(costs(entries)),
    owed: sum(entries, debtOf),
  };
}

export const owedFor = (expense: string, entries: LedgerEntry[]): number =>
  sum(entries.filter((entry) => entry.expense_id === expense), debtOf);

/** Everyone who is owed something, most first. */
export function debts({ expenses, entries }: Till): Array<{ member: string; owed: number; expenses: Array<{ expense: Expense; owed: number }> }> {
  const people = new Map<string, Array<{ expense: Expense; owed: number }>>();
  for (const expense of expenses) {
    const owed = owedFor(expense.id, entries);
    if (owed > 0) people.set(expense.member_id, [...(people.get(expense.member_id) ?? []), { expense, owed }]);
  }
  return [...people]
    .map(([member, list]) => ({ member, expenses: list, owed: list.reduce((total, one) => total + one.owed, 0) }))
    .sort((a, b) => b.owed - a.owed);
}

/** The ledger in order, with what the Till held after each entry. */
export function runningLedger(entries: LedgerEntry[]): Array<{ entry: LedgerEntry; after: number; reversedBy: LedgerEntry | null }> {
  let after = 0;
  return [...entries]
    .sort((a, b) => a.number - b.number)
    .map((entry) => {
      after += effectOf(entry);
      return { entry, after, reversedBy: entries.find((one) => one.reverses_id === entry.id) ?? null };
    });
}

export interface BudgetGroup {
  /** Null for what belongs to no event. */
  project: string | null;
  lines: Array<{ line: BudgetLine; spent: number; left: number }>;
  planned: number;
  spent: number;
  /** Spent here without a budget line of this group. */
  unplanned: number;
  /** Sent in and not decided yet. Never mixed into what is spent. */
  waiting: number;
}

/**
 * Plan against reality, per event. A cost counts where its budget line is: one booked on a line of
 * the whole club counts there, so no cost is counted twice.
 */
export function budgets({ lines, entries, expenses }: Till): BudgetGroup[] {
  const home = (entry: LedgerEntry) => {
    const line = lines.find((one) => one.id === entry.line_id);
    return line ? line.project_id : entry.project_id;
  };
  const waiting = expenses.filter((expense) => expense.status === 'submitted');
  const places = new Set<string | null>([
    ...lines.map((line) => line.project_id),
    ...costs(entries).map(home),
    ...waiting.map((expense) => expense.project_id),
  ]);
  return [...places].map((project) => {
    const own = costs(entries).filter((entry) => home(entry) === project);
    const rows = lines
      .filter((line) => line.project_id === project)
      .map((line) => {
        const spent = sum(own.filter((entry) => entry.line_id === line.id));
        return { line, spent, left: line.planned_paise - spent };
      });
    const spent = sum(own);
    return {
      project,
      lines: rows,
      planned: rows.reduce((total, row) => total + row.line.planned_paise, 0),
      spent,
      unplanned: spent - rows.reduce((total, row) => total + row.spent, 0),
      waiting: waiting
        .filter((expense) => expense.project_id === project)
        .reduce((total, expense) => total + expense.amount_paise, 0),
    };
  });
}

/** Perhaps the same purchase sent in twice: the same amount within three days. */
export function looksLike(expense: Expense, others: Expense[]): Expense[] {
  const day = (one: Expense) => Date.parse(one.spent_on) / 86_400_000;
  return others.filter(
    (one) =>
      one.id !== expense.id &&
      (one.status === 'submitted' || one.status === 'approved') &&
      one.amount_paise === expense.amount_paise &&
      Math.abs(day(one) - day(expense)) <= 3,
  );
}

/** A spreadsheet runs text that starts like a formula, so such text is defused. */
const cell = (value: string | number | null) => {
  const text = String(value ?? '');
  const safe = typeof value === 'string' && /^[=+\-@\t\r]/.test(text) && !/^-?\d+\.\d\d$/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};
/** With a mark at the start that makes Excel read names in every script. */
export const sheet = (rows: Array<Array<string | number | null>>) =>
  `\uFEFF${rows.map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;

interface Names {
  person: (id: string | null) => string;
  event: (id: string | null) => string;
}

export const KIND_LABEL = { income: 'Came in', expense: 'Cost', repayment: 'Paid back' } as const;
export const STATUS_LABEL: Record<ExpenseStatus, string> = {
  submitted: 'Waiting for approval',
  approved: 'Approved',
  rejected: 'Rejected',
  withdrawn: 'Taken back',
};

export function ledgerSheet(till: Till, names: Names): string {
  const expenseNumber = (id: string | null) => till.expenses.find((one) => one.id === id)?.number ?? '';
  const entryNumber = (id: string | null) => till.entries.find((one) => one.id === id)?.number ?? '';
  return sheet([
    ['Entry', 'Date', 'Kind', 'What', 'Person', 'Event', 'Budget line', 'Expense', 'Paid by', 'Amount (INR)', 'Change in Till (INR)', 'Till after (INR)', 'Reverses entry', 'Recorded by'],
    ...runningLedger(till.entries).map(({ entry, after }) => [
      entry.number, entry.happened_on, KIND_LABEL[entry.kind], entry.text,
      entry.member_id ? names.person(entry.member_id) : '', entry.project_id ? names.event(entry.project_id) : '',
      till.lines.find((line) => line.id === entry.line_id)?.name ?? '', expenseNumber(entry.expense_id),
      entry.kind === 'expense' ? (entry.from_club ? 'The club' : 'A person') : '',
      plainRupees(entry.amount_paise), plainRupees(effectOf(entry)), plainRupees(after),
      entryNumber(entry.reverses_id), names.person(entry.recorded_by),
    ]),
  ]);
}

export function expensesSheet(till: Till, names: Names): string {
  return sheet([
    ['Expense', 'Date', 'What', 'Shop or vendor', 'Who paid', 'Event', 'Amount (INR)', 'Status', 'Decided by', 'Note', 'Paid back (INR)', 'Still owed (INR)', 'Receipts', 'Own approval'],
    ...[...till.expenses].reverse().map((one) => {
      const back = sum(till.entries.filter((entry) => entry.expense_id === one.id && entry.kind === 'repayment'));
      return [
        one.number, one.spent_on, one.description, one.vendor, one.from_club ? 'The club' : names.person(one.member_id),
        one.project_id ? names.event(one.project_id) : '', plainRupees(one.amount_paise), STATUS_LABEL[one.status],
        one.decided_by ? names.person(one.decided_by) : '', one.decision_note, plainRupees(back),
        plainRupees(owedFor(one.id, till.entries)), one.receipts.length, one.own_approval ? 'yes' : '',
      ];
    }),
  ]);
}
