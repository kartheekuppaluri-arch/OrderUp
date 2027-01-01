import { expect, type Page } from '@playwright/test';
import { clubWithOrder, deviceOf, joined, test } from './people';

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true };
const dialog = (page: Page) => page.getByRole('dialog');
const gone = (page: Page) => expect(dialog(page)).toHaveCount(0);
const DAY = (offset: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(Date.now() + offset * 86_400_000);

test('from the first call to the report: a pledge, money in the Till, and a promise the crew keeps', async ({ browser }) => {
  const club = await clubWithOrder();
  const sana = await joined(club, 'Sana');
  await club.owner.db.from('member_keys').insert({ club_id: club.id, member_id: sana.member, key: 'sponsors' });
  const [page, maya, owner] = await Promise.all([deviceOf(browser, sana, PHONE), joined(club, 'Maya').then((who) => deviceOf(browser, who)), deviceOf(browser, club.owner)]);

  await page.goto(`/k/${club.slug}/sponsors`);
  await page.getByRole('button', { name: 'Add a company' }).click();
  await page.getByLabel('Name').fill('Zephyr Cola');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'Zephyr Cola', level: 1 })).toBeVisible();
  await gone(page);

  await page.getByRole('button', { name: 'Add someone' }).click();
  await page.getByLabel('Name').fill('Priya Nair');
  await page.getByLabel('Phone (optional)').fill('+91 98765 43210');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('link', { name: '+91 98765 43210' })).toHaveAttribute('href', 'tel:+919876543210');

  await page.getByRole('button', { name: 'Ask for an event' }).click();
  await page.getByRole('combobox', { name: /^Where it stands/ }).selectOption('Pledged');
  await page.getByRole('combobox', { name: /^Event/ }).selectOption('HackNight');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Write the amount, or what they give instead.')).toBeVisible();
  await page.getByLabel('Pledged, in rupees').fill('20000');
  await page.getByLabel('Next step (optional)').fill('Send the contract');
  await page.getByLabel('Follow up on (optional)').fill(DAY(0));
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('₹20,000 pledged, ₹0 received')).toBeVisible();
  await gone(page);

  await page.getByRole('button', { name: 'Promise something' }).click();
  await page.getByLabel('The promise').fill('Logo on the stage banner');
  await page.getByLabel('By when (optional)').fill(DAY(3));
  await page.getByRole('button', { name: 'Promise it' }).click();
  await expect(page.getByText('Nobody has taken the order yet.')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

  // To the crew it is an order like any other. The sponsor behind it stays out of sight
  await maya.goto(`/k/${club.slug}`);
  await expect(maya.getByRole('link', { name: 'Logo on the stage banner' })).toBeVisible();
  await expect(maya.getByRole('link', { name: 'Sponsors' })).toHaveCount(0);
  await expect(maya.locator('body')).not.toContainText(/Zephyr|20,000/);
  await maya.goto(`/k/${club.slug}/sponsors`);
  await expect(maya.getByText('This needs the Sponsors key')).toBeVisible();
  await maya.goto(`/k/${club.slug}`);
  await maya.getByRole('button', { name: /^Mine.*Logo/ }).click();
  await maya.getByRole('button', { name: /^Start.*Logo/ }).click();
  await maya.getByRole('button', { name: /^Done.*Logo/ }).click();
  await expect(page.getByText('The order is served.')).toBeVisible();

  // Money only counts once it is in the Till
  await owner.goto(`/k/${club.slug}/till`);
  await owner.getByRole('button', { name: 'Money came in' }).click();
  await owner.getByRole('combobox', { name: /^From a sponsor/ }).selectOption({ label: 'Zephyr Cola, HackNight' });
  await expect(owner.getByLabel('Where from?')).toHaveValue('Zephyr Cola');
  await owner.getByLabel('Amount in rupees').fill('15000');
  await owner.getByRole('button', { name: 'Write it down' }).click();
  await expect(page.getByText('₹20,000 pledged, ₹15,000 received')).toBeVisible();

  await page.getByRole('button', { name: 'Report for them' }).click();
  const sheet = dialog(page).locator('.print-sheet');
  await expect(sheet).toContainText('With thanks for ₹15,000');
  await expect(sheet.getByRole('listitem')).toHaveText('Logo on the stage bannerDone');
  await expect(sheet).not.toContainText(/Priya|contract|20,000/);
  await page.emulateMedia({ media: 'print' });
  const pdf = (await page.pdf({ format: 'A4' })).toString('latin1');
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
  await page.emulateMedia({ media: 'screen' });
  await page.keyboard.press('Escape');

  await page.goto(`/k/${club.slug}`);
  await expect(page.getByRole('region', { name: 'Sponsors' })).toContainText('Zephyr Cola: Send the contract');
});

