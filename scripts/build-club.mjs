// Builds the app connected to the local Supabase into dist-club, and with --test runs the club
// browser tests against it. The normal build in dist is left alone.
import { execSync, spawnSync } from 'node:child_process';

const text = execSync('npx supabase status -o json', { stdio: ['ignore', 'pipe', 'inherit'] }).toString();
const local = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
const env = {
  ...process.env,
  VITE_SUPABASE_URL: local.API_URL,
  VITE_SUPABASE_PUBLISHABLE_KEY: local.PUBLISHABLE_KEY,
  PREVIEW_DIR: 'dist-club',
  LOCAL_SUPABASE: JSON.stringify(local),
};
const run = (args) => {
  const { status } = spawnSync(process.execPath, args, { stdio: 'inherit', env });
  if (status !== 0) process.exit(status ?? 1);
};

run(['./node_modules/vite/bin/vite.js', 'build', '--outDir', 'dist-club', '--emptyOutDir']);
if (process.argv.includes('--test')) {
  const extra = process.argv.slice(process.argv.indexOf('--test') + 1);
  run(['./node_modules/@playwright/test/cli.js', 'test', '--project=club', ...extra]);
}
