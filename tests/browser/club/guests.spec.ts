import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium, expect, type Page } from '@playwright/test';
import pg from 'pg';
import { encode } from 'uqr';
import { localSupabase, visitor } from '../../localSupabase';
import { clubWithOrder, device, deviceOf, joined, type TestClub, test } from './people';

// One switch for the whole local database, so these take turns
test.describe.configure({ mode: 'serial' });
const switchTo = async (on: boolean) => {
  const database = new pg.Client({ connectionString: localSupabase().DB_URL });
  await database.connect();
  await database.query(`update private.switches set is_on = $1 where name = 'guests'`, [on]);
  await database.end();
};
test.beforeAll(() => switchTo(true));
test.afterAll(() => switchTo(false));

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true };
const gone = (page: Page) => expect(page.getByRole('dialog')).toHaveCount(0);
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const web = visitor();

async function openForm(club: TestClub, set: object = {}) {
  const { data, error } = await club.owner.db.from('guest_forms')
    .insert({ project_id: club.project, club_id: club.id, capacity: 50, contact: 'guests@example.test', is_open: true, ...set }).select('address').single();
  if (error) throw error;
  return data.address as string;
}
async function guest(address: string, name: string) {
  const token = `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll('-', '').slice(0, 40);
  const { error } = await web.rpc('sign_up', { p_address: address, p_name: name, p_email: `${token.slice(0, 9)}@example.test`, p_answers: {}, p_is_adult: true, p_token: token });
  if (error) throw error;
  return { token, code: ((await web.rpc('my_ticket', { p_token: token })).data as { code: string }).code };
}
async function doorPass(club: TestClub, label = 'Main door') {
  const { data, error } = await club.owner.db.rpc('make_door_pass', { p_project: club.project, p_label: label, p_hours: 4 });
  if (error) throw error;
  return (data as { token: string }).token;
}
/** A film of somebody holding a ticket in front of the camera. */
function film(text: string): string {
  const side = 480;
  const { data, size } = encode(text, { ecc: 'M', border: 4 });
  const light = Buffer.alloc(side * side, 90);
  const scale = Math.floor(300 / size);
  const from = Math.floor((side - size * scale) / 2);
  for (let y = 0; y < size * scale; y += 1) for (let x = 0; x < size * scale; x += 1) {
    light[(from + y) * side + from + x] = data[Math.floor(y / scale)][Math.floor(x / scale)] ? 30 : 220;
  }
  const frame = Buffer.concat([Buffer.from('FRAME\n'), light, Buffer.alloc((side * side) / 2, 128)]);
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'orderup-')), 'ticket.y4m');
  writeFileSync(file, Buffer.concat([Buffer.from(`YUV4MPEG2 W${side} H${side} F10:1 Ip A1:1 C420jpeg\n`), ...Array.from({ length: 10 }, () => frame)]));
  return file;
}

test('from setting up the form to a ticket on a guest\'s phone, and giving it up', async ({ browser }) => {
  const club = await clubWithOrder();
  const maya = await joined(club, 'Maya');
  const [page, member, phone] = await Promise.all([deviceOf(browser, club.owner), deviceOf(browser, maya), device(browser, PHONE)]);
  const section = page.getByRole('region', { name: 'Guests' });
  await page.goto(`/k/${club.slug}/events/${club.project}`);
  await section.getByRole('button', { name: 'Set up a sign-up' }).click();
  await page.getByLabel('Places').fill('1');
  await page.getByRole('button', { name: 'Add a question' }).click();
  await page.getByLabel('Question 1').fill('Food');
  await page.getByRole('combobox', { name: /^Answered with/ }).selectOption('one from a list');
  await page.getByLabel('The list, with commas between').fill('Veg');
  await page.getByLabel('Has to be answered').check();
  await page.getByLabel('Who answers questions about their details?').fill('guests@example.test');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Write 2 to 12 answers')).toBeVisible();
  await page.getByLabel('The list, with commas between').fill('Veg, Jain');
  await page.getByRole('button', { name: 'Save' }).click();
  await gone(page);
  await expect(section).toContainText('Not open yet.');
  await section.getByRole('button', { name: 'Open it' }).click();
  const link = section.getByRole('link', { name: /\/s\// });
  await expect(link).toBeVisible();
  const address = (await link.getAttribute('href'))!;

  await phone.goto(address);
  await phone.getByLabel('Your name').fill('Asha Verma');
  await phone.getByLabel('Email').fill('asha@example.test');
  await phone.getByRole('button', { name: 'Sign up' }).click();
  await expect(phone.getByText('Please answer this.')).toBeVisible();
  await expect(phone.getByText('If you are younger, please ask the club directly.')).toBeVisible();
  await phone.getByRole('combobox', { name: /^Food/ }).selectOption('Jain');
  await phone.getByLabel('I am 18 or older').check();
  expect(await overflow(phone)).toBeLessThanOrEqual(0);
  // The answer to the first try gets lost. Trying again must not take a second place
  let lost = false;
  await phone.route('**/rpc/sign_up', async (route) => {
    if (lost) return route.continue();
    lost = true;
    await route.fetch();
    return route.abort();
  });
  await phone.getByRole('button', { name: 'Sign up' }).click();
  await expect(phone.getByRole('alert').filter({ hasText: 'could not be reached' })).toBeVisible();
  await phone.getByRole('button', { name: 'Sign up' }).click();
  await expect(phone.getByRole('img', { name: 'Your ticket as a QR code' })).toBeVisible();
  await expect(phone.getByText('Ticket 1')).toBeVisible();
  expect(await overflow(phone)).toBeLessThanOrEqual(0);

  const second = await device(browser, PHONE);
  await second.goto(address);
  await expect(second.getByText('You can join the waiting list')).toBeVisible();
  await second.getByLabel('Your name').fill('Ben');
  await second.getByLabel('Email').fill('ben@example.test');
  await second.getByRole('combobox', { name: /^Food/ }).selectOption('Veg');
  await second.getByLabel('I am 18 or older').check();
  await second.getByRole('button', { name: 'Join the waiting list' }).click();
  await expect(second.getByText('You are next.')).toBeVisible();

  // Numbers for the crew, names only behind the key
  await member.goto(`/k/${club.slug}/events/${club.project}`);
  await expect(member.getByRole('region', { name: 'Guests' })).toContainText('1 of 1 places taken, 1 waiting');
  await expect(member.locator('body')).not.toContainText(/Asha|asha@/);
  await member.goto(`/k/${club.slug}/events/${club.project}/guests`);
  await expect(member.getByText('This needs the Guest list key')).toBeVisible();

  await page.goto(`/k/${club.slug}/events/${club.project}/guests`);
  await expect(page.getByRole('listitem').filter({ hasText: 'Asha Verma' })).toContainText('Food: Jain');
  await phone.getByRole('button', { name: 'I cannot come' }).click();
  await phone.getByRole('button', { name: 'Give it up' }).click();
  await expect(phone.getByText('This ticket is cancelled, and your details are erased.')).toBeVisible();
  await second.reload();
  await expect(second.getByRole('img', { name: 'Your ticket as a QR code' })).toBeVisible();
});

test('a real code in front of a real camera: in once, answered within a second', async ({ browser }) => {
  const club = await clubWithOrder();
  const address = await openForm(club);
  const asha = await guest(address, 'Asha Verma');
  await guest(address, 'Ben Roy');
  const [pass, other] = [await doorPass(club), await doorPass(club, 'Side door')];
  const camera = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${film(asha.code)}`] });
  try {
    const page = await device(camera, { ...PHONE, permissions: ['camera'], baseURL: 'http://localhost:4317' });
    // Like mobile data: every answer takes a while to travel
    let took = 0;
    await page.route('**/rpc/door_scan', async (route) => {
      const from = Date.now();
      await new Promise((resolve) => setTimeout(resolve, 300));
      await route.continue();
      await route.request().response();
      took = Date.now() - from;
    });
    await page.goto(`/door#${pass}`);
    await expect(page.getByText('Come in')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Asha Verma, ticket 1')).toBeVisible();
    await expect(page.getByText('1of 2 inside')).toBeVisible();
    expect(took).toBeLessThan(1000);
    expect(await overflow(page)).toBeLessThanOrEqual(0);

    const side = await device(camera, { ...PHONE, permissions: ['camera'], baseURL: 'http://localhost:4317' });
    await side.goto(`/door#${other}`);
    await expect(side.getByText('Already inside')).toBeVisible({ timeout: 15_000 });
  } finally {
    await camera.close();
  }
});

