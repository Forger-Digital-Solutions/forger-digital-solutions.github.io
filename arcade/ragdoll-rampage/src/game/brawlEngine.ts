import Matter from 'matter-js';
import { SeededRng } from '@fds/arcade-sdk';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  FIXED_DT,
  getArenaSpec,
  getStyleSpec,
  RING_OUT_Y,
  type ArenaId,
  type ArenaSpec,
  type BouncePadSpec,
  type EnemyKind,
  type FightingStyleId,
  type WeaponPickupId,
} from './constants';
import type { RagdollRunSummary } from './achievements';

export interface CombatInput {
  moveX: number;
  jumpPressed: boolean;
  jumpHeld: boolean;
  aimAngle: number;
  attackPressed: boolean;
  secondaryPressed: boolean;
  contextualPressed: boolean;
}

export interface SwingArcFx {
  x: number;
  y: number;
  angle: number;
  radius: number;
  color: number;
  life: number;
  maxLife: number;
  heavy: boolean;
}

export interface ImpactStarFx {
  x: number;
  y: number;
  radius: number;
  color: number;
  life: number;
  maxLife: number;
}

export interface FloatingCallout {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface RagdollFighter {
  id: string;
  isPlayer: boolean;
  kind: 'player' | EnemyKind;
  style: FightingStyleId;
  scale: number;
  color: number;
  visorColor: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  facing: number;
  aimAngle: number;
  torso: Matter.Body;
  head: Matter.Body;
  leftArm: Matter.Body;
  rightArm: Matter.Body;
  leftLeg: Matter.Body;
  rightLeg: Matter.Body;
  parts: Matter.Body[];
  constraints: Matter.Constraint[];
  // Snappy locomotion + coyote + jump buffer
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  airJumpsLeft: number;
  stridePhase: number;
  // Ragdoll stagger vs upright control
  staggerTimer: number;
  invulnTimer: number;
  // Combat windup & cooldown
  primaryCooldown: number;
  secondaryCooldown: number;
  windupTimer: number;
  windupTotal: number;
  windupType: 'none' | 'melee' | 'heavy' | 'sniper' | 'boss-slam';
  windupAim: number;
  // Weapon pickup
  weapon: WeaponPickupId;
  weaponAmmo: number;
  // Boomer live carried barrel
  carryingLiveBarrel: boolean;
  // Vehicle & grapple
  inVehicle: boolean;
  grabbedBody: Matter.Body | null;
  // AI
  aiTimer: number;
  lastHitSource: 'melee' | 'vehicle' | 'hazard' | 'ringout';
}

export interface IronHogVehicle {
  chassis: Matter.Body;
  frontWheel: Matter.Body;
  rearWheel: Matter.Body;
  constraints: Matter.Constraint[];
  driverId: string | null;
  boostCooldown: number;
  turboActiveTimer: number;
  uprightCooldown: number;
}

export interface DestructibleProp {
  id: string;
  body: Matter.Body;
  explosive: boolean;
  hp: number;
  w: number;
  h: number;
  destroyed: boolean;
}

export interface CollapsibleCatwalk {
  id: string;
  body: Matter.Body;
  w: number;
  h: number;
  collapsible: boolean;
  hp: number;
  collapsed: boolean;
  chainAnchors: Array<{ x: number; y: number; intact: boolean }>;
}

export interface BouncePadState {
  spec: BouncePadSpec;
  springCompression: number; // 0..1 visual bounce anim
}

export interface ParachuteCrate {
  id: string;
  x: number;
  y: number;
  vy: number;
  weapon: Exclude<WeaponPickupId, 'none'>;
  landed: boolean;
  life: number;
}

export interface Projectile {
  id: string;
  body: Matter.Body;
  ownerId: string;
  damage: number;
  knockback: number;
  color: number;
  isPellet: boolean;
  life: number;
  trail: Array<{ x: number; y: number }>;
}

export interface CombatEvent {
  type: 'swing' | 'hit' | 'arrow' | 'shotgun' | 'explosion' | 'collapse' | 'bounce' | 'pickup' | 'ko' | 'ringout' | 'mount' | 'wave-clear' | 'player-ko';
  x: number;
  y: number;
  intensity?: number;
  label?: string;
}

const CAT_STATIC = 0x0001;
const CAT_PLAYER = 0x0002;
const CAT_ENEMY = 0x0004;
const CAT_PROP = 0x0008;
const CAT_VEHICLE = 0x0010;
const CAT_PROJ = 0x0020;

export class RagdollBrawlEngine {
  readonly style: FightingStyleId;
  readonly arena: ArenaSpec;
  readonly rng: SeededRng;
  readonly physics: Matter.Engine;
  readonly world: Matter.World;

  readonly player: RagdollFighter;
  readonly vehicle: IronHogVehicle;
  readonly enemies: RagdollFighter[] = [];
  readonly props: DestructibleProp[] = [];
  readonly catwalks: CollapsibleCatwalk[] = [];
  readonly bouncePads: BouncePadState[] = [];
  readonly weaponCrates: ParachuteCrate[] = [];
  readonly projectiles: Projectile[] = [];
  readonly swingArcs: SwingArcFx[] = [];
  readonly impactStars: ImpactStarFx[] = [];
  readonly callouts: FloatingCallout[] = [];

  wave = 1;
  score = 0;
  kos = 0;
  vehicleKos = 0;
  hazardKos = 0;
  ringOutKos = 0;
  propsSmashed = 0;
  catwalksCollapsed = 0;
  grappleThrows = 0;
  elapsedSec = 0;
  alive = true;
  hitstopTimer = 0;
  shakeIntensity = 0;
  crateDropTimer = 7.5;
  waveBannerTimer = 2.0;
  waveBannerText = 'STAGE 1 — SCRAPYARD PIT';
  contextualPrompt = '';

  private idSeq = 0;
  private nextWaveDelay = 0;
  private pendingEvents: CombatEvent[] = [];

  constructor(opts: { style: FightingStyleId; arenaId: ArenaId; seed: string }) {
    this.style = opts.style;
    this.arena = getArenaSpec(opts.arenaId);
    this.rng = new SeededRng(opts.seed);
    this.physics = Matter.Engine.create({
      gravity: { x: 0, y: 1.55, scale: 0.001 },
      positionIterations: 8,
      velocityIterations: 6,
    });
    this.world = this.physics.world;

    this.buildArenaGeometry();
    this.player = this.spawnFighter('player', true, 'player', opts.style, this.arena.playerSpawn.x, this.arena.playerSpawn.y);
    this.vehicle = this.spawnIronHog(this.arena.vehicleSpawn.x, this.arena.vehicleSpawn.y);

    if (opts.style === 'road-warrior') {
      this.mountVehicle(this.player);
    }
    this.waveBannerText = `STAGE 1 — ${this.arena.name.toUpperCase()}`;
    this.spawnWave(1);
  }

  private nextId(prefix: string): string {
    this.idSeq += 1;
    return `${prefix}-${this.idSeq}`;
  }

  private buildArenaGeometry(): void {
    // Solid steel floor decks (leaving real Ring-Out gaps!)
    for (const fl of this.arena.floors) {
      const body = Matter.Bodies.rectangle(fl.x, fl.y, fl.w, fl.h, {
        isStatic: true,
        friction: 0.65,
        restitution: 0.15,
        label: 'arena-floor',
        collisionFilter: { category: CAT_STATIC },
      });
      Matter.Composite.add(this.world, body);
    }

    // Ceiling bumper only (sides stay OPEN above pits for hilarious Ring-Outs!)
    const ceiling = Matter.Bodies.rectangle(ARENA_WIDTH / 2, -90, ARENA_WIDTH + 600, 40, {
      isStatic: true,
      label: 'arena-ceiling',
      collisionFilter: { category: CAT_STATIC },
    });
    Matter.Composite.add(this.world, ceiling);

    // Bounce pads
    for (const bp of this.arena.bouncePads) {
      this.bouncePads.push({ spec: bp, springCompression: 0 });
    }

    // Chain-suspended collapsible steel catwalks
    for (const cw of this.arena.catwalkPlatforms) {
      const body = Matter.Bodies.rectangle(cw.x, cw.y, cw.w, cw.h, {
        isStatic: true,
        friction: 0.65,
        label: 'catwalk',
        collisionFilter: { category: CAT_STATIC },
      });
      Matter.Composite.add(this.world, body);
      const anchors = (cw.chainAnchors ?? [cw.x - cw.w * 0.35, cw.x + cw.w * 0.35]).map((ax) => ({
        x: ax,
        y: cw.y - cw.h / 2,
        intact: true,
      }));
      this.catwalks.push({
        id: this.nextId('cw'),
        body,
        w: cw.w,
        h: cw.h,
        collapsible: cw.collapsible,
        hp: 42,
        collapsed: false,
        chainAnchors: anchors,
      });
    }

    // Explosive barrels & destructible crates
    for (const cr of this.arena.cratePositions) {
      this.spawnProp(cr.x, cr.y, cr.explosive);
    }
  }

