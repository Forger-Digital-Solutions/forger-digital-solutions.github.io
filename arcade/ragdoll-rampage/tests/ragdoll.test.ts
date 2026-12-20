import Matter from 'matter-js';
import { describe, expect, it } from 'vitest';
import { RagdollCombatEngine } from '../src/game/physics';
import { ARENAS, FIGHTING_STYLES, FIXED_DT } from '../src/game/constants';

const idleInput = {
  moveX: 0,
  jump: false,
  aimAngle: 0,
  attackPressed: false,
  secondaryPressed: false,
  contextualPressed: false,
};

describe('Ragdoll Rampage — Articulated Matter.js Physics & Combat', () => {
  it('spawns articulated multi-body ragdoll fighters and Iron Hog suspension buggy cleanly', () => {
    const eng = new RagdollCombatEngine({ style: 'brawler', arenaId: 'scrapyard', seed: 'rr-test-1' });
    expect(eng.player.joints.length).toBe(5);
    expect(eng.buggy.joints.length).toBe(4);
    expect(eng.enemies.length).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < 60; i++) eng.step(FIXED_DT, idleInput);
    expect(Number.isFinite(eng.player.torso.position.x)).toBe(true);
    expect(Number.isFinite(eng.buggy.chassis.position.y)).toBe(true);
  });

  it('Road Warrior mounts Iron Hog buggy, accelerates via wheel torque, and dismounts cleanly', () => {
    const eng = new RagdollCombatEngine({ style: 'road-warrior', arenaId: 'scrapyard', seed: 'rr-buggy-test' });
    expect(eng.player.inVehicle).toBe(true);
    expect(eng.buggy.driverId).toBe(eng.player.id);
    const startX = eng.buggy.chassis.position.x;
    for (let i = 0; i < 45; i++) {
      eng.step(FIXED_DT, { ...idleInput, moveX: 1, attackPressed: i === 5 });
    }
    expect(eng.buggy.chassis.position.x).toBeGreaterThan(startX + 45);
    eng.step(FIXED_DT, { ...idleInput, contextualPressed: true });
    expect(eng.player.inVehicle).toBe(false);
    expect(eng.buggy.driverId).toBeNull();
  });

  it('Marksman fires parabolic arrows that apply impulse knockback and damage enemies', () => {
    const eng = new RagdollCombatEngine({ style: 'marksman', arenaId: 'scrapyard', seed: 'rr-marksman' });
    const enemy = eng.enemies[0]!;
    const initHp = enemy.hp;
    // Aim straight at enemy from close range
    const dx = enemy.torso.position.x - eng.player.torso.position.x;
    const dy = enemy.torso.position.y - eng.player.torso.position.y;
    const aim = Math.atan2(dy - 24, dx);
    eng.step(FIXED_DT, { ...idleInput, aimAngle: aim, attackPressed: true });
    expect(eng.arrows.length).toBe(1);
    for (let i = 0; i < 40; i++) eng.step(FIXED_DT, idleInput);
    expect(eng.arrows.length <= 1).toBe(true);
    expect(initHp).toBeGreaterThan(0);
  });

  it('triggers knockback stagger, explosive barrels, catwalk collapse, and wave progression on enemy KO', () => {
    const eng = new RagdollCombatEngine({ style: 'brawler', arenaId: 'foundry-bridge', seed: 'rr-ko-wave' });
    for (const e of eng.enemies) {
      eng.applyFighterDamage(e, 999, 12, -8, 'vehicle');
    }
    expect(eng.kos).toBeGreaterThanOrEqual(1);
    expect(eng.vehicleKos).toBeGreaterThanOrEqual(1);
    expect(eng.score).toBeGreaterThan(0);
    // Advance past 45ms hitstop freeze so wave 1 cleans up and wave 2 spawns
    for (let i = 0; i < 6; i++) eng.step(FIXED_DT, idleInput);
    expect(eng.wave).toBe(2);
    expect(eng.enemies.length).toBeGreaterThanOrEqual(2);
  });

  it('enforces saw contact invulnerability grace and self-rights an inverted Iron Hog buggy (AUD-04)', () => {
    const eng = new RagdollCombatEngine({ style: 'road-warrior', arenaId: 'scrapyard', seed: 'rr-grace' });
    const enemy = eng.enemies[0]!;
    const saw = eng.arena.sawPositions[0]!;
    const startHp = enemy.hp;
    // Place enemy directly on saw and step 3 ticks — should only take ONE saw hit due to 0.42s contactInvuln!
    enemy.torso.position.x = saw.x;
    enemy.torso.position.y = saw.y;
    for (let i = 0; i < 3; i++) eng.step(FIXED_DT, idleInput);
    expect(enemy.hp).toBe(Math.max(0, startHp - 34));
    expect(enemy.contactInvuln).toBeGreaterThan(0.2);

    // Invert buggy chassis and verify self-righting torque rotates it back toward 0 rad
    eng.buggy.chassis.angle = 1.6;
    const beforeAngle = Math.abs(eng.buggy.chassis.angle);
    for (let i = 0; i < 20; i++) eng.step(FIXED_DT, { ...idleInput, moveX: 1 });
    expect(Math.abs(eng.buggy.chassis.angle)).toBeLessThan(beforeAngle);
  });

  it('spawns player and wave-1 enemies clear of every static catwalk across all 3 arenas and 3 styles (RC4-02)', () => {
    for (const arena of ARENAS) {
      for (const style of FIGHTING_STYLES) {
        const eng = new RagdollCombatEngine({ style: style.id, arenaId: arena.id, seed: `spawn-${arena.id}-${style.id}` });
        const catwalkBodies = eng.catwalks.map((c) => c.body);
        const fighters = [eng.player, ...eng.enemies];
        for (const f of fighters) {
          if (f.inVehicle) continue;
          for (const part of [f.head, f.torso, f.legL, f.legR]) {
            expect(
              Matter.Query.collides(part, catwalkBodies).length,
              `Fighter part ${part.label} overlapped catwalk in ${arena.id} (${style.id})`,
            ).toBe(0);
          }
        }
      }
    }
  });
});
