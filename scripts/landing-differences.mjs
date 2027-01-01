/** After a failed landing comparison: says in the run's notes how large each difference is and where. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';

const results = path.resolve(import.meta.dirname, '..', 'test-results');
const files = existsSync(results) ? readdirSync(results, { recursive: true }).filter((file) => file.endsWith('-actual.png')) : [];
for (const file of files) {
  const [now, locked] = ['-actual.png', '-expected.png'].map((end) =>
    PNG.sync.read(readFileSync(path.join(results, file.replace('-actual.png', end)))));
  if (now.width !== locked.width || now.height !== locked.height) {
    console.log(`::error title=${path.basename(file)}::The size changed from ${locked.width}x${locked.height} to ${now.width}x${now.height}.`);
    continue;
  }
  let [pixels, largest] = [0, 0];
  const [xs, ys] = [[], []];
  for (let at = 0; at < now.data.length; at += 4) {
    const by = Math.max(...[0, 1, 2].map((part) => Math.abs(now.data[at + part] - locked.data[at + part])));
    if (by === 0) continue;
    pixels += 1;
    largest = Math.max(largest, by);
    xs.push((at / 4) % now.width);
    ys.push(Math.floor(at / 4 / now.width));
  }
  const range = (all) => `${all.reduce((a, b) => Math.min(a, b), Infinity)} to ${all.reduce((a, b) => Math.max(a, b), 0)}`;
  console.log(`::error title=${path.basename(file)}::${pixels} of ${now.width * now.height} pixels differ, by at most ${largest} of 255, within x ${range(xs)}, y ${range(ys)}.`);
}
