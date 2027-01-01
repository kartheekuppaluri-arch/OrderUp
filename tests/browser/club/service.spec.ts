import { expect, test, type Page } from '@playwright/test';
import { clubWithOrder, deviceOf, joined } from './people';

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true };
const gone = (page: Page) => expect(page.getByRole('dialog')).toHaveCount(0);
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const at = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
const clock = (moment: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).format(new Date(moment));
const DAY = (offset: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(Date.now() + offset * 86_400_000);

test('the day by the hour: planned on a phone, clashes named, and a booking that needs proof', async ({ browser }) => {
  const club = await clubWithOrder();
  const maya = await joined(club, 'Maya');
  const [page, other] = await Promise.all([deviceOf(browser, club.owner, PHONE), deviceOf(browser, maya)]);
  const show = page.getByRole('region', { name: 'Run of show' });
  const places = page.getByRole('region', { name: 'Is the place booked?' });
  await page.goto(`/k/${club.slug}/events/${club.project}`);

  const addPart = async (title: string, from: string, to: string, place: string) => {
    await show.getByRole('button', { name: 'Add a part' }).click();
    await page.getByRole('textbox', { name: 'What' }).fill(title);
    await page.getByLabel('From').fill(from);
    await page.getByLabel('Until').fill(to);
    await page.getByLabel('Where (optional)').fill(place);
    await page.getByRole('button', { name: 'Save' }).click();
    await gone(page);
  };
  await addPart('Opening talk', '10:00', '11:00', 'Main hall');
  await addPart('Robot race', '10:30', '12:00', 'main hall');
  await expect(show.getByRole('listitem').filter({ hasText: 'Opening talk' }).first()).toContainText('Main hall is also used for "Robot race" then.');

  await places.getByRole('button', { name: 'Add a place' }).click();
  await page.getByLabel('Place', { exact: true }).fill('Main hall');
  await page.getByRole('combobox', { name: /^Where it stands/ }).selectOption('Asked, no answer yet');
  await page.getByRole('button', { name: 'Save' }).click();
  await gone(page);
  const ready = page.getByRole('region', { name: 'Is it ready?' }).getByRole('listitem').filter({ hasText: 'Is the place booked?' });
  await expect(ready).toContainText('Nobody there has said yes yet.');
  await places.getByRole('button', { name: 'Change Main hall' }).click();
  await page.getByRole('combobox', { name: /^Where it stands/ }).selectOption('Booked');
  await page.getByLabel('From').fill('10:15');
  await page.getByLabel('Until').fill('20:00');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Write who said yes, so nobody has to guess on the day.')).toBeVisible();
  await page.getByLabel('Who confirmed it, and how?').fill('Email from the estate office');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(ready).toContainText('Email from the estate office');
  await expect(show.getByRole('listitem').filter({ hasText: 'Opening talk' }).first()).toContainText('Main hall is not booked for all of this time.');
  expect(await overflow(page)).toBeLessThanOrEqual(0);

  // A member reads all of it and is offered no change
  await other.goto(`/k/${club.slug}/events/${club.project}`);
  const theirs = other.getByRole('region', { name: 'Run of show' });
  await expect(theirs.getByText('Robot race').first()).toBeVisible();
  await expect(theirs.getByRole('button')).toHaveCount(1); // only the Service screen
  await expect(other.getByRole('region', { name: 'Is the place booked?' }).getByRole('button')).toHaveCount(0);
});

test('running late on one phone moves the screen on the wall, and a lost connection says so', async ({ browser }) => {
  const club = await clubWithOrder();
  const maya = await joined(club, 'Maya');
  const row = (title: string, from: number, to: number) => ({ club_id: club.id, project_id: club.project, title, starts_at: at(from), ends_at: at(to), place: 'Stage', notes: title === 'Robot race' ? 'Lights down' : '' });
  const rows = [row('Opening talk', -20, 30), row('Robot race', 30, 60), row('Prizes', 60, 90)];
  await club.owner.db.from('sessions').insert(rows);
  const [owner, wall] = await Promise.all([deviceOf(browser, club.owner, PHONE), deviceOf(browser, maya)]);
  await wall.goto(`/k/${club.slug}`);
  await wall.getByRole('region', { name: 'Service today' }).getByRole('link', { name: 'Service screen' }).click();
  await expect(wall.getByRole('region', { name: 'Now' })).toContainText('Opening talk');
  await expect(wall.getByRole('region', { name: 'Next' })).toContainText(`Robot race${clock(rows[1].starts_at)}`);
  await expect(wall.getByRole('button', { name: 'Running late' })).toHaveCount(0);

  await owner.goto(`/k/${club.slug}/events/${club.project}/service`);
  await owner.getByRole('button', { name: 'Running late' }).click();
  await owner.getByLabel('By how much?').selectOption('15 minutes later');
  await owner.getByRole('button', { name: 'Move the day' }).click();
  const moved = clock(new Date(Date.parse(rows[1].starts_at) + 900_000).toISOString());
  await expect(wall.getByRole('region', { name: 'Next' })).toContainText(`Robot race${moved}`);
  expect(await overflow(owner)).toBeLessThanOrEqual(0);

  await wall.context().setOffline(true);
  await club.owner.db.from('sessions').update({ title: 'Prize giving' }).eq('title', 'Prizes').eq('club_id', club.id);
  await expect(wall.getByText('No connection. Times may have moved since it was lost.')).toBeVisible({ timeout: 40_000 });
  await expect(wall.getByRole('region', { name: 'Now' })).toContainText('Opening talk');
});

test('a borrowed thing finds its way back, and what is missing gets a word', async ({ browser }) => {
  const club = await clubWithOrder();
  const maya = await joined(club, 'Maya');
  const page = await deviceOf(browser, maya, PHONE);
  await page.goto(`/k/${club.slug}/borrowed`);
  await expect(page.getByText('Nothing is on loan.')).toBeVisible();
  await page.getByRole('button', { name: 'Write down a loan' }).click();
  await page.getByRole('textbox', { name: 'What' }).fill('Extension boards');
  await page.getByLabel('How many').fill('4');
  await page.getByLabel('From whom').fill('Physics lab');
  await page.getByLabel('Goes back on').fill(DAY(-1));
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Extension boards' })).toContainText('Late');
  await gone(page);
  await page.goto(`/k/${club.slug}`);
  await expect(page.getByRole('region', { name: 'Has to go back' })).toContainText('You have it.');
  await page.getByRole('link', { name: 'All loans' }).click();
  await page.getByRole('button', { name: /^It went back.*Extension boards/ }).click();
  await page.getByLabel('How many of 4 went back?').fill('3');
  await page.getByRole('button', { name: 'It is back' }).click();
  await expect(page.getByText('Write what happened, and what you agreed with them.')).toBeVisible();
  await page.getByLabel('What happened to the rest?').fill('One burnt out, we buy a new one');
  await page.getByRole('button', { name: 'It is back' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Extension boards' })).toContainText('3 of 4 back');
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

if (process.env.SHOTS) {
  test('pictures', async ({ browser }) => {
    const club = await clubWithOrder();
    const maya = await joined(club, 'Maya');
    const { db } = club.owner;
    const row = (title: string, from: number, to: number, more: object = {}) => ({ club_id: club.id, project_id: club.project, title, starts_at: at(from), ends_at: at(to), place: '', notes: '', lead_id: null, ...more });
    for (const one of [row('Opening talk', -20, 30, { place: 'Main hall', lead_id: maya.member, notes: 'Lights down, then the video' }), row('Robot race', 20, 60, { place: 'Main hall' }), row('Prizes', 60, 90, { place: 'Stage' })]) await db.from('sessions').insert(one);
    await db.from('bookings').insert({ club_id: club.id, project_id: club.project, place: 'Main hall', stage: 'confirmed', starts_at: at(-120), ends_at: at(300), capacity: 200, proof: 'Email from the estate office', access: 'Ramp on the east side' });
    await db.from('loans').insert({ club_id: club.id, project_id: club.project, item: 'Extension boards', quantity: 4, lender: 'Physics lab', due_on: DAY(-1), holder_id: maya.member });
    await db.from('orders').update({ due_date: DAY(-1) }).eq('club_id', club.id);
    for (const [name, options] of [['desk', { viewport: { width: 1280, height: 1000 } }], ['phone', PHONE]] as const) {
      const page = await deviceOf(browser, club.owner, options);
      for (const [n, where] of [`/events/${club.project}`, `/events/${club.project}/service`, ''].entries()) {
        await page.goto(`/k/${club.slug}${where}`);
        await page.getByText('HackNight').first().waitFor();
        await page.waitForTimeout(900);
        await page.screenshot({ path: `${process.env.SHOTS}/${name}-${n}.png`, fullPage: true });
      }
    }
  });
}
