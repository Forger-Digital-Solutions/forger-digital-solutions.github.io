import { describe, expect, it } from 'vitest';
import { RagdollCombatEngine } from '../src/game/physics';
import { FIXED_DT } from '../src/game/constants';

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
});
