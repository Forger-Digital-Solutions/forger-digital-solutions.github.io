import { SeededRng } from '@fds/arcade-sdk';
import {
  BASE_RUN_SPEED,
  BOUNCE_VELOCITY,
  COURSE_FINISH_X,
  COURSE_ZONES,
  FALL_PIT_Y,
  FIXED_DT,
  GRAVITY,
  JUMP_VELOCITY,
  MAX_RUN_SPEED,
  VIEW_HEIGHT,
  type HazardKind,
  type ModeId,
  type PlatformKind,
} from './constants';
import type { JungleRunSummary } from './achievements';

export interface JungleInput {
  leanX: number; // -1..1 (A/D speed adjust + vine pump)
  climbY: number; // -1 up, +1 down (climb vine / drop through branch)
  jumpPressed: boolean;
  jumpHeld: boolean;
  slideHeld: boolean;
  slidePressed: boolean;
}

export interface JunglePlatform {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: PlatformKind;
  oneWay: boolean; // Canopy branches allow jumping up through & pressing S to drop down!
  collapseTimer: number; // >0 once stepped on for 'collapsing'
  collapsed: boolean;
  origY: number;
}

export interface HangingVine {
  id: string;
  ax: number; // Canopy anchor X
  ay: number; // Canopy anchor Y
  length: number;
  angle: number; // radians from straight down (+ = right/forward)
  angVel: number;
  idlePhase: number;
  cooldown: number; // Brief re-grab cooldown after release
  visited: boolean;
}

export interface BounceFrond {
  id: string;
  x: number;
  y: number;
  w: number;
  springAnim: number;
}

export interface ClimbTrunk {
  id: string;
  x: number;
  topY: number;
  bottomY: number;
}

export interface BananaItem {
  id: string;
  x: number;
  y: number;
  collected: boolean;
  goldenBunch: boolean; // Worth 5 bananas!
  bobPhase: number;
}

export interface JungleHazard {
  id: string;
  kind: HazardKind;
  x: number;
  y: number;
  w: number;
  h: number;
  baseX: number;
  baseY: number;
  patrolSpan: number;
  phase: number;
}

export interface WaterfallDecor {
  x: number;
  w: number;
  topY: number;
}

export interface FloatingCallout {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface LeafParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: number;
  size: number;
  life: number;
  maxLife: number;
}

export interface MonkeyState {
  x: number;
  y: number; // Feet center Y when standing/running; torso center adjusted cleanly
  vx: number;
  vy: number;
  state: 'run' | 'jump' | 'fall' | 'slide' | 'swing' | 'climb';
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  slideTimer: number;
  dropThroughTimer: number;
  trunkCooldown: number;
  // Vine swing attachment
  attachedVineId: string | null;
  attachLength: number;
  hangLockTimer: number;
  releaseOnKeyUp: boolean;
  pendingRelease: boolean;
  // Animation state
  runCycle: number;
  flipAngle: number;
  squashX: number;
  squashY: number;
  tailPhase: number;
  bandanaWave: number;
  hurtFlash: number;
}

export interface JungleEvent {
  type: 'jump' | 'slide' | 'vine-grab' | 'vine-release' | 'bounce' | 'banana' | 'crumble' | 'crash' | 'finish' | 'zone';
  x: number;
  y: number;
  sweetSpot?: boolean;
  chain?: number;
  combo?: number;
  label?: string;
}

export class JungleSwingEngine {
  readonly mode: ModeId;
  readonly rng: SeededRng;

  readonly monkey: MonkeyState;
  readonly platforms: JunglePlatform[] = [];
  readonly vines: HangingVine[] = [];
  readonly fronds: BounceFrond[] = [];
  readonly trunks: ClimbTrunk[] = [];
  readonly bananas: BananaItem[] = [];
  readonly hazards: JungleHazard[] = [];
  readonly waterfalls: WaterfallDecor[] = [];
  readonly callouts: FloatingCallout[] = [];
  readonly particles: LeafParticle[] = [];

  score = 0;
  bananasCollected = 0;
  bananaCombo = 0;
  bananaComboTimer = 0;
  swingChain = 0;
  maxSwingChain = 0;
  vinesGrabbed = 0;
  elapsedSec = 0;
  alive = true;
  courseCleared = false;
  failReason = '';
  currentZone = COURSE_ZONES[0]!.name;
  cameraX = 0;
  shakeTimer = 0;

  private idSeq = 0;
  private pendingEvents: JungleEvent[] = [];
  private endlessCursorX = COURSE_FINISH_X + 600;
  private jumpHeldPrev = false;

  constructor(opts: { mode: ModeId; seed: string }) {
    this.mode = opts.mode;
    this.rng = new SeededRng(opts.seed);
    this.monkey = {
      x: 160,
      y: 440,
      vx: BASE_RUN_SPEED,
      vy: 0,
      state: 'run',
      grounded: true,
      coyoteTimer: 0.11,
      jumpBufferTimer: 0,
      slideTimer: 0,
      dropThroughTimer: 0,
      trunkCooldown: 0,
      attachedVineId: null,
      attachLength: 160,
      hangLockTimer: 0,
      releaseOnKeyUp: false,
      pendingRelease: false,
      runCycle: 0,
      flipAngle: 0,
      squashX: 1,
      squashY: 1,
      tailPhase: 0,
      bandanaWave: 0,
      hurtFlash: 0,
    };

    this.buildHandcraftedCourse();
  }

