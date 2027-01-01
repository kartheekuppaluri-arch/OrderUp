import { expect, type Page } from '@playwright/test';
import { person } from '../../localSupabase';
import { clubWithOrder, device, deviceOf, joined, mailTo, test } from './people';

const ticket = (page: Page, title: string) => page.locator('article').filter({ hasText: title });
/** What happens when someone comes back to a tab they left open. */
const comeBack = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('focus')));
const noSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

test('from nothing to a club with two people on two devices', async ({ browser }) => {
  const olivia = await device(browser);
  const address = `olivia-${crypto.randomUUID().slice(0, 8)}@example.test`;

  // Olivia signs in with the link from her email, opens a club and plans an event
  await olivia.goto('/clubs');
  await olivia.getByLabel('Email').fill(address);
  await olivia.getByRole('button', { name: 'Email me a link' }).click();
  await expect(olivia.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  const phone = await device(browser);
  await phone.goto((await mailTo(address)).link.replace('http://localhost:5173', 'http://localhost:4317'));
  await phone.getByRole('button', { name: 'Sign in' }).click();
  await phone.getByLabel('Club name').fill('Robotics & AI Club');
  await expect(phone.getByLabel('Address')).toHaveValue('robotics-ai-club');
  const slug = `robotics-${crypto.randomUUID().slice(0, 8)}`;
  await phone.getByLabel('Address').fill(slug);
  await phone.getByLabel('Your name').fill('Olivia');
  await phone.getByRole('button', { name: 'Open the kitchen' }).click();
  await expect(phone).toHaveURL(new RegExp(`/k/${slug}$`));
  await phone.getByRole('link', { name: 'Plan an event' }).click();
  await phone.getByRole('button', { name: 'New Project' }).click();
  const form = phone.getByRole('dialog');
  await form.getByLabel(/Project Name/i).fill('HackNight');
  await form.getByLabel(/Description/i).fill('Twelve hours of building');
  await form.getByLabel(/Category/i).fill('Event');
  await form.getByLabel(/Start Date/i).fill('2027-02-01');
  await form.getByLabel(/Deadline/i).fill('2099-02-02');
  await form.getByRole('button', { name: /Create Project/i }).click();
  await phone.keyboard.press('Escape');
  await phone.getByRole('link', { name: 'Kitchen', exact: true }).first().click();
  await phone.getByRole('button', { name: 'New Order' }).first().click();
  await phone.getByRole('dialog').getByLabel(/Order Title/i).fill('Order the pizza');
  await phone.getByRole('dialog').getByRole('button', { name: 'Create Order' }).click();
  // The number comes from the club, not from this browser
  await expect(ticket(phone, 'Order the pizza')).toContainText('ORD-1');

  // She makes an invitation link
  await phone.getByRole('link', { name: 'People & Access' }).click();
  await phone.getByRole('button', { name: 'Invite people' }).click();
  await phone.getByRole('button', { name: 'Make the link' }).click();
  const link = await phone.getByLabel('Invitation link').inputValue();

  // Maya opens it on her own device, signs in with the code and is in
  const maya = await device(browser);
  await maya.goto(link);
  await expect(maya.getByRole('heading', { name: 'Join Robotics & AI Club' })).toBeVisible();
  await maya.getByRole('button', { name: 'Sign in to join' }).click();
  const mayasAddress = `maya-${crypto.randomUUID().slice(0, 8)}@example.test`;
  await maya.getByLabel('Email').fill(mayasAddress);
  await maya.getByRole('button', { name: 'Email me a link' }).click();
  await maya.getByLabel('6-digit code').fill((await mailTo(mayasAddress)).code);
  await maya.getByRole('button', { name: 'Sign in' }).click();
  await maya.getByLabel('Your name in the club').fill('Maya');
  await maya.getByRole('button', { name: 'Join the kitchen' }).click();
  await expect(maya).toHaveURL(new RegExp(`/k/${slug}$`));

  // Both see the same order. Maya takes it and serves it; Olivia sees that when she comes back
  await maya.goto(`/k/${slug}/kitchen`);
  await ticket(maya, 'Order the pizza').getByRole('button', { name: 'Order the pizza', exact: true }).click();
  await maya.getByRole('button', { name: "I'll take it" }).click();
  await maya.getByRole('dialog').getByRole('button', { name: 'Served' }).click();
  await maya.keyboard.press('Escape');
  await maya.reload();
  await expect(ticket(maya, 'Order the pizza').getByRole('combobox')).toHaveValue('served');

  await phone.keyboard.press('Escape');
  await phone.getByRole('link', { name: 'Kitchen', exact: true }).first().click();
  await comeBack(phone);
  await expect(ticket(phone, 'Order the pizza').getByRole('combobox')).toHaveValue('served');
  await expect(ticket(phone, 'Order the pizza')).toContainText('Maya');
  await phone.getByRole('link', { name: 'Today' }).first().click();
  await expect(phone.getByText('By Maya.').first()).toBeVisible();

  // The link has been used up
  const stranger = await device(browser);
  await stranger.goto(link);
  await expect(stranger.getByText('This invitation has already been used')).toBeVisible();
});

test('two people change the same deadline: nobody is overwritten unasked', async ({ browser }) => {
  const club = await clubWithOrder();
  const [a, b] = await Promise.all([deviceOf(browser, club.owner), deviceOf(browser, club.owner)]);
  await Promise.all([a, b].map((page) => page.goto(`/k/${club.slug}/kitchen`)));
  const setDeadline = async (page: Page, date: string) => {
    await ticket(page, 'Book the hall').getByRole('button', { name: 'Book the hall', exact: true }).click();
    await page.getByRole('button', { name: 'Edit Order' }).click();
    await page.getByRole('dialog').getByLabel(/Deadline/).fill(date);
    await page.getByRole('button', { name: 'Save Changes' }).click();
  };
  await expect(ticket(b, 'Book the hall')).toBeVisible();
  // One of them has no connection for a moment, so neither sees what the other does
  await b.context().setOffline(true);
  const saved = a.waitForResponse((reply) => reply.url().endsWith('/rpc/apply_changes'));
  await setDeadline(a, '2099-03-01');
  expect((await saved).status()).toBe(204);

  await setDeadline(b, '2099-04-01');
  await b.context().setOffline(false);
  const question = b.getByRole('dialog', { name: 'Two people changed this at once' });
  await expect(question).toContainText('Deadline');
  await question.getByRole('button', { name: 'Use mine' }).click();
  await expect(question).toBeHidden();
  await comeBack(a);
  await expect(ticket(a, 'Book the hall')).toContainText(/1 Apr|Apr 1/);
});

test('without a connection, changes wait and say so', async ({ browser }) => {
  const club = await clubWithOrder();
  const page = await deviceOf(browser, club.owner);
  await page.goto(`/k/${club.slug}/kitchen`);
  await ticket(page, 'Book the hall').waitFor();
  await page.context().setOffline(true);
  await ticket(page, 'Book the hall').getByRole('combobox').selectOption('in-progress');
  await expect(page.getByRole('alert')).toContainText('1 change made here did not reach the others yet');
  await page.context().setOffline(false);
  await expect(page.getByText('The club cannot be reached')).toBeHidden();
  await page.reload();
  await expect(ticket(page, 'Book the hall').getByRole('combobox')).toHaveValue('in-progress');
});

test('a member is offered what they may do, and nothing else', async ({ browser }) => {
  const club = await clubWithOrder();
  const page = await deviceOf(browser, await joined(club, 'Chitra'), { viewport: { width: 375, height: 812 }, hasTouch: true });
  await page.goto(`/k/${club.slug}`);
  await expect(page.getByRole('heading', { name: 'Robotics Club' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New Project' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Delete project/ })).toHaveCount(0);
  await noSidewaysScroll(page);
  await page.goto(`/k/${club.slug}/kitchen`);
  await expect(ticket(page, 'Book the hall').getByRole('combobox')).toHaveCount(0);
  await ticket(page, 'Book the hall').getByRole('button', { name: 'Book the hall', exact: true }).click();
  await expect(page.getByText('Nobody has this yet')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);
  await page.goto(`/k/${club.slug}/people`);
  await expect(page.getByText('Chitra')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Invite people' })).toHaveCount(0);
  await noSidewaysScroll(page);
  await page.goto(`/k/${club.slug}/settings`);
  await expect(page.getByText('Only an organiser changes the closed dates.')).toBeVisible();
  await expect(page.getByText('Move a kitchen in')).toHaveCount(0);
  await noSidewaysScroll(page);
});

test('outsiders find nothing, signed in or not', async ({ browser }) => {
  const club = await clubWithOrder();
  const nobody = await device(browser);
  await nobody.goto(`/k/${club.slug}`);
  await expect(nobody.getByRole('heading', { name: 'Sign in to your kitchen' })).toBeVisible();
  const outsider = await deviceOf(browser, await person('Oscar'));
  await outsider.goto(`/k/${club.slug}`);
  await expect(outsider.getByRole('heading', { name: 'There is no kitchen here for you' })).toBeVisible();
  await expect(outsider.getByText('Robotics Club')).toHaveCount(0);
});

test('a group link: people wait at the door, and removing someone shuts it', async ({ browser }) => {
  const club = await clubWithOrder();
  const owner = await deviceOf(browser, club.owner);
  await owner.goto(`/k/${club.slug}/people`);
  await owner.getByRole('button', { name: 'Invite people' }).click();
  await owner.getByLabel(/A group chat/).check();
  await owner.getByRole('button', { name: 'Make the link' }).click();
  const link = await owner.getByLabel('Invitation link').inputValue();
  await owner.getByRole('button', { name: 'Done' }).click();

  const farah = await person('Farah');
  const page = await deviceOf(browser, farah);
  await page.goto(link);
  await page.getByLabel('Your name in the club').fill('Farah');
  await page.getByRole('button', { name: 'Ask to join' }).click();
  await expect(page.getByRole('heading', { name: 'Your request is in' })).toBeVisible();
  await page.goto(`/k/${club.slug}`);
  await expect(page.getByRole('heading', { name: 'There is no kitchen here for you' })).toBeVisible();

  await comeBack(owner);
  await expect(owner.getByText(farah.email)).toBeVisible();
  await owner.getByRole('button', { name: 'Let in' }).click();
  await owner.getByRole('button', { name: 'Manage Farah' }).click();
  await owner.getByLabel('HackNight').check();
  await expect(owner.getByText('Farah now leads HackNight.')).toBeVisible();
  await owner.getByLabel(/Sponsors/).check();
  await expect(owner.getByText('Farah now holds the Sponsors key.')).toBeVisible();

  await page.goto(`/k/${club.slug}/kitchen`);
  await expect(ticket(page, 'Book the hall').getByRole('combobox')).toBeVisible();
  await owner.getByRole('button', { name: 'Remove from club' }).click();
  await owner.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(owner.getByText('Farah was removed.')).toBeVisible();
  await comeBack(page);
  await expect(page.getByRole('heading', { name: 'There is no kitchen here for you' })).toBeVisible();
  await expect(page.getByText('Book the hall')).toHaveCount(0);
});

test('the kitchen kept in this browser moves in, once, and can be taken out', async ({ browser }) => {
  const club = await clubWithOrder();
  const page = await deviceOf(browser, club.owner);
  await page.goto(`/k/${club.slug}/settings`);
  const moveIn = async () => {
    await page.getByRole('button', { name: 'From this browser' }).click();
    await page.getByRole('button', { name: 'Move it in' }).click();
  };
  await moveIn();
  await expect(page.getByText(/^Moved in \d+ projects, \d+ orders/)).toBeVisible();
  await page.goto(`/k/${club.slug}/events`);
  await expect(page.getByRole('link', { name: /orders? served|of \d+ served/ }).nth(1)).toBeVisible();
  await page.goto(`/k/${club.slug}/settings`);
  await moveIn();
  await expect(page.getByText('Everything in there was already in this club.')).toBeVisible();
  await page.goto('/app');
  await expect(page.getByRole('heading', { name: 'VIT Tech Collective' })).toBeVisible();
});
