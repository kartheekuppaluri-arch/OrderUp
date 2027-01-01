import { expect, type Page } from '@playwright/test';
import { clubWithOrder, deviceOf, joined, type TestClub, test } from './people';

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true };
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const here = (club: TestClub, path = '') => `/k/${club.slug}${path}`;
const row = (page: Page, text: string | RegExp) => page.getByRole('listitem').filter({ hasText: text });

async function write(club: TestClub, changes: object[]) {
  const { error } = await club.owner.db.rpc('apply_changes', { p_club: club.id, p_request: crypto.randomUUID(), p_changes: changes });
  if (error) throw error;
}
const order = (title: string, project: string, more: object = {}) => ({ entity: 'order', id: crypto.randomUUID(), op: 'create', set: { title, project_id: project, ...more } });

/** A finished event with its recipe, made the way the app makes it. */
async function closedEvent(club: TestClub) {
  const old = crypto.randomUUID();
  const [hall, posters] = [order('Book the big hall', old, { due_date: '2026-01-20' }), order('Hang the posters', old, { due_date: '2026-02-05' })];
  await write(club, [{ entity: 'project', id: old, op: 'create', set: { name: 'HackNight One', description: 'A night of making things.', category: 'Event', start_date: '2026-02-09', deadline: '2026-02-10', location: 'Main block' } }, hall, posters]);
  await club.owner.db.from('sessions').insert([
    { club_id: club.id, project_id: old, title: 'Doors open', starts_at: '2026-02-09T18:00:00+05:30', ends_at: '2026-02-09T19:00:00+05:30', place: 'Hall 2' },
    { club_id: club.id, project_id: old, title: 'Demos', starts_at: '2026-02-10T09:00:00+05:30', ends_at: '2026-02-10T11:00:00+05:30', place: 'Hall 2' }]);
  await write(club, [hall, posters].map(({ id }) => ({ entity: 'order', id, op: 'update', was: { status: 'todo' }, set: { status: 'served' } })));
  const { data, error } = await club.owner.db.rpc('close_event', { p_project: old, p_serves: 150, p_well: 'The demos.', p_badly: 'The queue at the door.', p_next: 'Open two doors, and book the hall a month earlier.' });
  if (error) throw error;
  return { project: old, recipe: data as string };
}

test('last orders: everything open is served, moved or scrapped, then the recipe is written', async ({ browser }) => {
  const club = await clubWithOrder('Book the hall');
  const next = crypto.randomUUID();
  await write(club, [{ entity: 'project', id: next, op: 'create', set: { name: 'Demo Day', start_date: '2027-05-01', deadline: '2099-05-02', description: '', category: 'Event' } },
    order('Thank the sponsor', club.project), order('Order the cake', club.project)]);
  const maya = await joined(club, 'Maya');
  const [page, member] = await Promise.all([deviceOf(browser, club.owner, PHONE), deviceOf(browser, maya)]);
  await member.goto(here(club, `/events/${club.project}/close`));
  await expect(member.getByText('The event lead closes an event')).toBeVisible();

  await page.goto(here(club, `/events/${club.project}`));
  await page.getByRole('link', { name: 'Last orders: close this event' }).click();
  await expect(page.getByRole('heading', { name: 'Still open (3)' })).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: 'Close the event' }).click();
  await expect(page.getByRole('alert').filter({ hasText: '3 orders are still open' })).toBeVisible();
  await page.getByRole('button', { name: /^Served.*Book the hall/ }).click();
  await page.getByLabel('Move Thank the sponsor to another event').selectOption('Demo Day');
  await page.getByRole('button', { name: /^Scrap.*Order the cake/ }).click();
  await page.getByRole('button', { name: 'Scrap it' }).click();
  await expect(page.getByRole('heading', { name: 'Nothing is open' })).toBeVisible();
  await page.getByLabel('How many came?').fill('150');
  await page.getByLabel('What should the next crew do differently?').fill('Open two doors.');
  await page.getByRole('button', { name: 'Close the event' }).click();

  await expect(page).toHaveURL(/\/recipes\//);
  await expect(page.getByText('Served 150 people')).toBeVisible();
  await expect(page.getByText('1 served, 1 scrapped.')).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(0);

  // Everyone reads it, and only whoever ran it changes the review
  await member.goto(here(club, '/recipes'));
  await member.getByLabel('Search the Recipe Book').fill('two doors');
  await member.getByRole('link', { name: /HackNight/ }).click();
  await expect(member.getByText('Open two doors.')).toBeVisible();
  await expect(member.getByRole('button', { name: 'Change the review' })).toHaveCount(0);
  await expect(member.getByRole('button', { name: 'Start again from this' })).toHaveCount(0);
});

