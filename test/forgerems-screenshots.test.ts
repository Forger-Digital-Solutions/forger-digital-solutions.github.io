import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { forgeremsScreenshots } from '../src/data/forgerems-screenshots';

const publicDir = join(process.cwd(), 'public');

describe('ForgerEMS version-gated screenshots', () => {
  for (const version of ['v1.3.1-preview.2', 'v1.4.0', 'v1.4.0-rc.1']) {
    it(`ships valid non-empty screenshot assets for ${version}`, () => {
      const shots = forgeremsScreenshots(version);
      expect(shots.length).toBeGreaterThanOrEqual(6);
      for (const shot of shots) {
        expect(shot.src.startsWith('/images/forgerems/')).toBe(true);
        const filePath = join(publicDir, shot.src.replace(/^\//, ''));
        expect(existsSync(filePath), `Missing screenshot file: ${filePath}`).toBe(true);
        expect(statSync(filePath).size).toBeGreaterThan(1000);
        expect(shot.alt.trim().length).toBeGreaterThan(10);
      }
    });
  }

  it('includes both Windows and Linux real screenshots for v1.4.0', () => {
    const shots = forgeremsScreenshots('v1.4.0');
    expect(shots.some((s) => s.caption.startsWith('Windows ·'))).toBe(true);
    expect(shots.some((s) => s.caption.startsWith('Linux ·'))).toBe(true);
    expect(shots.some((s) => s.src.includes('linux-benchmark-center.webp'))).toBe(true);
    expect(shots.some((s) => s.src.includes('linux-image-lab.webp'))).toBe(true);
    expect(shots.some((s) => s.src.includes('windows-full-rebuild.webp'))).toBe(true);
  });
});
