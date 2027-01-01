import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';

const FONTS = path.resolve(import.meta.dirname, '../fixtures/fonts');

/**
 * Serves the page's own web fonts from disk and blocks every other outside service, so a slow
 * network or a changed third party can never look like a change of ours.
 */
export async function stayOffline(page: Page, allow: string[] = []): Promise<void> {
  await page.route(
    (url) => url.hostname !== 'localhost' && !allow.includes(url.host),
    (route) => route.abort(),
  );
  await page.route('https://fonts.googleapis.com/**', (route) =>
    route.fulfill({
      contentType: 'text/css',
      body: readFileSync(path.join(FONTS, 'fonts.css'), 'utf8'),
    }),
  );
  await page.route('https://fonts.gstatic.com/orderup-test/*', (route) =>
    route.fulfill({
      contentType: 'font/woff2',
      headers: { 'access-control-allow-origin': '*' },
      body: readFileSync(path.join(FONTS, path.basename(new URL(route.request().url()).pathname))),
    }),
  );
}