test('a new committee starts last year\'s event again in one sitting, and the recipe stays as it was', async ({ browser }) => {
  const club = await clubWithOrder();
  const { recipe } = await closedEvent(club);
  const page = await deviceOf(browser, club.owner);
  await page.goto(here(club, `/recipes/${recipe}`));
  await expect(page.getByText('Open two doors, and book the hall a month earlier.')).toBeVisible();
  await page.getByRole('button', { name: 'Start again from this' }).click();
  await page.getByLabel('Name').fill('HackNight Two');
  await page.getByLabel('First day of the event').fill('2027-02-09');
  await expect(page.getByText('The first order is then due on 2027-01-20.')).toBeVisible();
  await page.getByRole('button', { name: 'Start the event' }).click();

  await expect(page.getByRole('heading', { name: 'HackNight Two' })).toBeVisible();
  await expect(page.getByText('They told you: Open two doors')).toBeVisible();
  await expect(page.getByText('Book the big hall').first()).toBeVisible();
  await expect(page.getByText('Doors open').first()).toBeVisible();
  await page.getByRole('link', { name: 'HackNight One, 2026' }).click();
  await expect(page.getByRole('link', { name: 'HackNight Two' })).toBeVisible();

  await page.getByRole('button', { name: 'Report for the college' }).click();
  const sheet = page.getByRole('dialog').getByRole('article');
  await expect(sheet).toContainText('150');
  await expect(sheet).toContainText('Doors open');
  await expect(sheet).not.toContainText('The queue at the door.');
  await expect(sheet).not.toContainText('Spent');
  await page.getByLabel('Include what it cost').check();
  await expect(sheet).toContainText('Spent');
});

test('the key ring: offered by name, accepted on another phone, and not finished while work has nobody', async ({ browser }) => {
  const club = await clubWithOrder('Return the speakers');
  const [lee, maya] = [await joined(club, 'Lee'), await joined(club, 'Maya')];
  const { error } = await club.owner.db.from('project_leads').insert({ club_id: club.id, project_id: club.project, member_id: lee.member });
  if (error) throw error;
  await club.owner.db.from('member_keys').insert({ club_id: club.id, member_id: lee.member, key: 'till' });
  const [page, phone] = await Promise.all([deviceOf(browser, club.owner), deviceOf(browser, maya, PHONE)]);

  await page.goto(here(club, '/people'));
  await page.getByRole('link', { name: 'Handover' }).click();
  await page.getByRole('button', { name: 'Start a handover' }).click();
  await page.getByRole('combobox', { name: 'Person' }).selectOption('Lee');
  await page.getByLabel(/^Note for the next person/).fill('Ask Ravi at the gate for the hall key.');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  const ring = page.getByRole('region', { name: 'Lee hands over' });
  await expect(ring.getByText('1 open order in the club has nobody.')).toBeVisible();
  await expect(ring.getByRole('button', { name: 'Finish the handover' })).toBeDisabled();
  await ring.getByLabel('Offer to somebody: Leads HackNight').selectOption('Maya');
  await expect(ring.getByText('Offered to Maya')).toBeVisible();

  await phone.goto(here(club));
  await phone.getByRole('link', { name: 'See what it is' }).click();
  await expect(phone.getByText('Ask Ravi at the gate')).toBeVisible();
  await expect(phone.getByText('hands over')).toHaveCount(0);
  expect(await overflow(phone)).toBeLessThanOrEqual(0);
  await phone.getByRole('button', { name: /^Accept.*Leads HackNight/ }).click();
  await expect(phone.getByText('Nothing is waiting for you here.')).toBeVisible();

  await expect(ring.getByText('now with Maya')).toBeVisible({ timeout: 15_000 });
  await phone.goto(here(club, '/kitchen'));
  await write(club, []);
  const { data } = await maya.db.rpc('get_kitchen', { p_slug: club.slug });
  const open = (data as { orders: Array<{ id: string }> }).orders[0];
  const taken = await maya.db.rpc('apply_changes', { p_club: club.id, p_request: crypto.randomUUID(), p_changes: [{ entity: 'order', id: open.id, op: 'update', was: { assignee_id: null }, set: { assignee_id: maya.member } }] });
  if (taken.error) throw taken.error;
  await expect(ring.getByRole('button', { name: 'Finish the handover' })).toBeEnabled({ timeout: 15_000 });
  await ring.getByRole('button', { name: 'Finish the handover' }).click();
  await expect(page.getByText('Nobody took these, so they end now: Till key.')).toBeVisible();
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Handed over' })).toContainText('Lee');
});

if (process.env.SHOTS) {
  test('pictures', async ({ browser }) => {
    const club = await clubWithOrder();
    const { recipe } = await closedEvent(club);
    const lee = await joined(club, 'Lee');
    await club.owner.db.from('project_leads').insert({ club_id: club.id, project_id: club.project, member_id: lee.member });
    await club.owner.db.from('member_keys').insert({ club_id: club.id, member_id: lee.member, key: 'till' });
    await club.owner.db.rpc('start_handover', { p_club: club.id, p_from: lee.member, p_id: crypto.randomUUID(), p_note: 'Ask Ravi at the gate for the hall key.' });
    for (const [name, options] of [['desk', { viewport: { width: 1280, height: 900 } }], ['phone', PHONE]] as const) {
      const page = await deviceOf(browser, club.owner, options);
      for (const [n, where] of ['/recipes', `/recipes/${recipe}`, `/events/${club.project}/close`, '/handover'].entries()) {
        await page.goto(here(club, where));
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${process.env.SHOTS}/${name}-${n}.png`, fullPage: true });
      }
    }
  });
}