test('without a camera people are found by name, a wrong tap is undone, and a pass can be ended', async ({ browser }) => {
  const club = await clubWithOrder();
  const address = await openForm(club);
  await guest(address, 'Asha Verma');
  const owner = await deviceOf(browser, club.owner);
  await owner.goto(`/k/${club.slug}/events/${club.project}/guests`);
  await owner.getByRole('button', { name: 'Make a door pass' }).click();
  await owner.getByLabel('Name or place').fill('Main door');
  await owner.getByRole('button', { name: 'Make the pass' }).click();
  const link = (await owner.getByRole('link', { name: 'Use this phone' }).getAttribute('href'))!;
  await owner.getByRole('button', { name: 'Close' }).first().click();

  const door = await device(browser, PHONE);
  await door.goto(link);
  await expect(door.getByRole('alert')).toContainText(/find people by name below/i);
  const find = async () => {
    await door.getByLabel('No ticket? Find them by name or number').fill('verma');
    await door.getByRole('button', { name: 'Find' }).click();
  };
  await find();
  await door.getByRole('button', { name: 'Let in Asha Verma' }).click();
  await expect(door.getByText('Come in')).toBeVisible();
  await door.getByRole('button', { name: 'Undo' }).click();
  await expect(door.getByText('0of 1 inside')).toBeVisible();

  // The network drops in the middle of letting somebody in. Trying again counts once
  let lost = false;
  await door.route('**/rpc/door_admit', async (route) => {
    if (lost) return route.continue();
    lost = true;
    await route.fetch();
    return route.abort();
  });
  await find();
  await door.getByRole('button', { name: 'Let in Asha Verma' }).click();
  await expect(door.getByText('No answer, scan again')).toBeVisible();
  expect(await overflow(door)).toBeLessThanOrEqual(0);

  await owner.getByRole('button', { name: /^End it now.*Main door/ }).click();
  await expect(owner.getByText('This pass no longer works.')).toBeVisible();
  await door.reload();
  await expect(door.getByText('This door pass does not work any more.')).toBeVisible();
});

