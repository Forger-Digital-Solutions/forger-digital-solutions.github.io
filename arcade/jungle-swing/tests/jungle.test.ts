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

  it('honors a quick hold-release during hangLockTimer instead of stranding the monkey on a vine', () => {
    const eng = new JungleSwingEngine({ mode: 'course', seed: 'quick-release' });
    const v = eng.vines[0]!;
    eng.monkey.x = v.ax + Math.sin(v.angle) * (v.length * 0.8);
    eng.monkey.y = v.ay + Math.cos(v.angle) * (v.length * 0.8) + 20;
    eng.monkey.vx = 340;
    eng.monkey.grounded = false;

    // Grab while holding jump
    eng.step({ ...idle(), jumpHeld: true });
    expect(eng.monkey.state).toBe('swing');
    expect(eng.monkey.hangLockTimer).toBeGreaterThan(0);

    // Release IMMEDIATELY on the very next tick (still inside hangLockTimer!)
    eng.step({ ...idle(), jumpHeld: false });
    // Continue holding nothing until hangLockTimer expires — monkey MUST release cleanly!
    let released = false;
    for (let i = 0; i < 16; i++) {
      const evs = eng.step({ ...idle(), jumpHeld: false });
      if (evs.some((e) => e.type === 'vine-release')) released = true;
    }
    expect(released).toBe(true);
    expect(eng.monkey.state).not.toBe('swing');
  });

  it('jumps off climbable trunks from actual height without teleporting to the top', () => {
    const eng = new JungleSwingEngine({ mode: 'course', seed: 'trunk-jump' });
    const tr = eng.trunks[0]!;
    eng.monkey.x = tr.x;
    eng.monkey.y = tr.bottomY - 12;
    eng.monkey.grounded = false;

    eng.step({ ...idle(), climbY: -1 });
    expect(eng.monkey.state).toBe('climb');
    const yBeforeJump = eng.monkey.y;
    eng.step({ ...idle(), jumpPressed: true, jumpHeld: true });
    expect(eng.monkey.state).toBe('jump');
    // Must not warp up to tr.topY + 2 (~190px teleport)!
    expect(yBeforeJump - eng.monkey.y).toBeLessThan(30);
  });

  it('spawns slidable overhead hazards and prunes distant chunks in endless mode', () => {
    const eng = new JungleSwingEngine({ mode: 'endless', seed: 'endless-hazards' });
    // Advance monkey smoothly along endless canopy (high clear lane, no vine latch) to generate & prune chunks
    for (let step = 0; step < 30; step++) {
      eng.monkey.attachedVineId = null;
      eng.monkey.state = 'fall';
      eng.monkey.x += 900;
      eng.monkey.y = 110;
      eng.monkey.vy = 0;
      eng.monkey.grounded = false;
      eng.cameraX = Math.max(0, eng.monkey.x - 245);
      eng.step({ ...idle(), slideHeld: true });
    }
    expect(eng.alive).toBe(true);
    const overheadLogs = eng.hazards.filter((h) => h.kind === 'log-overhead');
    for (const log of overheadLogs) {
      const plat = eng.platforms.find((p) => log.x >= p.x && log.x <= p.x + p.w);
      if (plat) {
        // Bottom edge of overhead log must leave >= 40px clearance above deck so sliding (20px tall) succeeds!
        const clearance = plat.y - (log.y + log.h * 0.42);
        expect(clearance).toBeGreaterThanOrEqual(40);
      }
    }
    // Passed platforms far behind camera must be pruned rather than growing unboundedly
    expect(eng.platforms.every((p) => p.x + p.w > eng.cameraX - 1800)).toBe(true);
  });

  it('collides when standing into log-overhead and hornbill hazards, while sliding clears them cleanly', () => {
    const standLog = new JungleSwingEngine({ mode: 'course', seed: 'overhead-stand-log' });
    const logHz = standLog.hazards.find((h) => h.kind === 'log-overhead')!;
    standLog.monkey.x = logHz.x - 24;
    standLog.monkey.y = 440;
    standLog.monkey.grounded = true;
    standLog.monkey.state = 'run';
    for (let i = 0; i < 20 && standLog.alive; i++) standLog.step(idle());
    expect(standLog.alive).toBe(false);

    const slideLog = new JungleSwingEngine({ mode: 'course', seed: 'overhead-slide-log' });
    slideLog.monkey.x = logHz.x - 45;
    slideLog.monkey.y = 440;
    slideLog.monkey.grounded = true;
    slideLog.step({ ...idle(), slidePressed: true, slideHeld: true });
    for (let i = 0; i < 25; i++) slideLog.step({ ...idle(), slideHeld: true });
    expect(slideLog.alive).toBe(true);

    const standBird = new JungleSwingEngine({ mode: 'course', seed: 'overhead-stand-bird' });
    const birdHz = standBird.hazards.find((h) => h.kind === 'hornbill')!;
    birdHz.patrolSpan = 0;
    standBird.monkey.x = birdHz.x;
    standBird.monkey.y = 435;
    standBird.monkey.grounded = true;
    standBird.monkey.state = 'run';
    standBird.step(idle());
    expect(standBird.alive).toBe(false);
  });

  it('guarantees reachable vine spacing across endless chunks and Zone 6 finale', () => {
    const course = new JungleSwingEngine({ mode: 'course', seed: 'z6-vines' });
    const z6Vines = course.vines.filter((v) => v.ax > 10420 && v.ax < 11060);
    expect(z6Vines.length).toBeGreaterThanOrEqual(2);

    const endless = new JungleSwingEngine({ mode: 'endless', seed: 'endless-reach' });
    for (let i = 0; i < 15; i++) {
      endless.monkey.x += 1200;
      endless.monkey.y = 110;
      endless.monkey.vy = 0;
      endless.monkey.state = 'fall';
      endless.step(idle());
    }
    for (const wf of endless.waterfalls) {
      if (wf.x > 11000 && wf.w > 520) {
        const spanVines = endless.vines.filter((v) => v.ax >= wf.x && v.ax <= wf.x + wf.w);
        expect(spanVines.length).toBeGreaterThanOrEqual(2);
      }
    }
  });
});
