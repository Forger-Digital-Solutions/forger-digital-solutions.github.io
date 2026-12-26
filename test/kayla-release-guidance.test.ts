import { describe, expect, it } from 'vitest';
import { canonicalAnswer } from '../src/data/kayla/answers';
import { forgeremsVersion, hasLinuxBuild } from '../src/data/forgerems-release';

describe('ForgerEMS public preview guidance', () => {
  it('uses the availability of Linux packages in the download summary', () => {
    const answer = canonicalAnswer('What can I download today?');
    expect(answer?.text).toContain(forgeremsVersion);
    expect(answer?.text).toContain('Windows');
    expect(answer?.text.includes('Linux')).toBe(hasLinuxBuild);
  });

  it('provides the appropriate setup path, checksum and USB warning', () => {
    for (const platform of hasLinuxBuild ? ['Windows', 'Linux'] : ['Windows']) {
      const answer = canonicalAnswer(`How do I install ForgerEMS on ${platform}?`);
      expect(answer?.text).toContain(forgeremsVersion);
      expect(answer?.text).toContain('SHA-256');
      expect(answer?.text).toContain('backed-up USB');
      expect(answer?.text).toContain(platform === 'Linux' ? './install.sh' : 'ForgerEMS.exe');
      expect(answer?.actions).toContainEqual(expect.objectContaining({ href: '/downloads/' }));
    }
  });
});