  private nid(p: string): string {
    this.idSeq += 1;
    return `${p}-${this.idSeq}`;
  }

  private addPlat(x: number, y: number, w: number, h: number, kind: PlatformKind, oneWay = false): void {
    this.platforms.push({
      id: this.nid('pl'),
      x,
      y,
      w,
      h,
      kind,
      oneWay,
      collapseTimer: 0,
      collapsed: false,
      origY: y,
    });
  }

  private addVine(ax: number, ay: number, length: number, startAngle = -0.35): void {
    this.vines.push({
      id: this.nid('vn'),
      ax,
      ay,
      length,
      angle: startAngle,
      angVel: 0,
      idlePhase: this.rng.range(0, Math.PI * 2),
      cooldown: 0,
      visited: false,
    });
  }

  private addBananaArc(cx: number, cy: number, spanX: number, arcH: number, count: number, goldenEnd = false): void {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const bx = cx - spanX / 2 + t * spanX;
      const by = cy - Math.sin(t * Math.PI) * arcH;
      this.bananas.push({
        id: this.nid('bn'),
        x: bx,
        y: by,
        collected: false,
        goldenBunch: goldenEnd && i === Math.floor(count / 2),
        bobPhase: i * 0.5,
      });
    }
  }

  private buildHandcraftedCourse(): void {
    // =========================================================================
    // ZONE 1: SUNLIT TRAIL (x: 0 .. 1650) — Run, Jump, Slide, Bounce Frond!
    // =========================================================================
    this.addPlat(0, 440, 1020, 140, 'earth', false);
    this.addBananaArc(430, 405, 190, 58, 5);
    // Low mossy overhead branch to slide under (S / Down!)
    this.hazards.push({ id: this.nid('hz'), kind: 'log-overhead', x: 680, y: 378, w: 68, h: 42, baseX: 680, baseY: 378, patrolSpan: 0, phase: 0 });
    this.addBananaArc(714, 422, 110, 0, 3);
    // First small river gap + springy palm frond launching onto an upper canopy branch!
    this.waterfalls.push({ x: 1020, w: 155, topY: 160 });
    this.fronds.push({ id: this.nid('fr'), x: 950, y: 440, w: 64, springAnim: 0 });
    this.addBananaArc(1080, 320, 210, 95, 5, true);
    this.addPlat(1175, 440, 560, 140, 'earth', false);
    this.addPlat(1190, 265, 360, 22, 'canopy-branch', true); // Upper canopy bonus route!
    this.addBananaArc(1370, 232, 240, 18, 6, true);

    // =========================================================================
    // ZONE 2: WATERFALL CROSSING (x: 1650 .. 3450) — First Joyful Vine Swings!
    // =========================================================================
    this.waterfalls.push({ x: 1735, w: 470, topY: 110 });
    this.addVine(1920, 46, 268, -0.46);
    this.addBananaArc(1965, 345, 220, 55, 5);
    this.addPlat(2205, 430, 520, 150, 'ruin-bridge', false);
    this.hazards.push({ id: this.nid('hz'), kind: 'boar', x: 2470, y: 406, w: 46, h: 34, baseX: 2470, baseY: 406, patrolSpan: 95, phase: 0 });
    this.addBananaArc(2470, 355, 160, 55, 4);

    // Second waterfall gap with a higher exhilarating swing!
    this.waterfalls.push({ x: 2725, w: 540, topY: 90 });
    this.addVine(2985, 36, 260, -0.5);
    this.addBananaArc(3020, 305, 240, 65, 6, true);
    this.addPlat(3265, 420, 360, 160, 'earth', false);

    // =========================================================================
    // ZONE 3: TRIPLE VINE CHASM (x: 3450 .. 5450) — The Signature Swing Chain!!
    // =========================================================================
    this.waterfalls.push({ x: 3625, w: 1460, topY: 70 });
    this.addVine(3845, 32, 245, -0.48);
    this.addBananaArc(4030, 255, 180, 65, 4);
    this.addVine(4245, 26, 250, -0.42);
    this.addBananaArc(4440, 245, 190, 65, 4, true);
    this.addVine(4660, 32, 245, -0.46);
    this.addBananaArc(4865, 270, 190, 65, 5);
    // River Crocodile snapping playfully below the chasm!
    this.hazards.push({ id: this.nid('hz'), kind: 'croc', x: 4250, y: 515, w: 86, h: 36, baseX: 4250, baseY: 515, patrolSpan: 110, phase: 0.8 });

    this.addPlat(5085, 425, 520, 155, 'ruin-bridge', false);
    this.addBananaArc(5320, 385, 180, 35, 5);

    // =========================================================================
    // ZONE 4: ANCIENT RUIN SPLIT (x: 5450 .. 7550) — High Canopy vs Floor Path!
    // =========================================================================
    // Climbable mossy jungle trunk + bounce frond leading up to Upper Canopy Temple!
    this.trunks.push({ id: this.nid('tr'), x: 5510, topY: 210, bottomY: 425 });
    this.fronds.push({ id: this.nid('fr'), x: 5440, y: 425, w: 62, springAnim: 0 });
    // Upper Canopy Route (Collapsing branches + vine + Golden Banana Vault!)
    this.addPlat(5580, 235, 250, 22, 'canopy-branch', true);
    this.addBananaArc(5705, 196, 170, 18, 5, true);
    this.addPlat(5930, 235, 200, 22, 'collapsing', true);
    this.addVine(6350, 18, 200, -0.4);
    this.addBananaArc(6530, 195, 180, 48, 5, true);
    this.addPlat(6660, 245, 310, 22, 'canopy-branch', true);

    // Lower Floor Route (Ancient ruins, overhead slide, Boar & Hornbill!)
    this.addPlat(5605, 435, 1390, 145, 'earth', false);
    this.hazards.push({ id: this.nid('hz'), kind: 'log-overhead', x: 5900, y: 373, w: 72, h: 42, baseX: 5900, baseY: 373, patrolSpan: 0, phase: 0 });
    this.hazards.push({ id: this.nid('hz'), kind: 'boar', x: 6320, y: 410, w: 46, h: 34, baseX: 6320, baseY: 410, patrolSpan: 110, phase: 1.2 });
    this.hazards.push({ id: this.nid('hz'), kind: 'hornbill', x: 6720, y: 379, w: 44, h: 28, baseX: 6720, baseY: 379, patrolSpan: 130, phase: 0.4 });
    this.addBananaArc(6120, 405, 170, 45, 4);

    // Convergence waterfall crossing
    this.waterfalls.push({ x: 6995, w: 520, topY: 90 });
    this.addVine(7255, 36, 255, -0.45);
    this.addBananaArc(7270, 310, 210, 60, 5);
    this.addPlat(7515, 425, 450, 155, 'earth', false);

    // =========================================================================
    // ZONE 5: CANOPY GAUNTLET (x: 7550 .. 9700) — Collapsing Limbs + 4-Vine Flow!
    // =========================================================================
    this.addPlat(8070, 395, 190, 24, 'collapsing', true);
    this.addBananaArc(8165, 355, 130, 25, 4);
    this.addPlat(8370, 355, 190, 24, 'collapsing', true);
    this.fronds.push({ id: this.nid('fr'), x: 8465, y: 355, w: 62, springAnim: 0 });
    this.waterfalls.push({ x: 8560, w: 1240, topY: 60 });
    this.addVine(8760, 28, 245, -0.46);
    this.addBananaArc(8930, 240, 160, 55, 4);
    this.addVine(9125, 22, 245, -0.44);
    this.addBananaArc(9310, 235, 160, 55, 4, true);
    this.addVine(9500, 28, 245, -0.48);
    this.addBananaArc(9690, 260, 170, 55, 4);

    // =========================================================================
    // ZONE 6: SUN TEMPLE ASCENT (x: 9700 .. 11400+) — Grand Finale Swing!
    // =========================================================================
    this.addPlat(9800, 425, 620, 155, 'ruin-bridge', false);
    this.hazards.push({ id: this.nid('hz'), kind: 'hornbill', x: 10060, y: 369, w: 44, h: 28, baseX: 10060, baseY: 369, patrolSpan: 120, phase: 0 });
    this.hazards.push({ id: this.nid('hz'), kind: 'boar', x: 10250, y: 400, w: 46, h: 34, baseX: 10250, baseY: 400, patrolSpan: 85, phase: 2.1 });
    this.waterfalls.push({ x: 10420, w: 640, topY: 75 });
    this.addVine(10620, 26, 255, -0.46);
    this.addBananaArc(10740, 285, 220, 68, 7, true);
    this.addVine(10860, 26, 255, -0.46);
    // Sun Temple Finish Terrace!
    this.addPlat(11060, 410, 960, 170, 'temple', false);
    this.addBananaArc(11300, 350, 220, 40, 5, true);
  }

  private extendEndlessChunk(): void {
    const x = this.endlessCursorX;
    const gap = this.rng.range(480, 920);
    const deckW = this.rng.range(440, 660);
    const deckY = this.rng.range(395, 440);
    this.waterfalls.push({ x, w: gap, topY: 75 });
    const vineCount = gap > 520 ? 2 : 1;
    const step = gap / (vineCount + 1);
    for (let i = 1; i <= vineCount; i++) {
      const ay = this.rng.range(24, 46);
      const vLen = Math.max(240, Math.min(272, deckY - ay - 135));
      this.addVine(x + step * i, ay, vLen, -0.45);
      this.addBananaArc(x + step * i + 50, 270, 170, 55, 4, i === vineCount);
    }
    this.addPlat(x + gap, deckY, deckW, 170, this.rng.pick(['earth', 'ruin-bridge'] as const), false);
    if (this.rng.next() > 0.35) {
      const kind = this.rng.pick(['boar', 'log-overhead', 'hornbill'] as const);
      const hx = x + gap + deckW * 0.55;
      const hy = kind === 'boar' ? deckY - 24 : kind === 'log-overhead' ? deckY - 62 : deckY - 56;
      const hw = kind === 'log-overhead' ? 68 : kind === 'hornbill' ? 44 : 46;
      const hh = kind === 'log-overhead' ? 42 : kind === 'hornbill' ? 28 : 34;
      const patrolSpan = kind === 'log-overhead' ? 0 : Math.min(95, deckW * 0.22);
      this.hazards.push({
        id: this.nid('hz'),
        kind,
        x: hx,
        y: hy,
        w: hw,
        h: hh,
        baseX: hx,
        baseY: hy,
        patrolSpan,
        phase: this.rng.range(0, 6),
      });
    }
    this.endlessCursorX = x + gap + deckW;
    this.pruneBehindCamera();
  }

  private pruneBehindCamera(): void {
    const cutoff = this.cameraX - 950;
    if (cutoff <= 0) return;
    const prune = <T>(arr: T[], keep: (item: T) => boolean): void => {
      let write = 0;
      for (let i = 0; i < arr.length; i++) {
        const item = arr[i]!;
        if (keep(item)) arr[write++] = item;
      }
      arr.length = write;
    };
    prune(this.platforms, (p) => p.x + p.w > cutoff);
    prune(this.vines, (v) => v.ax + v.length > cutoff || v.id === this.monkey.attachedVineId);
    prune(this.bananas, (b) => b.x > cutoff && !b.collected);
    prune(this.hazards, (h) => h.baseX + h.patrolSpan + h.w > cutoff);
    prune(this.waterfalls, (w) => w.x + w.w > cutoff);
    prune(this.fronds, (f) => f.x + f.w > cutoff);
    prune(this.trunks, (t) => t.x > cutoff);
  }

  /** Predict 6 ballistic trajectory points if the monkey releases the current vine right now! */
  computeReleaseArc(): Array<{ x: number; y: number }> {
    const m = this.monkey;
    if (m.state !== 'swing' || !m.attachedVineId) return [];
    const v = this.vines.find((vn) => vn.id === m.attachedVineId);
    if (!v) return [];
    const { vx, vy } = this.computeLaunchVelocity(v, m.attachLength);
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 1; i <= 6; i++) {
      const t = i * 0.085;
      pts.push({
        x: m.x + vx * t,
        y: m.y + vy * t + 0.5 * GRAVITY * t * t,
      });
    }
    return pts;
  }

  private computeLaunchVelocity(v: HangingVine, attachL: number): { vx: number; vy: number; sweetSpot: boolean } {
    let vx = v.angVel * attachL * Math.cos(v.angle);
    let vy = -v.angVel * attachL * Math.sin(v.angle);
    const sweetSpot = v.angVel > 0.55 && v.angle > 0.08 && v.angle < 1.32;
    if (sweetSpot) {
      vx = Math.max(vx * 1.18, 435);
      vy = Math.min(vy * 1.15 - 125, -490);
    } else {
      vx = Math.max(vx, BASE_RUN_SPEED * 0.88);
      vy = Math.min(vy - 95, -340);
    }
    return { vx, vy, sweetSpot };
  }

  step(input: JungleInput, dt = FIXED_DT): JungleEvent[] {
    this.pendingEvents = [];
    if (!this.alive) return this.pendingEvents;

    this.elapsedSec += dt;
    this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    this.bananaComboTimer = Math.max(0, this.bananaComboTimer - dt);
    if (this.bananaComboTimer <= 0) this.bananaCombo = 0;

    const m = this.monkey;
    m.coyoteTimer = Math.max(0, m.coyoteTimer - dt);
    m.jumpBufferTimer = Math.max(0, m.jumpBufferTimer - dt);
    m.dropThroughTimer = Math.max(0, m.dropThroughTimer - dt);
    m.trunkCooldown = Math.max(0, m.trunkCooldown - dt);
    m.hangLockTimer = Math.max(0, m.hangLockTimer - dt);
    m.hurtFlash = Math.max(0, m.hurtFlash - dt);
    const squashLerp = 1 - Math.pow(1 - 0.22, dt * 60);
    m.squashX += (1 - m.squashX) * squashLerp;
    m.squashY += (1 - m.squashY) * squashLerp;
    m.tailPhase += dt * 7.5;
    m.bandanaWave += dt * 13;

    if (input.jumpPressed) m.jumpBufferTimer = 0.13;

    // Update ambient vines, collapsing branches, bounce fronds, hazards, particles
    this.updateEnvironment(dt);

    // Extend endless canopy & prune far-behind entities to keep memory O(1)
    if (this.mode === 'endless') {
      while (this.endlessCursorX < m.x + 1800) {
        this.extendEndlessChunk();
      }
      this.pruneBehindCamera();
    }

    // State machine: SWING vs CLIMB vs RUN/AIR
    if (m.state === 'swing') {
      this.stepSwinging(input, dt);
    } else if (m.state === 'climb') {
      this.stepClimbing(input, dt);
    } else {
      this.stepLocomotion(input, dt);
    }

    // Collect bananas, trigger bounce fronds, check hazards & pit falls
    this.collectBananas();
    this.checkBounceFronds();
    this.checkHazardsAndFall();

    // Update current zone banner & course completion
    this.updateZoneAndCourseGoal();

    // Smooth frame-rate independent look-ahead camera so upcoming vines & jumps are 100% readable!
    const targetCam = Math.max(0, m.x - 245);
    const camLerp = 1 - Math.pow(1 - 0.16, dt * 60);
    this.cameraX += (targetCam - this.cameraX) * camLerp;
    this.jumpHeldPrev = input.jumpHeld;

    return this.pendingEvents;
  }

  private stepSwinging(input: JungleInput, dt: number): void {
    const m = this.monkey;
    const v = this.vines.find((vn) => vn.id === m.attachedVineId);
    if (!v) {
      m.state = 'fall';
      m.attachedVineId = null;
      return;
    }

    // Climb up/down vine length!
    if (Math.abs(input.climbY) > 0.1) {
      m.attachLength = Math.max(92, Math.min(v.length, m.attachLength + input.climbY * 145 * dt));
    }

    // REAL PENDULUM PHYSICS: α = -(g / L) * sin(θ) - damping * ω + player pump!
    const pump = input.leanX > 0.1 ? 3.2 : input.leanX < -0.1 ? -2.4 : 1.15; // Gentle forward pump assist so arcade flow feels effortless!
    const angAcc = -(GRAVITY * 1.18 / m.attachLength) * Math.sin(v.angle) - 0.16 * v.angVel + pump * Math.cos(v.angle);
    v.angVel += angAcc * dt;
    v.angVel = Math.max(-3.8, Math.min(4.2, v.angVel));
    v.angle += v.angVel * dt;
    // Clamp extreme overhead wrap
    if (v.angle > 1.38) { v.angle = 1.38; v.angVel = Math.min(0, v.angVel); }
    if (v.angle < -1.35) { v.angle = -1.35; v.angVel = Math.max(0, v.angVel); }

    // Position monkey hands at vine pendulum bob
    m.x = v.ax + Math.sin(v.angle) * m.attachLength;
    m.y = v.ay + Math.cos(v.angle) * m.attachLength + 24;
    m.vx = v.angVel * m.attachLength * Math.cos(v.angle);
    m.vy = -v.angVel * m.attachLength * Math.sin(v.angle);
    m.flipAngle = -v.angle * 0.72;

    // Release conditions: EITHER release held button (preserving quick release during hangLockTimer) OR tap jump again!
    if (m.releaseOnKeyUp && !input.jumpHeld) {
      m.pendingRelease = true;
    }
    const releasedHold = m.releaseOnKeyUp && (m.pendingRelease || (!input.jumpHeld && this.jumpHeldPrev));
    const tappedLaunch = input.jumpPressed;
    if (m.hangLockTimer <= 0 && (releasedHold || tappedLaunch || input.slidePressed)) {
      m.pendingRelease = false;
      this.releaseVine(v);
    }
  }

  private releaseVine(v: HangingVine): void {
    const m = this.monkey;
    const { vx, vy, sweetSpot } = this.computeLaunchVelocity(v, m.attachLength);
    m.vx = vx;
    m.vy = vy;
    m.state = 'jump';
    m.attachedVineId = null;
    m.grounded = false;
    m.squashX = 0.82;
    m.squashY = 1.24;
    v.cooldown = 0.42;

    const bonus = sweetSpot ? 120 * Math.max(1, this.swingChain) : 45;
    this.score += bonus;
    this.spawnLeaves(m.x, m.y - 18, sweetSpot ? 10 : 5, sweetSpot ? 0xffd93d : 0x6ee755);
    if (sweetSpot) {
      this.addCallout(m.x, m.y - 44, this.swingChain >= 2 ? `SWING CHAIN ×${this.swingChain}! +${bonus}` : `SWEET LAUNCH! +${bonus}`, '#ffd93d');
    }
    this.pendingEvents.push({ type: 'vine-release', x: m.x, y: m.y, sweetSpot, chain: this.swingChain });
  }

  private stepClimbing(input: JungleInput, dt: number): void {
    const m = this.monkey;
    const trunk = this.trunks.find((tr) => Math.abs(tr.x - m.x) < 28 && m.y >= tr.topY - 12 && m.y <= tr.bottomY + 12);
    if (!trunk) {
      m.state = 'fall';
      return;
    }
    m.vx = 0;
    m.vy = -245; // Brisk upward tree scramble!
    m.y += m.vy * dt;
    m.runCycle += dt * 16;
    const reachedTop = m.y <= trunk.topY + 4;
    if (reachedTop || input.jumpPressed) {
      if (reachedTop) m.y = Math.min(m.y, trunk.topY + 2);
      m.trunkCooldown = 0.32;
      m.state = 'jump';
      m.vx = BASE_RUN_SPEED * 1.15;
      m.vy = JUMP_VELOCITY * 0.85;
      this.pendingEvents.push({ type: 'jump', x: m.x, y: m.y });
    }
  }

  private stepLocomotion(input: JungleInput, dt: number): void {
    const m = this.monkey;
    const prevY = m.y;

    // Progressive speed + crisp player lean control (`A`/`D` lets you slow down or sprint!)
    const progressBoost = Math.min(85, (m.x / COURSE_FINISH_X) * 75);
    const leanMul = input.leanX > 0.1 ? 1.24 : input.leanX < -0.1 ? 0.68 : 1.0;
    const targetVx = Math.min(MAX_RUN_SPEED, (BASE_RUN_SPEED + progressBoost) * leanMul);

    if (m.grounded) {
      m.vx += (targetVx - m.vx) * (1 - Math.pow(1 - 0.24, dt * 60));
      m.coyoteTimer = 0.11;
      m.flipAngle *= Math.pow(0.6, dt * 60);
      if (this.swingChain > 0) this.swingChain = 0;

      // Slide OR drop down through upper canopy branch!
      if (input.slideHeld) {
        const standingPlat = this.findSupportingPlatform(m.x, m.y, m.y + 4, false);
        if (input.slidePressed && standingPlat?.oneWay) {
          m.dropThroughTimer = 0.22;
          m.grounded = false;
          m.y += 8;
          m.vy = 140;
          m.state = 'fall';
        } else {
          if (m.state !== 'slide') {
            this.pendingEvents.push({ type: 'slide', x: m.x, y: m.y });
            this.spawnLeaves(m.x - 10, m.y - 4, 4, 0x7ee76b);
          }
          m.state = 'slide';
          m.squashX = 1.24;
          m.squashY = 0.72;
        }
      } else {
        m.state = 'run';
      }
      m.runCycle += dt * (m.vx / 24);
    } else {
      // Smooth aerial forward steering while preserving fast vine launch speed!
      if (m.vx < targetVx) m.vx += (targetVx - m.vx) * (1 - Math.pow(1 - 0.08, dt * 60));
      else if (input.leanX < -0.1) m.vx += (targetVx - m.vx) * (1 - Math.pow(1 - 0.1, dt * 60));
      m.vy += GRAVITY * dt;
      m.flipAngle += dt * (m.vy < 0 ? 7.2 : 3.2);
    }

    // Crisp Jump with Coyote Time & Jump Buffer!
    if (m.jumpBufferTimer > 0 && m.coyoteTimer > 0) {
      m.jumpBufferTimer = 0;
      m.coyoteTimer = 0;
      m.grounded = false;
      m.vy = JUMP_VELOCITY;
      m.state = 'jump';
      m.squashX = 0.8;
      m.squashY = 1.25;
      this.spawnLeaves(m.x, m.y, 5, 0x6ee755);
      this.pendingEvents.push({ type: 'jump', x: m.x, y: m.y });
    }

    // Advance position
    m.x += m.vx * dt;
    m.y += m.vy * dt;

    // Check Vine Grab while airborne (or jumping near a vine)!
    if (!m.grounded && !input.slideHeld) {
      if (this.tryGrabNearbyVine(input)) return;
    }

    // Check Climbable Mossy Trunk (respect trunkCooldown after mid-climb jump)
    if (m.trunkCooldown <= 0 && (input.climbY < -0.2 || input.jumpHeld)) {
      for (const tr of this.trunks) {
        if (Math.abs(tr.x - m.x) < 24 && m.y > tr.topY + 24 && m.y < tr.bottomY + 10) {
          m.state = 'climb';
          m.x = tr.x;
          m.grounded = false;
          this.addCallout(tr.x, m.y - 34, 'CLIMBING!', '#9cf56e');
          return;
        }
      }
    }

    // Platform landing check
    m.grounded = false;
    if (m.vy >= 0) {
      const landed = this.findSupportingPlatform(m.x, prevY, m.y, m.dropThroughTimer > 0);
      if (landed) {
        const hardLand = m.vy > 360;
        m.y = landed.y;
        m.vy = 0;
        m.grounded = true;
        m.flipAngle = 0;
        if (hardLand) {
          m.squashX = 1.22;
          m.squashY = 0.78;
          this.spawnLeaves(m.x, m.y, 5, 0x86efac);
        }
        if (landed.kind === 'collapsing' && landed.collapseTimer === 0) {
          landed.collapseTimer = 0.44;
          this.pendingEvents.push({ type: 'crumble', x: landed.x + landed.w / 2, y: landed.y });
        }
      }
    }
    if (!m.grounded && m.state !== 'swing' && m.state !== 'climb') {
      m.state = m.vy < 0 ? 'jump' : 'fall';
    }
  }

  private tryGrabNearbyVine(input: JungleInput): boolean {
    const m = this.monkey;
    for (const v of this.vines) {
      if (v.cooldown > 0) continue;
      // Check closest point on vine segment [anchor .. tip] to monkey torso (m.x, m.y - 22)
      const tipX = v.ax + Math.sin(v.angle) * v.length;
      const tipY = v.ay + Math.cos(v.angle) * v.length;
      const dx = tipX - v.ax;
      const dy = tipY - v.ay;
      const lenSq = dx * dx + dy * dy;
      const t = Math.max(0.28, Math.min(1.0, ((m.x - v.ax) * dx + (m.y - 22 - v.ay) * dy) / lenSq));
      const cx = v.ax + t * dx;
      const cy = v.ay + t * dy;
      const dist = Math.hypot(m.x - cx, m.y - 22 - cy);

      if (dist <= 64) {
        // Latch onto the vine with preserved tangential momentum!
        m.attachedVineId = v.id;
        m.state = 'swing';
        m.attachLength = Math.max(105, Math.min(v.length, t * v.length));
        v.angle = Math.atan2(m.x - v.ax, Math.max(30, m.y - 22 - v.ay));
        const tangentVel = m.vx * Math.cos(v.angle) - m.vy * Math.sin(v.angle);
        v.angVel = Math.max(1.55, Math.min(3.5, tangentVel / m.attachLength));
        m.hangLockTimer = 0.14;
        m.releaseOnKeyUp = input.jumpHeld;
        m.pendingRelease = false;

        if (!v.visited) {
          v.visited = true;
          this.vinesGrabbed += 1;
          this.swingChain += 1;
          this.maxSwingChain = Math.max(this.maxSwingChain, this.swingChain);
          if (this.swingChain >= 2) {
            const chainPts = 150 * this.swingChain;
            this.score += chainPts;
            this.addCallout(m.x, m.y - 54, `VINE TRANSFER ×${this.swingChain}!`, '#6ee755');
          }
        }
        this.spawnLeaves(cx, cy, 7, 0x6ee755);
        this.pendingEvents.push({ type: 'vine-grab', x: cx, y: cy, chain: this.swingChain });
        return true;
      }
    }
    return false;
  }

  private findSupportingPlatform(x: number, prevY: number, currY: number, ignoreOneWay = false): JunglePlatform | null {
    for (const p of this.platforms) {
      if (p.collapsed) continue;
      if (ignoreOneWay && p.oneWay) continue;
      if (x >= p.x - 14 && x <= p.x + p.w + 14 && prevY <= p.y + 10 && currY >= p.y - 2) {
        return p;
      }
    }
    return null;
  }

  private updateEnvironment(dt: number): void {
    // Vines gently sway in jungle breeze when unattached
    for (const v of this.vines) {
      v.cooldown = Math.max(0, v.cooldown - dt);
      if (this.monkey.attachedVineId !== v.id) {
        v.idlePhase += dt * 1.9;
        const target = Math.sin(v.idlePhase) * 0.24 - 0.22;
        v.angVel += (target - v.angle) * 4.5 * dt;
        v.angVel *= Math.pow(0.94, dt * 60);
        v.angle += v.angVel * dt;
      }
    }

    // Collapsing branches rattle & fall!
    for (const p of this.platforms) {
      if (p.kind === 'collapsing' && p.collapseTimer > 0 && !p.collapsed) {
        p.collapseTimer -= dt;
        if (p.collapseTimer <= 0) p.collapsed = true;
      } else if (p.collapsed) {
        p.y += 420 * dt;
      }
    }

    // Frond spring anims
    for (const fr of this.fronds) fr.springAnim = Math.max(0, fr.springAnim - dt * 4.2);

    // Moving jungle wildlife hazards (Boars, Crocs, Hornbills!)
    for (const hz of this.hazards) {
      hz.phase += dt * (hz.kind === 'hornbill' ? 2.8 : hz.kind === 'boar' ? 2.4 : 1.7);
      if (hz.kind === 'boar' || hz.kind === 'hornbill') {
        hz.x = hz.baseX + Math.sin(hz.phase) * hz.patrolSpan;
      } else if (hz.kind === 'croc') {
        hz.x = hz.baseX + Math.sin(hz.phase) * hz.patrolSpan;
        hz.y = hz.baseY - Math.max(0, Math.sin(hz.phase * 2.2)) * 34;
      }
    }

    // Callouts & particles
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i]!;
      c.life -= dt;
      c.y -= 36 * dt;
      if (c.life <= 0) this.callouts.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i]!;
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 420 * dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
  }

  private collectBananas(): void {
    const m = this.monkey;
    const cy = m.y - (m.state === 'slide' ? 14 : 24);
    for (const b of this.bananas) {
      if (b.collected) continue;
      if (Math.hypot(b.x - m.x, b.y - cy) <= 36) {
        b.collected = true;
        const val = b.goldenBunch ? 5 : 1;
        this.bananasCollected += val;
        this.bananaCombo += 1;
        this.bananaComboTimer = 2.4;
        const pts = (b.goldenBunch ? 200 : 35) * Math.max(1, this.swingChain);
        this.score += pts;
        this.spawnLeaves(b.x, b.y, b.goldenBunch ? 8 : 4, 0xffd93d);
        if (b.goldenBunch) this.addCallout(b.x, b.y - 20, `GOLDEN BUNCH +${pts}!`, '#ffd93d');
        this.pendingEvents.push({ type: 'banana', x: b.x, y: b.y, combo: this.bananaCombo });
      }
    }
  }

  private checkBounceFronds(): void {
    const m = this.monkey;
    if (m.state === 'swing') return;
    for (const fr of this.fronds) {
      if (Math.abs(m.x - fr.x) <= fr.w * 0.62 && Math.abs(m.y - fr.y) <= 24 && m.vy >= -40) {
        m.vy = BOUNCE_VELOCITY;
        m.vx = Math.max(m.vx, BASE_RUN_SPEED * 1.15);
        m.grounded = false;
        m.state = 'jump';
        m.squashX = 0.76;
        m.squashY = 1.32;
        fr.springAnim = 1;
        this.score += 75;
        this.addCallout(fr.x, fr.y - 40, 'BOING!', '#9cf56e');
        this.spawnLeaves(fr.x, fr.y - 8, 8, 0x6ee755);
        this.pendingEvents.push({ type: 'bounce', x: fr.x, y: fr.y });
      }
    }
  }

  private checkHazardsAndFall(): void {
    const m = this.monkey;
    if (m.y > FALL_PIT_Y) {
      this.triggerCrash('Splashed into the waterfall canyon!');
      return;
    }

    const mHalfW = 14;
    const mHeight = m.state === 'slide' ? 20 : 54;
    const mTop = m.y - mHeight;
    const mBottom = m.y - 4;

    for (const hz of this.hazards) {
      const hx1 = hz.x - hz.w * 0.42;
      const hx2 = hz.x + hz.w * 0.42;
      const hy1 = hz.y - hz.h * 0.42;
      const hy2 = hz.y + hz.h * 0.42;
      if (m.x + mHalfW > hx1 && m.x - mHalfW < hx2 && mBottom > hy1 && mTop < hy2) {
        const msg =
          hz.kind === 'log-overhead'
            ? 'Clipped a low jungle branch! Hold S / Down to slide.'
            : hz.kind === 'boar'
              ? 'Bumped a spiky jungle boar! Jump clean over it.'
              : hz.kind === 'hornbill'
                ? 'Swooped by a jungle hornbill! Slide under or swing high.'
                : 'Snapped by a river crocodile!';
        this.triggerCrash(msg);
        return;
      }
    }
  }

  private triggerCrash(reason: string): void {
    this.alive = false;
    this.failReason = reason;
    this.shakeTimer = 0.35;
    this.monkey.hurtFlash = 0.4;
    this.spawnLeaves(this.monkey.x, this.monkey.y - 20, 14, 0xff8c24);
    this.pendingEvents.push({ type: 'crash', x: this.monkey.x, y: this.monkey.y, label: reason });
  }

  private updateZoneAndCourseGoal(): void {
    for (let i = COURSE_ZONES.length - 1; i >= 0; i--) {
      const z = COURSE_ZONES[i]!;
      if (this.monkey.x >= z.startX) {
        if (this.currentZone !== z.name) {
          this.currentZone = z.name;
          this.pendingEvents.push({ type: 'zone', x: this.monkey.x, y: this.monkey.y, label: z.name });
        }
        break;
      }
    }

    if (this.mode === 'course' && !this.courseCleared && this.monkey.x >= COURSE_FINISH_X) {
      this.courseCleared = true;
      this.alive = false;
      this.score += 1200 + this.bananasCollected * 20;
      this.addCallout(this.monkey.x, this.monkey.y - 60, 'SUN TEMPLE REACHED! +1,200', '#ffd93d');
      this.pendingEvents.push({ type: 'finish', x: this.monkey.x, y: this.monkey.y });
    }
  }

  private addCallout(x: number, y: number, text: string, color: string): void {
    this.callouts.push({ x, y, text, color, life: 1.05, maxLife: 1.05 });
    if (this.callouts.length > 8) this.callouts.shift();
  }

  private spawnLeaves(x: number, y: number, count: number, color: number): void {
    for (let i = 0; i < count; i++) {
      const a = this.rng.range(-Math.PI, 0);
      const sp = this.rng.range(90, 260);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        color,
        size: this.rng.range(4, 8),
        life: 0.55,
        maxLife: 0.55,
      });
    }
  }

  getDistanceM(): number {
    return Math.max(0, Math.round((this.monkey.x - 160) / 28));
  }

  getCourseProgress(): number {
    return Math.max(0, Math.min(1, (this.monkey.x - 160) / (COURSE_FINISH_X - 160)));
  }

  getSummary(): JungleRunSummary {
    return {
      score: Math.round(this.score + this.getDistanceM() * 4),
      bananas: this.bananasCollected,
      distanceM: this.getDistanceM(),
      maxSwingChain: this.maxSwingChain,
      vinesGrabbed: this.vinesGrabbed,
      courseCleared: this.courseCleared,
      durationSec: Math.round(this.elapsedSec),
    };
  }
}
