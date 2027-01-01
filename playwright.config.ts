import { defineConfig, devices } from '@playwright/test';

const PORT = 4317;

/**
 * Three suites, all against the production build:
 *  - landing: the locked landing page. Pictures, markup, links and behaviour must not change.
 *  - app: the no-login demo at /app, kept in this browser.
 *  - club: shared clubs, against a local Supabase (see docs/DEVELOPMENT.md).
 */
export default defineConfig({
  testDir: './tests/browser',
  outputDir: './test-results',
  snapshotPathTemplate: '{testDir}/{testFileDir}/baselines/{platform}/{arg}{ext}',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  workers: process.env.CI ? 2 : 4,
  timeout: 45_000,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    ...devices['Desktop Chrome'],
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
    trace: 'off',
    launchOptions: {
      // Draw on the processor, the same way every time
      args: ['--disable-gpu', '--disable-partial-raster', '--disable-skia-runtime-opts', '--force-color-profile=srgb', '--disable-lcd-text'],
    },
  },
  expect: {
    // threshold 0 and no allowance: on one machine the same build gives the same pixels
    toHaveScreenshot: { maxDiffPixels: 0, threshold: 0, animations: 'disabled', caret: 'hide' },
  },
  projects: [
    { name: 'landing', testMatch: 'landing/**/*.spec.ts' },
    { name: 'app', testMatch: 'app/**/*.spec.ts' },
    { name: 'club', testMatch: 'club/**/*.spec.ts', fullyParallel: false },
  ],
  webServer: {
    command: `node ./node_modules/vite/bin/vite.js preview --port ${PORT} --strictPort --outDir "${process.env.PREVIEW_DIR ?? 'dist'}"`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
  },
});
