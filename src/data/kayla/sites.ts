import type { KaylaFdsSite } from './types';
import { siteConfig } from '../../config/site';

const baseUrl = siteConfig.siteUrl.replace(/\/+$/, '');

export const officialSites: KaylaFdsSite[] = [
  {
    id: 'fds-website',
    name: 'Forger Digital Solutions Official Website',
    origin: baseUrl,
    authority: 1.0,
    enabled: true
  },
  {
    id: 'forged-page',
    name: 'Forged — FDS App Storefront',
    origin: `${baseUrl}/forged`,
    authority: 0.95,
    enabled: true
  }
];

export function getOfficialSite(id: string): KaylaFdsSite | undefined {
  return officialSites.find(s => s.id === id);
}

export function getEnabledOfficialSites(): KaylaFdsSite[] {
  return officialSites.filter(s => s.enabled);
}
