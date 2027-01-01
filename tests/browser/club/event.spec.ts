import { expect, test, type Page } from '@playwright/test';
import { clubWithOrder, deviceOf, joined } from './people';

const ticket = (page: Page, title: string) => page.locator('article').filter({ hasText: title });
const open = (page: Page, title: string) => page.getByRole('button', { name: title, exact: true }).first().click();
const close = (page: Page) => page.keyboard.press('Escape');
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true };

test('finished work goes over The Pass: sent back with a reason, then served', async ({ browser }) => {
  const club = await clubWithOrder();
  const [owner, maya] = await Promise.all([
    deviceOf(browser, club.owner),
    joined(club, 'Maya').then((who) => deviceOf(browser, who, PHONE)),
  ]);
  await Promise.all([owner, maya].map((page) => page.goto(`/k/${club.slug}/kitchen`)));
  await open(owner, 'Book the hall');
  await owner.getByLabel('Needs a second look before it is served').check();
  await close(owner);

  await ticket(maya, 'Book the hall').getByRole('button', { name: /^Mine/ }).click();
  await ticket(maya, 'Book the hall').getByRole('button', { name: 'Start cooking' }).click();
  await maya.getByRole('button', { name: /In Progress/ }).click();
  await ticket(maya, 'Book the hall').getByRole('button', { name: 'To The Pass' }).click();
  await expect(maya.getByRole('heading', { name: 'The Pass' })).toBeVisible();
  await expect(maya.getByRole('button', { name: /^Serve it/ })).toHaveCount(0);

  await owner.getByRole('button', { name: /^Send back/ }).click();
  await owner.getByLabel('What should change?').fill('The second floor, please');
  await owner.getByRole('dialog').getByRole('button', { name: 'Send back' }).click();
  await expect(owner.getByRole('heading', { name: 'The Pass' })).toHaveCount(0);

  await maya.getByRole('link', { name: 'Overview' }).last().click();
  await expect(maya.getByText('Olivia Owner sent Book the hall back from The Pass')).toBeVisible();
  await maya.getByRole('link', { name: 'Open', exact: true }).first().click();
  await expect(maya.getByRole('dialog')).toContainText('The second floor, please');
  await maya.getByRole('dialog').getByRole('button', { name: 'The Pass' }).click();
  await owner.getByRole('button', { name: /^Serve it/ }).click();
  await expect(maya.getByRole('dialog').getByRole('button', { name: 'Served' })).toHaveAttribute('aria-pressed', 'true');
});

test('a checklist, a comment and waiting on another order, seen by both at once', async ({ browser }) => {
  const club = await clubWithOrder();
  const change = (set: object) =>
    club.owner.db.rpc('apply_changes', { p_club: club.id, p_request: crypto.randomUUID(), p_changes: [{ entity: 'order', id: crypto.randomUUID(), op: 'create', set: { project_id: club.project, ...set } }] });
  await change({ title: 'Print posters' });
  const [owner, maya] = await Promise.all([deviceOf(browser, club.owner), joined(club, 'Maya').then((who) => deviceOf(browser, who))]);
  await Promise.all([owner, maya].map((page) => page.goto(`/k/${club.slug}/kitchen`)));

  await open(owner, 'Print posters');
  await owner.getByLabel('New checklist line').fill('Ask the press');
  await owner.getByLabel('New checklist line').press('Enter');
  await owner.getByLabel('Ask the press', { exact: true }).check();
  await owner.getByLabel('Add an order this one waits for').selectOption({ label: 'Book the hall' });
  await expect(ticket(maya, 'Print posters')).toContainText('1 of 1 done');
  await expect(ticket(maya, 'Print posters')).toContainText('Waits for Book the hall');

  // The other way round is not even offered
  await open(maya, 'Book the hall');
  await expect(maya.getByRole('dialog')).toContainText('Waiting for this one:');
  await maya.getByLabel('Write a comment').fill('The hall is free on Friday');
  await maya.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(maya.getByRole('dialog')).toContainText('The hall is free on Friday');
  await expect(maya.getByLabel('Write a comment')).toHaveValue('');

  await owner.getByRole('dialog').getByRole('button', { name: 'Book the hall', exact: true }).click();
  await expect(owner.getByRole('dialog')).toContainText('The hall is free on Friday');
  await expect(owner.getByLabel('Add an order this one waits for')).toHaveCount(0);
  await owner.getByRole('dialog').getByRole('button', { name: 'Served' }).click();
  await close(owner);
  await expect(ticket(owner, 'Print posters')).not.toContainText('Waits for');
  await expect(ticket(maya, 'Print posters')).not.toContainText('Waits for');
});

test('stations, promises and a burnt order with its ways out', async ({ browser }) => {
  const club = await clubWithOrder();
  const late = [{ entity: 'order', id: crypto.randomUUID(), op: 'create', set: { title: 'Find a sponsor', project_id: club.project, due_date: '2026-12-20' } }];
  await club.owner.db.rpc('apply_changes', { p_club: club.id, p_request: crypto.randomUUID(), p_changes: late });
  const maya = await joined(club, 'Maya');
  const owner = await deviceOf(browser, club.owner);
  await owner.goto(`/k/${club.slug}/settings`);
  await owner.getByLabel('New station').fill('Stage');
  await owner.getByLabel('New station').press('Enter');
  await owner.getByLabel(/Let people promise/).check();
  await expect(owner.getByRole('button', { name: 'Remove Stage' })).toBeVisible();
  await owner.getByRole('link', { name: 'Kitchen', exact: true }).first().click();
  await open(owner, 'Book the hall');
  await owner.getByLabel('Station', { exact: true }).selectOption({ label: 'Stage' });
  await close(owner);
  await expect(ticket(owner, 'Book the hall')).toContainText('Stage');
  await owner.getByLabel('Filter by station').selectOption({ label: 'Stage' });
  await expect(ticket(owner, 'Find a sponsor')).toHaveCount(0);

  const phone = await deviceOf(browser, maya, PHONE);
  await phone.goto(`/k/${club.slug}/kitchen`);
  const rescue = phone.getByRole('region', { name: 'Rescue these' });
  await expect(rescue).toContainText('nobody has it');
  await rescue.getByRole('button', { name: 'I\'ll take it' }).click();
  await rescue.getByRole('button', { name: 'Find a sponsor' }).click();
  await phone.getByLabel('If this burns, I will').fill('Pay for pizza');
  await phone.getByRole('button', { name: 'Promise', exact: true }).click();
  await expect(phone.getByText('A promise never involves money', { exact: false })).toBeVisible();
  await phone.getByLabel('If this burns, I will').fill('Stack the chairs');
  await phone.getByRole('button', { name: 'Promise', exact: true }).click();
  await expect(phone.getByText('If this burns: Stack the chairs')).toBeVisible();
  await close(phone);
  // A new date puts it out. Only those who plan the event are offered that
  await expect(rescue.getByRole('button', { name: 'New date' })).toHaveCount(0);
  await owner.getByLabel('Filter by station').selectOption('');
  const ownerRescue = owner.getByRole('region', { name: 'Rescue these' });
  await ownerRescue.getByLabel('New deadline for Find a sponsor').fill('2099-01-05');
  await ownerRescue.getByRole('button', { name: 'New date' }).click();
  await expect(ownerRescue).toHaveCount(0);
  await expect(rescue).toHaveCount(0);
});
