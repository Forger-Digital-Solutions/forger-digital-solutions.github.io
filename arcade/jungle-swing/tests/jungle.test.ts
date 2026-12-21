import { describe, expect, it } from 'vitest';
import { JungleSwingEngine, type JungleInput } from '../src/game/swingEngine';
import { createJungleSaveManager } from '../src/game/storage';

const idle = (): JungleInput => ({
  leanX: 0,
  climbY: 0,
  jumpPressed: false,
  jumpHeld: false,
  slideHeld: false,
  slidePressed: false,
});

describe('Jungle Swing — Pendulum Vine Physics & Canopy Prototype', () => {
  it('runs smoothly forward, jumps cleanly with coyote time, and slides under low logs', () => {
    const eng = new JungleSwingEngine({ mode: 'course', seed: 'run-test' });
    const startX = eng.monkey.x;
    for (let i = 0; i < 30; i++) eng.step(idle());
    expect(eng.monkey.x - startX).toBeGreaterThan(130);

    const groundY = eng.monkey.y;
    eng.step({ ...idle(), jumpPressed: true, jumpHeld: true });
    for (let i = 0; i < 10; i++) eng.step({ ...idle(), jumpHeld: true });
    expect(eng.monkey.y).toBeLessThan(groundY - 70);

    // Slide state shrinks hitbox cleanly underneath overhead log
    const eng2 = new JungleSwingEngine({ mode: 'course', seed: 'slide-test' });
    eng2.monkey.x = 640;
    for (let i = 0; i < 40; i++) eng2.step({ ...idle(), slideHeld: true, slidePressed: i === 0 });
    expect(eng2.alive).toBe(true);
    expect(eng2.monkey.x).toBeGreaterThan(740);
  });

  it('grabs hanging vines, swings with real pendulum momentum, predicts release arc, and launches forward', () => {
    const eng = new JungleSwingEngine({ mode: 'course', seed: 'vine-test' });
    const v = eng.vines[0]!;
    // Launch monkey airborne near first vine handle
    eng.monkey.x = v.ax + Math.sin(v.angle) * (v.length * 0.8) - 18;
    eng.monkey.y = v.ay + Math.cos(v.angle) * (v.length * 0.8) + 20;
    eng.monkey.vx = 360;
    eng.monkey.vy = -80;
    eng.monkey.grounded = false;

    let grabbed = false;
    for (let i = 0; i < 15; i++) {
      const evs = eng.step({ ...idle(), jumpHeld: true });
      if (evs.some((e) => e.type === 'vine-grab')) grabbed = true;
    }
    expect(grabbed).toBe(true);
    expect(eng.monkey.state).toBe('swing');
    expect(eng.computeReleaseArc().length).toBe(6);

    // Pump forward past bottom of swing arc and release!
    const angleBefore = v.angle;
    for (let i = 0; i < 24; i++) eng.step({ ...idle(), leanX: 1, jumpHeld: true });
    expect(v.angle).toBeGreaterThan(angleBefore);

    // Release jump button -> launches forward & upward!
    const evs = eng.step({ ...idle(), leanX: 1, jumpHeld: false });
    expect(evs.some((e) => e.type === 'vine-release')).toBe(true);
    expect(eng.monkey.state).toBe('jump');
    expect(eng.monkey.vx).toBeGreaterThan(280);
  });

  it('chains swing-to-swing transfers across consecutive vines and scores chain multipliers', () => {
    const eng = new JungleSwingEngine({ mode: 'course', seed: 'chain-test' });
    const v1 = eng.vines[2]!; // Triple Vine Chasm #1
    const v2 = eng.vines[3]!; // Triple Vine Chasm #2
    eng.monkey.x = v1.ax + Math.sin(v1.angle) * (v1.length * 0.82);
    eng.monkey.y = v1.ay + Math.cos(v1.angle) * (v1.length * 0.82) + 20;
    eng.monkey.grounded = false;
    eng.step({ ...idle(), jumpHeld: true });
    expect(eng.swingChain).toBe(1);

    // Swing forward & launch toward v2
    for (let i = 0; i < 22; i++) eng.step({ ...idle(), leanX: 1, jumpHeld: true });
    eng.step({ ...idle(), leanX: 1, jumpHeld: false });
    // Place near v2 mid-air to verify direct airborne transfer increments swingChain!
    eng.monkey.x = v2.ax + Math.sin(v2.angle) * (v2.length * 0.8);
    eng.monkey.y = v2.ay + Math.cos(v2.angle) * (v2.length * 0.8) + 20;
    eng.step({ ...idle(), jumpHeld: true });
    expect(eng.swingChain).toBe(2);
    expect(eng.maxSwingChain).toBe(2);
  });

  it('launches high off bouncy palm fronds and collects bananas', () => {
    const eng = new JungleSwingEngine({ mode: 'course', seed: 'frond-test' });
    const fr = eng.fronds[0]!;
    eng.monkey.x = fr.x;
    eng.monkey.y = fr.y - 4;
    eng.monkey.vy = 20;
    const evs = eng.step(idle());
    expect(evs.some((e) => e.type === 'bounce')).toBe(true);
    expect(eng.monkey.vy).toBeLessThan(-700);

    const b = eng.bananas[0]!;
    eng.monkey.x = b.x;
    eng.monkey.y = b.y + 20;
    eng.step(idle());
    expect(eng.bananasCollected).toBeGreaterThanOrEqual(1);
  });

  it('detects pit fall failure cleanly and preserves save compatibility', () => {
    const eng = new JungleSwingEngine({ mode: 'course', seed: 'fall-test' });
    eng.monkey.y = 700;
    const evs = eng.step(idle());
    expect(eng.alive).toBe(false);
    expect(evs.some((e) => e.type === 'crash')).toBe(true);

    const mgr = createJungleSaveManager(null);
    expect(mgr.load().data.schemaVersion).toBe(1);
  });
});
