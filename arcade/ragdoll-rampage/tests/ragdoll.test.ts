import { describe, expect, it } from 'vitest';
import { RagdollFighterEngine, type FightInput } from '../src/game/fightingEngine';
import { createRagdollSaveManager } from '../src/game/storage';

const idle = (): FightInput => ({
  moveX: 0,
  jumpPressed: false,
  punchPressed: false,
  kickPressed: false,
  grabPressed: false,
  blockHeld: false,
});

function skipIntro(eng: RagdollFighterEngine): void {
  for (let i = 0; i < 70; i++) eng.step(idle());
}

describe('Ragdoll Rampage V3 — Skill-Based Physics Fighting Game', () => {
  it('delivers direct predictable footwork (A/D) and jump (Space)', () => {
    const eng = new RagdollFighterEngine({ seed: 'move-v3' });
    skipIntro(eng);
    const startX = eng.player.x;
    for (let i = 0; i < 20; i++) eng.step({ ...idle(), moveX: 1 });
    expect(eng.player.x - startX).toBeGreaterThan(85);

    const floorY = eng.player.y;
    eng.step({ ...idle(), jumpPressed: true });
    for (let i = 0; i < 12; i++) eng.step(idle());
    expect(eng.player.y).toBeLessThan(floorY - 80);
  });

  it('lands readable Punch (J) strikes & Kick (K) physics ragdoll launches', () => {
    const eng = new RagdollFighterEngine({ seed: 'combat-v3' });
    skipIntro(eng);
    eng.player.x = 500;
    eng.opponent.x = 575;
    eng.opponent.aiBlockChance = 0;
    const hp0 = eng.opponent.hp;

    eng.step({ ...idle(), punchPressed: true });
    for (let i = 0; i < 14; i++) eng.step(idle());
    expect(eng.opponent.hp).toBeLessThan(hp0);
    expect(eng.opponent.move).toBe('hitstun');

    // Follow with Kick (K) -> launches opponent into physics ragdoll spin!
    for (let i = 0; i < 20; i++) eng.step(idle());
    eng.player.x = eng.opponent.x - 85;
    eng.step({ ...idle(), kickPressed: true });
    for (let i = 0; i < 18; i++) eng.step(idle());
    expect(eng.opponent.move).toBe('ragdoll');
    expect(Math.abs(eng.opponent.vx)).toBeGreaterThan(250);
  });

  it('Grab/Throw (L) beats Blocking opponents and launches them across the ring', () => {
    const eng = new RagdollFighterEngine({ seed: 'grab-v3' });
    skipIntro(eng);
    eng.player.x = 520;
    eng.opponent.x = 582;
    eng.opponent.move = 'block';
    eng.opponent.aiBlockTimer = 2;

    eng.step({ ...idle(), grabPressed: true });
    let threw = false;
    for (let i = 0; i < 36; i++) {
      const evs = eng.step(idle());
      if (evs.some((e) => e.type === 'throw')) threw = true;
    }
    expect(threw).toBe(true);
    expect(eng.throwsLanded).toBe(1);
    expect(eng.opponent.move).toBe('ragdoll');
  });

  it('Perfect Parry (timed Shift block) staggers attacking opponent cleanly', () => {
    const eng = new RagdollFighterEngine({ seed: 'parry-v3' });
    skipIntro(eng);
    eng.player.x = 500;
    eng.opponent.x = 575;
    eng.opponent.facing = -1;
    eng.player.facing = 1;
    // Start opponent jab!
    eng.opponent.move = 'punch-1';
    eng.opponent.stateDuration = 0.27;
    eng.opponent.stateTimer = 0.22;
    eng.opponent.hitRegistered = false;

    let parried = false;
    for (let i = 0; i < 12; i++) {
      const evs = eng.step({ ...idle(), blockHeld: true });
      if (evs.some((e) => e.type === 'parry')) parried = true;
    }
    expect(parried).toBe(true);
    expect(eng.parriesLanded).toBe(1);
    expect(eng.opponent.move).toBe('hitstun');
  });

  it('awards RING OUT round victory when opponent drops off the deck and advances to Round 2', () => {
    const eng = new RagdollFighterEngine({ seed: 'ringout-v3' });
    skipIntro(eng);
    eng.opponent.x = 50;
    eng.opponent.y = 720;
    const evs = eng.step(idle());
    expect(evs.some((e) => e.type === 'ringout')).toBe(true);
    expect(eng.roundPhase).toBe('round-over');

    // Wait out round-over countdown -> advances to Round 2 (VIPER)!
    for (let i = 0; i < 130; i++) eng.step(idle());
    expect(eng.round).toBe(2);
    expect(eng.opponent.name).toBe('VIPER');

    const mgr = createRagdollSaveManager(null);
    expect(mgr.load().data.schemaVersion).toBe(1);
  });
});
