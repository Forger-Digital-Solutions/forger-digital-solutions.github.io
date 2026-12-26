// Records a ForgerEMS GitHub release on the website.
//
//   node scripts/sync-forgerems-release.mjs v1.3.0-preview.1            (published release)
//   node scripts/sync-forgerems-release.mjs v1.3.0-preview.1 --draft    (prepare before publishing)
//   node scripts/sync-forgerems-release.mjs --check                      (has the site drifted?)
//
// Needs `gh` signed in with access to the repository. Every file's digest, as
// GitHub reports it, must match the CHECKSUMS file shipped with the release, or
// nothing is written. Earlier releases stay listed, so their downloads remain.
// Releases after 1.3.0 describe themselves in release-manifest.json: summary,
// limitations and signing state come from there, not from this script.
// Option for tests: --from <dir> reads release.json, CHECKSUMS and the manifest there.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const repo = 'Forger-Digital-Solutions/ForgerEMS';
const root = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const tag = args.find((a) => /^v\d+\.\d+\.\d+(-preview\.\d+)?$/.test(a));
const allowDraft = args.includes('--draft');
const fromDir = args.includes('--from') ? args[args.indexOf('--from') + 1] : null;
const check = args.includes('--check');
const fail = (message) => { console.error(`sync-forgerems-release: ${message}`); process.exit(1); };
if (!tag && !check) fail('give a release tag such as v1.3.0 or v1.3.0-preview.1');

const gh = (path, accept) =>
  execFileSync('gh', ['api', ...(accept ? ['-H', `Accept: ${accept}`] : []), path], { encoding: 'utf8', maxBuffer: 1 << 26 });

/** -1, 0 or 1 comparing the numeric parts of two versions. */
const compareCore = (a, b) => {
  const [x, y] = [a, b].map((v) => v.replace(/^v/, '').replace(/-.*$/, '').split('.').map(Number));
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return Math.sign(x[i] - y[i]);
  return 0;
};

function compareRelease(a, b) {
  const stage = v => v.includes('-preview.') ? Number(v.split('-preview.')[1]) : Infinity;
  return compareCore(a, b) || (stage(a) === stage(b) ? 0 : Math.sign(stage(a) - stage(b)));
}

function rejectDuplicates(entries) {
  if (!Array.isArray(entries) || new Set(entries.map(a => a.name)).size !== entries.length)
    fail('missing or duplicate release assets');
}

