import { expect, it } from 'vitest';
import { blockers, compare, daysOut, isLate, keyName, method, searchBook, type Facts, type Handover, type Recipe, type RecipeOrder } from './recipes';

const order = (title: string, due_in: number | null, more: Partial<RecipeOrder> = {}): RecipeOrder =>
  ({ id: title, number: 1, title, description: '', priority: 'medium', due_in, served_in: due_in, excused: false, by: null, station: null, checks: [], waits_for: [], ...more });
const recipe = (facts: Partial<Facts> = {}, more: Partial<Recipe> = {}): Recipe => ({
  id: 'r', project_id: 'p', serves: 150, went_well: '', went_badly: '', next_time: '', closed_by: null, closed_at: '', reopened_at: null, revision: 1, ...more,
  facts: { name: 'HackNight', category: 'Event', description: '', start_date: '2027-02-01', deadline: '2027-02-02', location: null, leads: [], scrapped: 0, orders: [], sessions: [], places: [], borrowed: [], ...facts },
});

it('puts the work in the order it has to be done, with undated work last', () => {
  const { facts } = recipe({ orders: [order('Anything', null), order('Tidy', 1), order('Hall', -12), order('Posters', -1)] });
  expect(method(facts).map((one) => [one.when, one.orders[0].title])).toEqual([['12 days before', 'Hall'], ['1 day before', 'Posters'], ['Day 2', 'Tidy'], ['Any time', 'Anything']]);
  expect(daysOut(0)).toBe('On the first day');
});

it('calls work late only when its day had passed and nobody had said so in time', () => {
  expect(isLate(order('a', -3, { served_in: -2 }))).toBe(true);
  expect(isLate(order('a', -3, { served_in: -3 }))).toBe(false);
  expect(isLate(order('a', -3, { served_in: 1, excused: true }))).toBe(false);
  expect(isLate(order('a', null, { served_in: 1 }))).toBe(false);
});

it('finds an event by what happened at it, not only by its name', () => {
  const book = [recipe({ borrowed: [{ item: 'Projector', quantity: 1, lender: 'Library' }] }, { next_time: 'Two doors' }), recipe({ name: 'Diwali' })];
  expect(searchBook(book, 'projector library')).toEqual([book[0]]);
  expect(searchBook(book, 'two doors diwali')).toEqual([]);
  expect(searchBook(book, ' ')).toEqual(book);
});

it('compares two years, and mentions money only when it is given', () => {
  const [a, b] = [recipe({ orders: [order('Hall', -12)] }), recipe({}, { serves: null })];
  expect(compare(a, b).map((one) => one.label)).not.toContain('Spent');
  expect(compare(a, b)[0]).toEqual({ label: 'People who came', values: ['150', 'Not written down'] });
  expect(compare(a, b, () => '₹5').at(-1)).toEqual({ label: 'Spent', values: ['₹5', '₹5'] });
});

it('says what stops a handover, and lets keys end by themselves', () => {
  const handover = { ring: [{ kind: 'till', project_id: null, how_many: 1 }], missing: { orders: [], debts: 0, promises: 0 } } as unknown as Handover;
  expect(blockers(handover)).toEqual([]);
  expect(blockers({ ...handover, ring: [{ kind: 'orders', project_id: 'p', how_many: 2 }], missing: { orders: [{ id: 'a', title: 'x', offered: false }], debts: 2, promises: 1 } })).toHaveLength(4);
  expect(keyName({ kind: 'orders', how_many: 1 }, 'HackNight')).toBe('1 open order in HackNight');
});
