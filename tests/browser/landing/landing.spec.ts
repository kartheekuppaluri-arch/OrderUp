import { expect, test, type Page } from '@playwright/test';
import { stayOffline } from '../offline';

/*
 * The landing page is LOCKED. If a test here fails, the change is wrong, not the baseline.
 * Baselines may only be re-recorded when the owner has asked for a landing page change.
 */

const WIDTHS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 820, height: 1180 },
  { name: 'mobile', width: 390, height: 844 },
];

async function open(page: Page, reducedMotion: 'reduce' | 'no-preference') {
  await stayOffline(page);
  await page.emulateMedia({ reducedMotion });
  await page.clock.setFixedTime(new Date('2027-01-04T10:00:00+05:30'));
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
}

/** Visits every part of the page, so everything that appears on first sight has appeared. */
async function visitAll(page: Page) {
  const { height, view } = await page.evaluate(() => ({
    height: document.documentElement.scrollHeight,
    view: window.innerHeight,
  }));
  for (let y = 0; y < height; y += view * 0.4) {
    await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
    await page.waitForTimeout(60);
  }
  await page.waitForFunction(() => [...document.images].every((img) => img.complete));
  await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode())));
  // The menu underlines the last section passed, so always pass the same one last
  await page.evaluate(() =>
    document.getElementById('how-it-works')!.scrollIntoView({ behavior: 'instant' }),
  );
  await expect(page.locator('header a[href="#how-it-works"][aria-current]').first()).toBeAttached();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await settle(page);
}

/** Waits until nothing on screen has moved for a while. */
async function settle(page: Page) {
  // Pictures further down load late; the ones in view must have arrived and been drawn
  await page.evaluate(() =>
    Promise.all(
      [...document.images]
        .filter((img) => {
          const box = img.getBoundingClientRect();
          return box.bottom > 0 && box.top < window.innerHeight && box.width > 0;
        })
        .map((img) => img.decode()),
    ),
  );
  await page.waitForFunction(
    () =>
      new Promise((resolve) => {
        const look = () =>
          [...document.querySelectorAll('#root *')]
            .map((el) => {
              const box = el.getBoundingClientRect();
              const { opacity, color, backgroundColor, transform } = getComputedStyle(el);
              return [box.x.toFixed(2), box.y.toFixed(2), box.width.toFixed(2), opacity, color, backgroundColor, transform].join();
            })
            .join('|') + document.querySelector('#root')!.textContent;
        const before = look();
        // Looks several times, so something that starts late or moves and returns is noticed
        let looks = 0;
        const again = () => {
          if (look() !== before) resolve(false);
          else if ((looks += 1) === 4) resolve(true);
          else setTimeout(again, 200);
        };
        setTimeout(again, 200);
      }),
    undefined,
    { polling: 100 },
  );
}

/**
 * While scrolling, the browser moves parts it painted earlier, and on a slow machine how they were
 * rounded depends on timing. Hiding everything for a moment makes it paint the page once, in place.
 */
async function paintAfresh(page: Page) {
  const frames = () =>
    page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  const hide = await page.addStyleTag({ content: '#root, #root * { visibility: hidden !important; transition: none !important }' });
  await frames();
  await page.screenshot();
  await hide.evaluate((style) => (style as Element).remove());
  await frames();
  await settle(page);
}

for (const size of WIDTHS) {
  test.describe(`landing at ${size.name}`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test('looks the same, whole page', async ({ page }) => {
      await open(page, 'reduce');
      await visitAll(page);
      await expect(page).toHaveScreenshot(`${size.name}-full.png`, {
        fullPage: true,
        timeout: 30_000,
      });
    });

    test('looks the same while scrolling with motion on', async ({ page }) => {
      await open(page, 'no-preference');
      // The opening line turns over on a timer; wait for its last phrase before comparing
      await page.waitForTimeout(12_000);
      for (const [i, part] of [0, 0.12, 0.24, 0.36, 0.48, 0.6, 0.72, 0.84, 1].entries()) {
        await page.evaluate((share) => {
          const room = document.documentElement.scrollHeight - window.innerHeight;
          window.scrollTo({ top: Math.round(room * share), behavior: 'instant' });
        }, part);
        await settle(page);
        // Still not one pixel may differ. But the locked page itself rounds a few pixels differently from one
        // painting to the next, so it may be painted again. A real change differs every time.
        for (let painting = 1; ; painting += 1) {
          await paintAfresh(page);
          try {
            await expect(page).toHaveScreenshot(`${size.name}-scroll-${i}.png`);
            break;
          } catch (error) {
            if (painting === 4) throw error;
          }
        }
      }
    });
  });
}

test('keeps its markup, copy, links and search details', async ({ page }) => {
  await open(page, 'reduce');
  await visitAll(page);
  const markup = await page.evaluate(() => {
    const head = [...document.head.children]
      // Names of built files change with every build; what the page says about itself may not
      .filter((el) => !el.matches('script, style, link[rel=stylesheet][href^="/"], link[rel=modulepreload]'))
      .map((el) => el.outerHTML.replace(/\s+/g, ' '));
    const body = document.querySelector('#root')!.innerHTML.replace(/></g, '>\n<');
    return [document.documentElement.lang, ...head, document.body.className, body].join('\n');
  });
  expect(markup).toMatchSnapshot('markup.txt');
});

test('every link still leads somewhere that exists', async ({ page }) => {
  await open(page, 'reduce');
  const links = await page.$$eval('a[href]', (all) => all.map((a) => a.getAttribute('href')!));
  expect(links.length).toBeGreaterThan(13);
  for (const href of new Set(links)) {
    if (href.startsWith('#')) {
      await expect(page.locator(href)).toHaveCount(1);
    }
  }
  for (const href of new Set(links.filter((link) => link.startsWith('/app')))) {
    await page.goto(href);
    await expect(page.locator('main h1').first()).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(new URL(href, 'http://x').pathname);
  }
});

test('works: try-out board, phone menu, and the way into the kitchen', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, 'reduce');
  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  await page.getByRole('link', { name: 'The kitchen', exact: true }).first().click();
  await expect(page.locator('#kitchen-preview')).toBeInViewport();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.getByRole('button', { name: 'Enter the Kitchen' }).first().click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.locator('main h1')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: /Your club/ })).toBeVisible();
  expect(errors).toEqual([]);
});
