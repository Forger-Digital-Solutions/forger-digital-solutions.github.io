// Production verification: consolidated flagship routes, ForgerEMS SHA-256 digests,
// retired-route fail-closed notices, and removed CodeForge ZIP 404 verification.
// Run after deployment: node scripts/verify-production.cjs [baseUrl]

const BASE = (process.argv[2] || 'https://forgerdigitalsolutions.com').replace(/\/+$/, '');
// The current release, from the same file the pages are built from.
const current = require('../content/releases/releases.json').releases.find((r) => r.product === 'ForgerEMS');
const FORGEREMS_VERSION = current.version;
const FORGEREMS_ZIP_SHA = current.artifacts.find((a) => a.filename.endsWith('.zip')).sha256;
const FORGEREMS_EXE_SHA = current.artifacts.find((a) => a.filename.endsWith('.exe')).sha256;
const REMOVED_ARCHIVE_URL = '/downloads/codeforge/CodeForge-source-6b0770b.zip';

const activeRoutes = [
  ['/', ['Forger Digital Solutions', 'Studio Intelligence Hub', 'Build the tools. Build the worlds.']],
  ['/solutions/studio-intelligence-hub/', ['Studio Intelligence Hub', 'read-only']],
  ['/products/', ['Jaspilite', 'BattleVerse', 'ForgeUrWorld', 'ForgerEMS']],
  ['/products/jaspilite/', ['Jaspilite']],
  ['/products/battleverse/', ['Forge BattleVerse']],
  ['/products/forgeurworld/', ['ForgeUrWorld Roblox Plugin']],
  ['/models/', ['Hackmanite', 'Alexandrite', 'Cinnabar']],
  ['/models/hackmanite/', ['Hackmanite']],
  ['/models/alexandrite/', ['Alexandrite']],
  ['/models/cinnabar/', ['Cinnabar']],
  ['/research/project-forge/', ['Project Forge']],
  ['/research/laboratory/', ['Engineering Laboratory', 'Question to iteration', '2026-10-08']],
  ['/studio/state-lines/', ['State Lines']],
  ['/studio/devils-country/', ['Devils Country']],
  ['/forgerems/', ['ForgerEMS', FORGEREMS_VERSION, FORGEREMS_ZIP_SHA, FORGEREMS_EXE_SHA]],
  ['/forged/', ['ForgerEMS', FORGEREMS_VERSION, FORGEREMS_ZIP_SHA, FORGEREMS_EXE_SHA]],
  ['/downloads/', ['ForgerEMS', FORGEREMS_VERSION, FORGEREMS_ZIP_SHA, FORGEREMS_EXE_SHA]],
  ['/releases/', ['ForgerEMS', FORGEREMS_VERSION, FORGEREMS_ZIP_SHA, FORGEREMS_EXE_SHA]],
  ['/projects/', ['ForgerEMS']],
  ['/technology/', ['Technology in context']],
  ['/company/', ['Studio Intelligence Hub', 'Forger Digital Solutions']],
  ['/about/', ['Forger Digital Solutions']],
  ['/faq/', ['ForgerEMS']],
  ['/support/', ['Support Forger Digital Solutions']],
  ['/privacy/', []],
  ['/terms/', []],
];

const retiredRoutes = [
  '/projects/codeforge/',
  '/projects/forge-control/',
  '/projects/dead-trails-west/',
  '/projects/kayla-ai-publisher/',
  '/projects/we-the-people/',
  '/projects/farmstand-finder/',
  '/codeforge/sign-in/',
  '/codeforge/upgrade/',
];

let failures = 0;
const fail = (msg) => { failures++; console.log('FAIL', msg); };

(async () => {
  for (const [route, markers] of activeRoutes) {
    try {
      const res = await fetch(BASE + route, { redirect: 'follow' });
      if (res.status !== 200) { fail(`${route} -> ${res.status}`); continue; }
      const html = await res.text();
      const missing = markers.filter((m) => !html.includes(m));
      if (missing.length) fail(`${route} missing markers: ${missing.join(' | ')}`);
      else console.log('ok  ', route);
    } catch (e) {
      fail(`${route} -> ${e.message}`);
    }
  }

  for (const route of retiredRoutes) {
    try {
      const res = await fetch(BASE + route, { redirect: 'follow' });
      if (res.status !== 200) { fail(`${route} -> ${res.status}`); continue; }
      const html = await res.text();
      if (!html.includes('noindex, nofollow')) fail(`${route} missing noindex, nofollow`);
      else if (!html.includes('Archived Legacy Route')) fail(`${route} missing retired archival notice`);
      else console.log('ok  ', route, '(noindex retired notice)');
    } catch (e) {
      fail(`${route} -> ${e.message}`);
    }
  }

  // Legacy /lab static redirect check
  try {
    const res = await fetch(BASE + '/lab/', { redirect: 'follow' });
    const html = await res.text();
    if (res.status !== 200 || !html.includes('/research/laboratory/') || !html.includes('noindex, follow')) {
      fail(`/lab/ redirect check failed (status ${res.status})`);
    } else {
      console.log('ok   /lab/ (static noindex redirect -> /research/laboratory/)');
    }
  } catch (e) {
    fail(`/lab/ -> ${e.message}`);
  }

  // Removed CodeForge ZIP must return 404 on public web distribution
  try {
    const res = await fetch(BASE + REMOVED_ARCHIVE_URL, { redirect: 'follow' });
    if (res.status !== 404) {
      fail(`${REMOVED_ARCHIVE_URL} expected 404, got ${res.status}`);
    } else {
      console.log('ok  ', `${REMOVED_ARCHIVE_URL} -> 404 (removed from public distribution)`);
    }
  } catch (e) {
    fail(`${REMOVED_ARCHIVE_URL} -> ${e.message}`);
  }

  console.log(failures === 0 ? 'PRODUCTION VERIFICATION: ALL PASS' : `PRODUCTION VERIFICATION: ${failures} FAILURES`);
  process.exit(failures === 0 ? 0 : 1);
})();
