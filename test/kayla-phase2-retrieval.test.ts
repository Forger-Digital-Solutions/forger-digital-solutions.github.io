import { describe, it, expect, beforeEach } from 'vitest';
import { retrieveKnowledge, resolveEntity, fuzzySimilarity } from '../src/data/kayla/retrieval';
import type { KaylaPageContext } from '../src/data/kayla/types';

describe('Kayla Phase 2 - Fuzzy Retrieval', () => {
  it('handles typos in ForgerEMS', () => {
    const results = retrieveKnowledge('FogerEMS');
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].doc.text.toLowerCase()).toContain('forgerems');
  });

  it('handles "Forger EMS" with space', () => {
    const results = retrieveKnowledge('Forger EMS');
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].doc.text.toLowerCase()).toContain('forgerems');
  });

  it('handles Jaspilite fuzzy typo', () => {
    const results = retrieveKnowledge('Jaspilte');
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].doc.text.toLowerCase()).toContain('jaspilite');
  });

  it('handles ForgeUrWorld variations', () => {
    const results = retrieveKnowledge('ForgeUrWorld Roblox');
    expect(results.length).toBeGreaterThan(0);
    const combined = results.map(r => r.doc.text.toLowerCase()).join(' ');
    expect(combined).toContain('forgeurworld');
  });

  it('handles BattleVerse typo', () => {
    const results = retrieveKnowledge('BatleVerse');
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].doc.text.toLowerCase()).toContain('battleverse');
  });

  it('handles Kayla assistant retrieval without promoting retired standalone publisher', () => {
    const results = retrieveKnowledge('Kayla');
    expect(results.length).toBeGreaterThan(0);
    const combined = results.map(r => r.doc.text.toLowerCase()).join(' ');
    expect(combined).toContain('embedded read-only ai assistant');
  });

  it('resolves entity aliases', () => {
    expect(resolveEntity('gems')).toBeUndefined();
    expect(resolveEntity('forger ems')).toBe('forgerems');
    expect(resolveEntity('ems')).toBe('forgerems');
    expect(resolveEntity('jaspilite')).toBe('jaspilite');
    expect(resolveEntity('forgeurworld')).toBe('forgeurworld');
  });

  it('does not resolve an entity from generic words', () => {
    // "toolkit" used to alias ForgerEMS and "the" used to alias We The People,
    // so any sentence containing them resolved to a product.
    expect(resolveEntity('toolkit')).toBeUndefined();
    expect(resolveEntity('the')).toBeUndefined();
    expect(resolveEntity("what is the weather today")).toBeUndefined();
    expect(resolveEntity('Who founded Forger Digital Solutions?')).not.toBe('codeforge');
  });

  it('resolves fuzzy entity names', () => {
    expect(resolveEntity('FogerEMS')).toBe('forgerems');
  });

  it('boosts results based on page context', () => {
    const context: KaylaPageContext = {
      route: '/products/jaspilite/',
      pageType: 'project',
      entity: 'jaspilite'
    };
    const results = retrieveKnowledge('jaspilite', context);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].doc.entityId).toBe('jaspilite');
  });
});

describe('Kayla Phase 2 - Fuzzy Similarity', () => {
  it('returns 1 for identical strings', () => {
    expect(fuzzySimilarity('forgerems', 'forgerems')).toBe(1);
  });

  it('returns high value for small typos', () => {
    const sim = fuzzySimilarity('forgerems', 'fogerems');
    expect(sim).toBeGreaterThan(0.8);
  });

  it('returns low value for unrelated strings', () => {
    const sim = fuzzySimilarity('xyzabc', 'forgerems');
    expect(sim).toBeLessThan(0.5);
  });
});

describe('Kayla Phase 2 - Retrieval Ranking', () => {
  it('ranks exact matches above partial matches', () => {
    const results = retrieveKnowledge('ForgerEMS');
    expect(results.length).toBeGreaterThan(0);
    const forgeremsResult = results.find(r => r.doc.entityId === 'forgerems');
    expect(forgeremsResult).toBeDefined();
    expect(forgeremsResult!.score).toBeGreaterThan(10);
  });

  it('returns multiple results for broad queries', () => {
    const results = retrieveKnowledge('projects apps');
    expect(results.length).toBeGreaterThanOrEqual(2);
  });

  it('returns empty array for empty query', () => {
    const results = retrieveKnowledge('');
    expect(results.length).toBe(0);
  });

  it('handles nonsense queries gracefully', () => {
    const results = retrieveKnowledge('xyznonexistent123');
    expect(results.length).toBe(0);
  });
});
