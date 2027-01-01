import { describe, expect, it } from 'vitest';
import {
  budgets, debts, effectOf, expensesSheet, formatPaise, ledgerSheet, looksLike, owedFor, parseRupees, plainRupees,
  runningLedger, totals, type Expense, type LedgerEntry, type Till,
} from './till';

let count = 0;
const entry = (set: Partial<LedgerEntry>): LedgerEntry => ({
  id: `l${++count}`, number: count, kind: 'expense', amount_paise: 100, from_club: false, happened_on: '2026-12-01',
  text: 'x', project_id: null, line_id: null, expense_id: null, member_id: null, reverses_id: null, recorded_by: 'olivia',
  created_at: '', ...set,
});
const expense = (set: Partial<Expense>): Expense => ({
  id: 'e1', number: 1, member_id: 'maya', submitted_by: 'maya', project_id: null, amount_paise: 100, spent_on: '2026-12-01',
  description: 'x', vendor: '', from_club: false, receipts: [], status: 'approved', decided_by: null, decided_at: null,
  decision_note: '', own_approval: false, revision: 1, created_at: '', ...set,
});
const till = (set: Partial<Till>): Till => ({
  holder: true, own_approval: false, keyholders: 2, expenses: [], entries: [], lines: [], events: [], history: [], ...set,
});
const names = { person: (id: string | null) => id ?? '', event: (id: string | null) => id ?? '' };

describe('amounts', () => {
  it('reads what people write, exactly', () => {
    expect(['450', '₹ 1,23,456.78', 'Rs. 10.5', '0.07', '1,250.00'].map(parseRupees)).toEqual([45000, 12345678, 1050, 7, 125000]);
    // 1.10 and 0.29 are the classic victims of decimal fractions
    expect([parseRupees('1.10'), parseRupees('0.29'), parseRupees('4.35')]).toEqual([110, 29, 435]);
    for (const text of ['', 'abc', '-5', '1.234', '1e5', '12.', '9999999999']) expect(parseRupees(text)).toBeNull();
  });
  it('writes them the Indian way', () => {
    expect([formatPaise(12345678), formatPaise(50), formatPaise(-10000)]).toEqual(['₹1,23,456.78', '₹0.50', '-₹100']);
    expect(plainRupees(-7)).toBe('-0.07');
  });
  it('survives there and back, for every paisa up to ten rupees', () => {
    for (let paise = 0; paise < 1000; paise++) expect(parseRupees(plainRupees(paise))).toBe(paise);
  });
});

describe('a busy ledger', () => {
  const entries = [
    entry({ kind: 'income', amount_paise: 1_000_003 }),
    entry({ expense_id: 'e1', member_id: 'maya', amount_paise: 45_050, project_id: 'fest', line_id: 'food' }),
    entry({ expense_id: 'e1', member_id: 'maya', kind: 'repayment', amount_paise: 20_000, project_id: 'fest' }),
    entry({ expense_id: 'e2', member_id: 'olivia', from_club: true, amount_paise: 99_999, project_id: 'fest' }),
    entry({ expense_id: 'e3', member_id: 'kabir', amount_paise: 7, line_id: 'all', project_id: 'fest' }),
  ];
  entries.push(entry({ ...entries[3], id: 'back', number: 6, amount_paise: -99_999, reverses_id: entries[3].id }));
  const full = till({
    entries,
    expenses: [expense({}), expense({ id: 'e2', from_club: true, status: 'rejected' }), expense({ id: 'e3', member_id: 'kabir' }),
      expense({ id: 'e4', status: 'submitted', project_id: 'fest', amount_paise: 500 })],
    lines: [{ id: 'food', project_id: 'fest', name: 'Food', planned_paise: 40_000, revision: 1 },
      { id: 'all', project_id: null, name: 'Tea', planned_paise: 1000, revision: 1 }],
  });

  it('adds up, with a reversed entry counting for nothing', () => {
    expect(totals(entries)).toEqual({ inTill: 980_003, cameIn: 1_000_003, spent: 45_057, owed: 25_057 });
    expect(owedFor('e1', entries)).toBe(25_050);
    expect(debts(full).map((one) => [one.member, one.owed])).toEqual([['maya', 25_050], ['kabir', 7]]);
  });
  it('every view reaches the same totals', () => {
    const all = totals(entries);
    expect(runningLedger(entries).at(-1)!.after).toBe(all.inTill);
    expect(debts(full).reduce((total, one) => total + one.owed, 0)).toBe(all.owed);
    expect(budgets(full).reduce((total, group) => total + group.spent, 0)).toBe(all.spent);
    const column = (text: string, name: string) => {
      const rows = text.slice(1).trim().split('\r\n').map((row) => row.split(','));
      const at = rows[0].indexOf(name);
      return rows.slice(1).reduce((total, row) => total + Math.round(Number(row[at]) * 100), 0);
    };
    expect(column(ledgerSheet(full, names), 'Change in Till (INR)')).toBe(all.inTill);
    expect(column(expensesSheet(full, names), 'Still owed (INR)')).toBe(all.owed);
  });
  it('keeps plan, spent and waiting apart', () => {
    const fest = budgets(full).find((group) => group.project === 'fest')!;
    expect(fest).toMatchObject({ planned: 40_000, spent: 45_050, unplanned: 0, waiting: 500 });
    expect(fest.lines[0].left).toBe(-5_050);
  });
  it('an own-money cost leaves the Till alone until it is paid back', () => {
    expect([effectOf(entries[1]), effectOf(entries[2]), effectOf(entries[3])]).toEqual([0, -20_000, -99_999]);
  });
});

it('spots what may be the same purchase twice', () => {
  const one = expense({ status: 'submitted' });
  const near = expense({ id: 'n', spent_on: '2026-12-03' });
  expect(looksLike(one, [one, near, expense({ id: 'f', spent_on: '2026-12-09' }), expense({ id: 'r', status: 'rejected' })])).toEqual([near]);
});

it('a description cannot run as a formula in a spreadsheet', () => {
  const text = expensesSheet(till({ expenses: [expense({ description: '=HYPERLINK("http://x","y")', vendor: 'A, "B"' })] }), names);
  expect(text).toContain(`"'=HYPERLINK(""http://x"",""y"")"`);
  expect(text).toContain('"A, ""B"""');
});
