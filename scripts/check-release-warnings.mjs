// After `astro build`: every page that links a ForgerEMS release must carry the data-loss
// warning naming each affected version, for as long as any listed release is affected.
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');
const { releases, setupFileLossAlsoAffects = [] } = JSON.parse(readFileSync(join(root, 'content/releases/releases.json'), 'utf8'));
const affected = [
  ...releases.filter((r) => r.product === 'ForgerEMS' && r.setupKeepsUserFiles === false).map((r) => r.version),
  ...setupFileLossAlsoAffects,
];

const pages = readdirSync(dist, { recursive: true }).filter((f) => String(f).endsWith('.html'));
const problems = [];
let linking = 0;
for (const page of pages) {
  const html = readFileSync(join(dist, String(page)), 'utf8');
  if (!/href="[^"]*github\.com\/Forger-Digital-Solutions\/ForgerEMS\/releases/i.test(html)) continue;
  linking += 1;
  if (affected.length === 0) continue;
  const warning = html.match(/<aside[^>]*data-forgerems-data-loss[\s\S]*?<\/aside>/);
  if (!warning) {
    problems.push(`${relative('.', String(page))}: links a ForgerEMS release without the data-loss warning`);
    continue;
  }
  for (const version of affected) {
    if (!warning[0].includes(version)) problems.push(`${page}: the warning does not name ${version}`);
  }
}

if (linking === 0) problems.push('no built page links a ForgerEMS release; the check is looking in the wrong place');
if (problems.length) {
  console.error(`Release warnings: ${problems.length} problem(s)`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log(`Release warnings: ${linking} pages link a ForgerEMS release; affected versions: ${affected.join(', ') || 'none'}; all covered.`);