  private spawnProp(x: number, y: number, explosive: boolean): void {
    const w = explosive ? 30 : 38;
    const h = explosive ? 42 : 38;
    const body = Matter.Bodies.rectangle(x, y, w, h, {
      density: explosive ? 0.0022 : 0.0026,
      friction: 0.45,
      restitution: 0.32,
      label: explosive ? 'barrel' : 'crate',
      collisionFilter: { category: CAT_PROP, mask: CAT_STATIC | CAT_PROP | CAT_PLAYER | CAT_ENEMY | CAT_VEHICLE | CAT_PROJ },
    });
    Matter.Composite.add(this.world, body);
    this.props.push({ id: this.nextId('prop'), body, explosive, hp: explosive ? 22 : 35, w, h, destroyed: false });
  }

  private spawnFighter(
    id: string,
    isPlayer: boolean,
    kind: 'player' | EnemyKind,
    style: FightingStyleId,
    x: number,
    y: number,
  ): RagdollFighter {
    const spec = getStyleSpec(style);
    const scale = kind === 'juggernaut' ? 1.42 : 1.0;
    const group = Matter.Body.nextGroup(true);
    const cat = isPlayer ? CAT_PLAYER : CAT_ENEMY;
    const mask = CAT_STATIC | CAT_PROP | CAT_VEHICLE | CAT_PROJ | (isPlayer ? CAT_ENEMY : CAT_PLAYER | CAT_ENEMY);

    const partOpts = (density: number, label: string): Matter.IBodyDefinition => ({
      density,
      friction: 0.25,
      frictionAir: 0.015,
      restitution: 0.22,
      label,
      collisionFilter: { group, category: cat, mask },
    });

    const torso = Matter.Bodies.rectangle(x, y, 22 * scale, 36 * scale, {
      ...partOpts(0.0038 * scale, `${id}:torso`),
      chamfer: { radius: 7 * scale },
    });
    const head = Matter.Bodies.circle(x, y - 28 * scale, 12.5 * scale, partOpts(0.002 * scale, `${id}:head`));
    const leftArm = Matter.Bodies.rectangle(x - 16 * scale, y - 2 * scale, 10 * scale, 26 * scale, {
      ...partOpts(0.0014, `${id}:larm`),
      chamfer: { radius: 4 * scale },
    });
    const rightArm = Matter.Bodies.rectangle(x + 16 * scale, y - 2 * scale, 10 * scale, 26 * scale, {
      ...partOpts(0.0014, `${id}:rarm`),
      chamfer: { radius: 4 * scale },
    });
    const leftLeg = Matter.Bodies.rectangle(x - 7 * scale, y + 30 * scale, 10 * scale, 28 * scale, {
      ...partOpts(0.002, `${id}:lleg`),
      chamfer: { radius: 4 * scale },
    });
    const rightLeg = Matter.Bodies.rectangle(x + 7 * scale, y + 30 * scale, 10 * scale, 28 * scale, {
      ...partOpts(0.002, `${id}:rleg`),
      chamfer: { radius: 4 * scale },
    });

    const j = (bodyA: Matter.Body, pointA: Matter.Vector, bodyB: Matter.Body, pointB: Matter.Vector, stiffness = 0.78) =>
      Matter.Constraint.create({ bodyA, pointA, bodyB, pointB, stiffness, damping: 0.2, length: 0 });

    const constraints = [
      j(torso, { x: 0, y: -17 * scale }, head, { x: 0, y: 11 * scale }, 0.85),
      j(torso, { x: -11 * scale, y: -12 * scale }, leftArm, { x: 0, y: -11 * scale }, 0.65),
      j(torso, { x: 11 * scale, y: -12 * scale }, rightArm, { x: 0, y: -11 * scale }, 0.65),
      j(torso, { x: -7 * scale, y: 17 * scale }, leftLeg, { x: 0, y: -12 * scale }, 0.72),
      j(torso, { x: 7 * scale, y: 17 * scale }, rightLeg, { x: 0, y: -12 * scale }, 0.72),
    ];

    const parts = [torso, head, leftArm, rightArm, leftLeg, rightLeg];
    Matter.Composite.add(this.world, [...parts, ...constraints]);

    const colorMap: Record<'player' | EnemyKind, { body: number; visor: number; hp: number }> = {
      player: { body: spec.primaryColor, visor: spec.visorColor, hp: spec.maxHp },
      scrapper: { body: 0xd9483b, visor: 0xffd166, hp: 62 + this.wave * 8 },
      boomer: { body: 0xf57c20, visor: 0xffe066, hp: 46 + this.wave * 5 },
      sniper: { body: 0x9b5de5, visor: 0xff4d6d, hp: 52 + this.wave * 6 },
      juggernaut: { body: 0x4b5563, visor: 0xff3b30, hp: 220 + this.wave * 24 },
    };
    const cfg = colorMap[kind];

    return {
      id,
      isPlayer,
      kind,
      style,
      scale,
      color: cfg.body,
      visorColor: cfg.visor,
      hp: cfg.hp,
      maxHp: cfg.hp,
      alive: true,
      facing: isPlayer ? 1 : -1,
      aimAngle: isPlayer ? 0 : Math.PI,
      torso,
      head,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      parts,
      constraints,
      grounded: false,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      airJumpsLeft: 1,
      stridePhase: 0,
      staggerTimer: 0,
      invulnTimer: isPlayer ? 0.5 : 0,
      primaryCooldown: 0,
      secondaryCooldown: 0,
      windupTimer: 0,
      windupTotal: 0,
      windupType: 'none',
      windupAim: 0,
      weapon: 'none',
      weaponAmmo: 0,
      carryingLiveBarrel: kind === 'boomer',
      inVehicle: false,
      grabbedBody: null,
      aiTimer: 0.45 + this.rng.range(0, 0.5),
      lastHitSource: 'melee',
    };
  }

  private spawnIronHog(x: number, y: number): IronHogVehicle {
    const group = Matter.Body.nextGroup(true);
    const chassis = Matter.Bodies.rectangle(x, y, 108, 28, {
      density: 0.0044,
      friction: 0.35,
      restitution: 0.16,
      chamfer: { radius: 8 },
      label: 'iron-hog-chassis',
      collisionFilter: { group, category: CAT_VEHICLE, mask: CAT_STATIC | CAT_PROP | CAT_ENEMY | CAT_PLAYER },
    });
    const rearWheel = Matter.Bodies.circle(x - 36, y + 20, 17, {
      density: 0.0038,
      friction: 0.92,
      restitution: 0.25,
      label: 'iron-hog-wheel',
      collisionFilter: { group, category: CAT_VEHICLE, mask: CAT_STATIC | CAT_PROP | CAT_ENEMY },
    });
    const frontWheel = Matter.Bodies.circle(x + 36, y + 20, 17, {
      density: 0.0038,
      friction: 0.92,
      restitution: 0.25,
      label: 'iron-hog-wheel',
      collisionFilter: { group, category: CAT_VEHICLE, mask: CAT_STATIC | CAT_PROP | CAT_ENEMY },
    });

    const suspension = [
      Matter.Constraint.create({ bodyA: chassis, pointA: { x: -36, y: 12 }, bodyB: rearWheel, stiffness: 0.26, damping: 0.16, length: 9 }),
      Matter.Constraint.create({ bodyA: chassis, pointA: { x: 36, y: 12 }, bodyB: frontWheel, stiffness: 0.26, damping: 0.16, length: 9 }),
      Matter.Constraint.create({ bodyA: chassis, pointA: { x: -24, y: -4 }, bodyB: rearWheel, stiffness: 0.18, damping: 0.14, length: 28 }),
      Matter.Constraint.create({ bodyA: chassis, pointA: { x: 24, y: -4 }, bodyB: frontWheel, stiffness: 0.18, damping: 0.14, length: 28 }),
    ];

    Matter.Composite.add(this.world, [chassis, rearWheel, frontWheel, ...suspension]);
    return {
      chassis,
      frontWheel,
      rearWheel,
      constraints: suspension,
      driverId: null,
      boostCooldown: 0,
      turboActiveTimer: 0,
      uprightCooldown: 0,
    };
  }

