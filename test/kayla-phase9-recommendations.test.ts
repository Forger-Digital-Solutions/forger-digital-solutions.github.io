import { describe, it, expect } from 'vitest';
import { canonicalAnswer } from '../src/data/kayla/answers';

/**
 * Phase 9 — Grounded recommendation scoring and availability awareness.
 *
 * Verifies that recommendation queries:
 * 1. Score against canonical project data (categories, problem, differentiation, tags)
 * 2. Return accurate project mappings without hardcoding
 * 3. Include honest status and availability descriptions so unreleased projects
 *    are not recommended as downloadable software
 */

const ctx = { route: '/', pageType: 'home' } as const;

describe('Phase 9 Grounded Recommendations', () => {
  it('recommends active FDS game initiatives for game development and disclaims public release', () => {
    const answer = canonicalAnswer('Which app should I use for game development?', ctx, []);
    expect(answer).toBeDefined();
    expect(answer!.text).toMatch(/State Lines|Hackmanite|ForgeUrWorld|Studio Intelligence Hub/i);
    expect(answer!.text).not.toMatch(/Dead Trails West/i);
    expect(answer!.text).toMatch(/private development|not.*download|no.*playable build/i);
  });

  it('recommends ForgerEMS for technician and drive maintenance', () => {
    const answer = canonicalAnswer('Which tool is for computer repair and technician diagnostics?', ctx, []);
    expect(answer).toBeDefined();
    expect(answer!.text).toContain('ForgerEMS');
    expect(answer!.text).toMatch(/available now|download/i);
  });

  it('recommends Cinnabar for creative writing and visual storytelling instead of retired Kayla AI Publisher', () => {
    const answer = canonicalAnswer('Which project handles writing books and manuscripts?', ctx, []);
    expect(answer).toBeDefined();
    expect(answer!.text).toContain('Cinnabar');
    expect(answer!.text).not.toMatch(/Kayla AI Publisher/i);
    expect(answer!.actions?.[0]?.href).toBe('/models/cinnabar/');
  });

  it('honestly discloses FarmStand Finder is retired when asked about nearby farm stands', () => {
    const answer = canonicalAnswer('What should I use to find nearby farm stands?', ctx, []);
    expect(answer).toBeDefined();
    expect(answer!.text).toContain('FarmStand Finder');
    expect(answer!.text).toMatch(/retired/i);
  });

  it('recommends Jaspilite for autonomous software engineering and repository work instead of retired CodeForge', () => {
    const answer = canonicalAnswer('Which tool helps with autonomous software engineering repositories?', ctx, []);
    expect(answer).toBeDefined();
    expect(answer!.text).toContain('Jaspilite');
    expect(answer!.text).not.toMatch(/CodeForge/i);
    expect(answer!.text).toMatch(/active development/i);
  });

  it('reports current Operation Digital Forge AI research programs without promoting retired lineages', () => {
    const answer = canonicalAnswer('What FDS project is focused on model research and training?', ctx, []);
    expect(answer).toBeDefined();
    expect(answer!.text).toMatch(/Project Forge/i);
    expect(answer!.text).toMatch(/Alexandrite|Hackmanite|Cinnabar/i);
    expect(answer!.text).not.toMatch(/Topaz|Sapphire|Peridot|Garnet|KyraBlox/i);
  });

  it('gracefully handles ambiguous recommendation queries by listing all areas', () => {
    const answer = canonicalAnswer('Which one is best for my needs?', ctx, []);
    expect(answer).toBeDefined();
    expect(answer!.text).toMatch(/depends on the job/i);
  });
});