if (check) {
  const recorded = JSON.parse(readFileSync(join(root, 'content/releases/releases.json'), 'utf8'))
    .releases.find((r) => r.product === 'ForgerEMS');
  const published = JSON.parse(gh(`repos/${repo}/releases?per_page=30`)).filter((r) => !r.draft);
  const newest = [...published].sort((a, b) => b.published_at.localeCompare(a.published_at))[0];
  const current = published.find((r) => r.tag_name === recorded.version);
  const problems = [];
  if (!current) problems.push(`the site offers ${recorded.version}, which is not a published release`);
  if (newest && newest.tag_name !== recorded.version) {
    problems.push(`${newest.tag_name} is published but the site still offers ${recorded.version}`);
  }
  const core = recorded.version.slice(1).split('-')[0];
  const expected = [
    `ForgerEMS-Setup-v${core}.exe`, `ForgerEMS-v${core}.zip`, `ForgerEMS-v${core}-x86_64.AppImage`,
    `forgerems_${core}_amd64.deb`, `ForgerEMS-v${core}-linux-x64.tar.gz`,
  ];
  if (current && (recorded.artifacts.length !== expected.length || expected.some(name => !recorded.artifacts.some(a => a.filename === name)))) problems.push('the current release needs the five expected distributions');
  if (current && (current.prerelease !== (recorded.channel === 'Public Preview') || current.prerelease !== recorded.version.includes('-preview.'))) problems.push('channel mismatch');
  if (current && current.target_commitish !== recorded.sourceCommit) problems.push('source commit mismatch');
  if (current && current.published_at.slice(0, 10) !== recorded.date) problems.push('publication date mismatch');
  if (current && compareCore(recorded.version, '1.3.0') > 0) {
    const manifestAsset = current.assets.find(a => a.name === 'release-manifest.json');
    if (!manifestAsset) fail('published release is missing its manifest');
    const text = gh(`repos/${repo}/releases/assets/${manifestAsset.id}`, 'application/octet-stream');
    if (manifestAsset.digest !== 'sha256:' + createHash('sha256').update(text).digest('hex')) fail('published manifest digest mismatch');
    const manifest = JSON.parse(text);
    rejectDuplicates(manifest.assets);
    rejectDuplicates(current.assets);
    if (manifest.schema !== 1 || manifest.product !== 'ForgerEMS' || manifest.commit !== recorded.sourceCommit || manifest.tag !== recorded.version || manifest.version !== recorded.version.slice(1)
        || manifest.channel !== (current.prerelease ? 'preview' : 'stable')) problems.push('published manifest identity mismatch');
    const signing = manifest.codeSigning?.windows;
    if (manifest.codeSigning?.linux !== 'unsigned' || !['unsigned', 'authenticode'].includes(signing)
        || (signing === 'unsigned') !== recorded.signingStatus.startsWith('Unsigned')) problems.push('signing status mismatch');
    for (const file of recorded.artifacts) {
      const subject = manifest.assets?.find(a => a.name === file.filename);
      if (!subject || subject.sha256 !== file.sha256 || subject.size !== file.sizeBytes || subject.platform !== file.platform) problems.push(`manifest mismatch for ${file.filename}`);
    }
  }
  for (const file of current ? recorded.artifacts : []) {
    if (file.downloadUrl !== `https://github.com/${repo}/releases/download/${recorded.version}/${file.filename}`) problems.push(`incorrect download URL for ${file.filename}`);
    const asset = current.assets.find((a) => a.name === file.filename);
    if (!asset) problems.push(`${file.filename} is no longer on the release`);
    else if (asset.size !== file.sizeBytes || asset.digest?.toLowerCase() !== `sha256:${file.sha256.toLowerCase()}`) {
      problems.push(`${file.filename} differs from what the site states`);
    }
  }
  if (problems.length) fail(`the website and the releases disagree:\n  - ${problems.join('\n  - ')}`);
  console.log(`The website matches ${recorded.version}: ${recorded.artifacts.length} files.`);
  process.exit(0);
}

const release = fromDir
  ? JSON.parse(readFileSync(join(fromDir, 'release.json'), 'utf8'))
  : JSON.parse(gh(`repos/${repo}/releases?per_page=30`)).find((r) => r.tag_name === tag);
if (!release || release.tag_name !== tag) fail(`no release tagged ${tag}`);
if (!release.draft && !release.published_at) fail(`${tag} has no publication date`);
if (release.prerelease !== tag.includes('-preview.')) fail('release channel does not match the tag');
if (release.draft && !allowDraft) fail(`${tag} is still a draft; publish it first, or pass --draft to prepare`);

const assetText = (name) => {
  if (fromDir) return readFileSync(join(fromDir, name), 'utf8');
  const asset = release.assets.find((a) => a.name === name) ?? fail(`release has no ${name}`);
  return gh(`repos/${repo}/releases/assets/${asset.id}`, 'application/octet-stream');
};
const checksums = new Map();
for (const file of ['CHECKSUMS.sha256', 'CHECKSUMS-linux.sha256']) {
  for (const line of assetText(file).split(/\r?\n/)) {
    const match = /^([0-9a-f]{64})\s+\*?(.+)$/i.exec(line.trim());
    if (match && checksums.has(match[2])) fail('duplicate checksum entry');
    if (match) checksums.set(match[2], match[1].toLowerCase());
  }
}

