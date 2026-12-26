import { forgeremsVersion, forgeremsRelease, forgeremsPlatforms } from '../forgerems-release';
import type { KaylaRelease } from './types';
import { products } from '../products';

const codeforgeProduct = products.find((product) => product.slug === 'codeforge');
const forgeremsProduct = products.find((product) => product.slug === 'forgerems');

export const releases: KaylaRelease[] = [
  {
    appId: 'codeforge',
    version: codeforgeProduct?.version || 'v0.2.0',
    status: 'paused',
    date: '2026-08-29',
    notes: 'Historical record: the last version listed on this website was v0.2.0. CodeForge has been retired from active public distribution and superseded by Jaspilite.',
    downloads: [],
    changelog: 'Retired from public distribution; no installer, portable build, or source ZIP is offered on this website.'
  },
  {
    appId: 'forgerems',
    version: forgeremsProduct?.version || 'Public Preview',
    status: 'preview',
    date: forgeremsRelease.date,
    notes: `ForgerEMS ${forgeremsVersion} public preview: ${forgeremsPlatforms} technician diagnostics, USB toolkit creation, drive validation, USB and port intelligence, system information, driver guidance, and local-first diagnostics.`,
    downloads: forgeremsProduct?.downloadUrl ? [forgeremsProduct.downloadUrl] : [],
    changelog: 'Release packages and SHA-256 checksums are maintained on GitHub Releases.'
  }
];

export function getReleaseForApp(appId: string): KaylaRelease | undefined {
  return releases.find(r => r.appId === appId);
}

export function getLatestRelease(appId: string): KaylaRelease | undefined {
  const appReleases = releases.filter(r => r.appId === appId);
  if (appReleases.length === 0) return undefined;
  return appReleases.sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0];
}
