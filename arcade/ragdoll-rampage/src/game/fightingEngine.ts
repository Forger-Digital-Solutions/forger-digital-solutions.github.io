import { SeededRng } from '@fds/arcade-sdk';
import {
  FIXED_DT,
  GRAVITY,
  RING_FLOOR_Y,
  RING_LEFT,
  RING_OUT_Y,
  RING_RIGHT,
  TOURNAMENT_ROSTER,
  type OpponentSpec,
} from './constants';
import type { RagdollRunSummary } from './achievements';

export interface FightInput {
  moveX: number; // -1..1 (A/D)
  jumpPressed: boolean; // Space
  punchPressed: boolean; // J
  kickPressed: boolean; // K
  grabPressed: boolean; // L
  blockHeld: boolean; // Shift
}

export type FighterMove =
  | 'idle'
  | 'walk'
  | 'jump'
  | 'block'
  | 'punch-1'
  | 'punch-2'
  | 'punch-3'
  | 'kick'
  | 'grab'
  | 'throw-hold'
  | 'hitstun'
  | 'ragdoll'
  | 'wakeup'
  | 'ko';

export interface FighterActor {
  id: string;
  isPlayer: boolean;
  name: string;
  title: string;
  x: number;
  y: number; // Feet Y on RING_FLOOR_Y
  vx: number;
  vy: number;
  facing: number; // 1 right, -1 left
  scale: number;
  hp: number;
  maxHp: number;
  guard: number; // 0..100 guard meter
  // Visual identity
  vestColor: number;
  trimColor: number;
  gloveColor: number;
  skinColor: number;
  // Combat state machine
  move: FighterMove;
  stateTimer: number;
  stateDuration: number;
  hitRegistered: boolean;
  arcEmitted: boolean;
  crateHitRegistered: boolean;
  bufferedAttack: 'punch' | 'kick' | 'grab' | null;
  attackBufferTimer: number;
  comboStep: number;
  comboWindow: number;
  blockHoldTime: number; // <0.18s = PERFECT PARRY window!
  coyoteTimer: number;
  jumpBufferTimer: number;
  grounded: boolean;
  invulnTimer: number;
  // Ragdoll physics animation properties (enhances knockback & falls cleanly!)
  ragdollAngle: number;
  ragdollSpin: number;
  limbFlail: number;
  walkCycle: number;
  squashX: number;
  squashY: number;
  hurtFlash: number;
  // Grapple state
  holdingTargetId: string | null;
  heldById: string | null;
  // AI properties
  aiCooldown: number;
  aiBlockTimer: number;
  aiReactedToAttack: boolean;
  aiBlockChance: number;
  aiAggression: number;
  aiMoveSpeed: number;
  aiHeavyDmg: number;
}

export interface RingCrate {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  explosive: boolean;
  hp: number;
  destroyed: boolean;
}

export interface HitFx {
  x: number;
  y: number;
  radius: number;
  color: number;
  life: number;
  maxLife: number;
  kind: 'strike' | 'heavy' | 'block' | 'parry' | 'dust';
}

export interface StrikeArc {
  x: number;
  y: number;
  facing: number;
  radius: number;
  color: number;
  life: number;
  maxLife: number;
  isKick: boolean;
}

export interface RingCallout {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface FightEvent {
  type: 'whoosh' | 'hit' | 'heavy-hit' | 'block' | 'parry' | 'throw' | 'crate-break' | 'bell' | 'ko' | 'ringout' | 'round-win' | 'victory' | 'defeat';
  x: number;
  y: number;
  label?: string;
}

export class RagdollFighterEngine {
  readonly rng: SeededRng;
  readonly player: FighterActor;
  opponent: FighterActor;
  readonly crates: RingCrate[] = [];
  readonly hitFx: HitFx[] = [];
  readonly strikeArcs: StrikeArc[] = [];
  readonly callouts: RingCallout[] = [];

  round = 1;
  roundTimer = 60;
  roundPhase: 'intro' | 'fight' | 'round-over' | 'match-over' = 'intro';
  phaseBannerText = 'ROUND 1 — FIGHT!';
  phaseCountdown = 1.1;

  score = 0;
  kos = 0;
  ringOutKos = 0;
  throwsLanded = 0;
  parriesLanded = 0;
  propsSmashed = 0;
  comboCounter = 0;
  maxCombo = 0;
  elapsedSec = 0;
  alive = true;
  victory = false;

  // Dynamic fighting camera state (smooth zoom & midpoint framing!)
  camFocusX = 560;
  camFocusY = 390;
  camZoom = 1.24;
  hitstopTimer = 0;
  shakeIntensity = 0;

  private pendingEvents: FightEvent[] = [];

  constructor(opts: { seed: string }) {
    this.rng = new SeededRng(opts.seed);
    this.player = this.makePlayer();
    this.opponent = this.makeOpponent(TOURNAMENT_ROSTER[0]!);
    this.setupRound(1);
  }

