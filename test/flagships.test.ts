import { expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import portfolio from '../content/portfolio.json';
import { flagshipEntries } from '../src/data/registry';

const approved = ['alexandrite', 'devils-country', 'forgerems', 'forgeurworld', 'hackmanite', 'jaspilite'];
const retired = /state[\s_-]*lines|cinnabar|battle[\s_-]*verse/i;

it('publishes exactly six flagships with approved pages and briefs', () => {
  expect(portfolio.map(p => p.id).sort()).toEqual(approved);
  expect(flagshipEntries.map(e => e.id).sort()).toEqual(approved);
  for (const {id, route} of flagshipEntries) {
    expect(existsSync('public/media/' + id + '.pdf')).toBe(true);
    const base = 'src/pages' + route.replace(/\/$/, '');
    expect(existsSync(base + '.astro') || existsSync(base + '/index.astro')).toBe(true);
  }
});

it('keeps retired names out of public copy, navigation, metadata and Kayla', () => {
  for (const root of ['src', 'content', 'public']) {
    for (const rel of readdirSync(root, {recursive:true, encoding:'utf8'})) {
      if (!/\.(astro|ts|json|js|md|css|xml|svg|html|txt)$/i.test(rel)) continue;
      const path = join(root, rel);
      const source = readFileSync(path, 'utf8');
      if (retired.test(rel)) {
        expect(root).toBe('public');
        expect(source).toContain('0;url=/products/');
        expect(source).toContain('noindex');
      }
      expect(retired.test(source), path).toBe(false);
    }
  }
});