const version = tag.slice(1).replace(/-preview\.\d+$/, '');
const preview = tag.includes('-preview.');
const wanted = [
  ['windows', 'Windows Installer', 'Windows EXE Installer', `ForgerEMS-Setup-v${version}.exe`],
  ['windows', 'Windows Portable ZIP', 'Portable ZIP', `ForgerEMS-v${version}.zip`],
  ['linux', 'Linux AppImage', 'AppImage', `ForgerEMS-v${version}-x86_64.AppImage`],
  ['linux', 'Debian / Ubuntu package', '.deb', `forgerems_${version}_amd64.deb`],
  ['linux', 'Linux portable archive', '.tar.gz', `ForgerEMS-v${version}-linux-x64.tar.gz`],
];
const artifacts = wanted.map(([platform, name, installerType, filename]) => {
  const asset = release.assets.find((a) => a.name === filename) ?? fail(`release has no ${filename}`);
  const digest = /^sha256:([0-9a-f]{64})$/i.exec(asset.digest ?? '')?.[1].toLowerCase();
  if (!digest || digest !== checksums.get(filename)) fail(`${filename}: GitHub's digest and the CHECKSUMS file disagree`);
  if (!(asset.size > 0)) fail(`${filename} is empty`);
  return {
    platform, name, filename, installerType, sizeBytes: asset.size, sha256: digest,
    downloadUrl: `https://github.com/${repo}/releases/download/${tag}/${filename}`,
  };
});

const date = (release.published_at ?? release.created_at).slice(0, 10);
const commit = release.target_commitish;
if (!/^[0-9a-f]{40}$/.test(commit)) fail(`release target '${commit}' is not a commit id`);
const releaseUrl = `https://github.com/${repo}/releases/tag/${tag}`;

const hasManifest = fromDir
  ? existsSync(join(fromDir, 'release-manifest.json'))
  : release.assets.some((a) => a.name === 'release-manifest.json');
const manifestText = hasManifest ? assetText('release-manifest.json') : null;
const manifest = manifestText ? JSON.parse(manifestText) : null;
if (manifest) {
  rejectDuplicates(release.assets);
  rejectDuplicates(manifest.assets);
  const manifestAsset = release.assets.find(a => a.name === 'release-manifest.json');
  if (!manifestAsset || manifestAsset.digest !== 'sha256:' + createHash('sha256').update(manifestText).digest('hex')) fail('manifest digest mismatch');
  if (manifest.schema !== 1 || manifest.product !== 'ForgerEMS' || manifest.commit !== commit ||
      manifest.tag !== tag || manifest.version !== tag.slice(1) || manifest.channel !== (preview ? 'preview' : 'stable')) fail('release manifest identity mismatch');
  if (!['unsigned', 'authenticode'].includes(manifest.codeSigning?.windows) || manifest.codeSigning?.linux !== 'unsigned') fail('unknown signing status');
  for (const file of artifacts) {
    const subject = manifest.assets?.find(a => a.name === file.filename);
    if (!subject || subject.platform !== file.platform || subject.size !== file.sizeBytes || subject.sha256 !== file.sha256) fail(`manifest mismatch for ${file.filename}`);
  }
}
if (!manifest && compareCore(version, '1.3.0') > 0) fail(`${tag} has no release-manifest.json`);
const detectsFakeCapacity = compareCore(version, '1.3.1') >= 0;
const setupKeepsUserFiles = compareCore(version, '1.3.1') >= 0;
const summary = manifest?.summary
  ?? 'First release with a native Linux app; rebuilt Windows interface; drive checks now read past the operating system cache.';
const limitations = manifest?.knownLimitations ?? [
  'Binaries are unsigned.',
  'Not yet tested with physical USB drives.',
  'The Linux app has no Ventoy install, port mapping or support bundles.',
  'The drive check cannot detect a fake-capacity drive.',
];
const windowsSigned = manifest?.codeSigning?.windows === 'authenticode';
const signingStatus = windowsSigned
  ? 'Windows files are code-signed; Linux packages are checksummed, not signed'
  : 'Unsigned binaries (Windows SmartScreen may warn)';

const readJson = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'));
const writeJson = (path, value) => writeFileSync(join(root, path), JSON.stringify(value, null, 2) + '\n');