test('while guests are switched off, the club is told so and the public sees nothing', async ({ browser }) => {
  const club = await clubWithOrder();
  const address = await openForm(club);
  await switchTo(false);
  try {
    const [page, phone] = await Promise.all([deviceOf(browser, club.owner), device(browser, PHONE)]);
    await page.goto(`/k/${club.slug}/events/${club.project}`);
    await expect(page.getByRole('region', { name: 'Guests' })).toContainText('built but switched off, until there is legal advice');
    await expect(page.getByRole('region', { name: 'Guests' }).getByRole('button')).toHaveCount(0);
    await phone.goto(`/s/${address}`);
    await expect(phone.getByText('This sign-up is not open.')).toBeVisible();
    await expect(phone.locator('body')).not.toContainText('HackNight');
  } finally {
    await switchTo(true);
  }
});

if (process.env.SHOTS) {
  test('pictures', async ({ browser }) => {
    const club = await clubWithOrder();
    const address = await openForm(club, { intro: 'Bring a laptop and a charger. Dinner is on us.', questions: [{ id: 'food', label: 'Food', kind: 'choice', options: ['Veg', 'Jain'], required: false }] });
    const asha = await guest(address, 'Asha Verma');
    for (const name of ['Ben Roy', 'Chitra Nair', 'Dev Shah']) await guest(address, name);
    const pass = await doorPass(club);
    await web.rpc('door_scan', { p_pass: pass, p_code: asha.code, p_request: crypto.randomUUID() });
    const phone = await device(browser, PHONE);
    for (const [n, where] of [`/s/${address}`, `/ticket#${asha.token}`, `/door#${pass}`].entries()) {
      await phone.goto('/clubs');
      await phone.goto(where);
      await phone.waitForTimeout(1200);
      if (n === 2) {
        await phone.getByLabel('No ticket? Find them by name or number').fill('roy');
        await phone.getByRole('button', { name: 'Find' }).click();
        await phone.getByRole('button', { name: 'Let in Ben Roy' }).click();
        await phone.waitForTimeout(600);
      }
      await phone.screenshot({ path: `${process.env.SHOTS}/phone-${n}.png`, fullPage: true });
    }
    for (const [name, options] of [['desk', { viewport: { width: 1280, height: 900 } }], ['phone-list', PHONE]] as const) {
      const page = await deviceOf(browser, club.owner, options);
      await page.goto(`/k/${club.slug}/events/${club.project}/guests`);
      await page.getByText('Ben Roy').first().waitFor();
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true });
    }
  });
}
