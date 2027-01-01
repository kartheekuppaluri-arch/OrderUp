import { expect, test, type Page } from '@playwright/test';
import { stayOffline } from '../offline';

const KEY = 'orderup-kitchen-storage';

async function open(page: Page, path: string) {
  await stayOffline(page);
  await page.goto(path);
  await expect(page.locator('main h1')).toBeVisible();
}

const statusOf = (page: Page, id: string) =>
  page.evaluate(
    ([key, order]) =>
      JSON.parse(localStorage.getItem(key) ?? '{"orders":[]}').orders.find(
        (o: { id: string }) => o.id === order,
      )?.status,
    [KEY, id],
  );

async function serve(page: Page, title: string) {
  await page.getByText(title, { exact: true }).first().click();
  const dialog = page.getByRole('dialog', { name: title });
  await dialog.getByRole('button', { name: 'Served', exact: true }).click();
  await page.keyboard.press('Escape');
}

test('a new order is printed, served and still there after a reload', async ({ page }) => {
  await open(page, '/app/kitchen');
  await page.getByRole('button', { name: 'New Order' }).first().click();
  const form = page.getByRole('dialog', { name: 'New Order' });
  await form.getByLabel(/Order Title/).fill('Borrow the projector');
  await form.getByRole('button', { name: 'Create Order' }).click();
  await serve(page, 'Borrow the projector');
  await page.reload();
  await page.getByText('Borrow the projector', { exact: true }).first().click();
  await expect(
    page
      .getByRole('dialog', { name: 'Borrow the projector' })
      .getByRole('button', { name: 'Served', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
});

test('two tabs can each serve a different order and both survive a reload', async ({ context }) => {
  const a = await context.newPage();
  const b = await context.newPage();
  await open(a, '/app/kitchen');
  await open(b, '/app/kitchen');
  await serve(a, 'Confirm auditorium booking & AV rig');
  await serve(b, 'Finalise event posters for campus boards');
  await a.reload();
  await expect(a.locator('main h1')).toBeVisible();
  expect(await statusOf(a, 'ord-101')).toBe('served');
  expect(await statusOf(a, 'ord-102')).toBe('served');
});

test('typing in one tab survives a change made in another', async ({ context }) => {
  const a = await context.newPage();
  const b = await context.newPage();
  await open(a, '/app/kitchen');
  await open(b, '/app/kitchen');
  await a.getByRole('button', { name: 'New Order' }).first().click();
  const title = a.getByRole('dialog', { name: 'New Order' }).getByLabel(/Order Title/);
  await title.fill('Half a sentence');
  await serve(b, 'Confirm auditorium booking & AV rig');
  await a.waitForTimeout(500);
  await expect(title).toHaveValue('Half a sentence');
});

test('a full browser store warns and offers a copy', async ({ page }) => {
  await open(page, '/app/kitchen');
  await page.evaluate(() => {
    let size = 1024 * 1024;
    for (let i = 0; size > 0; i += 1) {
      try {
        localStorage.setItem(`filler-${i}`, 'x'.repeat(size));
      } catch {
        size = Math.floor(size / 2);
      }
    }
  });
  await page.getByRole('button', { name: 'New Order' }).first().click();
  const form = page.getByRole('dialog', { name: 'New Order' });
  await form.getByLabel(/Order Title/).fill('Will not fit');
  await form.getByLabel(/Notes/).fill('A long note. '.repeat(40));
  await form.getByRole('button', { name: 'Create Order' }).click();
  const warning = page.getByRole('alert').filter({ hasText: 'not saved' });
  await expect(warning).toBeVisible();

  const download = page.waitForEvent('download');
  await warning.getByRole('button', { name: 'Download a copy' }).click();
  const stream = await (await download).createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  expect(Buffer.concat(chunks).toString()).toContain('Will not fit');

  await page.evaluate(() =>
    Object.keys(localStorage)
      .filter((key) => key.startsWith('filler-'))
      .forEach((key) => localStorage.removeItem(key)),
  );
  await warning.getByRole('button', { name: 'Try saving again' }).click();
  await expect(warning).toBeHidden();
  await page.reload();
  await expect(page.getByText('Will not fit', { exact: true }).first()).toBeVisible();
});

test("serving an 86'd order ends the blocker for good", async ({ page }) => {
  await open(page, '/app/kitchen');
  const title = 'Book interview rooms in Student Activity Centre';
  await page.getByText(title, { exact: true }).first().click();
  const dialog = page.getByRole('dialog', { name: title });
  await expect(dialog.getByText(/86.d Reason/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Served', exact: true }).click();
  await dialog.getByRole('button', { name: 'To Do', exact: true }).click();
  await expect(dialog.getByText(/86.d Reason/)).toBeHidden();
});

test('a damaged save is kept and explained', async ({ page }) => {
  await stayOffline(page);
  await page.addInitScript((key) => {
    if (!sessionStorage.getItem('broken')) {
      sessionStorage.setItem('broken', '1');
      localStorage.setItem(key, '{broken');
    }
  }, KEY);
  await page.goto('/app');
  await expect(page.getByText('Your saved workspace could not be read')).toBeVisible();
});

for (const path of ['', '/kitchen', '/crew', '/intelligence', '/decoder', '/settings']) {
  test(`/app${path} opens directly on a phone without errors or sideways scroll`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setViewportSize({ width: 375, height: 800 });
    await open(page, `/app${path}`);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
    ).toBe(true);
    expect(errors).toEqual([]);
  });
}

test('a kitchen that cannot be downloaded says so', async ({ page }) => {
  await stayOffline(page);
  await page.route(/assets\/DemoKitchen.*\.js/, (route) => route.abort());
  await page.goto('/app');
  await expect(page.getByRole('heading', { name: 'The kitchen did not open' })).toBeVisible();
});
