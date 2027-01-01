import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { clubWithOrder, deviceOf, joined } from './people';

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true };
const dialog = (page: Page) => page.getByRole('dialog');
const docket = (page: Page) => page.getByRole('dialog').filter({ hasText: 'Follow the money' });
const fits = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

/** A photo as a phone would make it, large enough to be made smaller. */
const photo = async (page: Page) =>
  Buffer.from(
    await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [2400, 3200];
      const pen = canvas.getContext('2d')!;
      pen.fillStyle = '#fff';
      pen.fillRect(0, 0, 2400, 3200);
      pen.fillStyle = '#222';
      pen.font = '160px monospace';
      ['ANNAPURNA', 'SWEETS', '', '90 SAMOSA', '', 'TOTAL 1350.50'].forEach((line, i) => pen.fillText(line, 200, 400 + i * 260));
      return canvas.toDataURL('image/png').split(',')[1];
    }),
    'base64',
  );

async function sendIn(page: Page, amount: string, what: string, withPhoto = false) {
  await page.getByRole('button', { name: 'Add an expense' }).click();
  await page.getByLabel('Amount in rupees').fill(amount);
  await page.getByLabel('What was it for?').fill(what);
  if (withPhoto) {
    await page.getByLabel('Add a photo or PDF').setInputFiles({ name: 'bill.png', mimeType: 'image/png', buffer: await photo(page) });
    await expect(dialog(page)).toContainText('bill.png');
  }
  await page.getByRole('button', { name: 'Send in' }).click();
  await expect(dialog(page)).toHaveCount(0);
}

test('an expense from the receipt to the money back, without showing it to anyone else', async ({ browser }) => {
  const club = await clubWithOrder();
  const [owner, maya, kabir] = await Promise.all([
    deviceOf(browser, club.owner),
    joined(club, 'Maya').then((who) => deviceOf(browser, who, PHONE)),
    joined(club, 'Kabir').then((who) => deviceOf(browser, who)),
  ]);
  await maya.goto(`/k/${club.slug}/till`);
  await maya.getByRole('button', { name: 'Add an expense' }).click();
  await maya.getByLabel('Amount in rupees').fill('12.345');
  await maya.getByRole('button', { name: 'Send in' }).click();
  await expect(maya.getByText('Write an amount in rupees')).toBeVisible();
  await maya.keyboard.press('Escape');
  await sendIn(maya, '1,350.50', 'Samosas for the crew', true);
  await expect(maya.getByRole('listitem').filter({ hasText: 'Samosas' })).toContainText('Waiting for approval');
  await fits(maya);

  // The owner hears about it without an amount, looks at the receipt, and approves
  await owner.goto(`/k/${club.slug}`);
  const news = owner.getByRole('region', { name: 'For you' });
  await expect(news).toContainText('Maya sent in an expense');
  await expect(news).not.toContainText('1,350');
  await news.getByRole('link', { name: 'Look at it' }).click();
  const receipt = dialog(owner).getByRole('img', { name: 'Receipt 1' });
  await expect(receipt).toBeVisible();
  expect(await receipt.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight, image.src.slice(0, 5)])).toEqual([1200, 1600, 'blob:']);
  await dialog(owner).getByRole('button', { name: 'Approve ₹1,350.50' }).click();
  await expect(docket(owner)).toContainText('₹1,350.50 still owed');

  // Paid back in two parts
  await docket(owner).getByRole('button', { name: 'Record paying it back' }).click();
  await owner.getByLabel('Amount in rupees').fill('2000');
  await owner.getByRole('button', { name: 'I have paid this' }).click();
  await expect(owner.getByText('Write an amount up to ₹1,350.50.')).toBeVisible();
  await owner.getByLabel('Amount in rupees').fill('1000');
  await owner.getByRole('button', { name: 'I have paid this' }).click();
  await expect(docket(owner)).toContainText('₹350.50 still owed');
  await docket(owner).getByRole('button', { name: 'Record paying it back' }).click();
  await owner.getByRole('button', { name: 'I have paid this' }).click();
  await expect(docket(owner)).toContainText('Paid back');

  // Maya sees it happen on the phone. Kabir sees nothing of it, anywhere
  await expect(maya.getByRole('listitem').filter({ hasText: 'Samosas' })).toContainText('Paid back');
  for (const at of ['', '/till', `/events/${club.project}`]) {
    await kabir.goto(`/k/${club.slug}${at}`);
    await expect(kabir.getByRole('heading', { level: 1 })).toBeVisible();
    await kabir.waitForLoadState('networkidle');
    await expect(kabir.locator('body')).not.toContainText(/samosas|1,350/i);
  }
  await expect(kabir.getByRole('link', { name: 'Budget' })).toHaveCount(0);
});