test('a late order puts its promise at risk, and two people cannot overwrite each other', async ({ browser }) => {
  const club = await clubWithOrder();
  const sana = await joined(club, 'Sana');
  await club.owner.db.from('member_keys').insert({ club_id: club.id, member_id: sana.member, key: 'sponsors' });
  const [company, deal] = [crypto.randomUUID(), crypto.randomUUID()];
  const { db } = sana;
  await db.from('companies').insert({ id: company, club_id: club.id, name: 'Acme Pvt Ltd' });
  await db.from('sponsorships').insert({ id: deal, club_id: club.id, company_id: company, project_id: club.project, stage: 'pledged', pledged_paise: 5 });
  await db.rpc('add_promise', { p_sponsorship: deal, p_id: crypto.randomUUID(), p_text: 'Stall by the gate', p_order: crypto.randomUUID(), p_project: club.project, p_due: DAY(-1) });
  const page = await deviceOf(browser, sana);
  await page.goto(`/k/${club.slug}/sponsors`);
  await expect(page.getByRole('listitem').filter({ hasText: 'Stall by the gate' })).toContainText('At risk');
  await page.getByRole('button', { name: 'New company' }).click();
  await page.getByLabel('Name').fill('ACME');
  await expect(dialog(page)).toContainText('You may have this one already: Acme Pvt Ltd');
  await page.keyboard.press('Escape');

  await page.getByRole('link', { name: 'Acme Pvt Ltd' }).click();
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.route('**/rpc/get_*', (route) => route.abort()); // does not hear about it
  await club.owner.db.from('companies').update({ notes: 'Call Priya first' }).eq('id', company).select();
  await page.getByLabel('Worth knowing (optional)').fill('Nothing');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Somebody changed this meanwhile.').first()).toBeVisible();
  const { data } = await club.owner.db.from('companies').select('notes').eq('id', company).single();
  expect(data!.notes).toBe('Call Priya first');
});

if (process.env.SHOTS) {
  test('pictures', async ({ browser }) => {
    const club = await clubWithOrder();
    const { db } = club.owner;
    const ids: string[] = [];
    for (const [name, industry, stage, more] of [
      ['Zephyr Cola', 'Drinks', 'pledged', { pledged_paise: 2000000, in_kind: '200 cans of cola', package: 'Gold', next_step: 'Send the contract', follow_up_on: DAY(-1) }],
      ['Nimbus Software', 'Software', 'talking', { estimated_paise: 5000000, next_step: 'Meet on campus', follow_up_on: DAY(4) }],
      ['Annapurna Sweets', 'Food', 'declined', { lost_reason: 'Budget is spent until April' }]] as const) {
      const id = crypto.randomUUID();
      ids.push(id);
      await db.from('companies').insert({ id, club_id: club.id, name, industry, notes: name === 'Zephyr Cola' ? 'Sponsored the last two cricket days.' : '' });
      const deal = crypto.randomUUID();
      await db.from('sponsorships').insert({ id: deal, club_id: club.id, company_id: id, project_id: club.project, stage, ...more });
      if (stage === 'pledged') {
        await db.from('contacts').insert({ club_id: club.id, company_id: id, name: 'Priya Nair', role: 'Marketing', email: 'priya@example.test', phone: '+91 98765 43210' });
        await db.from('touches').insert({ club_id: club.id, company_id: id, happened_on: DAY(-3), body: 'They want the logo next to the stage, not on the gate.' });
        await db.rpc('record_income', { p_club: club.id, p_id: crypto.randomUUID(), p_amount_paise: 1500000, p_on: DAY(0), p_text: name, p_sponsorship: deal });
        for (const [text, due] of [['Logo on the stage banner', DAY(5)], ['Two posts on Instagram', DAY(-2)]]) {
          await db.rpc('add_promise', { p_sponsorship: deal, p_id: crypto.randomUUID(), p_text: text, p_order: crypto.randomUUID(), p_project: club.project, p_due: due });
        }
      }
    }
    for (const [name, options] of [['desk', { viewport: { width: 1280, height: 1000 } }], ['phone', PHONE]] as const) {
      const page = await deviceOf(browser, club.owner, options);
      for (const [n, at] of ['/sponsors', `/sponsors/${ids[0]}`].entries()) {
        await page.goto(`/k/${club.slug}${at}`);
        await page.getByText('Zephyr Cola').first().waitFor();
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${process.env.SHOTS}/${name}-${n}.png`, fullPage: true });
      }
      await page.getByRole('button', { name: 'Report for them' }).click();
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${process.env.SHOTS}/${name}-9.png` });
    }
  });
}
