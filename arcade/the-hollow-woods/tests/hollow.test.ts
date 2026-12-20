import { describe, expect, it } from 'vitest';
import { HollowSurvivalEngine, type HollowInput } from '../src/game/survivalEngine';
import { createHollowSaveManager } from '../src/game/storage';

const idle = (): HollowInput => ({
  moveX: 0,
  moveY: 0,
  sprint: false,
  aimAngle: 0,
  interactPressed: false,
  toggleFlashlightPressed: false,
  trapOrFlarePressed: false,
  throwFlarePressed: false,
  dashPressed: false,
});

describe('The Hollow Woods v2 — Enterable Cabin & Siege Prototype', () => {
  it('starts inside a real enterable cabin with solid walls and closeable doors', () => {
    const eng = new HollowSurvivalEngine({ seed: 'cabin-test', threatOverride: 'watcher' });
    expect(eng.isInsideCabin(eng.playerX, eng.playerY)).toBe(true);

    // Move south to front door and close it
    const door = eng.doors.find((d) => d.id === 'door-south')!;
    expect(door.closed).toBe(false);
    eng.playerX = door.x + door.w / 2;
    eng.playerY = door.y - 26;
    eng.step({ ...idle(), interactPressed: true });
    expect(door.closed).toBe(true);

    // Verify closed door blocks raycast line-of-sight!
    expect(eng.hasLineOfSight(door.x + door.w / 2, door.y - 24, door.x + door.w / 2, door.y + 80)).toBe(false);
  });

  it('auto-picks up wood/oil on walk-over and reinforces cabin windows up to 3 planks', () => {
    const eng = new HollowSurvivalEngine({ seed: 'board-test', threatOverride: 'watcher' });
    const woodLoot = eng.pickups.find((p) => p.kind === 'wood')!;
    const startWood = eng.wood;
    eng.playerX = woodLoot.x;
    eng.playerY = woodLoot.y;
    eng.step(idle());
    expect(woodLoot.collected).toBe(true);
    expect(eng.wood).toBe(startWood + 1);

    const win = eng.windows[0]!;
    expect(win.boards).toBe(1);
    eng.playerX = win.x + 28;
    eng.playerY = win.y + win.h / 2;
    eng.step({ ...idle(), interactPressed: true });
    expect(win.boards).toBe(2);
  });

  it('clamps and stuns The Pale Stalker for 4.5s when lured into an armed Bear Trap', () => {
    const eng = new HollowSurvivalEngine({ seed: 'trap-test', threatOverride: 'watcher' });
    eng.phase = 'night';
    eng.playerX = 500;
    eng.playerY = 500;
    expect(eng.placeBearTrap()).toBe(true);
    const trap = eng.bearTraps[0]!;
    eng.stalker.x = trap.x;
    eng.stalker.y = trap.y;
    const evs = eng.step(idle());
    expect(trap.armed).toBe(false);
    expect(eng.stalker.stunTimer).toBeGreaterThan(4);
    expect(evs.some((e) => e.type === 'trap')).toBe(true);
  });

  it('sears the Stalker back when held directly in the flashlight beam with clear LOS', () => {
    const eng = new HollowSurvivalEngine({ seed: 'sear-test', threatOverride: 'watcher' });
    eng.phase = 'night';
    eng.playerX = 400;
    eng.playerY = 400;
    eng.stalker.x = 560;
    eng.stalker.y = 400;
    for (let i = 0; i < 80; i++) {
      eng.step({ ...idle(), aimAngle: 0 });
    }
    expect(eng.stalker.recoilTimer).toBeGreaterThan(0);
    expect(eng.stalker.x).toBeGreaterThan(560);
  });

  it('triggers the 35-second Radio Broadcast Finale and reaches Victory once all 3 Fuses are installed', () => {
    const eng = new HollowSurvivalEngine({ seed: 'finale-test', threatOverride: 'watcher' });
    eng.fusesCarried = 3;
    eng.playerX = eng.radioPos.x;
    eng.playerY = eng.radioPos.y + 24;
    const startEvs = eng.step({ ...idle(), interactPressed: true });
    expect(eng.phase).toBe('broadcast');
    expect(startEvs.some((e) => e.type === 'broadcast-start')).toBe(true);

    // Keep player safe until broadcast finishes
    eng.phaseTimer = 0.01;
    const endEvs = eng.step(idle());
    expect(eng.victory).toBe(true);
    expect(endEvs.some((e) => e.type === 'victory')).toBe(true);

    const mgr = createHollowSaveManager(null);
    expect(mgr.load().data.schemaVersion).toBe(1);
  });
});