test('budget, ledger and spreadsheet agree, and a mistake is reversed in the open', async ({ browser }) => {
  const club = await clubWithOrder();
  const maya = await joined(club, 'Maya');
  const { error } = await maya.db.rpc('save_expense', { p_club: club.id, p_id: crypto.randomUUID(), p_data: { amount_paise: 30010, spent_on: '2026-12-01', description: 'Tape', project_id: club.project } });
  expect(error).toBeNull();
  const owner = await deviceOf(browser, club.owner);
  await owner.goto(`/k/${club.slug}/till?view=budget`);
  await owner.getByRole('button', { name: 'New budget line' }).click();
  await owner.getByRole('combobox', { name: /^Event/ }).selectOption({ label: 'HackNight' });
  await owner.getByLabel('What for?').fill('Decoration');
  await owner.getByLabel('Planned, in rupees').fill('250');
  await owner.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(owner.getByText('₹300.10 more is waiting for approval and not counted here.')).toBeVisible();

  await owner.getByRole('button', { name: 'Money came in' }).click();
  await owner.getByLabel('Amount in rupees').fill('5000');
  await owner.getByLabel('Where from?').fill('College grant');
  await owner.getByRole('button', { name: 'Write it down' }).click();

  await owner.getByRole('button', { name: 'Expenses', exact: true }).click();
  await owner.getByRole('button', { name: 'Tape' }).click();
  await owner.getByLabel('Budget line').selectOption('Decoration');
  await dialog(owner).getByRole('button', { name: /^Approve/ }).click();
  await expect(docket(owner)).toContainText('still owed');
  await owner.keyboard.press('Escape');
  await owner.getByRole('button', { name: 'Budget', exact: true }).click();
  await expect(owner.getByRole('row', { name: /Decoration/ })).toContainText('₹50.10 over');

  await owner.getByRole('button', { name: 'Ledger', exact: true }).click();
  const saving = owner.waitForEvent('download');
  await owner.getByRole('button', { name: 'Save as spreadsheet' }).click();
  const sheet = await readFile(await (await saving).path(), 'utf8');
  expect(sheet).toContain('College grant,,,,,,5000.00,5000.00,5000.00');
  expect(sheet).toContain(',300.10,0.00,5000.00');

  await owner.getByRole('button', { name: 'Reverse entry 1' }).click();
  await owner.getByLabel('Why?').fill('It was only promised');
  await dialog(owner).getByRole('button', { name: 'Reverse entry' }).click();
  await expect(owner.getByRole('row', { name: /It was only promised/ })).toContainText('Reverses entry 1');
  await expect(owner.locator('dl')).toContainText('In the Till₹0');
});

test('nobody is offered a way to approve their own, until the only keyholder allows it openly', async ({ browser }) => {
  const club = await clubWithOrder();
  const owner = await deviceOf(browser, club.owner);
  await owner.goto(`/k/${club.slug}/till`);
  await sendIn(owner, '80', 'Chart paper');
  await owner.getByRole('button', { name: 'Chart paper' }).click();
  await expect(docket(owner)).toContainText('someone else with the Till key settles it');
  await expect(dialog(owner).getByRole('button', { name: /Approve/ })).toHaveCount(0);
  await owner.keyboard.press('Escape');
  await owner.getByLabel('I may approve my own expenses').click();
  await expect(owner.getByLabel('I may approve my own expenses')).toBeChecked();
  await owner.getByRole('button', { name: 'Chart paper' }).click();
  await dialog(owner).getByRole('button', { name: 'Approve ₹80' }).click();
  await expect(docket(owner)).toContainText('Approved by the person who paid, as the only keyholder.');
});

