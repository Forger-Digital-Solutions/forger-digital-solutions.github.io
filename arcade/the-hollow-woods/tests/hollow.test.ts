import { describe, expect, it } from 'vitest';
import { computeAttenuatedSound, HollowWoodsEngine } from '../src/game/mystery';
import { ALL_THREAT_IDS, FIXED_DT } from '../src/game/constants';

const idle = {
  moveX: 0,
  moveY: 0,
  sprint: false,
  crouch: false,
  aimAngle: 0,
  interactPressed: false,
  toggleLanternPressed: false,
  throwDecoyPressed: false,
};

describe('The Hollow Woods — Procedural Mystery, Sound Propagation & 3-Threat AI', () => {
  it('guarantees non-contradictory clues across 30 deterministic seeds for all 3 threats', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const eng = new HollowWoodsEngine({ seed: `hw-seed-${i}` });
      eng.validateMysteryConsistency();
      expect(eng.clues.length).toBe(3);
      expect(eng.clues.every((c) => c.threat === eng.threat)).toBe(true);
      seen.add(eng.threat);
    }
    expect(seen.size).toBe(3);
  });

  it('attenuates acoustic loudness through abandoned structures (ALG-0015)', () => {
    const eng = new HollowWoodsEngine({ seed: 'sound-test', forcedThreat: 'hollow-one' });
    const s = eng.structures[0]!;
    const clearSound = computeAttenuatedSound(s.x - 120, s.y - 160, s.x + 120, s.y - 160, 1.0, eng.structures, []);
    const blockedSound = computeAttenuatedSound(s.x - 120, s.y, s.x + 120, s.y, 1.0, eng.structures, []);
    expect(clearSound).toBeGreaterThan(blockedSound + 0.25);
  });

  it('Watcher recoils from direct lantern beam at night while Hollow One responds to Noise Decoy', () => {
    // 1. Watcher light recoil
    const watcherEng = new HollowWoodsEngine({ seed: 'w-test', forcedThreat: 'watcher' });
    watcherEng.phase = 'night';
    watcherEng.entityX = watcherEng.playerX + 120;
    watcherEng.entityY = watcherEng.playerY;
    watcherEng.lanternOn = true;
    watcherEng.step(FIXED_DT, { ...idle, aimAngle: 0 });
    expect(watcherEng.entityRecoilTimer).toBeGreaterThan(1.0);

    // 2. Hollow One acoustic lure via Noise Decoy
    const hollowEng = new HollowWoodsEngine({ seed: 'h-test', forcedThreat: 'hollow-one' });
    hollowEng.phase = 'night';
    hollowEng.step(FIXED_DT, { ...idle, aimAngle: 0, throwDecoyPressed: true });
    expect(hollowEng.decoyTarget).not.toBeNull();
    expect(hollowEng.ripples.length).toBeGreaterThanOrEqual(1);
  });

  it('produces accessible visual cues for muted play and resolves victory with correct deduction', () => {
    for (const threat of ALL_THREAT_IDS) {
      const eng = new HollowWoodsEngine({ seed: `deduce-${threat}`, forcedThreat: threat });
      // Discover 2 clues and mark correct deduction
      eng.clues[0]!.discovered = true;
      eng.clues[1]!.discovered = true;
      eng.setDeduction(threat);
      eng.phase = 'night';
      eng.phaseTimer = 0.01;
      eng.step(FIXED_DT, idle);
      expect(eng.victory).toBe(true);
      expect(eng.getSummary(true).correctDeduction).toBe(true);
      expect(eng.getSummary(true).mutedPlay).toBe(true);
    }
  });

  it('keeps Mimic drawn to a stoked campfire instead of omnisciently tracking a relocated player (AUD-02)', () => {
    const eng = new HollowWoodsEngine({ seed: 'mimic-lure-test', forcedThreat: 'mimic' });
    eng.phase = 'night';
    eng.fireState = 'stoked';
    eng.fireFuel = 80;
    eng.lanternOn = false;
    // Relocate player far away from camp in the dark
    eng.playerX = 240;
    eng.playerY = 240;
    eng.step(FIXED_DT, { ...idle, crouch: true });
    expect(eng.entityLastKnownX).toBe(720);
    expect(eng.entityLastKnownY).toBe(720);
  });
});
