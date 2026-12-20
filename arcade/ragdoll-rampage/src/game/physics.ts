/**
 * Matter.js articulated physics & arena combat engine for Ragdoll Rampage.
 * Pure deterministic fixed-timestep simulation runnable in both Node/Vitest and browser Phaser 3!
 * Implements:
 * - Articulated multi-body ragdolls (head, torso, arms, legs via Matter.Constraint)
 * - Procedural PD uprighting balance + ragdoll stagger/recovery on heavy impulse
 * - Three genuinely distinct fighting styles: Brawler (gauntlets + grapple/throw), Marksman (parabolic bow), Road Warrior (armored suspension buggy)
 * - Multi-body "Iron Hog" vehicle with spring-damper wheel suspension, traction, acceleration, braking, contextual enter/exit
 * - Destructible crates, explosive fuel barrels, collapsing steel catwalks, spinning scrap saws
 * - Non-cheating hazard-aware AI (ALG-0164 rear-hazard gating + readable attack wind-up telegraphs)
 */

import Matter from 'matter-js';
import { SeededRng } from '@fds/arcade-sdk';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  getArenaSpec,
  getStyleSpec,
  type ArenaId,
  type ArenaSpec,
  type FightingStyleId,
} from './constants';
import type { RagdollRunSummary } from './achievements';

export interface ArticulatedFighter {
  id: number;
  isPlayer: boolean;
  style: FightingStyleId;
  hp: number;
  maxHp: number;
  facing: 1 | -1;
  aimAngle: number;
  alive: boolean;
  staggerTimer: number;
  contactInvuln: number;
  attackCooldown: number;
  secondaryCooldown: number;
  windupTimer: number;
  windupKind: 'none' | 'punch' | 'arrow' | 'slam';
  grounded: boolean;
  inVehicle: boolean;
  heldPropId: number | null;
  primaryColor: number;
  visorColor: number;
  lastHitBy: 'player' | 'vehicle' | 'hazard' | 'enemy' | null;
  // Articulated Matter.js bodies
  torso: Matter.Body;
  head: Matter.Body;
  armL: Matter.Body;
  armR: Matter.Body;
  legL: Matter.Body;
  legR: Matter.Body;
  joints: Matter.Constraint[];
  composite: Matter.Composite;
}

export interface ArmoredBuggy {
  chassis: Matter.Body;
  wheelL: Matter.Body;
  wheelR: Matter.Body;
  joints: Matter.Constraint[];
  composite: Matter.Composite;
  hp: number;
  maxHp: number;
  driverId: number | null;
  boostCooldown: number;
  facing: 1 | -1;
}

export interface ArenaProp {
  id: number;
  body: Matter.Body;
  w: number;
  h: number;
  hp: number;
  explosive: boolean;
  destroyed: boolean;
}

export interface ArenaCatwalk {
  id: number;
  body: Matter.Body;
  w: number;
  h: number;
  collapsible: boolean;
  hp: number;
  collapsed: boolean;
}

export interface ArrowProjectile {
  id: number;
  ownerId: number;
  fromPlayer: boolean;
  body: Matter.Body;
  age: number;
  hit: boolean;
}

export interface DebrisShard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  size: number;
  color: number;
  life: number;
  maxLife: number;
}

export interface CombatEvent {
  type: 'hit' | 'explosion' | 'collapse' | 'ko' | 'mount' | 'dismount' | 'wave' | 'arrow' | 'player-ko';
  x: number;
  y: number;
  intensity?: number;
  label?: string;
}

export interface CombatInput {
  moveX: number;
  jump: boolean;
  aimAngle: number;
  attackPressed: boolean;
  secondaryPressed: boolean;
  contextualPressed: boolean;
}

export class RagdollCombatEngine {
  readonly arena: ArenaSpec;
  readonly seed: string;
  private readonly rng: SeededRng;
  readonly matter: Matter.Engine;

  player!: ArticulatedFighter;
  enemies: ArticulatedFighter[] = [];
  buggy!: ArmoredBuggy;
  props: ArenaProp[] = [];
  catwalks: ArenaCatwalk[] = [];
  arrows: ArrowProjectile[] = [];
  debris: DebrisShard[] = [];

  wave = 1;
  score = 0;
  kos = 0;
  vehicleKos = 0;
  hazardKos = 0;
  propsSmashed = 0;
  catwalksCollapsed = 0;
  grappleThrows = 0;
  elapsedSec = 0;
  hitstopTimer = 0;
  waveBannerTimer = 1.6;
  gameOver = false;
  contextualPrompt: string | null = null;

  private nextId = 1;
  private events: CombatEvent[] = [];

  constructor(options: { style: FightingStyleId; arenaId: ArenaId; seed: string }) {
    this.arena = getArenaSpec(options.arenaId);
    this.seed = options.seed;
    this.rng = new SeededRng(options.seed);
    this.matter = Matter.Engine.create({
      gravity: { x: 0, y: 1.55, scale: 0.001 },
      positionIterations: 8,
      velocityIterations: 6,
    });

    this.buildArenaBounds();
    this.buildCatwalksAndProps();
    this.buggy = this.spawnBuggy(this.arena.vehicleSpawn.x, this.arena.vehicleSpawn.y);

    const spawnPos = options.style === 'road-warrior'
      ? { x: this.arena.vehicleSpawn.x, y: this.arena.vehicleSpawn.y - 32 }
      : this.arena.playerSpawn;
    this.player = this.spawnFighter(spawnPos.x, spawnPos.y, options.style, true);
    if (options.style === 'road-warrior') {
      this.mountVehicle(this.player);
    }

    this.spawnWave(1);
  }

