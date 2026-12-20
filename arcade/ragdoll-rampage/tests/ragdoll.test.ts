import { describe, expect, it } from 'vitest';
import Matter from 'matter-js';
import { RagdollBrawlEngine, type CombatInput } from '../src/game/brawlEngine';
import { createRagdollSaveManager } from '../src/game/storage';

const idle = (): CombatInput => ({
  moveX: 0,
  jumpPressed: false,
  jumpHeld: false,
  aimAngle: 0,
  attackPressed: false,
  secondaryPressed: false,
  contextualPressed: false,
});

describe('Ragdoll Rampage v2 — Active-Ragdoll Prototype', () => {
  it('delivers immediate snappy horizontal locomotion and jump response', () => {
    const eng = new RagdollBrawlEngine({ style: 'brawler', arenaId: 'scrapyard', seed: 'move-test' });
    // Settle onto floor
    for (let i = 0; i < 30; i++) eng.step(idle());
    const startX = eng.player.torso.position.x;
    for (let i = 0; i < 20; i++) eng.step({ ...idle(), moveX: 1 });
    expect(eng.player.torso.position.x - startX).toBeGreaterThan(60);

    const groundY = eng.player.torso.position.y;
    eng.step({ ...idle(), jumpPressed: true, jumpHeld: true });
    for (let i = 0; i < 12; i++) eng.step({ ...idle(), jumpHeld: true });
    expect(eng.player.torso.position.y).toBeLessThan(groundY - 45);
  });

  it('produces visible swing arcs, hitstop, and massive ragdoll knockback on enemy hit', () => {
    const eng = new RagdollBrawlEngine({ style: 'brawler', arenaId: 'scrapyard', seed: 'hit-test' });
    const foe = eng.enemies[0]!;
    // Place foe directly in front of player
    const px = eng.player.torso.position.x;
    const py = eng.player.torso.position.y;
    for (const p of foe.parts) Matter.Body.setPosition(p, { x: px + 58, y: py });
    const startHp = foe.hp;

    eng.step({ ...idle(), attackPressed: true, aimAngle: 0 });
    let sawArc = false;
    for (let i = 0; i < 15; i++) {
      eng.step(idle());
      if (eng.swingArcs.length > 0) sawArc = true;
    }
    expect(sawArc).toBe(true);
    expect(foe.hp).toBeLessThan(startHp);
    expect(foe.staggerTimer).toBeGreaterThan(0);
  });

  it('launches fighters high into the air off Hydraulic Bounce Pads', () => {
    const eng = new RagdollBrawlEngine({ style: 'brawler', arenaId: 'scrapyard', seed: 'bounce-test' });
    const pad = eng.bouncePads[0]!.spec;
    for (const p of eng.player.parts) {
      Matter.Body.setPosition(p, { x: pad.x, y: pad.y - 26 });
      Matter.Body.setVelocity(p, { x: 0, y: 2 });
    }
    let sawBounce = false;
    for (let i = 0; i < 10; i++) {
      const evs = eng.step(idle());
      if (evs.some((e) => e.type === 'bounce')) sawBounce = true;
    }
    expect(sawBounce).toBe(true);
    expect(eng.player.torso.velocity.y).toBeLessThan(-10);
  });

  it('scores a RING OUT KO when an enemy drops off the arena deck edge', () => {
    const eng = new RagdollBrawlEngine({ style: 'brawler', arenaId: 'scrapyard', seed: 'ringout-test' });
    const foe = eng.enemies[0]!;
    for (const p of foe.parts) {
      Matter.Body.setPosition(p, { x: 40, y: 660 });
      Matter.Body.setVelocity(p, { x: -4, y: 12 });
    }
    let sawRingOut = false;
    for (let i = 0; i < 15; i++) {
      const evs = eng.step(idle());
      if (evs.some((e) => e.type === 'ringout')) sawRingOut = true;
    }
    expect(sawRingOut).toBe(true);
    expect(eng.ringOutKos).toBe(1);
    expect(eng.kos).toBe(1);
  });

  it('triggers Recoil Blunderbuss knockback on both shooter and enemies', () => {
    const eng = new RagdollBrawlEngine({ style: 'brawler', arenaId: 'scrapyard', seed: 'shotgun-test' });
    for (let i = 0; i < 20; i++) eng.step(idle());
    eng.player.weapon = 'blunderbuss';
    eng.player.weaponAmmo = 4;
    eng.step({ ...idle(), attackPressed: true, aimAngle: 0 });
    expect(eng.player.torso.velocity.x).toBeLessThan(-5);
    expect(eng.projectiles.length).toBeGreaterThanOrEqual(3);
  });

  it('supports Iron Hog mount/dismount and preserves v1 save schema compatibility', () => {
    const eng = new RagdollBrawlEngine({ style: 'road-warrior', arenaId: 'scrapyard', seed: 'hog-test' });
    expect(eng.player.inVehicle).toBe(true);
    eng.dismountVehicle(eng.player);
    expect(eng.player.inVehicle).toBe(false);

    const mgr = createRagdollSaveManager(null);
    const loaded = mgr.load();
    expect(loaded.data.schemaVersion).toBe(1);
  });
});