  private spawnWave(waveNum: number): void {
    this.wave = waveNum;
    // Remove dead ragdoll bodies from previous wave to keep performance crisp
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]!;
      if (!e.alive) {
        Matter.Composite.remove(this.world, [...e.parts, ...e.constraints]);
        this.enemies.splice(i, 1);
      }
    }

    const roster: EnemyKind[] =
      waveNum === 1
        ? ['scrapper', 'boomer', 'scrapper']
        : waveNum === 2
          ? ['scrapper', 'boomer', 'sniper', 'scrapper']
          : waveNum % 3 === 0
            ? ['juggernaut', 'boomer', 'sniper']
            : ['scrapper', 'boomer', 'sniper', 'boomer'];

    roster.forEach((kind, idx) => {
      const pt = this.arena.enemySpawns[idx % this.arena.enemySpawns.length]!;
      const sx = Math.max(170, Math.min(ARENA_WIDTH - 170, pt.x + (idx % 2 === 0 ? -18 : 18)));
      const style: FightingStyleId = kind === 'sniper' ? 'marksman' : 'brawler';
      const foe = this.spawnFighter(this.nextId('foe'), false, kind, style, sx, pt.y);
      this.enemies.push(foe);
    });

    if (waveNum >= 2 && this.props.filter((p) => !p.destroyed && p.explosive).length < 2) {
      this.spawnProp(this.rng.range(360, 760), 220, true);
    }