const releases = readJson('content/releases/releases.json');
const active = releases.releases.find(r => r.product === 'ForgerEMS');
if (active && compareRelease(tag, active.version) < 0) fail('refusing to downgrade the public release');
const id = `forgerems-${tag}`;
releases.releases = [
  {
    id,
    product: 'ForgerEMS',
    version: tag,
    date,
    channel: preview ? 'Public Preview' : 'Stable',
    os: 'Windows 10 / 11 and Linux',
    architecture: 'x64',
    signingStatus,
    availability: 'Available on GitHub Releases',
    sourceCommit: commit,
    releaseUrl,
    pageUrl: '/forgerems/',
    notes: summary,
    limitations: limitations.join(' '),
    detectsFakeCapacity,
    setupKeepsUserFiles,
    artifacts,
  },
  ...releases.releases.filter((r) => r.id !== id),
];
releases.last_updated = date;
writeJson('content/releases/releases.json', releases);

// Registry: rewrite only the ForgerEMS entry so the rest of the file is untouched.
const registryPath = join(root, 'content/public-status/registry.json');
const registryText = readFileSync(registryPath, 'utf8');
const entry = JSON.parse(registryText).entries.find((e) => e.id === 'forgerems') ?? fail('registry has no forgerems entry');
Object.assign(entry, {
  version: tag,
  base_architecture: 'Windows (WPF) and Linux (Avalonia) desktop applications on .NET 10',
  modalities: ['Windows Desktop Application', 'Linux Desktop Application'],
  license_info: 'Proprietary (GitHub Releases)',
  verified_capabilities: [
    `Publicly downloadable Windows installer and portable ZIP, and Linux AppImage, .deb and .tar.gz on GitHub Releases (${tag})`,
    `USB toolkit creation, drive ${detectsFakeCapacity ? 'capacity' : 'read, write'} and speed checks, driver guidance and hardware information`,
    'Published SHA-256 verification checksums for every artifact',
  ],
  known_limitations: limitations,
  public_summary: 'Local-first technician workbench for Windows and Linux: USB toolkit creation, drive checks, driver guidance and hardware information.',
  public_evidence: `Verified GitHub Release ${tag} (${date}, commit ${commit}) with SHA-256 checksums.`,
  last_verified: date,
});
const idAt = registryText.indexOf('"id": "forgerems",');
const open = registryText.lastIndexOf('{', idAt);
let depth = 0;
let close = open;
for (let inString = false; close < registryText.length; close++) {
  const c = registryText[close];
  if (inString) { if (c === '\\') close++; else if (c === '"') inString = false; continue; }
  if (c === '"') inString = true;
  else if (c === '{') depth++;
  else if (c === '}' && --depth === 0) break;
}
const block = JSON.stringify(entry, null, 2).split('\n').join('\n    ');
writeFileSync(registryPath, registryText.slice(0, open) + block + registryText.slice(close + 1));

// News: insert one item at the top of the list, leaving the rest of the file as written.
const updatesPath = join(root, 'content/publications/updates.json');
const updatesText = readFileSync(updatesPath, 'utf8');
const newsId = `forgerems-${tag.replaceAll('.', '-')}`;
if (!JSON.parse(updatesText).updates.some((u) => u.id === newsId)) {
  const item = {
    id: newsId,
    date,
    category: 'Releases',
    title: `ForgerEMS ${tag} ${preview ? 'Public Preview ' : ''}Available for Windows and Linux`,
    summary,
    readingTime: '3 min read',
    related: ['ForgerEMS'],
    href: '/forgerems/',
  };
  const listStart = updatesText.indexOf('[', updatesText.indexOf('"updates"')) + 1;
  const block = JSON.stringify(item, null, 2).split('\n').join('\n    ');
  writeFileSync(updatesPath, `${updatesText.slice(0, listStart)}\n    ${block},${updatesText.slice(listStart)}`);
}
console.log(`Recorded ${tag}: ${artifacts.length} files.`);
