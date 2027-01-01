/**
 * Records landing page baselines on this machine from the locked commit, not from the code being
 * checked. Different systems draw text slightly differently, so CI records its own set each run
 * and then compares the current code with it, pixel for pixel.
 *
 * The locked commit is in tests/browser/landing/REFERENCE. Move it only when the owner has asked
 * for a landing page change.
 */
import { execSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const reference = readFileSync(path.join(root, 'tests/browser/landing/REFERENCE'), 'utf8').trim();
if (!/^[0-9a-f]{40}$/.test(reference)) throw new Error('REFERENCE must hold one full commit id.');

const copy = path.join(root, '.landing-reference');
const run = (command, cwd = root, env = {}) =>
  execSync(command, { cwd, stdio: 'inherit', env: { ...process.env, ...env } });

if (existsSync(copy)) run(`git worktree remove --force "${copy}"`);
run(`git worktree add --detach "${copy}" ${reference}`);
try {
  run('npm ci --no-audit --no-fund', copy);
  run('npm run build', copy);
  const locked = { PREVIEW_DIR: path.join(copy, 'dist') };
  // A slow machine can take a picture a moment too early. A recording counts only when the locked
  // page itself matches it, pixel for pixel
  for (let round = 1; ; round += 1) {
    run('npx playwright test --project=landing --update-snapshots=all', root, locked);
    try {
      run('npx playwright test --project=landing --repeat-each=2', root, locked);
      break;
    } catch (error) {
      if (round === 4) throw error;
      console.log(`The locked page did not match its own pictures. Recording them again, round ${round + 1}.`);
    }
  }
  // Kept, so a failing comparison can be tried with the locked page itself
  cpSync(path.join(copy, 'dist'), path.join(root, 'dist-reference'), { recursive: true });
} finally {
  run(`git worktree remove --force "${copy}"`);
}
