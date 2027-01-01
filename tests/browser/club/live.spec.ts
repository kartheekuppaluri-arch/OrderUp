import { expect, test, type Page } from '@playwright/test';
import { clubWithOrder, deviceOf, joined } from './people';

const ticket = (page: Page, title: string) => page.locator('article').filter({ hasText: title });
/** Live updates of a page are on once it has joined the club's channel. */
const openLive = async (page: Page, path: string) => {
  const joined = page.waitForEvent('websocket').then((socket) =>
    socket.waitForEvent('framereceived', (frame) => /phx_reply.*"ok"/s.test(String(frame.payload))),
  );
  await page.goto(path);
  await joined;
};

test('a ticket moved on one phone moves on another within two seconds', async ({ browser }) => {
  const club = await clubWithOrder();
  const phone = { viewport: { width: 390, height: 844 }, hasTouch: true };
  const [a, b] = await Promise.all([deviceOf(browser, club.owner, phone), deviceOf(browser, await joined(club, 'Maya'), phone)]);
  await Promise.all([a, b].map((page) => openLive(page, `/k/${club.slug}/kitchen`)));
  await expect(ticket(b, 'Book the hall')).toBeVisible();
  // Past the extra look that follows a new connection, so only the live signal can bring the change
  await b.waitForTimeout(5000);
  const started = Date.now();
  await ticket(a, 'Book the hall').getByRole('button', { name: 'Start cooking' }).click();
  await expect(ticket(b, 'Book the hall')).toHaveCount(0, { timeout: 2000 });
  expect(Date.now() - started).toBeLessThan(2000);
  await b.getByRole('button', { name: /In Progress/ }).click();
  await expect(ticket(b, 'Book the hall')).toBeVisible();
});

test('Mine: the stub comes off for one person and everyone sees whose it is', async ({ browser }) => {
  const club = await clubWithOrder();
  const [maya, chitra] = await Promise.all(['Maya', 'Chitra'].map(async (name) => deviceOf(browser, await joined(club, name))));
  await Promise.all([maya, chitra].map((page) => openLive(page, `/k/${club.slug}/kitchen`)));
  const mine = (page: Page) => ticket(page, 'Book the hall').getByRole('button', { name: /^Mine/ });
  await expect(mine(maya)).toBeVisible();
  await expect(mine(chitra)).toBeVisible();
  await Promise.all([mine(maya).click(), mine(chitra).click({ timeout: 3000 }).catch(() => {})]);
  await expect(mine(maya)).toHaveCount(0);
  await expect(mine(chitra)).toHaveCount(0);
  const name = /Maya|Chitra/;
  await expect(maya.getByText(/took it first|is yours/).first()).toBeVisible();
  await maya.waitForTimeout(1000);
  const who = (await ticket(maya, 'Book the hall').innerText()).match(name)![0];
  await expect(ticket(chitra, 'Book the hall')).toContainText(who);
  // Only the winner can move it
  const [winner, other] = who === 'Maya' ? [maya, chitra] : [chitra, maya];
  await expect(ticket(winner, 'Book the hall').getByRole('combobox')).toBeVisible();
  await expect(ticket(other, 'Book the hall').getByRole('combobox')).toHaveCount(0);
  await winner.getByLabel('Only mine').check();
  await expect(ticket(winner, 'Book the hall')).toBeVisible();
});

test('an order given to someone waits for their answer, and both are told', async ({ browser }) => {
  const club = await clubWithOrder();
  const maya = await deviceOf(browser, await joined(club, 'Maya'));
  const owner = await deviceOf(browser, club.owner);
  await Promise.all([openLive(maya, `/k/${club.slug}`), openLive(owner, `/k/${club.slug}/kitchen`)]);
  const offer = async () => {
    await ticket(owner, 'Book the hall').getByRole('button', { name: 'Book the hall', exact: true }).click();
    await owner.getByRole('button', { name: 'Edit Order' }).click();
    const chef = owner.getByRole('combobox', { name: 'Assigned Chef' });
    await chef.selectOption((await chef.locator('option', { hasText: 'Maya' }).getAttribute('value'))!);
    await owner.getByRole('button', { name: 'Save Changes' }).click();
  };
  await offer();
  await expect(ticket(owner, 'Book the hall')).toContainText('Maya (offered)');
  // It appears without touching anything
  await expect(maya.getByText('Olivia Owner offers you Book the hall')).toBeVisible();
  await maya.getByRole('button', { name: 'Not me' }).click();
  await expect(maya.getByRole('heading', { name: 'For you' })).toHaveCount(0);
  await expect(ticket(owner, 'Book the hall')).toContainText('Unassigned');
  await owner.getByRole('link', { name: 'Overview' }).first().click();
  await expect(owner.getByText('Maya cannot take Book the hall')).toBeVisible();
  await owner.getByRole('button', { name: 'All right' }).click();
  await expect(owner.getByRole('heading', { name: 'For you' })).toHaveCount(0);

  await owner.getByRole('link', { name: 'Kitchen', exact: true }).first().click();
  await offer();
  await maya.getByRole('button', { name: 'Take it' }).click();
  await expect(ticket(owner, 'Book the hall')).toContainText('Maya');
  await expect(ticket(owner, 'Book the hall')).not.toContainText('offered');
  await owner.getByRole('link', { name: 'Overview' }).first().click();
  await owner.reload();
  await expect(owner.getByText('Maya took Book the hall.').first()).toBeVisible();
  await expect(owner.getByRole('heading', { name: 'For you' })).toHaveCount(0);
});
