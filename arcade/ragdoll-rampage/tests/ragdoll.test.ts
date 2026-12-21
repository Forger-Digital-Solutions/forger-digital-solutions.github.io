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

  it('keeps advancing kick hitboxes active across later active frames instead of burning out on frame 1', () => {
    const eng = new RagdollFighterEngine({ seed: 'active-window-v4' });
    skipIntro(eng);
    // Start just outside initial reach (~138px apart), so kick lunge closes the gap mid-active-window!
    eng.player.x = 460;
    eng.opponent.x = 598;
    eng.opponent.aiBlockChance = 0;
    eng.opponent.aiCooldown = 5;
    const hp0 = eng.opponent.hp;

    eng.step({ ...idle(), kickPressed: true });
    for (let i = 0; i < 20; i++) eng.step(idle());
    expect(eng.opponent.hp).toBeLessThan(hp0);
  });

  it('never pushes a grounded fighter off the Ring-Out cliff via passive spacing and drops off-deck crates', () => {
    const eng = new RagdollFighterEngine({ seed: 'edge-spacing-v4' });
    skipIntro(eng);
    // Crowd player right against the left cliff edge while opponent presses in
    eng.player.x = 128;
    eng.opponent.x = 148;
    eng.player.grounded = true;
    eng.opponent.grounded = true;
    for (let i = 0; i < 10; i++) eng.step(idle());
    expect(eng.player.x).toBeGreaterThanOrEqual(120);
    expect(eng.player.grounded).toBe(true);

    // Push left crate off the deck — it must fall under gravity instead of floating forever
    const crate = eng.crates[0]!;
    crate.x = 80;
    crate.vx = -60;
    const startY = crate.y;
    for (let i = 0; i < 30; i++) eng.step(idle());
    expect(crate.y > startY || crate.destroyed).toBe(true);
  });

  it('allows cornered AI near the ring edge to counter-attack instead of walking passively into combos', () => {
    const eng = new RagdollFighterEngine({ seed: 'corner-ai-v4' });
    skipIntro(eng);
    eng.opponent.x = 975; // Inside RING_RIGHT - 65 corner zone
    eng.player.x = 890; // In attack range (dist = 85 < 115)
    eng.opponent.aiCooldown = 0;
    eng.opponent.aiAggression = 1;

    let aiActed = false;
    for (let i = 0; i < 12; i++) {
      eng.step(idle());
      if (eng.opponent.move === 'punch-1' || eng.opponent.move === 'kick' || eng.opponent.move === 'grab') {
        aiActed = true;
        break;
      }
    }
    expect(aiActed).toBe(true);
  });

  it('buffers fast attack taps during recovery so 3-hit Punch combos chain cleanly without dropped inputs', () => {
    const eng = new RagdollFighterEngine({ seed: 'attack-buffer-v4' });
    skipIntro(eng);
    eng.player.x = 480;
    eng.opponent.x = 550;
    eng.opponent.aiBlockChance = 0;
    eng.opponent.aiCooldown = 5;

    // Start punch-1 (duration 0.27s = ~16 ticks)
    eng.step({ ...idle(), punchPressed: true });
    expect(eng.player.move).toBe('punch-1');
    // Tap punch again at tick 12 (while punch-1 still has ~0.07s left -> inside 0.15s buffer!)
    for (let i = 0; i < 11; i++) eng.step(idle());
    eng.step({ ...idle(), punchPressed: true });
    let chainedToPunch2 = false;
    for (let i = 0; i < 10; i++) {
      eng.step(idle());
      if (eng.player.move === 'punch-2') {
        chainedToPunch2 = true;
        break;
      }
    }
    expect(chainedToPunch2).toBe(true);
  });
});
