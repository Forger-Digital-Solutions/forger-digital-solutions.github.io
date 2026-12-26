import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/** scripts/sync-forgerems-release.mjs, run on a copy of the content against a made-up release. */
const repo = resolve(__dirname, '..');
let dir: string;

const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const read = (path: string) => JSON.parse(readFileSync(join(dir, path), 'utf8'));

function release(version: string, manifest?: object, draft = false) {
  const names = [
    `ForgerEMS-Setup-v${version}.exe`,
    `ForgerEMS-v${version}.zip`,
    `ForgerEMS-v${version}-x86_64.AppImage`,
    `forgerems_${version}_amd64.deb`,
    `ForgerEMS-v${version}-linux-x64.tar.gz`,
  ];
  const from = join(dir, 'from');
  mkdirSync(from);
  const lines = names.map((n) => `${sha(n)}  ${n}`);
  writeFileSync(join(from, 'CHECKSUMS.sha256'), lines.slice(0, 2).join('\n') + '\n');
  writeFileSync(join(from, 'CHECKSUMS-linux.sha256'), lines.slice(2).join('\n') + '\n');

  const assets = names.map((n, i) => ({ id: i + 1, name: n, size: 1000 + i, digest: `sha256:${sha(n)}` }));
  if (manifest) {
    const text = JSON.stringify({
      schema: 1, product: 'ForgerEMS', tag: `v${version}`, version, channel: 'stable', commit: 'b'.repeat(40),
      assets: assets.map((a, i) => ({ name: a.name, size: a.size, sha256: sha(a.name), platform: i < 2 ? 'windows' : 'linux' })),
      ...manifest,
    });
    writeFileSync(join(from, 'release-manifest.json'), text);
    assets.push({ id: 99, name: 'release-manifest.json', size: text.length, digest: 'sha256:' + sha(text) });
  }
  writeFileSync(
    join(from, 'release.json'),
    JSON.stringify({ tag_name: `v${version}`, draft, prerelease: false, published_at: draft ? null : '2027-02-01T00:00:00Z', target_commitish: 'b'.repeat(40), assets }),
  );
  execFileSync('node', [join(dir, 'scripts/sync-forgerems-release.mjs'), `v${version}`, '--from', from], { stdio: 'pipe' });
  return read('content/releases/releases.json').releases[0];
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'fems-sync-'));
  cpSync(join(repo, 'content'), join(dir, 'content'), { recursive: true });
  cpSync(join(repo, 'scripts/sync-forgerems-release.mjs'), join(dir, 'scripts/sync-forgerems-release.mjs'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('recording a ForgerEMS release', () => {
  it('refuses an older stable tag even when the catalog version starts with v', () => {
    const before = read('content/releases/releases.json');
    expect(() => release('1.3.0')).toThrow(/downgrade/);
    expect(read('content/releases/releases.json')).toEqual(before);
  });

  it('rejects duplicate manifest names before resolving a package', () => {
    expect(() => release('1.3.1', { assets: [{ name: 'duplicate' }, { name: 'duplicate' }] })).toThrow(/duplicate/);
  });

  it('rejects unpublished drafts without changing the catalog', () => {
    const before = read('content/releases/releases.json');
    expect(() => release('1.3.1', { codeSigning: { windows: 'unsigned', linux: 'unsigned' } }, true)).toThrow(/still a draft/);
    expect(read('content/releases/releases.json')).toEqual(before);
  });

  it('rejects a manifest with an inconsistent channel', () => {
    expect(() => release('1.3.1', { channel: 'preview', codeSigning: { windows: 'unsigned', linux: 'unsigned' } })).toThrow(/identity mismatch/);
  });

  it('rejects a package digest mismatch in the manifest', () => {
    expect(() => release('1.3.1', { assets: [{ name: 'ForgerEMS-Setup-v1.3.1.exe', sha256: '0'.repeat(64) }], codeSigning: { windows: 'unsigned', linux: 'unsigned' } })).toThrow(/manifest mismatch/);
  });

  it('takes the summary, limitations and signing state from the release manifest', () => {
    const entry = release('1.3.1', {
      summary: 'A fix for the drive validator.',
      knownLimitations: ['Downloads are not code-signed.', 'Not tested on real drives.'],
      codeSigning: { windows: 'unsigned', linux: 'unsigned' },
    });

    expect(entry.notes).toBe('A fix for the drive validator.');
    expect(entry.limitations).toBe('Downloads are not code-signed. Not tested on real drives.');
    expect(entry.signingStatus).toContain('Unsigned');
    expect(entry.channel).toBe('Stable');
    expect(entry.detectsFakeCapacity).toBe(true);
    expect(entry.setupKeepsUserFiles).toBe(true);
    const news = read('content/publications/updates.json').updates[0];
    expect(news.summary).toBe('A fix for the drive validator.');
  });

  it('does not call signed Windows files unsigned', () => {
    const entry = release('1.4.0', {
      summary: 'Signed.',
      knownLimitations: ['Linux packages are not signed.'],
      codeSigning: { windows: 'authenticode', linux: 'unsigned' },
    });

    expect(entry.signingStatus).toContain('Windows files are code-signed');
  });

  it('rejects a manifest from another commit before changing the catalog', () => {
    const before = read('content/releases/releases.json');
    expect(() => release('1.3.1', { commit: 'c'.repeat(40) })).toThrow();
    expect(read('content/releases/releases.json')).toEqual(before);
  });

  it('rejects an incomplete package manifest', () => {
    expect(() => release('1.3.1', { assets: [], codeSigning: { windows: 'unsigned', linux: 'unsigned' } })).toThrow();
  });

  it('requires a manifest for releases after 1.3.0, rather than inventing a description', () => {
    expect(() => release('1.3.1')).toThrow();
  });
});