    this.waveBannerText =
      waveNum % 3 === 0
        ? `STAGE ${waveNum} — SCRAP JUGGERNAUT!`
        : `STAGE ${waveNum} — ${roster.length} CHALLENGERS`;
    this.waveBannerTimer = 2.2;
  }

  private spawnParachuteCrate(): void {
    const active = this.weaponCrates.length;
    if (active >= 2) return;
    const pool: Array<Exclude<WeaponPickupId, 'none'>> = ['mega-hammer', 'blunderbuss', 'kinetic-bow'];
    const weapon = this.rng.pick(pool);
    const x = this.rng.range(240, ARENA_WIDTH - 240);
    this.weaponCrates.push({
      id: this.nextId('crate'),
      x,
      y: 36,
      vy: 68,
      weapon,
      landed: false,
      life: 24,
    });
    this.addCallout(x, 76, `SUPPLY DROP: ${weaponLabel(weapon)}`, '#ffd166');
  }

  mountVehicle(f: RagdollFighter): void {
    if (this.vehicle.driverId) return;
    this.vehicle.driverId = f.id;
    f.inVehicle = true;
    f.grabbedBody = null;
    this.pendingEvents.push({ type: 'mount', x: this.vehicle.chassis.position.x, y: this.vehicle.chassis.position.y });
    this.addCallout(this.vehicle.chassis.position.x, this.vehicle.chassis.position.y - 45, 'IRON HOG ENGAGED!', '#f5b82e');
  }

  dismountVehicle(f: RagdollFighter): void {
    if (this.vehicle.driverId !== f.id) return;
    this.vehicle.driverId = null;
    f.inVehicle = false;
    const vx = this.vehicle.chassis.position.x;
    const vy = this.vehicle.chassis.position.y - 54;
    for (const p of f.parts) {
      Matter.Body.setPosition(p, { x: vx, y: vy });
      Matter.Body.setVelocity(p, { x: this.vehicle.chassis.velocity.x * 0.65, y: -9.5 });
    }
    this.pendingEvents.push({ type: 'mount', x: vx, y: vy });
  }

  step(input: CombatInput, dt = FIXED_DT): CombatEvent[] {
    this.pendingEvents = [];
    if (!this.alive) return this.pendingEvents;

    // Decay visual effects & hitstop
    this.updateVisualFx(dt);
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return this.pendingEvents;
    }

    this.elapsedSec += dt;
    this.waveBannerTimer = Math.max(0, this.waveBannerTimer - dt);
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 28);
    this.player.aimAngle = input.aimAngle;
    if (Math.abs(input.moveX) > 0.15) this.player.facing = input.moveX > 0 ? 1 : -1;
    else this.player.facing = Math.cos(input.aimAngle) >= 0 ? 1 : -1;

    // Cooldowns
    this.player.primaryCooldown = Math.max(0, this.player.primaryCooldown - dt);
    this.player.secondaryCooldown = Math.max(0, this.player.secondaryCooldown - dt);
    this.player.invulnTimer = Math.max(0, this.player.invulnTimer - dt);
    this.player.staggerTimer = Math.max(0, this.player.staggerTimer - dt);
    this.vehicle.boostCooldown = Math.max(0, this.vehicle.boostCooldown - dt);
    this.vehicle.turboActiveTimer = Math.max(0, this.vehicle.turboActiveTimer - dt);
    this.vehicle.uprightCooldown = Math.max(0, this.vehicle.uprightCooldown - dt);

    // Coyote + Jump Buffer for crisp platforming
    this.player.grounded = this.checkGrounded(this.player);
    if (this.player.grounded) {
      this.player.coyoteTimer = 0.11;
      this.player.airJumpsLeft = 1;
    } else {
      this.player.coyoteTimer = Math.max(0, this.player.coyoteTimer - dt);
    }
    if (input.jumpPressed) {
      this.player.jumpBufferTimer = 0.12;
    } else {
      this.player.jumpBufferTimer = Math.max(0, this.player.jumpBufferTimer - dt);
    }

    // Parachute weapon crate drops
    this.crateDropTimer -= dt;
    if (this.crateDropTimer <= 0) {
      this.crateDropTimer = 11.5;
      this.spawnParachuteCrate();
    }
    this.updateParachuteCrates(dt);

    // Contextual action [E]
    this.updateContextualPrompt();
    if (input.contextualPressed) {
      this.handleContextualAction();
    }

    // Player controls (Vehicle OR Active Ragdoll)
    if (this.player.inVehicle) {
      this.driveVehicle(input, dt);
    } else {
      this.controlPlayerActiveRagdoll(input, dt);
    }

    // Player attacks (windup -> active hit)
    if (this.player.windupTimer > 0) {
      this.player.windupTimer -= dt;
      if (this.player.windupTimer <= 0) {
        this.executePlayerAttack(this.player.windupType, this.player.windupAim);
        this.player.windupType = 'none';
      }
    } else {
      if (input.attackPressed && this.player.primaryCooldown <= 0) {
        this.beginPlayerPrimary();
      } else if (input.secondaryPressed && this.player.secondaryCooldown <= 0) {
        this.beginPlayerSecondary();
      }
    }

    // Enemies AI & Active Ragdoll
    for (const foe of this.enemies) {
      this.updateEnemy(foe, dt);
    }

    // Physics step
    Matter.Engine.update(this.physics, dt * 1000);

    // Post-step interactions: bounce pads, saws, buggy rams, projectiles, ring-out pits, respawn vehicle
    this.updateBouncePads(dt);
    this.updateProjectiles(dt);
    this.checkHazardsAndRams();
    this.checkRingOutsAndKOs();

    // Check next wave
    const livingEnemies = this.enemies.filter((e) => e.alive).length;
    if (livingEnemies === 0) {
      if (this.nextWaveDelay <= 0) {
        this.nextWaveDelay = 1.65;
        this.score += 300 * this.wave;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 38);
        this.addCallout(ARENA_WIDTH / 2, 180, `STAGE ${this.wave} CLEARED! +38 ARMOR`, '#4de892');
        this.pendingEvents.push({ type: 'wave-clear', x: ARENA_WIDTH / 2, y: 180 });
      } else {
        this.nextWaveDelay -= dt;
        if (this.nextWaveDelay <= 0) {
          this.spawnWave(this.wave + 1);
        }
      }
    }

    return this.pendingEvents;
  }

  private controlPlayerActiveRagdoll(input: CombatInput, dt: number): void {
    const f = this.player;
    const spec = getStyleSpec(f.style);

    if (f.staggerTimer <= 0) {
      // Snappy direct velocity control across torso + limbs for Stick Fight responsiveness!
      const targetVx = input.moveX * spec.runSpeed;
      const accel = f.grounded ? 0.55 : 0.28;
      const nextVx = f.torso.velocity.x + (targetVx - f.torso.velocity.x) * accel;
      Matter.Body.setVelocity(f.torso, { x: nextVx, y: f.torso.velocity.y });
      Matter.Body.setVelocity(f.head, { x: nextVx, y: f.head.velocity.y });
      Matter.Body.setVelocity(f.leftLeg, { x: nextVx, y: f.leftLeg.velocity.y });
      Matter.Body.setVelocity(f.rightLeg, { x: nextVx, y: f.rightLeg.velocity.y });

      // Spring torso & head upright cleanly
      this.applyUprightSpring(f, dt, Math.abs(input.moveX) > 0.15);

      // Jump (ground / coyote OR crisp mid-air Boost Hop!)
      if (f.jumpBufferTimer > 0) {
        if (f.coyoteTimer > 0) {
          f.jumpBufferTimer = 0;
          f.coyoteTimer = 0;
          for (const p of f.parts) {
            Matter.Body.setVelocity(p, { x: nextVx, y: -spec.jumpSpeed });
          }
          this.pendingEvents.push({ type: 'swing', x: f.torso.position.x, y: f.torso.position.y + 24 });
        } else if (f.airJumpsLeft > 0) {
          f.jumpBufferTimer = 0;
          f.airJumpsLeft -= 1;
          for (const p of f.parts) {
            Matter.Body.setVelocity(p, { x: nextVx * 1.12, y: -spec.jumpSpeed * 0.9 });
          }
          this.impactStars.push({ x: f.torso.position.x, y: f.torso.position.y + 28, radius: 22, color: 0x7ef9ff, life: 0.18, maxLife: 0.18 });
          this.pendingEvents.push({ type: 'swing', x: f.torso.position.x, y: f.torso.position.y + 28 });
        }
      }
    }

    // Hold grabbed prop/enemy in front of torso
    if (f.grabbedBody) {
      const holdX = f.torso.position.x + Math.cos(f.aimAngle) * 44;
      const holdY = f.torso.position.y + Math.sin(f.aimAngle) * 32 - 8;
      Matter.Body.setPosition(f.grabbedBody, { x: holdX, y: holdY });
      Matter.Body.setVelocity(f.grabbedBody, { x: f.torso.velocity.x, y: f.torso.velocity.y });
    }
  }

  private applyUprightSpring(f: RagdollFighter, dt: number, moving: boolean): void {
    // Keep torso vertical with responsive PD torque
    const angleErr = -f.torso.angle;
    Matter.Body.setAngularVelocity(f.torso, f.torso.angularVelocity * 0.65 + angleErr * 0.34);
    Matter.Body.setAngularVelocity(f.head, f.head.angularVelocity * 0.6 - f.head.angle * 0.25);

    // Procedural energetic striding legs while running / tucked while airborne!
    if (moving && f.grounded) {
      f.stridePhase += dt * 18;
      const swing = Math.sin(f.stridePhase) * 0.62;
      Matter.Body.setAngularVelocity(f.leftLeg, (swing - f.leftLeg.angle) * 0.45);
      Matter.Body.setAngularVelocity(f.rightLeg, (-swing - f.rightLeg.angle) * 0.45);
    } else if (!f.grounded) {
      Matter.Body.setAngularVelocity(f.leftLeg, (-0.35 * f.facing - f.leftLeg.angle) * 0.3);
      Matter.Body.setAngularVelocity(f.rightLeg, (0.28 * f.facing - f.rightLeg.angle) * 0.3);
    } else {
      Matter.Body.setAngularVelocity(f.leftLeg, (-0.08 - f.leftLeg.angle) * 0.32);
      Matter.Body.setAngularVelocity(f.rightLeg, (0.08 - f.rightLeg.angle) * 0.32);
    }

    // Aim weapon arm smoothly toward aimAngle (with windup pullback!)
    const windupOffset = f.windupTimer > 0 ? -f.facing * 1.15 : 0;
    const targetArmAngle = f.aimAngle - Math.PI / 2 + windupOffset;
    Matter.Body.setAngularVelocity(f.rightArm, Math.sin(targetArmAngle - f.rightArm.angle) * 0.48);
  }

  private driveVehicle(input: CombatInput, _dt: number): void {
    const v = this.vehicle;
    const driveSpeed = this.style === 'road-warrior' ? 11.2 : 9.4;
    if (Math.abs(input.moveX) > 0.08) {
      const targetVx = input.moveX * driveSpeed;
      Matter.Body.setVelocity(v.chassis, {
        x: v.chassis.velocity.x + (targetVx - v.chassis.velocity.x) * 0.24,
        y: v.chassis.velocity.y,
      });
      Matter.Body.setAngularVelocity(v.frontWheel, input.moveX * 0.48);
      Matter.Body.setAngularVelocity(v.rearWheel, input.moveX * 0.48);
    }

    // Auto-stabilize buggy pitch gently
    Matter.Body.setAngularVelocity(v.chassis, v.chassis.angularVelocity * 0.86 - v.chassis.angle * 0.14);

    // Suspension Jump / Turbo Ram Hop!
    const wheelOnFloor = this.isPointNearFloor(v.rearWheel.position.x, v.rearWheel.position.y + 18) ||
      this.isPointNearFloor(v.frontWheel.position.x, v.frontWheel.position.y + 18);

    if (input.jumpPressed && wheelOnFloor && v.boostCooldown <= 0) {
      v.boostCooldown = 0.65;
      v.turboActiveTimer = 0.55;
      const dir = Math.abs(input.moveX) > 0.1 ? Math.sign(input.moveX) : this.player.facing;
      Matter.Body.setVelocity(v.chassis, { x: dir * (driveSpeed * 1.38), y: -11.2 });
      this.addCallout(v.chassis.position.x, v.chassis.position.y - 44, 'TURBO RAM!', '#f5b82e');
      this.pendingEvents.push({ type: 'mount', x: v.chassis.position.x, y: v.chassis.position.y });
    }

    // Snap driver into rollcage seat
    const seatX = v.chassis.position.x - 4;
    const seatY = v.chassis.position.y - 26;
    Matter.Body.setPosition(this.player.torso, { x: seatX, y: seatY });
    Matter.Body.setVelocity(this.player.torso, v.chassis.velocity);
    Matter.Body.setAngle(this.player.torso, v.chassis.angle * 0.5);
    Matter.Body.setPosition(this.player.head, { x: seatX, y: seatY - 22 });
    Matter.Body.setVelocity(this.player.head, v.chassis.velocity);
  }

  private beginPlayerPrimary(): void {
    const f = this.player;
    // Throw held crate/barrel immediately!
    if (f.grabbedBody) {
      const b = f.grabbedBody;
      f.grabbedBody = null;
      const spd = 21;
      Matter.Body.setVelocity(b, { x: Math.cos(f.aimAngle) * spd, y: Math.sin(f.aimAngle) * spd - 4 });
      Matter.Body.setAngularVelocity(b, f.facing * 0.35);
      f.primaryCooldown = 0.35;
      this.grappleThrows += 1;
      this.addCallout(f.torso.position.x, f.torso.position.y - 40, 'HURL!', '#ffd166');
      this.pendingEvents.push({ type: 'swing', x: f.torso.position.x, y: f.torso.position.y });
      return;
    }

    // If driving buggy -> Turbo Ram surge!
    if (f.inVehicle) {
      if (this.vehicle.boostCooldown <= 0) {
        this.vehicle.boostCooldown = 0.7;
        this.vehicle.turboActiveTimer = 0.5;
        const dir = Math.cos(f.aimAngle) >= 0 ? 1 : -1;
        Matter.Body.setVelocity(this.vehicle.chassis, { x: dir * 15.5, y: -4.2 });
        this.pendingEvents.push({ type: 'mount', x: this.vehicle.chassis.position.x, y: this.vehicle.chassis.position.y });
      }
      return;
    }

    const spec = getStyleSpec(f.style);
    // Ranged pickup or Marksman fires crisp bolt/shotgun immediately with tiny 0.04s snap
    if (f.weapon === 'blunderbuss' || f.weapon === 'kinetic-bow' || (f.weapon === 'none' && f.style === 'marksman')) {
      f.primaryCooldown = f.weapon === 'blunderbuss' ? 0.44 : spec.primaryCooldownSec;
      this.executePlayerAttack('melee', f.aimAngle);
      return;
    }

    // Melee attacks have crisp 0.08s comic windup!
    f.windupTotal = f.weapon === 'mega-hammer' ? 0.13 : 0.08;
    f.windupTimer = f.windupTotal;
    f.windupType = f.weapon === 'mega-hammer' ? 'heavy' : 'melee';
    f.windupAim = f.aimAngle;
    f.primaryCooldown = f.weapon === 'mega-hammer' ? 0.48 : spec.primaryCooldownSec;
  }

  private beginPlayerSecondary(): void {
    const f = this.player;
    if (f.inVehicle) {
      this.dismountVehicle(f);
      return;
    }
    const spec = getStyleSpec(f.style);
    f.secondaryCooldown = spec.secondaryCooldownSec;
    if (f.style === 'marksman') {
      // Triple kinetic spread!
      for (const offset of [-0.18, 0, 0.18]) {
        this.spawnProjectile(f, f.aimAngle + offset, 25, 24, 15, 0x7ef9ff, false);
      }
      // Recoil hop!
      Matter.Body.setVelocity(f.torso, {
        x: f.torso.velocity.x - Math.cos(f.aimAngle) * 5.2,
        y: Math.min(f.torso.velocity.y, -4.5),
      });
      this.pendingEvents.push({ type: 'arrow', x: f.torso.position.x, y: f.torso.position.y });
      return;
    }
    // Brawler / Road Warrior Meteor Slam!
    f.windupTotal = 0.12;
    f.windupTimer = 0.12;
    f.windupType = 'heavy';
    f.windupAim = f.aimAngle;
  }

  private executePlayerAttack(type: RagdollFighter['windupType'], angle: number): void {
    const f = this.player;
    const ox = f.torso.position.x;
    const oy = f.torso.position.y;

    // Weapon Pickup: Recoil Blunderbuss!
    if (f.weapon === 'blunderbuss') {
      f.weaponAmmo -= 1;
      for (let i = -2; i <= 2; i++) {
        this.spawnProjectile(f, angle + i * 0.095, 24, 18, 13.5, 0xffb703, true);
      }
      // HILARIOUS RECOIL LAUNCH! Blasts shooter opposite direction!
      Matter.Body.setVelocity(f.torso, {
        x: f.torso.velocity.x - Math.cos(angle) * 11.5,
        y: f.torso.velocity.y - Math.sin(angle) * 9.5 - 2.5,
      });
      this.shakeIntensity = Math.max(this.shakeIntensity, 10);
      this.swingArcs.push({ x: ox + Math.cos(angle) * 28, y: oy + Math.sin(angle) * 28, angle, radius: 52, color: 0xffb703, life: 0.14, maxLife: 0.14, heavy: true });
      this.pendingEvents.push({ type: 'shotgun', x: ox, y: oy, intensity: 0.9 });
      if (f.weaponAmmo <= 0) f.weapon = 'none';
      return;
    }

    // Weapon Pickup: Kinetic Bow OR Marksman Default
    if (f.weapon === 'kinetic-bow' || (f.weapon === 'none' && f.style === 'marksman')) {
      const powered = f.weapon === 'kinetic-bow';
      if (powered) {
        f.weaponAmmo -= 1;
        if (f.weaponAmmo <= 0) f.weapon = 'none';
      }
      this.spawnProjectile(f, angle, powered ? 30 : 25, powered ? 42 : 28, powered ? 21 : 14.5, powered ? 0x38f9d7 : 0x7ef9ff, false);
      this.pendingEvents.push({ type: 'arrow', x: ox, y: oy });
      return;
    }

    // Melee Swing (Hydraulic Gauntlet, Wrench, Mega Hammer, or Meteor Slam!)
    const isHammer = f.weapon === 'mega-hammer';
    const isHeavy = type === 'heavy' || isHammer;
    const reach = isHammer ? 128 : isHeavy ? 112 : 96;
    const dmg = isHammer ? 54 : isHeavy ? 38 : 28;
    const knockback = isHammer ? 24 : isHeavy ? 18.5 : 14.5;

    if (isHammer) {
      f.weaponAmmo -= 1;
      if (f.weaponAmmo <= 0) f.weapon = 'none';
    }

    // Forward lunge feel
    Matter.Body.setVelocity(f.torso, {
      x: f.torso.velocity.x + Math.cos(angle) * (isHeavy ? 6.5 : 4.2),
      y: f.torso.velocity.y + (isHeavy ? -2.2 : -1.0),
    });

    this.swingArcs.push({
      x: ox + Math.cos(angle) * 20,
      y: oy + Math.sin(angle) * 16,
      angle,
      radius: reach * 0.78,
      color: isHammer ? 0xffd166 : isHeavy ? 0xef6c2f : 0xff6b57,
      life: 0.16,
      maxLife: 0.16,
      heavy: isHeavy,
    });
    this.pendingEvents.push({ type: 'swing', x: ox, y: oy });

    let landedAny = false;
    // Hit enemies inside wide generous arc
    for (const foe of this.enemies) {
      if (!foe.alive) continue;
      const dx = foe.torso.position.x - ox;
      const dy = foe.torso.position.y - oy;
      const dist = Math.hypot(dx, dy);
      if (dist <= reach) {
        const angDiff = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - angle), Math.cos(Math.atan2(dy, dx) - angle)));
        if (angDiff <= 1.25 || isHeavy || dist < 44) {
          const dirX = dist > 1 ? dx / dist : f.facing;
          const dirY = dist > 1 ? dy / dist : -0.35;
          this.hitFighter(foe, dmg, dirX * knockback, Math.min(dirY * knockback - 5.5, -5.5), isHammer ? 0.95 : 0.6, 'melee');
          landedAny = true;
        }
      }
    }

    // Hit crates / barrels / chains!
    for (const p of this.props) {
      if (p.destroyed) continue;
      const dx = p.body.position.x - ox;
      const dy = p.body.position.y - oy;
      if (Math.hypot(dx, dy) <= reach + 12) {
        Matter.Body.setVelocity(p.body, { x: Math.cos(angle) * 17, y: Math.sin(angle) * 14 - 5 });
        this.damageProp(p, dmg);
        landedAny = true;
      }
    }

    // Break catwalk chains on heavy swing!
    for (const cw of this.catwalks) {
      if (cw.collapsed || !cw.collapsible) continue;
      for (const ch of cw.chainAnchors) {
        if (ch.intact && Math.hypot(ch.x - ox, ch.y - oy) <= reach + 24) {
          this.damageCatwalk(cw, 28, ch);
          landedAny = true;
        }
      }
    }

    if (landedAny) {
      this.hitstopTimer = Math.max(this.hitstopTimer, isHammer ? 0.085 : isHeavy ? 0.068 : 0.052);
      this.shakeIntensity = Math.max(this.shakeIntensity, isHammer ? 14 : isHeavy ? 10 : 6);
      this.impactStars.push({
        x: ox + Math.cos(angle) * (reach * 0.56),
        y: oy + Math.sin(angle) * (reach * 0.45),
        radius: isHammer ? 44 : 30,
        color: isHammer ? 0xffd166 : 0xffffff,
        life: 0.18,
        maxLife: 0.18,
      });
      if (isHammer) this.addCallout(ox + Math.cos(angle) * 60, oy - 36, 'MEGA CRUSH!', '#ffd166');
    }
  }

  private spawnProjectile(
    owner: RagdollFighter,
    angle: number,
    speed: number,
    damage: number,
    knockback: number,
    color: number,
    isPellet: boolean,
  ): void {
    const sx = owner.torso.position.x + Math.cos(angle) * 28;
    const sy = owner.torso.position.y + Math.sin(angle) * 24 - 6;
    const body = Matter.Bodies.rectangle(sx, sy, isPellet ? 10 : 24, isPellet ? 6 : 6, {
      density: 0.0012,
      frictionAir: 0.003,
      angle,
      label: 'projectile',
      collisionFilter: { category: CAT_PROJ, mask: CAT_STATIC | CAT_PROP | (owner.isPlayer ? CAT_ENEMY : CAT_PLAYER) },
    });
    Matter.Body.setVelocity(body, { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed });
    Matter.Composite.add(this.world, body);
    this.projectiles.push({
      id: this.nextId('proj'),
      body,
      ownerId: owner.id,
      damage,
      knockback,
      color,
      isPellet,
      life: isPellet ? 0.55 : 2.1,
      trail: [{ x: sx, y: sy }],
    });
  }

  private updateEnemy(foe: RagdollFighter, dt: number): void {
    if (!foe.alive) return;
    foe.invulnTimer = Math.max(0, foe.invulnTimer - dt);
    foe.staggerTimer = Math.max(0, foe.staggerTimer - dt);
    foe.primaryCooldown = Math.max(0, foe.primaryCooldown - dt);
    foe.grounded = this.checkGrounded(foe);

    // If ragdolled/staggered, let physics tumble freely!
    if (foe.staggerTimer > 0) return;

    const px = this.player.torso.position.x;
    const py = this.player.torso.position.y;
    const ex = foe.torso.position.x;
    const ey = foe.torso.position.y;
    const dx = px - ex;
    const dy = py - ey;
    const dist = Math.hypot(dx, dy);
    foe.facing = dx >= 0 ? 1 : -1;
    foe.aimAngle = Math.atan2(dy, dx);

    // Active windup countdown (visible telegraph!)
    if (foe.windupTimer > 0) {
      foe.windupTimer -= dt;
      this.applyUprightSpring(foe, dt, false);
      if (foe.windupTimer <= 0) {
        this.executeEnemyAttack(foe);
        foe.windupType = 'none';
      }
      return;
    }

    // Smart ledge avoidance so enemies don't just walk off cliffs blindly unless knocked off!
    const aheadX = ex + foe.facing * 52;
    const floorAhead = this.isPointNearFloor(aheadX, ey + 55);
    const speed = foe.kind === 'juggernaut' ? 3.5 : foe.kind === 'boomer' ? 4.8 : foe.kind === 'sniper' ? 3.9 : 4.6;
    let moveDir = 0;

    if (foe.kind === 'sniper') {
      if (dist < 220) moveDir = -foe.facing;
      else if (dist > 440) moveDir = foe.facing;
      if (foe.primaryCooldown <= 0 && dist < 640) {
        foe.windupTotal = 0.68;
        foe.windupTimer = 0.68;
        foe.windupType = 'sniper';
        foe.windupAim = foe.aimAngle;
        foe.primaryCooldown = 2.4;
      }
    } else if (foe.kind === 'juggernaut') {
      moveDir = dist > 80 ? foe.facing : 0;
      if (foe.primaryCooldown <= 0 && dist < 240 && foe.grounded) {
        // Telegraphed Boss Jump Slam!
        foe.windupTotal = 0.52;
        foe.windupTimer = 0.52;
        foe.windupType = 'boss-slam';
        foe.windupAim = foe.aimAngle;
        foe.primaryCooldown = 2.6;
        Matter.Body.setVelocity(foe.torso, { x: foe.facing * 6.5, y: -11.5 });
      }
    } else {
      // Scrapper & Boomer chase player
      moveDir = dist > 56 ? foe.facing : 0;
      if (foe.primaryCooldown <= 0 && dist < (foe.kind === 'boomer' ? 76 : 88)) {
        foe.windupTotal = 0.38;
        foe.windupTimer = 0.38;
        foe.windupType = 'melee';
        foe.windupAim = foe.aimAngle;
        foe.primaryCooldown = 1.45;
      }
    }

    if (moveDir !== 0 && !floorAhead && foe.grounded) {
      // Hop across gaps if target is across the pit!
      if (Math.abs(dx) > 120) {
        Matter.Body.setVelocity(foe.torso, { x: moveDir * (speed * 1.4), y: -12.5 });
      } else {
        moveDir = 0;
      }
    }

    const targetVx = moveDir * speed;
    const foeVx = foe.torso.velocity.x + (targetVx - foe.torso.velocity.x) * 0.35;
    Matter.Body.setVelocity(foe.torso, { x: foeVx, y: foe.torso.velocity.y });
    Matter.Body.setVelocity(foe.leftLeg, { x: foeVx, y: foe.leftLeg.velocity.y });
    Matter.Body.setVelocity(foe.rightLeg, { x: foeVx, y: foe.rightLeg.velocity.y });
    this.applyUprightSpring(foe, dt, Math.abs(moveDir) > 0.1);
  }

  private executeEnemyAttack(foe: RagdollFighter): void {
    const ex = foe.torso.position.x;
    const ey = foe.torso.position.y;
    const px = this.player.torso.position.x;
    const py = this.player.torso.position.y;
    const dist = Math.hypot(px - ex, py - ey);

    if (foe.windupType === 'sniper') {
      this.spawnProjectile(foe, foe.windupAim, 24, 18, 12.5, 0xff4d6d, false);
      this.pendingEvents.push({ type: 'arrow', x: ex, y: ey });
      return;
    }

    if (foe.kind === 'boomer' && foe.carryingLiveBarrel) {
      foe.carryingLiveBarrel = false;
      this.triggerExplosion(ex, ey - 12, 138, 36);
      return;
    }

    if (foe.windupType === 'boss-slam') {
      this.impactStars.push({ x: ex, y: ey + 30, radius: 64, color: 0xff3b30, life: 0.25, maxLife: 0.25 });
      this.shakeIntensity = Math.max(this.shakeIntensity, 12);
      this.pendingEvents.push({ type: 'explosion', x: ex, y: ey + 24, intensity: 0.85 });
      if (dist <= 135) {
        const dir = px >= ex ? 1 : -1;
        this.hitFighter(this.player, 24, dir * 15, -9, 0.42, 'melee');
      }
      return;
    }

    // Standard Scrapper crowbar swing
    this.swingArcs.push({ x: ex + foe.facing * 20, y: ey, angle: foe.windupAim, radius: 56, color: 0xff4d6d, life: 0.14, maxLife: 0.14, heavy: false });
    this.pendingEvents.push({ type: 'swing', x: ex, y: ey });
    if (dist <= 92) {
      const dir = px >= ex ? 1 : -1;
      this.hitFighter(this.player, 14, dir * 10.5, -5.5, 0.26, 'melee');
    }
  }

  private hitFighter(
    target: RagdollFighter,
    damage: number,
    vx: number,
    vy: number,
    staggerSec: number,
    source: RagdollFighter['lastHitSource'],
  ): void {
    if (!target.alive || target.invulnTimer > 0) return;

    // Boomer carrying a live fuel barrel DETONATES IN HIS HANDS when hit!
    if (target.carryingLiveBarrel) {
      target.carryingLiveBarrel = false;
      this.addCallout(target.torso.position.x, target.torso.position.y - 44, 'LIVE BARREL BLAST!', '#ff6b35');
      this.triggerExplosion(target.torso.position.x, target.torso.position.y - 16, 155, 58);
      return;
    }

    const dmgScale = target.isPlayer && target.inVehicle ? 0.42 : 1;
    target.hp -= damage * dmgScale;
    target.lastHitSource = source;
    target.invulnTimer = target.isPlayer ? 0.38 : 0.12;
    target.staggerTimer = Math.max(target.staggerTimer, target.kind === 'juggernaut' ? staggerSec * 0.55 : staggerSec);

    const massMul = target.kind === 'juggernaut' ? 0.58 : 1.0;
    for (const p of target.parts) {
      Matter.Body.setVelocity(p, {
        x: p.velocity.x * 0.35 + vx * massMul,
        y: p.velocity.y * 0.35 + vy * massMul,
      });
    }
    // Hilarious ragdoll spin!
    Matter.Body.setAngularVelocity(target.torso, Math.sign(vx || 1) * (0.28 + Math.abs(vx) * 0.015));
    this.pendingEvents.push({ type: 'hit', x: target.torso.position.x, y: target.torso.position.y, intensity: Math.min(1, damage / 40) });
  }

  private triggerExplosion(x: number, y: number, radius: number, damage: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, 16);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.072);
    this.impactStars.push({ x, y, radius: radius * 0.65, color: 0xff7b00, life: 0.28, maxLife: 0.28 });
    this.pendingEvents.push({ type: 'explosion', x, y, intensity: 1.0 });

    const allFighters: RagdollFighter[] = [this.player, ...this.enemies];
    for (const f of allFighters) {
      if (!f.alive) continue;
      const dx = f.torso.position.x - x;
      const dy = f.torso.position.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist <= radius) {
        const falloff = 1 - dist / radius;
        const dirX = dist > 1 ? dx / dist : 0;
        const dirY = dist > 1 ? dy / dist : -1;
        this.hitFighter(
          f,
          damage * (0.55 + falloff * 0.65),
          dirX * (22 * falloff + 7),
          Math.min(dirY * 18 - 8.5, -7),
          0.95,
          'hazard',
        );
      }
    }

    // Chain-detonate nearby barrels & shatter catwalks!
    for (const p of this.props) {
      if (p.destroyed) continue;
      const dist = Math.hypot(p.body.position.x - x, p.body.position.y - y);
      if (dist <= radius) {
        this.damageProp(p, 48);
      }
    }
    for (const cw of this.catwalks) {
      if (!cw.collapsed && cw.collapsible && Math.hypot(cw.body.position.x - x, cw.body.position.y - y) <= radius + 40) {
        this.damageCatwalk(cw, 45);
      }
    }
  }

  private damageProp(prop: DestructibleProp, dmg: number): void {
    if (prop.destroyed) return;
    prop.hp -= dmg;
    if (prop.hp <= 0) {
      prop.destroyed = true;
      this.propsSmashed += 1;
      const px = prop.body.position.x;
      const py = prop.body.position.y;
      Matter.Composite.remove(this.world, prop.body);
      if (this.player.grabbedBody === prop.body) this.player.grabbedBody = null;
      if (prop.explosive) {
        this.addCallout(px, py - 24, 'BOOM!', '#ff7b00');
        this.triggerExplosion(px, py, 165, 62);
      } else {
        this.score += 35;
        this.impactStars.push({ x: px, y: py, radius: 24, color: 0xd4a373, life: 0.16, maxLife: 0.16 });
      }
    }
  }

  private damageCatwalk(cw: CollapsibleCatwalk, dmg: number, hitChain?: { x: number; y: number; intact: boolean }): void {
    if (cw.collapsed || !cw.collapsible) return;
    if (hitChain) hitChain.intact = false;
    cw.hp -= dmg;
    const allChainsBroken = cw.chainAnchors.every((c) => !c.intact);
    if (cw.hp <= 0 || allChainsBroken) {
      cw.collapsed = true;
      cw.chainAnchors.forEach((c) => { c.intact = false; });
      Matter.Body.setStatic(cw.body, false);
      Matter.Body.setAngularVelocity(cw.body, this.rng.range(-0.14, 0.14));
      this.catwalksCollapsed += 1;
      this.score += 150;
      this.addCallout(cw.body.position.x, cw.body.position.y - 24, 'GANTRY SNAPPED!', '#ffd166');
      this.pendingEvents.push({ type: 'collapse', x: cw.body.position.x, y: cw.body.position.y });
    }
  }

  private updateParachuteCrates(dt: number): void {
    for (let i = this.weaponCrates.length - 1; i >= 0; i--) {
      const c = this.weaponCrates[i]!;
      c.life -= dt;
      if (c.life <= 0) {
        this.weaponCrates.splice(i, 1);
        continue;
      }
      if (!c.landed) {
        c.y += c.vy * dt;
        if (this.isPointNearFloor(c.x, c.y + 18)) {
          c.landed = true;
        } else if (c.y > RING_OUT_Y) {
          this.weaponCrates.splice(i, 1);
          continue;
        }
      }
      // Instant walk-over pickup for effortless arcade fun!
      if (!this.player.inVehicle && Math.hypot(this.player.torso.position.x - c.x, this.player.torso.position.y - c.y) < 48) {
        this.equipWeaponCrate(i);
      }
    }
  }

  private equipWeaponCrate(index: number): void {
    const c = this.weaponCrates[index];
    if (!c) return;
    this.weaponCrates.splice(index, 1);
    this.player.weapon = c.weapon;
    this.player.weaponAmmo = c.weapon === 'mega-hammer' ? 4 : c.weapon === 'blunderbuss' ? 5 : 6;
    this.addCallout(this.player.torso.position.x, this.player.torso.position.y - 46, `${weaponLabel(c.weapon)}!`, '#4de892');
    this.pendingEvents.push({ type: 'pickup', x: this.player.torso.position.x, y: this.player.torso.position.y });
  }

  private updateBouncePads(dt: number): void {
    for (const bp of this.bouncePads) {
      bp.springCompression = Math.max(0, bp.springCompression - dt * 3.5);
      const { x, y, w, launchVy, launchVx } = bp.spec;

      // Launch fighters!
      const all: RagdollFighter[] = [this.player, ...this.enemies];
      for (const f of all) {
        if (!f.alive || f.inVehicle) continue;
        const fx = f.torso.position.x;
        const fy = f.torso.position.y + 28;
        if (Math.abs(fx - x) <= w * 0.56 && Math.abs(fy - y) <= 26 && f.torso.velocity.y >= -2) {
          for (const p of f.parts) {
            Matter.Body.setVelocity(p, { x: p.velocity.x * 0.5 + launchVx, y: launchVy });
          }
          f.airJumpsLeft = 1;
          bp.springCompression = 1;
          this.addCallout(x, y - 34, 'BOING!', '#4de892');
          this.pendingEvents.push({ type: 'bounce', x, y });
        }
      }

      // Launch barrels & crates too!!
      for (const prop of this.props) {
        if (prop.destroyed) continue;
        if (Math.abs(prop.body.position.x - x) <= w * 0.56 && Math.abs(prop.body.position.y + prop.h / 2 - y) <= 24 && prop.body.velocity.y >= -1) {
          Matter.Body.setVelocity(prop.body, { x: launchVx * 1.35, y: launchVy * 0.92 });
          bp.springCompression = 1;
          this.pendingEvents.push({ type: 'bounce', x, y });
        }
      }

      // Launch Iron Hog!
      if (Math.abs(this.vehicle.chassis.position.x - x) <= w * 0.65 && Math.abs(this.vehicle.chassis.position.y + 28 - y) <= 30 && this.vehicle.chassis.velocity.y >= -1) {
        Matter.Body.setVelocity(this.vehicle.chassis, { x: this.vehicle.chassis.velocity.x + launchVx, y: launchVy * 0.85 });
        bp.springCompression = 1;
        this.pendingEvents.push({ type: 'bounce', x, y });
      }
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i]!;
      pr.life -= dt;
      const px = pr.body.position.x;
      const py = pr.body.position.y;
      pr.trail.push({ x: px, y: py });
      if (pr.trail.length > 7) pr.trail.shift();

      let hit = pr.life <= 0 || px < -100 || px > ARENA_WIDTH + 100 || py > RING_OUT_Y;

      // Hit targets
      const targets: RagdollFighter[] = pr.ownerId === this.player.id ? this.enemies : [this.player];
      for (const t of targets) {
        if (!t.alive || hit) continue;
        if (Math.hypot(t.torso.position.x - px, t.torso.position.y - py) < 34 * t.scale) {
          const speed = Math.max(1, Math.hypot(pr.body.velocity.x, pr.body.velocity.y));
          this.hitFighter(
            t,
            pr.damage,
            (pr.body.velocity.x / speed) * pr.knockback,
            (pr.body.velocity.y / speed) * pr.knockback - 4.5,
            0.55,
            'melee',
          );
          this.hitstopTimer = Math.max(this.hitstopTimer, 0.042);
          this.impactStars.push({ x: px, y: py, radius: 22, color: pr.color, life: 0.14, maxLife: 0.14 });
          hit = true;
        }
      }

      // Hit props (detonate barrels with arrows/shotgun!)
      for (const prop of this.props) {
        if (prop.destroyed || hit) continue;
        if (Math.hypot(prop.body.position.x - px, prop.body.position.y - py) < 28) {
          this.damageProp(prop, pr.damage * 1.4);
          hit = true;
        }
      }

      // Hit catwalk chains!
      for (const cw of this.catwalks) {
        if (cw.collapsed || !cw.collapsible || hit) continue;
        for (const ch of cw.chainAnchors) {
          if (ch.intact && Math.abs(px - ch.x) < 16 && py < ch.y + 8) {
            this.damageCatwalk(cw, 26, ch);
            hit = true;
          }
        }
      }

      if (hit) {
        Matter.Composite.remove(this.world, pr.body);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private checkHazardsAndRams(): void {
    // Spinning floor saws
    for (const saw of this.arena.sawPositions) {
      for (const f of [this.player, ...this.enemies]) {
        if (!f.alive || f.inVehicle) continue;
        const dx = f.torso.position.x - saw.x;
        const dy = f.torso.position.y - saw.y;
        if (Math.hypot(dx, dy) < saw.r + 22) {
          const dir = dx >= 0 ? 1 : -1;
          this.hitFighter(f, 26, dir * 13, -11, 0.65, 'hazard');
        }
      }
    }

    // Iron Hog high-speed ram!
    const vSpd = Math.hypot(this.vehicle.chassis.velocity.x, this.vehicle.chassis.velocity.y);
    if (this.vehicle.driverId === this.player.id && (vSpd > 4.2 || this.vehicle.turboActiveTimer > 0)) {
      const vx = this.vehicle.chassis.position.x;
      const vy = this.vehicle.chassis.position.y;
      for (const foe of this.enemies) {
        if (!foe.alive) continue;
        if (Math.hypot(foe.torso.position.x - vx, foe.torso.position.y - vy) < 76) {
          const dir = Math.sign(this.vehicle.chassis.velocity.x || this.player.facing);
          this.hitFighter(foe, 46, dir * (16 + vSpd * 0.9), -12.5, 1.0, 'vehicle');
          this.hitstopTimer = Math.max(this.hitstopTimer, 0.068);
          this.addCallout(foe.torso.position.x, foe.torso.position.y - 42, 'ROADKILL RAM!', '#f5b82e');
        }
      }
      for (const prop of this.props) {
        if (prop.destroyed) continue;
        if (Math.hypot(prop.body.position.x - vx, prop.body.position.y - vy) < 68) {
          this.damageProp(prop, 45);
        }
      }
    }

    // Respawn Iron Hog if it falls into a Ring-Out pit (after driver is safe)
    if (this.vehicle.chassis.position.y > RING_OUT_Y + 40) {
      if (this.vehicle.driverId === this.player.id) {
        this.dismountVehicle(this.player);
      }
      const rx = this.arena.vehicleSpawn.x;
      const ry = 220;
      Matter.Body.setPosition(this.vehicle.chassis, { x: rx, y: ry });
      Matter.Body.setVelocity(this.vehicle.chassis, { x: 0, y: 0 });
      Matter.Body.setAngle(this.vehicle.chassis, 0);
      Matter.Body.setPosition(this.vehicle.rearWheel, { x: rx - 36, y: ry + 20 });
      Matter.Body.setPosition(this.vehicle.frontWheel, { x: rx + 36, y: ry + 20 });
      Matter.Body.setVelocity(this.vehicle.rearWheel, { x: 0, y: 0 });
      Matter.Body.setVelocity(this.vehicle.frontWheel, { x: 0, y: 0 });
    }
  }

  private checkRingOutsAndKOs(): void {
    // Enemies KO or RING OUT!
    for (const foe of this.enemies) {
      if (!foe.alive) continue;
      const ringOut = foe.torso.position.y > RING_OUT_Y || foe.torso.position.x < -90 || foe.torso.position.x > ARENA_WIDTH + 90;
      if (ringOut || foe.hp <= 0) {
        foe.alive = false;
        foe.hp = 0;
        this.kos += 1;
        const pts = (foe.kind === 'juggernaut' ? 500 : 180) + (ringOut ? 120 : 0);
        this.score += pts;
        if (ringOut) {
          this.ringOutKos += 1;
          this.hazardKos += 1;
          const cx = Math.max(80, Math.min(ARENA_WIDTH - 80, foe.torso.position.x));
          this.addCallout(cx, ARENA_HEIGHT - 48, `RING OUT! +${pts}`, '#4de892');
          this.pendingEvents.push({ type: 'ringout', x: cx, y: ARENA_HEIGHT - 30 });
        } else {
          if (foe.lastHitSource === 'vehicle') this.vehicleKos += 1;
          if (foe.lastHitSource === 'hazard') this.hazardKos += 1;
          this.addCallout(foe.torso.position.x, foe.torso.position.y - 36, `KO! +${pts}`, '#ffd166');
          this.pendingEvents.push({ type: 'ko', x: foe.torso.position.x, y: foe.torso.position.y });
        }
      }
    }

    // Player KO or Ring-Out
    const playerRingOut = this.player.torso.position.y > RING_OUT_Y;
    if (playerRingOut || this.player.hp <= 0) {
      this.player.alive = false;
      this.player.hp = 0;
      this.alive = false;
      this.pendingEvents.push({ type: 'player-ko', x: this.player.torso.position.x, y: Math.min(ARENA_HEIGHT - 30, this.player.torso.position.y) });
    }
  }

  private updateContextualPrompt(): void {
    if (this.player.inVehicle) {
      this.contextualPrompt = 'E — EXIT IRON HOG';
      return;
    }
    if (this.player.grabbedBody) {
      this.contextualPrompt = 'CLICK / E — HURL OBJECT';
      return;
    }
    const px = this.player.torso.position.x;
    const py = this.player.torso.position.y;
    if (Math.hypot(this.vehicle.chassis.position.x - px, this.vehicle.chassis.position.y - py) < 105) {
      this.contextualPrompt = 'E — DRIVE IRON HOG';
      return;
    }
    const crate = this.weaponCrates.find((c) => Math.hypot(c.x - px, c.y - py) < 88);
    if (crate) {
      this.contextualPrompt = `E — GRAB ${weaponLabel(crate.weapon)}`;
      return;
    }
    const prop = this.props.find((p) => !p.destroyed && Math.hypot(p.body.position.x - px, p.body.position.y - py) < 86);
    if (prop) {
      this.contextualPrompt = prop.explosive ? 'E — GRAB FUEL BARREL' : 'E — GRAB CRATE';
      return;
    }
    this.contextualPrompt = '';
  }

  private handleContextualAction(): void {
    if (this.player.inVehicle) {
      this.dismountVehicle(this.player);
      return;
    }
    if (this.player.grabbedBody) {
      this.beginPlayerPrimary();
      return;
    }
    const px = this.player.torso.position.x;
    const py = this.player.torso.position.y;
    const crateIdx = this.weaponCrates.findIndex((c) => Math.hypot(c.x - px, c.y - py) < 95);
    if (crateIdx >= 0) {
      this.equipWeaponCrate(crateIdx);
      return;
    }
    if (Math.hypot(this.vehicle.chassis.position.x - px, this.vehicle.chassis.position.y - py) < 110) {
      this.mountVehicle(this.player);
      return;
    }
    const prop = this.props.find((p) => !p.destroyed && Math.hypot(p.body.position.x - px, p.body.position.y - py) < 92);
    if (prop) {
      this.player.grabbedBody = prop.body;
      this.addCallout(px, py - 38, 'GRABBED!', '#ffd166');
    }
  }

  private checkGrounded(f: RagdollFighter): boolean {
    const lx = f.leftLeg.position.x;
    const ly = f.leftLeg.position.y + 18 * f.scale;
    const rx = f.rightLeg.position.x;
    const ry = f.rightLeg.position.y + 18 * f.scale;
    return this.isPointNearFloor(lx, ly) || this.isPointNearFloor(rx, ry);
  }

  private isPointNearFloor(x: number, y: number): boolean {
    for (const fl of this.arena.floors) {
      const top = fl.y - fl.h / 2;
      if (x >= fl.x - fl.w / 2 - 12 && x <= fl.x + fl.w / 2 + 12 && y >= top - 16 && y <= top + 28) {
        return true;
      }
    }
    for (const cw of this.catwalks) {
      if (cw.collapsed) continue;
      const top = cw.body.position.y - cw.h / 2;
      if (x >= cw.body.position.x - cw.w / 2 - 10 && x <= cw.body.position.x + cw.w / 2 + 10 && y >= top - 16 && y <= top + 24) {
        return true;
      }
    }
    return false;
  }

  private addCallout(x: number, y: number, text: string, color: string): void {
    this.callouts.push({ x, y, text, color, life: 1.05, maxLife: 1.05 });
    if (this.callouts.length > 10) this.callouts.shift();
  }

  private updateVisualFx(dt: number): void {
    for (let i = this.swingArcs.length - 1; i >= 0; i--) {
      this.swingArcs[i]!.life -= dt;
      if (this.swingArcs[i]!.life <= 0) this.swingArcs.splice(i, 1);
    }
    for (let i = this.impactStars.length - 1; i >= 0; i--) {
      this.impactStars[i]!.life -= dt;
      if (this.impactStars[i]!.life <= 0) this.impactStars.splice(i, 1);
    }
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i]!;
      c.life -= dt;
      c.y -= 28 * dt;
      if (c.life <= 0) this.callouts.splice(i, 1);
    }
  }

  getSummary(): RagdollRunSummary {
    return {
      score: Math.round(this.score),
      wave: this.wave,
      kos: this.kos,
      style: this.style,
      vehicleKos: this.vehicleKos,
      hazardKos: this.hazardKos,
      propsSmashed: this.propsSmashed,
      catwalksCollapsed: this.catwalksCollapsed,
      grappleThrows: this.grappleThrows,
      durationSec: Math.round(this.elapsedSec),
    };
  }
}

export function weaponLabel(w: WeaponPickupId): string {
  if (w === 'mega-hammer') return 'MEGA HAMMER';
  if (w === 'blunderbuss') return 'RECOIL BLUNDERBUSS';
  if (w === 'kinetic-bow') return 'KINETIC BOW';
  return 'STANDARD';
}