  consumeEvents(): CombatEvent[] {
    if (this.events.length === 0) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  private buildArenaBounds(): void {
    const wallOpts: Matter.IChamferableBodyDefinition = {
      isStatic: true,
      friction: 0.8,
      restitution: 0.25,
      label: 'arena-wall',
    };
    const floor = Matter.Bodies.rectangle(ARENA_WIDTH * 0.5, ARENA_HEIGHT - 16, ARENA_WIDTH + 60, 36, wallOpts);
    const leftWall = Matter.Bodies.rectangle(-16, ARENA_HEIGHT * 0.5, 36, ARENA_HEIGHT + 120, wallOpts);
    const rightWall = Matter.Bodies.rectangle(ARENA_WIDTH + 16, ARENA_HEIGHT * 0.5, 36, ARENA_HEIGHT + 120, wallOpts);
    const ceiling = Matter.Bodies.rectangle(ARENA_WIDTH * 0.5, -24, ARENA_WIDTH + 60, 36, wallOpts);
    Matter.Composite.add(this.matter.world, [floor, leftWall, rightWall, ceiling]);
  }

  private buildCatwalksAndProps(): void {
    for (const cw of this.arena.catwalkPlatforms) {
      const body = Matter.Bodies.rectangle(cw.x, cw.y, cw.w, cw.h, {
        isStatic: true,
        friction: 0.75,
        restitution: 0.2,
        label: 'catwalk',
      });
      Matter.Composite.add(this.matter.world, body);
      this.catwalks.push({
        id: this.nextId++,
        body,
        w: cw.w,
        h: cw.h,
        collapsible: cw.collapsible,
        hp: cw.collapsible ? 55 : 9999,
        collapsed: false,
      });
    }

    for (const cr of this.arena.cratePositions) {
      const w = cr.explosive ? 32 : 40;
      const h = cr.explosive ? 44 : 40;
      const body = Matter.Bodies.rectangle(cr.x, cr.y, w, h, {
        density: cr.explosive ? 0.0022 : 0.0018,
        friction: 0.65,
        restitution: 0.25,
        label: cr.explosive ? 'barrel' : 'crate',
      });
      Matter.Composite.add(this.matter.world, body);
      this.props.push({
        id: this.nextId++,
        body,
        w,
        h,
        hp: cr.explosive ? 28 : 38,
        explosive: cr.explosive,
        destroyed: false,
      });
    }
  }

  private spawnBuggy(x: number, y: number): ArmoredBuggy {
    const group = Matter.Body.nextGroup(true);
    const chassis = Matter.Bodies.rectangle(x, y, 114, 30, {
      collisionFilter: { group },
      density: 0.0042,
      friction: 0.4,
      restitution: 0.15,
      chamfer: { radius: 8 },
      label: 'buggy-chassis',
    });
    const wheelOpts = {
      collisionFilter: { group },
      density: 0.005,
      friction: 0.92,
      restitution: 0.28,
      label: 'buggy-wheel',
    };
    const wheelL = Matter.Bodies.circle(x - 38, y + 22, 18, wheelOpts);
    const wheelR = Matter.Bodies.circle(x + 38, y + 22, 18, wheelOpts);

    // Dual spring-damper struts per wheel create genuine bouncy suspension travel!
    const joints = [
      Matter.Constraint.create({ bodyA: chassis, pointA: { x: -38, y: 12 }, bodyB: wheelL, stiffness: 0.24, damping: 0.18, length: 14 }),
      Matter.Constraint.create({ bodyA: chassis, pointA: { x: -20, y: 6 }, bodyB: wheelL, stiffness: 0.18, damping: 0.15, length: 24 }),
      Matter.Constraint.create({ bodyA: chassis, pointA: { x: 38, y: 12 }, bodyB: wheelR, stiffness: 0.24, damping: 0.18, length: 14 }),
      Matter.Constraint.create({ bodyA: chassis, pointA: { x: 20, y: 6 }, bodyB: wheelR, stiffness: 0.18, damping: 0.15, length: 24 }),
    ];

    const composite = Matter.Composite.create({ label: 'iron-hog' });
    Matter.Composite.add(composite, [chassis, wheelL, wheelR, ...joints]);
    Matter.Composite.add(this.matter.world, composite);

    return {
      chassis,
      wheelL,
      wheelR,
      joints,
      composite,
      hp: 160,
      maxHp: 160,
      driverId: null,
      boostCooldown: 0,
      facing: 1,
    };
  }

  private spawnFighter(x: number, y: number, style: FightingStyleId, isPlayer: boolean): ArticulatedFighter {
    const spec = getStyleSpec(style);
    const group = Matter.Body.nextGroup(true);
    const common = {
      collisionFilter: { group },
      friction: 0.65,
      restitution: 0.18,
    };

    const torso = Matter.Bodies.rectangle(x, y, 22, 34, { ...common, density: 0.0028, label: 'fighter-torso' });
    const head = Matter.Bodies.circle(x, y - 26, 11, { ...common, density: 0.0018, label: 'fighter-head' });
    const armL = Matter.Bodies.rectangle(x - 15, y - 4, 10, 24, { ...common, density: 0.0012, label: 'fighter-arm' });
    const armR = Matter.Bodies.rectangle(x + 15, y - 4, 10, 24, { ...common, density: 0.0012, label: 'fighter-arm' });
    const legL = Matter.Bodies.rectangle(x - 7, y + 27, 10, 26, { ...common, density: 0.0018, friction: 0.88, label: 'fighter-leg' });
    const legR = Matter.Bodies.rectangle(x + 7, y + 27, 10, 26, { ...common, density: 0.0018, friction: 0.88, label: 'fighter-leg' });

    const joints = [
      Matter.Constraint.create({ bodyA: torso, pointA: { x: 0, y: -17 }, bodyB: head, pointB: { x: 0, y: 10 }, stiffness: 0.85, damping: 0.2, length: 2 }),
      Matter.Constraint.create({ bodyA: torso, pointA: { x: -11, y: -12 }, bodyB: armL, pointB: { x: 0, y: -10 }, stiffness: 0.72, damping: 0.15, length: 2 }),
      Matter.Constraint.create({ bodyA: torso, pointA: { x: 11, y: -12 }, bodyB: armR, pointB: { x: 0, y: -10 }, stiffness: 0.72, damping: 0.15, length: 2 }),
      Matter.Constraint.create({ bodyA: torso, pointA: { x: -6, y: 16 }, bodyB: legL, pointB: { x: 0, y: -11 }, stiffness: 0.82, damping: 0.2, length: 2 }),
      Matter.Constraint.create({ bodyA: torso, pointA: { x: 6, y: 16 }, bodyB: legR, pointB: { x: 0, y: -11 }, stiffness: 0.82, damping: 0.2, length: 2 }),
    ];

    const composite = Matter.Composite.create({ label: isPlayer ? 'player' : 'enemy' });
    Matter.Composite.add(composite, [torso, head, armL, armR, legL, legR, ...joints]);
    Matter.Composite.add(this.matter.world, composite);

    const hp = isPlayer ? spec.maxHp : Math.round(spec.maxHp * (0.68 + this.wave * 0.08));
    return {
      id: this.nextId++,
      isPlayer,
      style,
      hp,
      maxHp: hp,
      facing: isPlayer ? 1 : -1,
      aimAngle: isPlayer ? 0 : Math.PI,
      alive: true,
      staggerTimer: 0,
      contactInvuln: 0,
      attackCooldown: 0,
      secondaryCooldown: 0,
      windupTimer: 0,
      windupKind: 'none',
      grounded: false,
      inVehicle: false,
      heldPropId: null,
      primaryColor: isPlayer ? spec.primaryColor : style === 'marksman' ? 0x8d52ff : style === 'road-warrior' ? 0xd97724 : 0xc93b5b,
      visorColor: isPlayer ? spec.visorColor : 0xff708a,
      lastHitBy: null,
      torso,
      head,
      armL,
      armR,
      legL,
      legR,
      joints,
      composite,
    };
  }

  private spawnWave(waveNum: number): void {
    this.wave = waveNum;
    this.waveBannerTimer = 1.65;
    const count = Math.min(4, 1 + Math.ceil(waveNum * 0.75));
    const styles: FightingStyleId[] = ['brawler', 'marksman', 'road-warrior'];
    for (let i = 0; i < count; i++) {
      const ex = Math.min(ARENA_WIDTH - 90, 680 + i * 105 + this.rng.range(-20, 20));
      const ey = 210 + (i % 2) * 18;
      const st = styles[(waveNum + i) % styles.length]!;
      this.enemies.push(this.spawnFighter(ex, ey, st, false));
    }
    this.events.push({ type: 'wave', x: ARENA_WIDTH * 0.5, y: 120, label: `WAVE ${waveNum}` });
  }

  mountVehicle(f: ArticulatedFighter): boolean {
    if (this.buggy.driverId !== null || !f.alive) return false;
    this.buggy.driverId = f.id;
    f.inVehicle = true;
    f.heldPropId = null;
    this.setFighterCollisionActive(f, false);
    this.events.push({ type: 'mount', x: this.buggy.chassis.position.x, y: this.buggy.chassis.position.y, label: 'IRON HOG MOUNTED' });
    return true;
  }

  dismountVehicle(f: ArticulatedFighter): void {
    if (this.buggy.driverId !== f.id) return;
    this.buggy.driverId = null;
    f.inVehicle = false;
    this.setFighterCollisionActive(f, true);
    const cx = this.buggy.chassis.position.x;
    const cy = this.buggy.chassis.position.y - 52;
    this.teleportFighter(f, cx, cy);
    Matter.Body.setVelocity(f.torso, { x: this.buggy.chassis.velocity.x * 0.5, y: -7.5 });
    this.events.push({ type: 'dismount', x: cx, y: cy, label: 'EJECTED' });
  }

  private setFighterCollisionActive(f: ArticulatedFighter, active: boolean): void {
    const mask = active ? 0xffffffff : 0;
    for (const b of [f.torso, f.head, f.armL, f.armR, f.legL, f.legR]) {
      b.collisionFilter.mask = mask;
      b.isStatic = !active;
    }
  }

  private teleportFighter(f: ArticulatedFighter, x: number, y: number): void {
    Matter.Body.setPosition(f.torso, { x, y });
    Matter.Body.setPosition(f.head, { x, y: y - 26 });
    Matter.Body.setPosition(f.armL, { x: x - 14, y: y - 4 });
    Matter.Body.setPosition(f.armR, { x: x + 14, y: y - 4 });
    Matter.Body.setPosition(f.legL, { x: x - 7, y: y + 26 });
    Matter.Body.setPosition(f.legR, { x: x + 7, y: y + 26 });
    for (const b of [f.torso, f.head, f.armL, f.armR, f.legL, f.legR]) {
      Matter.Body.setAngle(b, 0);
      Matter.Body.setAngularVelocity(b, 0);
    }
  }

  step(dt: number, input: CombatInput): void {
    if (this.gameOver) return;
    this.elapsedSec += dt;
    if (this.waveBannerTimer > 0) this.waveBannerTimer = Math.max(0, this.waveBannerTimer - dt);

    // Hitstop freeze frames sell heavy ragdoll impacts cleanly without swallowing urgent player eject!
    if (this.hitstopTimer > 0) {
      if (input.contextualPressed && this.player.alive && this.player.inVehicle) {
        this.dismountVehicle(this.player);
      }
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateDebris(dt * 0.25);
      return;
    }

    // 1. Update player controls & contextual prompt
    this.updateContextualPrompt();
    this.updatePlayer(dt, input);

    // 2. Update AI opponents (ALG-0164 non-cheating positioning + hazard avoidance)
    for (const enemy of this.enemies) {
      this.updateEnemyAI(enemy, dt);
    }

    // 3. Apply procedural ragdoll balance / posture springs to all non-staggered fighters
    for (const f of [this.player, ...this.enemies]) {
      this.updateFighterPosture(f, dt);
    }

    // 4. Advance deterministic Matter.js physics world
    Matter.Engine.update(this.matter, dt * 1000);

    // 5. Sync seated driver visually onto Iron Hog seat
    if (this.buggy.driverId === this.player.id && this.player.inVehicle) {
      const pos = this.buggy.chassis.position;
      this.teleportFighter(this.player, pos.x, pos.y - 26);
    }

    // 6. Resolve arrows, vehicle ram impacts, spinning saws, catwalk damage, and KO cleanup
    this.updateArrows(dt);
    this.resolveVehicleAndHazardImpacts();
    this.updateDebris(dt);
    this.checkWaveProgression();
  }

  private updateContextualPrompt(): void {
    if (!this.player.alive) {
      this.contextualPrompt = null;
      return;
    }
    if (this.player.inVehicle) {
      this.contextualPrompt = 'EXIT BUGGY [E]';
      return;
    }
    if (this.player.heldPropId !== null) {
      this.contextualPrompt = 'THROW PROP [E]';
      return;
    }
    const px = this.player.torso.position.x;
    const py = this.player.torso.position.y;
    if (this.buggy.driverId === null && Math.hypot(this.buggy.chassis.position.x - px, this.buggy.chassis.position.y - py) < 92) {
      this.contextualPrompt = 'ENTER BUGGY [E]';
      return;
    }
    if (this.player.style === 'brawler') {
      const nearProp = this.props.find(
        (p) => !p.destroyed && Math.hypot(p.body.position.x - px, p.body.position.y - py) < 78,
      );
      if (nearProp) {
        this.contextualPrompt = nearProp.explosive ? 'GRAB BARREL [E]' : 'GRAB CRATE [E]';
        return;
      }
    }
    this.contextualPrompt = null;
  }

  private updatePlayer(dt: number, input: CombatInput): void {
    const p = this.player;
    if (!p.alive) return;

    p.aimAngle = input.aimAngle;
    if (Math.abs(input.moveX) > 0.1) p.facing = input.moveX > 0 ? 1 : -1;
    else p.facing = Math.cos(input.aimAngle) >= 0 ? 1 : -1;

    if (p.attackCooldown > 0) p.attackCooldown = Math.max(0, p.attackCooldown - dt);
    if (p.secondaryCooldown > 0) p.secondaryCooldown = Math.max(0, p.secondaryCooldown - dt);
    if (this.buggy.boostCooldown > 0) this.buggy.boostCooldown = Math.max(0, this.buggy.boostCooldown - dt);

    // Contextual button: enter/exit buggy OR grab/throw crates & barrels
    if (input.contextualPressed) {
      if (p.inVehicle) {
        this.dismountVehicle(p);
      } else if (p.heldPropId !== null) {
        this.throwHeldProp(p);
      } else if (
        this.buggy.driverId === null &&
        Math.hypot(this.buggy.chassis.position.x - p.torso.position.x, this.buggy.chassis.position.y - p.torso.position.y) < 92
      ) {
        this.mountVehicle(p);
      } else if (p.style === 'brawler') {
        const nearProp = this.props.find(
          (pr) => !pr.destroyed && Math.hypot(pr.body.position.x - p.torso.position.x, pr.body.position.y - p.torso.position.y) < 82,
        );
        if (nearProp) {
          p.heldPropId = nearProp.id;
        }
      }
    }

    if (p.inVehicle) {
      const torqueBonus = p.style === 'road-warrior' ? 1.35 : 1.0;
      if (Math.abs(input.moveX) > 0.08) {
        const spin = input.moveX * 0.24 * torqueBonus;
        Matter.Body.setAngularVelocity(this.buggy.wheelL, Math.max(-0.52, Math.min(0.52, this.buggy.wheelL.angularVelocity + spin)));
        Matter.Body.setAngularVelocity(this.buggy.wheelR, Math.max(-0.52, Math.min(0.52, this.buggy.wheelR.angularVelocity + spin)));
        Matter.Body.applyForce(this.buggy.chassis, this.buggy.chassis.position, { x: input.moveX * 0.011 * torqueBonus, y: 0 });
        this.buggy.facing = input.moveX > 0 ? 1 : -1;
      } else {
        // Gentle engine braking
        Matter.Body.setAngularVelocity(this.buggy.wheelL, this.buggy.wheelL.angularVelocity * 0.9);
        Matter.Body.setAngularVelocity(this.buggy.wheelR, this.buggy.wheelR.angularVelocity * 0.9);
      }
      // Gentle self-righting torque if barrel blast tips Iron Hog past 50 deg (AUD-04)
      if (Math.abs(this.buggy.chassis.angle) > 0.88) {
        Matter.Body.setAngularVelocity(
          this.buggy.chassis,
          this.buggy.chassis.angularVelocity * 0.8 - Math.sign(this.buggy.chassis.angle) * 0.085,
        );
      }
      // Suspension hop / boost ram
      if ((input.jump || input.attackPressed) && this.buggy.boostCooldown <= 0) {
        this.buggy.boostCooldown = p.style === 'road-warrior' ? 0.95 : 1.45;
        const boostDir = Math.abs(input.moveX) > 0.1 ? Math.sign(input.moveX) : this.buggy.facing;
        Matter.Body.applyForce(this.buggy.chassis, this.buggy.chassis.position, {
          x: boostDir * 0.16 * torqueBonus,
          y: input.jump ? -0.11 : -0.02,
        });
        this.events.push({ type: 'hit', x: this.buggy.chassis.position.x, y: this.buggy.chassis.position.y, intensity: 0.6, label: 'TURBO RAM!' });
      }
      return;
    }

    // Keep held prop suspended above Brawler's head ready to hurl
    if (p.heldPropId !== null) {
      const held = this.props.find((pr) => pr.id === p.heldPropId && !pr.destroyed);
      if (!held) {
        p.heldPropId = null;
      } else {
        Matter.Body.setPosition(held.body, { x: p.torso.position.x + p.facing * 12, y: p.torso.position.y - 44 });
        Matter.Body.setVelocity(held.body, { x: p.torso.velocity.x, y: p.torso.velocity.y });
        if (input.attackPressed) {
          this.throwHeldProp(p);
          return;
        }
      }
    }

    const spec = getStyleSpec(p.style);
    if (p.staggerTimer <= 0) {
      if (Math.abs(input.moveX) > 0.08) {
        const vx = p.torso.velocity.x;
        if (Math.abs(vx) < 7.2 || Math.sign(vx) !== Math.sign(input.moveX)) {
          Matter.Body.applyForce(p.torso, p.torso.position, { x: input.moveX * spec.moveForce, y: 0 });
        }
      }
      if (input.jump && p.grounded) {
        Matter.Body.applyForce(p.torso, p.torso.position, { x: 0, y: spec.jumpImpulse });
        p.grounded = false;
      }
      if (input.attackPressed && p.attackCooldown <= 0) {
        this.performPrimaryAttack(p);
      } else if (input.secondaryPressed && p.secondaryCooldown <= 0) {
        this.performSecondaryAttack(p);
      }
    }
  }

  private throwHeldProp(f: ArticulatedFighter): void {
    const held = this.props.find((pr) => pr.id === f.heldPropId && !pr.destroyed);
    f.heldPropId = null;
    if (!held) return;
    const speed = 15.5;
    Matter.Body.setVelocity(held.body, {
      x: Math.cos(f.aimAngle) * speed,
      y: Math.sin(f.aimAngle) * speed - 2.5,
    });
    this.grappleThrows++;
    this.events.push({ type: 'hit', x: held.body.position.x, y: held.body.position.y, intensity: 0.7, label: 'HURL!' });
  }

  private performPrimaryAttack(f: ArticulatedFighter): void {
    const spec = getStyleSpec(f.style);
    f.attackCooldown = spec.primaryCooldownSec;
    const dx = Math.cos(f.aimAngle);
    const dy = Math.sin(f.aimAngle);

    if (f.style === 'marksman') {
      // Parabolic physics arrow!
      const sx = f.torso.position.x + dx * 28;
      const sy = f.torso.position.y - 6 + dy * 28;
      const arrowBody = Matter.Bodies.rectangle(sx, sy, 26, 5, {
        density: 0.0012,
        frictionAir: 0.004,
        restitution: 0.1,
        angle: f.aimAngle,
        collisionFilter: { group: f.torso.collisionFilter.group },
        label: 'arrow',
      });
      const launchSpeed = f.isPlayer ? 20.5 : 16.5;
      Matter.Body.setVelocity(arrowBody, { x: dx * launchSpeed, y: dy * launchSpeed - 1.4 });
      Matter.Composite.add(this.matter.world, arrowBody);
      this.arrows.push({ id: this.nextId++, ownerId: f.id, fromPlayer: f.isPlayer, body: arrowBody, age: 0, hit: false });
      this.events.push({ type: 'arrow', x: sx, y: sy });
      return;
    }

    // Melee hydraulic punch / wrench swing (Brawler & Road Warrior on foot)
    const reach = f.style === 'brawler' ? 76 : 64;
    const damage = f.style === 'brawler' ? 28 : 20;
    const knockback = f.style === 'brawler' ? 12.5 : 9.2;
    const strikeArm = dx >= 0 ? f.armR : f.armL;
    Matter.Body.applyForce(strikeArm, strikeArm.position, { x: dx * 0.045, y: dy * 0.045 });
    Matter.Body.applyForce(f.torso, f.torso.position, { x: dx * 0.015, y: -0.006 });

    const targets = f.isPlayer ? this.enemies : [this.player];
    for (const t of targets) {
      if (!t.alive || t.inVehicle) continue;
      const toX = t.torso.position.x - f.torso.position.x;
      const toY = t.torso.position.y - f.torso.position.y;
      const dist = Math.hypot(toX, toY);
      const forwardDot = dist > 1 ? (toX * dx + toY * dy) / dist : 1;
      if (dist <= reach && forwardDot >= -0.25) {
        this.applyFighterDamage(t, damage, dx * knockback, Math.min(-3.8, dy * knockback - 3), f.isPlayer ? 'player' : 'enemy');
      }
    }

    // Damage nearby destructible props & collapsible catwalks
    for (const pr of this.props) {
      if (pr.destroyed) continue;
      if (Math.hypot(pr.body.position.x - f.torso.position.x, pr.body.position.y - f.torso.position.y) <= reach + 18) {
        Matter.Body.setVelocity(pr.body, { x: dx * 10, y: -5 });
        this.damageProp(pr, damage);
      }
    }
  }

  private performSecondaryAttack(f: ArticulatedFighter): void {
    const spec = getStyleSpec(f.style);
    f.secondaryCooldown = spec.secondaryCooldownSec;
    if (f.style === 'marksman') {
      // Tactical backstep evade + quick spread shot
      Matter.Body.setVelocity(f.torso, { x: -f.facing * 8.5, y: -6.2 });
      this.performPrimaryAttack(f);
    } else if (f.style === 'brawler') {
      // Hydraulic shockwave slam (knocks back all nearby enemies & collapses nearby catwalks!)
      const px = f.torso.position.x;
      const py = f.torso.position.y;
      Matter.Body.setVelocity(f.torso, { x: f.facing * 4, y: -5.5 });
      const targets = f.isPlayer ? this.enemies : [this.player];
      for (const t of targets) {
        if (!t.alive || t.inVehicle) continue;
        const d = Math.hypot(t.torso.position.x - px, t.torso.position.y - py);
        if (d < 125) {
          const dir = Math.sign(t.torso.position.x - px) || f.facing;
          this.applyFighterDamage(t, 24, dir * 13.5, -7.8, f.isPlayer ? 'player' : 'enemy');
        }
      }
      for (const cw of this.catwalks) {
        if (cw.collapsible && !cw.collapsed && Math.abs(cw.body.position.x - px) < cw.w * 0.6 && Math.abs(cw.body.position.y - py) < 80) {
          this.damageCatwalk(cw, 35);
        }
      }
      this.events.push({ type: 'hit', x: px, y: py, intensity: 1.0, label: 'SHOCK SLAM!' });
    } else {
      // Road Warrior lunge kick
      Matter.Body.setVelocity(f.torso, { x: f.facing * 10.5, y: -5.2 });
      this.performPrimaryAttack(f);
    }
  }

  private updateEnemyAI(e: ArticulatedFighter, dt: number): void {
    if (!e.alive || !this.player.alive) return;
    if (e.attackCooldown > 0) e.attackCooldown = Math.max(0, e.attackCooldown - dt);
    if (e.secondaryCooldown > 0) e.secondaryCooldown = Math.max(0, e.secondaryCooldown - dt);
    if (e.staggerTimer > 0) return;

    const targetPos = this.player.inVehicle ? this.buggy.chassis.position : this.player.torso.position;
    const dx = targetPos.x - e.torso.position.x;
    const dy = targetPos.y - e.torso.position.y;
    const dist = Math.hypot(dx, dy);
    e.facing = dx >= 0 ? 1 : -1;
    e.aimAngle = Math.atan2(dy - (e.style === 'marksman' ? Math.min(90, dist * 0.16) : 0), dx);

    // Readable attack windup telegraph so AI never feels instant or unfair
    if (e.windupTimer > 0) {
      e.windupTimer -= dt;
      if (e.windupTimer <= 0) {
        e.windupKind = 'none';
        this.performPrimaryAttack(e);
      }
      return;
    }

    // ALG-0164 hazard-gated positioning: avoid walking backward into spinning saws
    const desiredDist = e.style === 'marksman' ? 280 : 62;
    let moveDir = 0;
    if (dist > desiredDist + 24) moveDir = Math.sign(dx);
    else if (e.style === 'marksman' && dist < desiredDist - 55) moveDir = -Math.sign(dx);

    if (moveDir !== 0) {
      const nextX = e.torso.position.x + moveDir * 48;
      const nearSaw = this.arena.sawPositions.some((s) => Math.hypot(s.x - nextX, s.y - e.torso.position.y) < s.r + 45);
      if (nearSaw) moveDir = -moveDir;
    }

    const spec = getStyleSpec(e.style);
    if (Math.abs(e.torso.velocity.x) < 5.0 || Math.sign(e.torso.velocity.x) !== moveDir) {
      Matter.Body.applyForce(e.torso, e.torso.position, { x: moveDir * spec.moveForce * 0.78, y: 0 });
    }

    // Jump onto catwalks or over incoming buggy
    if (e.grounded && (dy < -90 || (this.player.inVehicle && dist < 150 && Math.abs(this.buggy.chassis.velocity.x) > 4))) {
      Matter.Body.applyForce(e.torso, e.torso.position, { x: 0, y: spec.jumpImpulse * 0.92 });
      e.grounded = false;
    }

    const inAttackRange = e.style === 'marksman' ? dist < 480 : dist < 78;
    if (inAttackRange && e.attackCooldown <= 0) {
      e.windupTimer = e.style === 'marksman' ? 0.36 : 0.28;
      e.windupKind = e.style === 'marksman' ? 'arrow' : 'punch';
    }
  }

  private updateFighterPosture(f: ArticulatedFighter, dt: number): void {
    if (f.inVehicle) return;
    if (f.staggerTimer > 0) f.staggerTimer = Math.max(0, f.staggerTimer - dt);
    if (f.contactInvuln > 0) f.contactInvuln = Math.max(0, f.contactInvuln - dt);

    // Grounded check (feet near arena floor or any solid catwalk)
    const footY = Math.max(f.legL.position.y, f.legR.position.y) + 14;
    let onSurface = footY >= ARENA_HEIGHT - 42;
    if (!onSurface) {
      for (const cw of this.catwalks) {
        if (cw.collapsed) continue;
        if (
          Math.abs(f.torso.position.x - cw.body.position.x) < cw.w * 0.52 &&
          Math.abs(footY - (cw.body.position.y - cw.h * 0.5)) < 16
        ) {
          onSurface = true;
          break;
        }
      }
    }
    f.grounded = onSurface;

    // Active procedural balance PD spring when alive & not staggered; collapses to full ragdoll when staggered or KO'd!
    if (f.alive && f.staggerTimer <= 0) {
      const kP = 0.065;
      const kD = 0.22;
      Matter.Body.setAngularVelocity(f.torso, f.torso.angularVelocity * (1 - kD) - f.torso.angle * kP);
      Matter.Body.setAngularVelocity(f.head, f.head.angularVelocity * 0.8 - f.head.angle * 0.05);
      // Gentle upright buoyancy on head/torso so legs carry weight smoothly
      if (f.grounded) {
        Matter.Body.applyForce(f.head, f.head.position, { x: 0, y: -0.0018 });
      }
    }
  }

  private updateArrows(dt: number): void {
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i]!;
      a.age += dt;
      const vel = a.body.velocity;
      if (Math.hypot(vel.x, vel.y) > 1.5) {
        Matter.Body.setAngle(a.body, Math.atan2(vel.y, vel.x));
      }

      let remove = a.age > 3.2 || a.body.position.x < -30 || a.body.position.x > ARENA_WIDTH + 30 || a.body.position.y > ARENA_HEIGHT;

      if (!remove) {
        const targets = a.fromPlayer ? this.enemies : [this.player];
        for (const t of targets) {
          if (!t.alive || t.inVehicle) continue;
          const headDist = Math.hypot(a.body.position.x - t.head.position.x, a.body.position.y - t.head.position.y);
          const torsoDist = Math.hypot(a.body.position.x - t.torso.position.x, a.body.position.y - t.torso.position.y);
          if (headDist < 19 || torsoDist < 24) {
            const crit = headDist < 19;
            this.applyFighterDamage(
              t,
              crit ? 36 : 22,
              vel.x * 0.55,
              vel.y * 0.35 - 3.6,
              a.fromPlayer ? 'player' : 'enemy',
              crit ? 'HEADSHOT!' : undefined,
            );
            remove = true;
            break;
          }
        }
      }

      if (!remove) {
        for (const pr of this.props) {
          if (pr.destroyed) continue;
          if (Math.hypot(a.body.position.x - pr.body.position.x, a.body.position.y - pr.body.position.y) < 28) {
            this.damageProp(pr, 24);
            remove = true;
            break;
          }
        }
      }

      if (remove) {
        Matter.Composite.remove(this.matter.world, a.body);
        this.arrows.splice(i, 1);
      }
    }
  }

  private resolveVehicleAndHazardImpacts(): void {
    const buggySpeed = Math.hypot(this.buggy.chassis.velocity.x, this.buggy.chassis.velocity.y);
    const bPos = this.buggy.chassis.position;

    // 1. Iron Hog buggy momentum ram vs enemies & destructible props (with contact grace to prevent multi-tick shred)!
    if (buggySpeed > 4.2 && this.buggy.driverId === this.player.id) {
      for (const e of this.enemies) {
        if (!e.alive || e.contactInvuln > 0) continue;
        if (Math.hypot(e.torso.position.x - bPos.x, e.torso.position.y - bPos.y) < 76) {
          e.contactInvuln = 0.34;
          const dir = Math.sign(this.buggy.chassis.velocity.x) || 1;
          const dmg = Math.min(62, Math.round(buggySpeed * 5.2));
          this.applyFighterDamage(e, dmg, dir * (buggySpeed * 1.45), -8.8, 'vehicle', 'RAMMED!');
        }
      }
      for (const pr of this.props) {
        if (pr.destroyed) continue;
        if (Math.hypot(pr.body.position.x - bPos.x, pr.body.position.y - bPos.y) < 74) {
          this.damageProp(pr, 45);
        }
      }
    }

    // 2. Fast flying thrown props smashing enemies or barrels!
    for (const pr of this.props) {
      if (pr.destroyed || pr.id === this.player.heldPropId) continue;
      const spd = Math.hypot(pr.body.velocity.x, pr.body.velocity.y);
      if (spd > 7.5) {
        for (const e of this.enemies) {
          if (!e.alive) continue;
          if (Math.hypot(e.torso.position.x - pr.body.position.x, e.torso.position.y - pr.body.position.y) < 42) {
            this.applyFighterDamage(e, 34, pr.body.velocity.x * 0.85, -6.5, 'player', 'CRATE SMASH!');
            this.damageProp(pr, 40);
            break;
          }
        }
      }
    }

    // 3. Spinning Scrap-Saw arena hazards (with contact invulnerability grace so hits launch fairly instead of instashredding)
    for (const saw of this.arena.sawPositions) {
      for (const f of [this.player, ...this.enemies]) {
        if (!f.alive || f.inVehicle || f.contactInvuln > 0) continue;
        const d = Math.hypot(f.torso.position.x - saw.x, f.torso.position.y - saw.y);
        if (d < saw.r + 22) {
          f.contactInvuln = 0.42;
          const pushX = f.torso.position.x < saw.x ? -11 : 11;
          this.applyFighterDamage(f, 34, pushX, -10.5, 'hazard', 'SCRAP SAW!');
        }
      }
    }
  }

  private damageProp(pr: ArenaProp, dmg: number): void {
    if (pr.destroyed) return;
    pr.hp -= dmg;
    if (pr.hp > 0) return;
    pr.destroyed = true;
    this.propsSmashed++;
    const { x, y } = pr.body.position;
    Matter.Composite.remove(this.matter.world, pr.body);
    this.spawnDebris(x, y, pr.explosive ? 0xff7b29 : 0xc68b59, pr.explosive ? 18 : 10);

    if (pr.explosive) {
      this.events.push({ type: 'explosion', x, y, intensity: 1.0, label: 'BOOM!' });
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.055);
      // Radial explosion impulse hits all fighters, props, and collapsible catwalks!
      for (const f of [this.player, ...this.enemies]) {
        if (!f.alive || f.inVehicle) continue;
        const dx = f.torso.position.x - x;
        const dy = f.torso.position.y - y;
        const d = Math.hypot(dx, dy);
        if (d < 165) {
          const falloff = 1 - d / 165;
          const nx = d > 1 ? dx / d : 1;
          this.applyFighterDamage(f, Math.round(52 * falloff), nx * 15 * falloff, -10 * falloff - 3, 'hazard');
        }
      }
      for (const cw of this.catwalks) {
        if (cw.collapsible && !cw.collapsed && Math.hypot(cw.body.position.x - x, cw.body.position.y - y) < 165) {
          this.damageCatwalk(cw, 60);
        }
      }
    }
  }

  private damageCatwalk(cw: ArenaCatwalk, dmg: number): void {
    if (!cw.collapsible || cw.collapsed) return;
    cw.hp -= dmg;
    if (cw.hp > 0) return;
    cw.collapsed = true;
    this.catwalksCollapsed++;
    Matter.Body.setStatic(cw.body, false);
    Matter.Body.setVelocity(cw.body, { x: (this.rng.next() - 0.5) * 3, y: 2.5 });
    Matter.Body.setAngularVelocity(cw.body, (this.rng.next() - 0.5) * 0.08);
    this.spawnDebris(cw.body.position.x, cw.body.position.y, 0xf5b82e, 14);
    this.events.push({ type: 'collapse', x: cw.body.position.x, y: cw.body.position.y, label: 'CATWALK COLLAPSED!' });
  }

  applyFighterDamage(
    target: ArticulatedFighter,
    damage: number,
    impulseX: number,
    impulseY: number,
    source: 'player' | 'vehicle' | 'hazard' | 'enemy',
    label?: string,
  ): void {
    if (!target.alive) return;
    target.hp = Math.max(0, target.hp - damage);
    target.lastHitBy = source;
    target.staggerTimer = Math.max(target.staggerTimer, damage >= 22 ? 0.65 : 0.32);

    // Apply physical momentum across torso & head so ragdoll reacts believably!
    Matter.Body.setVelocity(target.torso, {
      x: target.torso.velocity.x * 0.35 + impulseX,
      y: target.torso.velocity.y * 0.35 + impulseY,
    });
    Matter.Body.setAngularVelocity(target.torso, impulseX * 0.035);
    this.spawnDebris(target.torso.position.x, target.torso.position.y, target.visorColor, 7);

    if (damage >= 26) {
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.045);
    }

    this.events.push({
      type: 'hit',
      x: target.torso.position.x,
      y: target.torso.position.y - 24,
      intensity: Math.min(1, damage / 40),
      label,
    });

    if (target.hp <= 0) {
      target.alive = false;
      if (target.isPlayer) {
        this.gameOver = true;
        this.events.push({ type: 'player-ko', x: target.torso.position.x, y: target.torso.position.y, label: 'KNOCKED OUT!' });
      } else {
        this.kos++;
        let pts = 250 * this.wave;
        if (source === 'vehicle') {
          this.vehicleKos++;
          pts += 200;
        } else if (source === 'hazard') {
          this.hazardKos++;
          pts += 250;
        }
        this.score += pts;
        this.events.push({
          type: 'ko',
          x: target.torso.position.x,
          y: target.torso.position.y - 20,
          label: `KO +${pts}`,
        });
      }
    }
  }

  private spawnDebris(x: number, y: number, color: number, count: number): void {
    for (let i = 0; i < count; i++) {
      if (this.debris.length >= 110) this.debris.shift();
      const a = this.rng.range(0, Math.PI * 2);
      const spd = this.rng.range(70, 260);
      this.debris.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 90,
        rot: this.rng.range(0, Math.PI * 2),
        vrot: this.rng.range(-10, 10),
        size: this.rng.range(4, 9),
        color,
        life: 0,
        maxLife: this.rng.range(0.45, 0.95),
      });
    }
  }

  private updateDebris(dt: number): void {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i]!;
      d.life += dt;
      if (d.life >= d.maxLife) {
        this.debris.splice(i, 1);
        continue;
      }
      d.vy += 420 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.rot += d.vrot * dt;
    }
  }

  private checkWaveProgression(): void {
    if (!this.player.alive) return;
    const livingEnemies = this.enemies.filter((e) => e.alive);
    if (livingEnemies.length === 0) {
      // Remove defeated enemy bodies cleanly before spawning next wave
      for (const old of this.enemies) {
        Matter.Composite.remove(this.matter.world, old.composite);
      }
      this.enemies = [];
      // Heal player modestly between waves
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + Math.round(this.player.maxHp * 0.35));
      this.spawnWave(this.wave + 1);
    }
  }

  getSummary(): RagdollRunSummary {
    return {
      score: this.score,
      wave: this.wave,
      kos: this.kos,
      style: this.player.style,
      vehicleKos: this.vehicleKos,
      hazardKos: this.hazardKos,
      propsSmashed: this.propsSmashed,
      catwalksCollapsed: this.catwalksCollapsed,
      grappleThrows: this.grappleThrows,
      durationSec: Math.round(this.elapsedSec * 10) / 10,
    };
  }
}