test('a lost connection keeps what was typed, and sending again records it once', async ({ browser }) => {
  const club = await clubWithOrder();
  const maya = await deviceOf(browser, await joined(club, 'Maya'), PHONE);
  await maya.goto(`/k/${club.slug}/till`);
  await maya.getByRole('button', { name: 'Add an expense' }).click();
  await maya.getByLabel('Amount in rupees').fill('99');
  await maya.getByLabel('What was it for?').fill('Auto fare');
  // The club gets it, but the answer never arrives
  let lost = false;
  await maya.route('**/rpc/save_expense', async (route) => {
    if (lost) return route.continue();
    lost = true;
    await route.fetch();
    await route.abort();
  });
  await maya.getByRole('button', { name: 'Send in' }).click();
  await expect(maya.getByText('The club could not be reached. Check your connection.').first()).toBeVisible();
  await expect(maya.getByLabel('What was it for?')).toHaveValue('Auto fare');
  await maya.getByRole('button', { name: 'Send in' }).click();
  await expect(dialog(maya)).toHaveCount(0);
  await expect(maya.getByRole('button', { name: 'Auto fare' })).toHaveCount(1);
});

if (process.env.SHOTS) {
  test('pictures', async ({ browser }) => {
    const club = await clubWithOrder();
    const maya = await joined(club, 'Maya');
    const ask = async (who: typeof maya, name: string, args: object) => expect((await who.db.rpc(name, args)).error).toBeNull();
    const id = () => crypto.randomUUID();
    const line = id();
    await ask(club.owner, 'save_budget_line', { p_club: club.id, p_id: line, p_name: 'Food', p_planned_paise: 800000, p_project: club.project });
    await ask(club.owner, 'save_budget_line', { p_club: club.id, p_id: id(), p_name: 'Sound and lights', p_planned_paise: 1500000, p_project: club.project });
    await ask(club.owner, 'record_income', { p_club: club.id, p_id: id(), p_amount_paise: 2500000, p_on: '2026-12-01', p_text: 'College grant' });
    const ids = [id(), id(), id()];
    for (const [i, what] of ['Samosas and chai', 'Cable ties and tape', 'Auto to the venue'].entries()) {
      await ask(maya, 'save_expense', { p_club: club.id, p_id: ids[i], p_data: { amount_paise: [135050, 42000, 18000][i], spent_on: '2026-12-20', description: what, project_id: club.project, vendor: i ? '' : 'Annapurna Sweets' } });
    }
    await ask(club.owner, 'decide_expense', { p_expense: ids[0], p_revision: 1, p_approve: true, p_line: line });
    await ask(club.owner, 'record_repayment', { p_expense: ids[0], p_id: id(), p_amount_paise: 100000, p_on: '2026-12-22', p_note: 'UPI' });
    await ask(club.owner, 'decide_expense', { p_expense: ids[1], p_revision: 1, p_approve: false, p_note: 'The receipt is missing' });
    for (const [name, who, options] of [['desk', club.owner, { viewport: { width: 1280, height: 900 } }], ['phone', club.owner, PHONE], ['maya', maya, PHONE]] as const) {
      const page = await deviceOf(browser, who, options);
      for (const [n, at] of ['', '?view=owed', '?view=ledger', '?view=budget', `?expense=${ids[0]}`, '?new='].entries()) {
        await page.goto(`/k/${club.slug}/till${at}`);
        await page.getByText('Samosas').or(page.getByText('Food')).first().waitFor();
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${process.env.SHOTS}/${name}-${n}.png` });
        await fits(page);
      }
    }
  });
}