  private makePlayer(): FighterActor {
    return {
      id: 'player',
      isPlayer: true,
      name: 'FORGER',
      title: 'CHALLENGER',
      x: 410,
      y: RING_FLOOR_Y,
      vx: 0,
      vy: 0,
      facing: 1,
      scale: 1.0,
      hp: 130,
      maxHp: 130,
      guard: 100,
      vestColor: 0x1d4ed8, // Bold Cobalt Blue vest — unmistakable player identity!
      trimColor: 0x38bdf8,
      gloveColor: 0x7ef9ff,
      skinColor: 0xf1c29b,
      move: 'idle',
      stateTimer: 0,
      stateDuration: 0,
      hitRegistered: false,
      arcEmitted: false,
      crateHitRegistered: false,
      bufferedAttack: null,
      attackBufferTimer: 0,
      comboStep: 0,
      comboWindow: 0,
      blockHoldTime: 0,
      coyoteTimer: 0.11,
      jumpBufferTimer: 0,
      grounded: true,
      invulnTimer: 0,
      ragdollAngle: 0,
      ragdollSpin: 0,
      limbFlail: 0,
      walkCycle: 0,
      squashX: 1,
      squashY: 1,
      hurtFlash: 0,
      holdingTargetId: null,
      heldById: null,
      aiCooldown: 0,
      aiBlockTimer: 0,
      aiReactedToAttack: false,
      aiBlockChance: 0,
      aiAggression: 0,
      aiMoveSpeed: 315,
      aiHeavyDmg: 16,
    };
  }

  private makeOpponent(spec: OpponentSpec): FighterActor {
    return {
      id: `foe-r${spec.round}`,
      isPlayer: false,
      name: spec.name,
      title: spec.title,
      x: 710,
      y: RING_FLOOR_Y,
      vx: 0,
      vy: 0,
      facing: -1,
      scale: spec.scale,
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      guard: 100,
      vestColor: spec.vestColor,
      trimColor: spec.trimColor,
      gloveColor: spec.gloveColor,
      skinColor: spec.skinColor,
      move: 'idle',
      stateTimer: 0,
      stateDuration: 0,
      hitRegistered: false,
      arcEmitted: false,
      crateHitRegistered: false,
      bufferedAttack: null,
      attackBufferTimer: 0,
      comboStep: 0,
      comboWindow: 0,
      blockHoldTime: 0,
      coyoteTimer: 0.11,
      jumpBufferTimer: 0,
      grounded: true,
      invulnTimer: 0,
      ragdollAngle: 0,
      ragdollSpin: 0,
      limbFlail: 0,
      walkCycle: 0,
      squashX: 1,
      squashY: 1,
      hurtFlash: 0,
      holdingTargetId: null,
      heldById: null,
      aiCooldown: 0.55,
      aiBlockTimer: 0,
      aiReactedToAttack: false,
      aiBlockChance: spec.blockChance,
      aiAggression: spec.aggression,
      aiMoveSpeed: spec.moveSpeed,
      aiHeavyDmg: spec.heavyDamage,
    };
  }

  private setupRound(roundNum: number): void {
    this.round = roundNum;
    const spec = TOURNAMENT_ROSTER[(roundNum - 1) % TOURNAMENT_ROSTER.length]!;
    this.opponent = this.makeOpponent(spec);
    if (roundNum > TOURNAMENT_ROSTER.length) {
      this.opponent.maxHp += (roundNum - TOURNAMENT_ROSTER.length) * 20;
      this.opponent.hp = this.opponent.maxHp;
    }

    // Reset player cleanly with generous inter-round recovery!
    const p = this.player;
    p.x = 410;
    p.y = RING_FLOOR_Y;
    p.vx = 0;
    p.vy = 0;
    p.facing = 1;
    p.hp = roundNum === 1 ? p.maxHp : Math.min(p.maxHp, p.hp + 55);
    p.guard = 100;
    p.move = 'idle';
    p.stateTimer = 0;
    p.ragdollAngle = 0;
    p.ragdollSpin = 0;
    p.grounded = true;
    p.holdingTargetId = null;
    p.heldById = null;
    p.invulnTimer = 0;
    p.bufferedAttack = null;
    p.attackBufferTimer = 0;
    p.jumpBufferTimer = 0;
    p.comboStep = 0;
    p.comboWindow = 0;
    p.hurtFlash = 0;
    p.blockHoldTime = 0;
    p.hitRegistered = false;
    p.arcEmitted = false;
    p.crateHitRegistered = false;

    // Two clean interactive corner crates (throw opponents into them for bonus shatter damage!)
    this.crates.length = 0;
    this.crates.push(
      { id: 'cr-l', x: RING_LEFT + 72, y: RING_FLOOR_Y - 26, vx: 0, vy: 0, w: 50, h: 52, explosive: roundNum >= 2, hp: 25, destroyed: false },
      { id: 'cr-r', x: RING_RIGHT - 72, y: RING_FLOOR_Y - 26, vx: 0, vy: 0, w: 50, h: 52, explosive: roundNum >= 3, hp: 25, destroyed: false },
    );

    this.roundTimer = 60;
    this.roundPhase = 'intro';
    this.phaseCountdown = 0.95;
    this.phaseBannerText = `ROUND ${roundNum} — VS ${spec.name}`;
    this.comboCounter = 0;
    this.pendingEvents.push({ type: 'bell', x: 560, y: 300 });
  }

