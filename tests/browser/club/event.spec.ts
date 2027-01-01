import { expect, type Page } from '@playwright/test';
import { clubWithOrder, deviceOf, joined, test } from './people';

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

  await maya.getByRole('link', { name: 'Today' }).last().click();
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

const day = (offset: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(Date.now() + offset * 86_400_000);

/** An event two weeks away with work in every state. */
async function busyClub() {
  const club = await clubWithOrder();
  const [stage, food, event] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
  const ids: Record<string, string> = {};
  const order = (title: string, set: object = {}) => {
    ids[title] = crypto.randomUUID();
    return { entity: 'order', id: ids[title], op: 'create', set: { title, project_id: event, ...set } };
  };
  const changes = [
    { entity: 'station', id: stage, op: 'create', set: { name: 'Stage' } },
    { entity: 'station', id: food, op: 'create', set: { name: 'Food' } },
    { entity: 'project', id: event, op: 'create', set: { name: 'Winter Fest', description: 'Music, food and a cold evening', category: 'Festival', start_date: day(-10), deadline: day(14) } },
    order('Rent the speakers', { station_id: stage, due_date: day(-2) }),
    order('Print the programme', { station_id: stage, due_date: day(6) }),
    order('Order the samosas', { station_id: food, due_date: day(5), priority: 'high' }),
    order('Find two volunteers', { due_date: day(1) }),
    order('Thank the sponsors'),
  ];
  changes.push({ entity: 'link', id: crypto.randomUUID(), op: 'create', set: { order_id: ids['Print the programme'], waits_for: ids['Rent the speakers'] } } as never);
  const { error } = await club.owner.db.rpc('apply_changes', { p_club: club.id, p_request: crypto.randomUUID(), p_changes: changes });
  if (error) throw error;
  return { ...club, event };
}

test('a new member finds something to do on the first screen, and takes it', async ({ browser }) => {
  const club = await busyClub();
  const maya = await deviceOf(browser, await joined(club, 'Maya'), PHONE);
  await maya.goto(`/k/${club.slug}`);
  const hands = maya.getByRole('region', { name: 'On your hands' });
  await expect(hands).toContainText('Take one of these and it is yours');
  // In view without scrolling, soonest first
  const first = hands.getByRole('button', { name: /^Mine/ }).first();
  await expect(first).toBeInViewport();
  await expect(first).toHaveAccessibleName(/^Mine.*Rent the speakers$/);
  await first.click();
  await hands.getByRole('button', { name: /^Start.*Rent the speakers/ }).click();
  await hands.getByRole('button', { name: /^Done.*Rent the speakers/ }).click();
  await expect(hands.getByRole('button', { name: /^Done.*Rent the speakers/ })).toHaveCount(0);
  expect(await maya.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('the event page: prep sheet by station, and readiness with its evidence and a way on', async ({ browser }) => {
  const club = await busyClub();
  const owner = await deviceOf(browser, club.owner);
  await owner.goto(`/k/${club.slug}/events`);
  await owner.getByRole('link', { name: /Winter Fest/ }).click();
  await expect(owner.getByRole('region', { name: 'Stage' })).toContainText('hangs over, 1 waiting');
  await expect(owner.getByRole('region', { name: 'Food' })).toContainText('Order the samosas');
  const ready = owner.getByRole('region', { name: 'Is it ready?' });
  const question = (text: string) => ready.getByRole('listitem').filter({ hasText: text });
  await expect(question('Is everything still on time?')).toContainText('1 order past the deadline. Rent the speakers');
  await expect(question('Is someone leading it?')).toContainText('Not yet');
  await expect(question('Is there a place for it?')).toContainText('Not known');
  await question('Is everything still on time?').getByRole('link', { name: 'Rescue the first one' }).click();
  await owner.getByRole('dialog').getByRole('button', { name: 'Served' }).click();
  await owner.goBack();
  await expect(question('Is everything still on time?')).toContainText('Yes');
  await question('Is there a place for it?').getByRole('button', { name: 'Add the venue' }).click();
  await expect(owner.getByRole('dialog')).toBeVisible();
});

test('month and agenda, by keyboard, for everyone or only me', async ({ browser }) => {
  const club = await busyClub();
  const owner = await deviceOf(browser, club.owner);
  await owner.goto(`/k/${club.slug}/events?view=agenda`);
  await expect(owner.getByRole('heading', { name: 'From before today' })).toBeVisible();
  await expect(owner.getByText('The event itself').first()).toBeVisible();
  await owner.getByLabel('Only my orders').check();
  await expect(owner.getByRole('link', { name: 'Order the samosas' })).toHaveCount(0);
  await owner.getByLabel('Only my orders').uncheck();
  await owner.getByRole('button', { name: 'Month', exact: true }).press('Enter');
  const date = day(14);
  const turns = (Number(date.slice(0, 4)) - Number(day(0).slice(0, 4))) * 12 + Number(date.slice(5, 7)) - Number(day(0).slice(5, 7));
  for (let i = 0; i < turns; i++) await owner.getByRole('button', { name: 'Next month' }).press('Enter');
  await owner.getByRole('button', { name: /event Winter Fest/ }).press('Enter');
  await owner.getByRole('link', { name: 'Winter Fest' }).click();
  await expect(owner.getByRole('heading', { name: 'Winter Fest', level: 1 })).toBeVisible();
});

if (process.env.SHOTS) {
  test('pictures', async ({ browser }) => {
    const club = await busyClub();
    const who = await joined(club, 'Maya');
    for (const [name, options] of [['desk', { viewport: { width: 1280, height: 900 } }], ['phone', PHONE]] as const) {
      const page = await deviceOf(browser, who, options);
      for (const [n, at] of ['', `/events/${club.event}`, '/events', '/events?view=month', '/kitchen'].entries()) {
        await page.goto(`/k/${club.slug}${at}`);
        await page.getByRole('heading', { level: 1 }).waitFor();
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${process.env.SHOTS}/${name}-${n}.png`, fullPage: n === 1 });
      }
    }
  });
}
