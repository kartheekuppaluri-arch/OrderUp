import { expect, it } from 'vitest';
import type { Order } from '@/types';
import { dueFollowUps, receivedFor, similarCompany, sponsorMoney, sponsorReport, standingOf, type Company, type Sponsorship, type SponsorPromise } from './sponsors';

const TODAY = '2027-01-10';
const order = (set: Partial<Order>) => ({ id: 'o', status: 'todo', dueDate: null, isBlocked: false, assigneeId: null, ...set }) as Order;
const promise = (set: Partial<SponsorPromise> = {}): SponsorPromise => ({ id: 'p', revision: 1, sponsorship_id: 's', order_id: 'o', text: 'Logo on the banner', due_on: null, proof: '', ...set });
const sponsorship = (set: Partial<Sponsorship> = {}): Sponsorship => ({
  id: 's', revision: 1, company_id: 'c', project_id: null, stage: 'pledged', package: '', estimated_paise: 1, pledged_paise: 100, in_kind: '',
  expected_on: null, owner_id: null, next_step: '', follow_up_on: null, lost_reason: '', ...set,
});
const company = (name: string): Company => ({ id: name, revision: 1, name, industry: '', website: '', notes: 'They argued about money' });

it('reads every promise off its order, and says why it is at risk', () => {
  const state = (set: Partial<Order>, more: Partial<SponsorPromise> = {}) => standingOf(promise(more), [order(set)], TODAY);
  expect(standingOf(promise(), [], TODAY)).toMatchObject({ state: 'at-risk', why: expect.stringContaining('deleted') });
  expect(state({ dueDate: '2027-01-09' })).toMatchObject({ state: 'at-risk', why: expect.stringContaining('Jan 9') });
  expect(state({ isBlocked: true }).state).toBe('at-risk');
  expect(state({ dueDate: '2027-02-01' }, { due_on: '2027-01-20' }).state).toBe('at-risk');
  expect(state({}, { due_on: '2027-01-09' }).state).toBe('at-risk');
  expect(state({ dueDate: TODAY }, { due_on: TODAY }).state).toBe('open');
  expect(state({ status: 'served', dueDate: '2026-01-01' }, { due_on: '2026-01-01' }).state).toBe('kept');
});

it('keeps hopes, pledges and money apart', () => {
  const sponsorships = [sponsorship(), sponsorship({ id: 't', stage: 'talking', estimated_paise: 700 }), sponsorship({ id: 'n', stage: 'declined', estimated_paise: 9000 })];
  const received = [{ sponsorship_id: 's', amount_paise: 60, on: TODAY }, { sponsorship_id: 's', amount_paise: -60, on: TODAY }, { sponsorship_id: 's', amount_paise: 40, on: TODAY }];
  expect(sponsorMoney({ sponsorships, received })).toEqual({ hopedFor: 700, pledged: 100, received: 40 });
  expect(receivedFor('s', received)).toBe(40);
});

it('lists follow-ups that are due, oldest first, and lets a no rest', () => {
  const list = [sponsorship({ id: 'a', follow_up_on: TODAY }), sponsorship({ id: 'b', follow_up_on: '2027-01-02' }),
    sponsorship({ id: 'c', follow_up_on: '2027-01-11' }), sponsorship({ id: 'd', follow_up_on: '2027-01-01', stage: 'declined' })];
  expect(dueFollowUps(list, TODAY).map((one) => one.id)).toEqual(['b', 'a']);
});

it('recognises a company under a slightly different name', () => {
  const known = [company('Acme Pvt. Ltd.'), company('Zephyr Cola')];
  expect(similarCompany('ACME', known)?.name).toBe('Acme Pvt. Ltd.');
  expect(similarCompany('Zephyr', known)).toBeUndefined();
  expect(similarCompany('The Company', known)).toBeUndefined();
});

it('the report has what they need and nothing internal', () => {
  const text = sponsorReport({
    club: 'Robotics Club', company: company('Acme'), sponsorship: sponsorship({ in_kind: '200 cans', next_step: 'Push harder', estimated_paise: 999900 }),
    event: 'HackNight', promises: [promise({ proof: 'instagram.com/p/1' }), promise({ id: 'q', order_id: 'x', text: 'Stall' })], orders: [order({ status: 'served' })], received: 12345,
  });
  expect(text).toContain('With thanks for ₹123.45 and 200 cans.');
  expect(text).toContain('- Logo on the banner: done (instagram.com/p/1)');
  expect(text).toContain('- Stall: not done yet');
  expect(text).not.toMatch(/argued|Push|9,999/);
});