  step(input: FightInput, dt = FIXED_DT): FightEvent[] {
    this.pendingEvents = [];
    this.updateFx(dt);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return this.pendingEvents;
    }

    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 36);
    if (this.roundPhase === 'match-over') return this.pendingEvents;

    this.elapsedSec += dt;

    if (this.roundPhase === 'intro') {
      this.phaseCountdown -= dt;
      this.updateDynamicCamera(dt);
      if (this.phaseCountdown <= 0) {
        this.roundPhase = 'fight';
        this.phaseBannerText = 'FIGHT!';
        this.phaseCountdown = 0.55;
      }
      return this.pendingEvents;
    }

    if (this.roundPhase === 'round-over') {
      this.stepPhysicsAndRagdoll(this.player, dt);
      this.stepPhysicsAndRagdoll(this.opponent, dt);
      this.updateDynamicCamera(dt);
      this.phaseCountdown -= dt;
      if (this.phaseCountdown <= 0) {
        if (this.round >= TOURNAMENT_ROSTER.length) {
          this.victory = true;
          this.roundPhase = 'match-over';
          this.score += 1000;
          this.pendingEvents.push({ type: 'victory', x: 560, y: 260 });
        } else {
          this.setupRound(this.round + 1);
        }
      }
      return this.pendingEvents;
    }

    if (this.phaseCountdown > 0) this.phaseCountdown = Math.max(0, this.phaseCountdown - dt);

    // Round timer countdown
    this.roundTimer = Math.max(0, this.roundTimer - dt);
    if (this.roundTimer <= 0) {
      if (this.player.hp >= this.opponent.hp) {
        this.finishRoundWin(false);
      } else {
        this.finishDefeat('Time Over — Opponent led on health!');
      }
      return this.pendingEvents;
    }

    // Step player & reactive AI opponent
    this.stepFighterControls(this.player, this.opponent, input, dt);
    const aiInput = this.computeAiInput(this.opponent, this.player, dt);
    this.stepFighterControls(this.opponent, this.player, aiInput, dt);

    // Physics, pushes, crates, and Ring-Out checks
    this.stepPhysicsAndRagdoll(this.player, dt);
    this.stepPhysicsAndRagdoll(this.opponent, dt);
    this.resolveFighterSpacing();
    this.updateCrates(dt);
    this.checkRoundOutcomes();
    this.updateDynamicCamera(dt);

