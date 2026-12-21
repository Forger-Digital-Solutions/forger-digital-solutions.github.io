/**
 * Sync built Vite dist/ bundles for the 3 workspace Arcade titles into public/arcade/<slug>/
 * so Astro dev, Astro build, CI site-QA, and Pages deploys always serve the freshly built games.
 *
 * Strictly preserves public/arcade/buck-run/ untouched.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const arcadeRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(arcadeRoot, '..');

const SLUGS = ['territory-rush', 'jungle-swing', 'ragdoll-rampage'];

for (const slug of SLUGS) {
  const srcDir = path.join(arcadeRoot, slug, 'dist');
  const dstDir = path.join(repoRoot, 'public', 'arcade', slug);
  if (!fs.existsSync(path.join(srcDir, 'index.html'))) {
    throw new Error(`Missing built dist/index.html for ${slug}: ${srcDir}`);
  }
  fs.rmSync(dstDir, { recursive: true, force: true });
  fs.mkdirSync(dstDir, { recursive: true });
  fs.cpSync(srcDir, dstDir, { recursive: true });
  const assetsDir = path.join(dstDir, 'assets');
  const jsFiles = fs.existsSync(assetsDir)
    ? fs.readdirSync(assetsDir).filter((f) => f.endsWith('.js'))
    : [];
  console.log(`[sync-public-arcade] Synced ${slug} -> public/arcade/${slug}/ (${jsFiles.join(', ')})`);
}