    return this.pendingEvents;
  }

  private stepFighterControls(f: FighterActor, foe: FighterActor, inp: FightInput, dt: number): void {
    f.invulnTimer = Math.max(0, f.invulnTimer - dt);
    f.hurtFlash = Math.max(0, f.hurtFlash - dt);
    f.comboWindow = Math.max(0, f.comboWindow - dt);
    if (f.comboWindow <= 0) f.comboStep = 0;
    const squashLerp = 1 - Math.pow(1 - 0.24, dt * 60);
    f.squashX += (1 - f.squashX) * squashLerp;
    f.squashY += (1 - f.squashY) * squashLerp;

    if (inp.jumpPressed) f.jumpBufferTimer = 0.12;
    else f.jumpBufferTimer = Math.max(0, f.jumpBufferTimer - dt);

    // 150ms fighting-game attack buffer so fast J-J-J combos and post-hitstun counters never drop!
    if (inp.grabPressed) {
      f.bufferedAttack = 'grab';
      f.attackBufferTimer = 0.15;
    } else if (inp.punchPressed) {
      f.bufferedAttack = 'punch';
      f.attackBufferTimer = 0.15;
    } else if (inp.kickPressed) {
      f.bufferedAttack = 'kick';
      f.attackBufferTimer = 0.15;
    } else if (f.attackBufferTimer > 0) {
      f.attackBufferTimer = Math.max(0, f.attackBufferTimer - dt);
      if (f.attackBufferTimer <= 0) f.bufferedAttack = null;
    }

    if (f.grounded) f.coyoteTimer = 0.11;
    else f.coyoteTimer = Math.max(0, f.coyoteTimer - dt);

    // Being held in a grapple -> follow thrower hands!
    if (f.heldById) {
      const holder = f.heldById === this.player.id ? this.player : this.opponent;
      f.x = holder.x + holder.facing * 42;
      f.y = holder.y - 52;
      f.vx = 0;
      f.vy = 0;
      f.ragdollAngle = holder.facing * 0.65;
      return;
    }

    // Advance timed combat states (attacks, throw-hold, hitstun, ragdoll, wakeup)
    if (f.stateTimer > 0) {
      f.stateTimer -= dt;

      // Active Hitbox Frames!
      if (!f.hitRegistered && (f.move === 'punch-1' || f.move === 'punch-2' || f.move === 'punch-3' || f.move === 'kick' || f.move === 'grab')) {
        const elapsed = f.stateDuration - f.stateTimer;
        const windup = f.move === 'kick' ? 0.14 : f.move === 'punch-3' ? 0.15 : f.move === 'grab' ? 0.1 : 0.08;
        const activeEnd = windup + 0.11;
        if (elapsed >= windup && elapsed <= activeEnd) {
          this.evaluateActiveAttack(f, foe);
        }
      }

      // Release held foe into a high-impact physics THROW!
      if (f.move === 'throw-hold' && f.stateTimer <= 0 && f.holdingTargetId) {
        this.executeThrowLaunch(f, foe);
      }

      if (f.stateTimer <= 0) {
        if (f.move === 'ragdoll') {
          if (f.hp > 0) {
            f.move = 'wakeup';
            f.stateTimer = 0.24;
            f.stateDuration = 0.24;
            f.invulnTimer = 0.42;
            f.ragdollAngle = 0;
            f.ragdollSpin = 0;
          } else {
            f.move = 'ko';
          }
        } else if (f.move !== 'ko') {
          f.move = 'idle';
          f.holdingTargetId = null;
        }
      }
      return;
    }

    // Regenerate guard when not blocking
    if (!inp.blockHeld) {
      f.guard = Math.min(100, f.guard + dt * 20);
      f.blockHoldTime = 0;
    }

    // Auto-face opponent cleanly when standing/walking so combos never whiff backward!
    if (f.grounded && Math.abs(foe.x - f.x) > 12) {
      f.facing = foe.x >= f.x ? 1 : -1;
    }

    // BLOCK / PARRY (Shift)
    if (inp.blockHeld && f.grounded && f.guard > 8) {
      f.move = 'block';
      f.blockHoldTime += dt;
      f.vx *= Math.pow(0.65, dt * 60);
      return;
    }

    // ATTACK ACTIONS (Punch [J], Kick [K], Grab/Throw [L]) — consumes fresh press OR 150ms attack buffer!
    const wantGrab = inp.grabPressed || (f.bufferedAttack === 'grab' && f.attackBufferTimer > 0);
    const wantPunch = inp.punchPressed || (f.bufferedAttack === 'punch' && f.attackBufferTimer > 0);
    const wantKick = inp.kickPressed || (f.bufferedAttack === 'kick' && f.attackBufferTimer > 0);

    if (wantGrab && f.grounded) {
      f.bufferedAttack = null;
      f.attackBufferTimer = 0;
      this.startMove(f, 'grab', 0.34);
      this.pendingEvents.push({ type: 'whoosh', x: f.x, y: f.y - 72 });
      return;
    }
    if (wantPunch) {
      f.bufferedAttack = null;
      f.attackBufferTimer = 0;
      const nextCombo = f.comboWindow > 0 ? (f.comboStep % 3) + 1 : 1;
      f.comboStep = nextCombo;
      f.comboWindow = 0.56;
      const mv: FighterMove = nextCombo === 1 ? 'punch-1' : nextCombo === 2 ? 'punch-2' : 'punch-3';
      this.startMove(f, mv, nextCombo === 3 ? 0.44 : 0.27);
      f.vx = f.facing * (nextCombo === 3 ? 210 : 120);
      this.pendingEvents.push({ type: 'whoosh', x: f.x, y: f.y - 80 });
      return;
    }
    if (wantKick) {
      f.bufferedAttack = null;
      f.attackBufferTimer = 0;
      this.startMove(f, 'kick', 0.42);
      f.vx = f.facing * 260;
      this.pendingEvents.push({ type: 'whoosh', x: f.x, y: f.y - 68 });
      return;
    }

    // CRISP FIGHTING FOOTWORK (A / D) + JUMP (Space)
    const speed = f.isPlayer ? 335 : f.aiMoveSpeed;
    const targetVx = inp.moveX * speed;
    const moveLerp = 1 - Math.pow(1 - (f.grounded ? 0.55 : 0.26), dt * 60);
    f.vx += (targetVx - f.vx) * moveLerp;
    if (Math.abs(inp.moveX) > 0.12) {
      f.move = f.grounded ? 'walk' : 'jump';
      f.walkCycle += dt * 13;
    } else if (f.grounded) {
      f.move = 'idle';
    }

    if (f.jumpBufferTimer > 0 && f.coyoteTimer > 0) {
      f.jumpBufferTimer = 0;
      f.coyoteTimer = 0;
      f.grounded = false;
      f.vy = -695;
      f.move = 'jump';
      f.squashX = 0.84;
      f.squashY = 1.2;
      this.hitFx.push({ x: f.x, y: f.y, radius: 24, color: 0xe6d6c3, life: 0.18, maxLife: 0.18, kind: 'dust' });
    }
  }

  private startMove(f: FighterActor, mv: FighterMove, duration: number): void {
    f.move = mv;
    f.stateDuration = duration;
    f.stateTimer = duration;
    f.hitRegistered = false;
    f.arcEmitted = false;
    f.crateHitRegistered = false;
  }

  private evaluateActiveAttack(atk: FighterActor, def: FighterActor): void {
    if (def.invulnTimer > 0 || def.move === 'ko' || def.heldById) return;

    const reach = (atk.move === 'kick' ? 124 : atk.move === 'punch-3' ? 112 : atk.move === 'grab' ? 98 : 102) * atk.scale;
    const dx = def.x - atk.x;
    const dy = Math.abs(def.y - atk.y);
    const inFront = dx * atk.facing > -18 && Math.abs(dx) <= reach && dy < 95;

    // Emit visible combat arc once during active window WITHOUT burning hitRegistered on early frames!
    if (atk.move !== 'grab' && !atk.arcEmitted) {
      atk.arcEmitted = true;
      this.strikeArcs.push({
        x: atk.x + atk.facing * 38 * atk.scale,
        y: atk.y - (atk.move === 'kick' ? 62 : 90) * atk.scale,
        facing: atk.facing,
        radius: reach * 0.58,
        color: atk.move === 'punch-3' ? 0xffd166 : atk.move === 'kick' ? 0xef6c2f : atk.gloveColor,
        life: 0.15,
        maxLife: 0.15,
        isKick: atk.move === 'kick',
      });
    }

    // Check crate smash once per strike (non-grab strikes only)!
    if (atk.move !== 'grab' && !atk.crateHitRegistered) {
      for (const cr of this.crates) {
        if (!cr.destroyed && (cr.x - atk.x) * atk.facing > -10 && Math.abs(cr.x - atk.x) < reach + 20) {
          this.damageCrate(cr, 26, atk.facing);
          atk.crateHitRegistered = true;
        }
      }
    }

    if (!inFront) return;
    atk.hitRegistered = true;

    // GRAB / THROW (L) — BEATS BLOCKING CLEANLY!
    if (atk.move === 'grab') {
      if (def.move === 'ragdoll' || def.move === 'wakeup') return;
      atk.holdingTargetId = def.id;
      def.heldById = atk.id;
      this.startMove(atk, 'throw-hold', 0.24);
      this.addCallout((atk.x + def.x) / 2, atk.y - 145, 'GRABBED!', '#ffd166');
      this.hitstopTimer = 0.05;
      return;
    }

    const isHeavy = atk.move === 'punch-3' || atk.move === 'kick';
    const baseDmg =
      atk.move === 'punch-1'
        ? 11
        : atk.move === 'punch-2'
          ? 14
          : atk.move === 'punch-3'
            ? (atk.isPlayer ? 22 : atk.aiHeavyDmg)
            : (atk.isPlayer ? 20 : atk.aiHeavyDmg);

    // CHECK BLOCK & PERFECT PARRY! (Perfect Parry is a player skill mechanic; AI uses standard Guard Block)
    if (def.move === 'block' && def.facing === -atk.facing) {
      if (def.isPlayer && def.blockHoldTime <= 0.19) {
        // PERFECT PARRY!! Staggers attacker wide open!
        this.hitstopTimer = 0.09;
        this.shakeIntensity = 10;
        atk.move = 'hitstun';
        atk.stateDuration = 0.85;
        atk.stateTimer = 0.85;
        atk.vx = -atk.facing * 260;
        def.guard = Math.min(100, def.guard + 25);
        if (def.isPlayer) {
          this.parriesLanded += 1;
          this.score += 180;
        }
        this.hitFx.push({ x: (atk.x + def.x) / 2, y: def.y - 88, radius: 52, color: 0x7ef9ff, life: 0.22, maxLife: 0.22, kind: 'parry' });
        this.addCallout(def.x, def.y - 150, 'PERFECT PARRY!', '#7ef9ff');
        this.pendingEvents.push({ type: 'parry', x: def.x, y: def.y - 88 });
        return;
      }

      // Standard Guard Block (reduces dmg 85%, drains guard meter!)
      const chip = Math.max(2, Math.round(baseDmg * 0.16));
      def.hp = Math.max(1, def.hp - chip);
      def.guard -= isHeavy ? 34 : 18;
      def.vx = atk.facing * (isHeavy ? 240 : 130);
      this.hitstopTimer = 0.04;
      this.hitFx.push({ x: (atk.x + def.x) / 2, y: def.y - 86, radius: 30, color: 0xf5b82e, life: 0.15, maxLife: 0.15, kind: 'block' });
      if (def.guard <= 0) {
        def.guard = 0;
        def.move = 'hitstun';
        def.stateDuration = 0.95;
        def.stateTimer = 0.95;
        this.addCallout(def.x, def.y - 150, 'GUARD BREAK!', '#ef6c2f');
      }
      this.pendingEvents.push({ type: 'block', x: def.x, y: def.y - 86 });
      return;
    }

    // CLEAN HIT!!
    def.hp = Math.max(0, def.hp - baseDmg);
    def.hurtFlash = 0.18;
    def.squashX = 0.8;
    def.squashY = 1.22;
    this.hitstopTimer = isHeavy ? 0.082 : 0.048;
    this.shakeIntensity = isHeavy ? 13 : 6;

    if (atk.isPlayer) {
      this.comboCounter += 1;
      this.maxCombo = Math.max(this.maxCombo, this.comboCounter);
      this.score += baseDmg * 10 + (this.comboCounter >= 3 ? 80 : 0);
      if (this.comboCounter >= 3) {
        this.addCallout(def.x, def.y - 165, `${this.comboCounter}-HIT COMBO!`, '#4de892');
      }
    } else {
      this.comboCounter = 0;
    }

    const hitX = (atk.x + def.x) / 2;
    const hitY = def.y - (atk.move === 'kick' ? 68 : 92);
    this.hitFx.push({
      x: hitX,
      y: hitY,
      radius: isHeavy ? 48 : 30,
      color: isHeavy ? 0xffd166 : 0xffffff,
      life: 0.2,
      maxLife: 0.2,
      kind: isHeavy ? 'heavy' : 'strike',
    });

    if (isHeavy || def.hp <= 0) {
      // FULL PHYSICS RAGDOLL LAUNCH! (Player sends foes flying; AI knockback tuned fairly so mid-ring kicks never cheap Ring-Out!)
      const kbX = atk.isPlayer ? (atk.move === 'kick' ? 620 : 480) : (atk.move === 'kick' ? 420 : 340);
      const kbY = atk.move === 'punch-3' ? -590 : -420;
      def.vx = atk.facing * kbX;
      def.vy = kbY;
      def.grounded = false;
      def.move = def.hp <= 0 ? 'ko' : 'ragdoll';
      def.stateDuration = 0.78;
      def.stateTimer = 0.78;
      def.ragdollSpin = atk.facing * 12.5;
      if (atk.move === 'punch-3') this.addCallout(hitX, hitY - 40, 'UPPERCUT!', '#ffd166');
      else if (atk.move === 'kick') this.addCallout(hitX, hitY - 40, 'LAUNCH KICK!', '#ef6c2f');
      this.pendingEvents.push({ type: 'heavy-hit', x: hitX, y: hitY });
    } else {
      // Crisp Hitstun (keeps opponent lined up cleanly for 1-2-3 combos!)
      def.vx = atk.facing * 195;
      def.move = 'hitstun';
      def.stateDuration = 0.34;
      def.stateTimer = 0.34;
      this.pendingEvents.push({ type: 'hit', x: hitX, y: hitY });
    }
  }

  private executeThrowLaunch(atk: FighterActor, def: FighterActor): void {
    atk.holdingTargetId = null;
    def.heldById = null;
    def.hp = Math.max(0, def.hp - 22);
    def.vx = atk.facing * 720;
    def.vy = -510;
    def.grounded = false;
    def.move = def.hp <= 0 ? 'ko' : 'ragdoll';
    def.stateDuration = 0.92;
    def.stateTimer = 0.92;
    def.ragdollSpin = atk.facing * 16;
    this.shakeIntensity = 12;
    this.hitstopTimer = 0.065;
    if (atk.isPlayer) {
      this.throwsLanded += 1;
      this.score += 240;
    }
    this.addCallout(atk.x + atk.facing * 60, atk.y - 140, 'POWER THROW!', '#ffd166');
    this.pendingEvents.push({ type: 'throw', x: def.x, y: def.y - 60 });
  }

  private computeAiInput(ai: FighterActor, target: FighterActor, dt: number): FightInput {
    const out: FightInput = { moveX: 0, jumpPressed: false, punchPressed: false, kickPressed: false, grabPressed: false, blockHeld: false };
    if (ai.stateTimer > 0 || ai.heldById) return out;

    ai.aiCooldown = Math.max(0, ai.aiCooldown - dt);
    ai.aiBlockTimer = Math.max(0, ai.aiBlockTimer - dt);

    const dx = target.x - ai.x;
    const dist = Math.abs(dx);
    const dirToTarget = dx >= 0 ? 1 : -1;

    // Hold guard if currently blocking
    if (ai.aiBlockTimer > 0) {
      out.blockHeld = true;
      return out;
    }

    // Reactive blocking: evaluate ONCE per incoming player attack (never every 60Hz tick!)
    const playerAttacking = target.move === 'punch-1' || target.move === 'punch-2' || target.move === 'punch-3' || target.move === 'kick';
    if (!playerAttacking) {
      ai.aiReactedToAttack = false;
    } else if (!ai.aiReactedToAttack && dist < 135 && ai.guard > 30) {
      ai.aiReactedToAttack = true;
      if (this.rng.next() < ai.aiBlockChance * 0.55) {
        ai.aiBlockTimer = 0.48;
        out.blockHeld = true;
        return out;
      }
    }

    // Smart edge awareness — bias inward when near cliff, while still fighting back if cornered!
    const nearLeftEdge = ai.x < RING_LEFT + 65;
    const nearRightEdge = ai.x > RING_RIGHT - 65;
    if ((nearLeftEdge || nearRightEdge) && (dist > 115 || ai.aiCooldown > 0)) {
      out.moveX = nearLeftEdge ? 1 : -1;
      return out;
    }

    // Approach into fighting range
    if (dist > 108) {
      out.moveX = dirToTarget * 0.85;
      return out;
    }

    // Strategic offense inside range
    if (ai.aiCooldown <= 0) {
      const roll = this.rng.next();
      if (target.move === 'block' && dist < 96 && roll < 0.55) {
        out.grabPressed = true;
        ai.aiCooldown = 1.05;
      } else if (roll < 0.58) {
        out.punchPressed = true;
        ai.aiCooldown = 0.65 - ai.aiAggression * 0.22;
      } else {
        out.kickPressed = true;
        ai.aiCooldown = 0.95 - ai.aiAggression * 0.22;
      }
    }
    return out;
  }

  private stepPhysicsAndRagdoll(f: FighterActor, dt: number): void {
    if (f.heldById) return;

    const prevY = f.y;
    if (!f.grounded) f.vy += GRAVITY * dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;

    // Horizontal friction when grounded (frame-rate independent across ALL non-walk moves, preventing attack ice-skating!)
    if (f.grounded && f.move !== 'walk') {
      const drag =
        f.move === 'ragdoll' || f.move === 'ko'
          ? 0.92
          : f.move === 'grab' || f.move === 'throw-hold'
            ? 0.72
            : 0.82;
      f.vx *= Math.pow(drag, dt * 60);
    }

    // Prevent grounded active fighters from self-ring-out ice-skating during their own attacks/grabs/wakeup
    if (f.grounded && f.move !== 'ragdoll' && f.move !== 'ko' && f.move !== 'hitstun') {
      if (f.x < RING_LEFT + 8) {
        f.x = RING_LEFT + 8;
        if (f.vx < 0) f.vx = 0;
      } else if (f.x > RING_RIGHT - 8) {
        f.x = RING_RIGHT - 8;
        if (f.vx > 0) f.vx = 0;
      }
    }

    // Spin ragdoll body & flail limbs while flying!
    if (f.move === 'ragdoll' || f.move === 'ko') {
      f.ragdollAngle += f.ragdollSpin * dt;
      f.limbFlail += dt * 22;
    } else {
      f.ragdollAngle *= Math.pow(0.65, dt * 60);
    }

    // Solid Ring Floor Deck (`RING_LEFT .. RING_RIGHT`) — falling past ends = RING OUT!
    const overRing = f.x >= RING_LEFT - 14 && f.x <= RING_RIGHT + 14;
    if (overRing && prevY <= RING_FLOOR_Y + 8 && f.y >= RING_FLOOR_Y && f.vy >= 0) {
      f.y = RING_FLOOR_Y;
      if ((f.move === 'ragdoll' || f.move === 'ko') && f.vy > 280) {
        // Entertaining physics bounce on ring mat!
        f.vy = -f.vy * 0.36;
        f.vx *= 0.78;
        f.ragdollSpin *= 0.55;
        this.shakeIntensity = Math.max(this.shakeIntensity, 6);
        this.hitFx.push({ x: f.x, y: RING_FLOOR_Y, radius: 34, color: 0xd9c2a3, life: 0.2, maxLife: 0.2, kind: 'dust' });
      } else {
        f.vy = 0;
        f.grounded = true;
        if (f.move === 'jump') f.move = 'idle';
      }
    } else if (!overRing || f.y < RING_FLOOR_Y - 2) {
      f.grounded = false;
    }

    // Smash crates when flying in ragdoll!
    if (f.move === 'ragdoll' || f.move === 'ko') {
      for (const cr of this.crates) {
        if (!cr.destroyed && Math.hypot(cr.x - f.x, cr.y - (f.y - 45)) < 56) {
          this.damageCrate(cr, 30, Math.sign(f.vx || 1));
          f.hp = Math.max(0, f.hp - (cr.explosive ? 22 : 10));
          if (f.hp <= 0) f.move = 'ko';
          f.vy = -340;
          this.addCallout(cr.x, cr.y - 44, cr.explosive ? 'BARREL CRASH! -22' : 'CRATE SMASH! -10', '#ef6c2f');
        }
      }
    }
  }

  private resolveFighterSpacing(): void {
    const a = this.player;
    const b = this.opponent;
    if (a.heldById || b.heldById || a.move === 'ko' || b.move === 'ko') return;
    if (Math.abs(a.y - b.y) > 70) return;
    const dx = b.x - a.x;
    const minSep = 54;
    if (Math.abs(dx) < minSep) {
      const push = (minSep - Math.abs(dx)) * 0.5;
      const dir = dx >= 0 ? 1 : -1;
      a.x -= dir * push;
      b.x += dir * push;
      // Never let passive body spacing push a grounded standing fighter off the Ring-Out cliff!
      const safeMin = RING_LEFT + 12;
      const safeMax = RING_RIGHT - 12;
      if (a.grounded && a.move !== 'ragdoll') {
        if (a.x < safeMin) { b.x += safeMin - a.x; a.x = safeMin; }
        if (a.x > safeMax) { b.x -= a.x - safeMax; a.x = safeMax; }
      }
      if (b.grounded && b.move !== 'ragdoll') {
        if (b.x < safeMin) { a.x += safeMin - b.x; b.x = safeMin; }
        if (b.x > safeMax) { a.x -= b.x - safeMax; b.x = safeMax; }
      }
    }
  }

  private damageCrate(cr: RingCrate, dmg: number, dir: number): void {
    if (cr.destroyed) return;
    cr.hp -= dmg;
    if (cr.hp <= 0) {
      cr.destroyed = true;
      this.propsSmashed += 1;
      this.score += 90;
      this.shakeIntensity = Math.max(this.shakeIntensity, cr.explosive ? 14 : 7);
      this.hitFx.push({ x: cr.x, y: cr.y, radius: cr.explosive ? 68 : 38, color: cr.explosive ? 0xff7b00 : 0xd4a373, life: 0.28, maxLife: 0.28, kind: 'heavy' });
      this.pendingEvents.push({ type: 'crate-break', x: cr.x, y: cr.y });
    } else {
      cr.vx = dir * 180;
    }
  }

  private updateCrates(dt: number): void {
    const drag = Math.pow(0.86, dt * 60);
    for (const cr of this.crates) {
      if (cr.destroyed) continue;
      cr.x += cr.vx * dt;
      const overDeck = cr.x >= RING_LEFT - 10 && cr.x <= RING_RIGHT + 10;
      if (overDeck) {
        cr.vx *= drag;
      } else {
        cr.vy += GRAVITY * dt;
        cr.y += cr.vy * dt;
        if (cr.y > RING_OUT_Y) {
          cr.destroyed = true;
        }
      }
    }
  }

  private checkRoundOutcomes(): void {
    // Opponent Ring-Out OR K.O.!
    const foeRingOut = this.opponent.y > RING_OUT_Y;
    if (foeRingOut || this.opponent.hp <= 0) {
      this.finishRoundWin(foeRingOut);
      return;
    }
    // Player Ring-Out OR K.O.!
    const pRingOut = this.player.y > RING_OUT_Y;
    if (pRingOut || this.player.hp <= 0) {
      this.finishDefeat(pRingOut ? 'Knocked out of the ring!' : `Knocked out by ${this.opponent.name}!`);
    }
  }

  private finishRoundWin(ringOut: boolean): void {
    this.player.holdingTargetId = null;
    this.player.heldById = null;
    this.opponent.holdingTargetId = null;
    this.opponent.heldById = null;
    this.kos += 1;
    if (ringOut) this.ringOutKos += 1;
    const pts = (ringOut ? 550 : 400) + this.round * 150;
    this.score += pts;
    this.roundPhase = 'round-over';
    this.phaseCountdown = 1.95;
    this.phaseBannerText = ringOut ? `RING OUT! — ROUND ${this.round} WON` : `K.O.! — ROUND ${this.round} WON`;
    this.opponent.move = 'ko';
    this.shakeIntensity = 15;
    this.pendingEvents.push({ type: ringOut ? 'ringout' : 'ko', x: this.opponent.x, y: Math.min(RING_FLOOR_Y, this.opponent.y) });
  }

  private finishDefeat(reason: string): void {
    this.player.holdingTargetId = null;
    this.player.heldById = null;
    this.opponent.holdingTargetId = null;
    this.opponent.heldById = null;
    this.alive = false;
    this.roundPhase = 'match-over';
    this.player.move = 'ko';
    this.phaseBannerText = reason;
    this.pendingEvents.push({ type: 'defeat', x: this.player.x, y: Math.min(RING_FLOOR_Y, this.player.y), label: reason });
  }

  private updateDynamicCamera(dt: number): void {
    const p = this.player;
    const o = this.opponent;
    const ox = Math.max(RING_LEFT - 60, Math.min(RING_RIGHT + 60, o.x));
    const px = Math.max(RING_LEFT - 60, Math.min(RING_RIGHT + 60, p.x));
    const midX = (px + ox) * 0.5;
    const midY = Math.min(RING_FLOOR_Y - 88, (Math.min(p.y, RING_FLOOR_Y) + Math.min(o.y, RING_FLOOR_Y)) * 0.5 - 88);
    const sep = Math.abs(px - ox);
    // Zoom in tight during duels (1.36x), pull smoothly back when thrown across the ring (1.06x)!
    const targetZoom = Math.max(1.04, Math.min(1.36, 1.48 - sep / 920));
    const lerp = Math.min(1, dt * 6.5);
    this.camFocusX += (midX - this.camFocusX) * lerp;
    this.camFocusY += (midY - this.camFocusY) * lerp;
    this.camZoom += (targetZoom - this.camZoom) * lerp;
  }

  private addCallout(x: number, y: number, text: string, color: string): void {
    this.callouts.push({ x, y, text, color, life: 0.95, maxLife: 0.95 });
    if (this.callouts.length > 8) this.callouts.shift();
  }

  private updateFx(dt: number): void {
    for (let i = this.hitFx.length - 1; i >= 0; i--) {
      this.hitFx[i]!.life -= dt;
      if (this.hitFx[i]!.life <= 0) this.hitFx.splice(i, 1);
    }
    for (let i = this.strikeArcs.length - 1; i >= 0; i--) {
      this.strikeArcs[i]!.life -= dt;
      if (this.strikeArcs[i]!.life <= 0) this.strikeArcs.splice(i, 1);
    }
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i]!;
      c.life -= dt;
      c.y -= 34 * dt;
      if (c.life <= 0) this.callouts.splice(i, 1);
    }
  }

  getSummary(): RagdollRunSummary {
    return {
      score: Math.round(this.score),
      wave: this.round,
      kos: this.kos,
      style: 'brawler',
      vehicleKos: 0,
      hazardKos: this.ringOutKos,
      propsSmashed: this.propsSmashed,
      catwalksCollapsed: 0,
      grappleThrows: this.throwsLanded,
      parriesLanded: this.parriesLanded,
      maxCombo: this.maxCombo,
      victory: this.victory,
      durationSec: Math.round(this.elapsedSec),
    };
  }
}
