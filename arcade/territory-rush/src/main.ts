import Phaser from 'phaser';
import {
  AccessibilityManager,
  ArcadeIntegration,
  AudioManager,
  DailyChallengeService,
  FDS_ARCADE_HUB_URL,
  GameLifecycle,
  InputManager,
  LeaderboardClient,
  LOCAL_STORAGE_WARNING,
  PerfMonitor,
} from '@fds/arcade-sdk';
import { GAME_SLUG, GAME_TITLE, VIEW_HEIGHT, WORLD_WIDTH } from './game/constants';
import { createTerritoryAchievements, TERRITORY_ACHIEVEMENTS } from './game/achievements';
import { TerritoryRushEngine, type EngineEvent, type SteerInput } from './game/engine';
import { TerritoryRushScene } from './game/scene';
import { TerritoryAudio } from './game/sound';
import { applyRunToSave, createTerritorySaveManager, type TerritorySaveData } from './game/storage';
import './styles.css';

const saveManager = createTerritorySaveManager();
const loaded = saveManager.load();
let saveData: TerritorySaveData = loaded.data;

const a11y = new AccessibilityManager(saveData.settings);
a11y.applyDomClasses();

const audioBus = new AudioManager();
audioBus.setMuted(saveData.settings.muted);
audioBus.setVolume(saveData.settings.volume);
const sound = new TerritoryAudio(audioBus);

const dailySvc = new DailyChallengeService(GAME_SLUG, '1.0');
const achievements = createTerritoryAchievements();
const leaderboard = new LeaderboardClient(GAME_SLUG);
const integration = new ArcadeIntegration(GAME_SLUG, GAME_TITLE);
const perf = new PerfMonitor();
const lifecycle = new GameLifecycle(60);
const input = new InputManager();
input.attach(window);

let engine: TerritoryRushEngine | null = null;
let sceneRef: TerritoryRushScene | null = null;
let currentMode: 'endless' | 'daily' = 'endless';
let activeModal: 'menu' | 'tutorial' | 'achievements' | 'settings' | 'paused' | 'gameover' | null = 'menu';
let lastRunNewBest = false;
let lastRunUnlocks: string[] = [];

// Touch floating thumbstick state
let touchId: number | null = null;
let touchOriginX = 0;
let touchOriginY = 0;
let mousePointerActive = false;
let mouseViewX = WORLD_WIDTH * 0.5;
let mouseViewY = VIEW_HEIGHT * 0.5;

const appEl = document.getElementById('app')!;
const uiRoot = document.getElementById('ui-root')!;
const phaserRoot = document.getElementById('phaser-root')!;
const hudScore = document.getElementById('hud-score')!;
const hudChain = document.getElementById('hud-chain')!;
const hudTier = document.getElementById('hud-tier')!;
const captionBanner = document.getElementById('caption-banner')!;
const thumbEl = document.getElementById('thumbstick')!;
const thumbKnob = document.getElementById('thumbstick-knob')!;
const loadingScreen = document.getElementById('loading-screen');

let captionTimeout: number | null = null;
function showCaption(text: string): void {
  if (!a11y.get().visualCaptions) return;
  captionBanner.textContent = text;
  captionBanner.classList.add('visible');
  if (captionTimeout !== null) window.clearTimeout(captionTimeout);
  captionTimeout = window.setTimeout(() => captionBanner.classList.remove('visible'), 1600);
}

function setAppState(state: string): void {
  appEl.setAttribute('data-state', state);
}

function syncHubSummary(): void {
  integration.publishHubSummary({
    bestScore: saveData.endlessBest,
    bestLabel: `${saveData.endlessBest.toLocaleString()} pts`,
    runs: saveData.career.runs,
    achievementsUnlocked: saveData.unlockedAchievements.length,
    achievementsTotal: TERRITORY_ACHIEVEMENTS.length,
  });
}
syncHubSummary();

function startRun(mode: 'endless' | 'daily'): void {
  audioBus.unlock();
  sound.playClick();
  currentMode = mode;
  const seed = mode === 'daily' ? dailySvc.getSeed() : `tr-endless-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  engine = new TerritoryRushEngine({ mode, seed });
  sceneRef?.clearEffects();
  activeModal = null;
  lastRunNewBest = false;
  lastRunUnlocks = [];
  lifecycle.transition('playing');
  setAppState('playing');
  updateHud(engine);
  renderOverlay();
}

function pauseRun(): void {
  if (lifecycle.getState() !== 'playing') return;
  lifecycle.transition('paused');
  setAppState('paused');
  activeModal = 'paused';
  renderOverlay();
}

function resumeRun(): void {
  if (lifecycle.getState() !== 'paused') return;
  sound.playClick();
  activeModal = null;
  lifecycle.transition('playing');
  setAppState('playing');
  renderOverlay();
}

function finishRun(): void {
  if (!engine) return;
  lifecycle.transition('gameover');
  setAppState('gameover');
  const summary = engine.getSummary();
  const dateKey = dailySvc.getDateKey();
  const applied = applyRunToSave(saveData, summary, dateKey);
  const evalAch = achievements.evaluate(applied.next.unlockedAchievements, {
    run: summary,
    career: applied.next.career,
  });
  applied.next.unlockedAchievements = evalAch.allUnlocked;
  saveData = applied.next;
  saveManager.save(saveData);
  leaderboard.recordLocalScore(summary.mode, summary.score, `Tier ${summary.highestTier} · ${summary.captures} locks`);
  syncHubSummary();
  lastRunNewBest = applied.isNewBest;
  lastRunUnlocks = evalAch.newlyUnlocked.map((a) => a.title);
  activeModal = 'gameover';
  renderOverlay();
}

function handleEngineEvents(events: EngineEvent[]): void {
  for (const ev of events) {
    if (ev.type === 'capture') {
      sound.playCapture(ev.chain ?? 1, Boolean(ev.isSquare));
      if (ev.isSquare) showCaption(`SQUARE LOCK ×2.5 · +${ev.points ?? 0}`);
      else if ((ev.chain ?? 0) >= 2) showCaption(`CHAIN ×${engine?.getChainMultiplier() ?? 1} · +${ev.points ?? 0}`);
    } else if (ev.type === 'blast') {
      sound.playBlast(ev.hazardsDestroyed ?? 1);
      showCaption(`BLAST CAPTURE ×${ev.hazardsDestroyed ?? 1} · SHIELD ACTIVE`);
    } else if (ev.type === 'tier-up' && ev.tier) {
      sound.playTierUp();
      showCaption(`SECTOR ${ev.tier.level} — ${ev.tier.name}`);
    } else if (ev.type === 'death') {
      sound.playDeath();
      showCaption(`RUN ENDED: ${ev.reason ?? 'IMPACT'}`);
      finishRun();
    }
  }
}

function updateHud(eng: TerritoryRushEngine): void {
  hudScore.textContent = eng.score.toLocaleString();
  hudChain.textContent = eng.chainCount > 0 ? `×${eng.getChainMultiplier()} (${eng.chainTimer.toFixed(1)}s)` : '×1';
  hudTier.textContent = `T${eng.tier.level} ${eng.tier.name}`;
}

function pollSteerInput(): SteerInput {
  const snap = input.poll();
  if (snap.pausePressed) {
    if (lifecycle.getState() === 'playing') pauseRun();
    else if (lifecycle.getState() === 'paused') resumeRun();
  }
  if (snap.retryPressed && (lifecycle.getState() === 'playing' || lifecycle.getState() === 'paused' || lifecycle.getState() === 'gameover')) {
    startRun(currentMode);
  }
  return {
    moveX: snap.move.x,
    moveY: snap.move.y,
    pointerActive: mousePointerActive && snap.move.x === 0 && snap.move.y === 0,
    pointerViewX: mouseViewX,
    pointerViewY: mouseViewY,
  };
}

function renderOverlay(): void {
  if (!activeModal) {
    uiRoot.innerHTML = '';
    return;
  }

  if (activeModal === 'menu') {
    const today = dailySvc.getDateKey();
    const dailyBest = saveData.dailyBest[today] ?? 0;
    uiRoot.innerHTML = `
      <section class="panel menu-screen" aria-label="Territory Rush main menu">
        <p class="kicker">FDS ARCADE · ORIGINAL REFLEX STRATEGY</p>
        <h1 class="title-hero">TERRITORY <span>RUSH</span></h1>
        <p class="subtitle">Carve glowing energy loops through an endless neon corridor. Lock clean squares for 2.5× bonus, enclose hazards to blast them for a brief shield, and chain captures before your trail is severed.</p>
        <div class="stats-grid">
          <div class="stat-box"><div class="hud-label">Endless Best</div><div class="hud-val gold">${saveData.endlessBest.toLocaleString()}</div></div>
          <div class="stat-box"><div class="hud-label">Daily (${today})</div><div class="hud-val emerald">${dailyBest.toLocaleString()}</div></div>
          <div class="stat-box"><div class="hud-label">Achievements</div><div class="hud-val">${saveData.unlockedAchievements.length}/${TERRITORY_ACHIEVEMENTS.length}</div></div>
        </div>
        <div class="combo-legend">
          <div class="combo-card sq"><strong>SQUARE CAPTURE ×2.5</strong>Draw crisp rectangular loops for high-efficiency multipliers.</div>
          <div class="combo-card bl"><strong>BLAST CAPTURE + SHIELD</strong>Enclose drones, obstacles, or laser pylons to detonate them.</div>
          <div class="combo-card ch"><strong>CHAIN CAPTURE ×5</strong>Close another loop within 4.5s to escalate your combo.</div>
        </div>
        <div class="btn-row">
          <button class="btn btn-primary" data-action="play-endless">Play Endless Rush</button>
          <button class="btn btn-gold" data-action="play-daily">Daily Challenge</button>
          <button class="btn" data-action="tutorial">How to Play</button>
          <button class="btn" data-action="achievements">Achievements</button>
          <button class="btn" data-action="settings">Accessibility &amp; Save</button>
        </div>
        <p class="notice-small">Desktop: Mouse steer, WASD, or Arrow keys · R instant retry · Esc pause. Mobile: Drag anywhere for floating thumbstick. ${LOCAL_STORAGE_WARNING}</p>
      </section>
    `;
  } else if (activeModal === 'tutorial') {
    uiRoot.innerHTML = `
      <section class="panel" aria-label="How to play Territory Rush">
        <p class="kicker">PILOT BRIEFING · 3-STEP TUTORIAL</p>
        <h2 class="title-hero" style="font-size:1.85rem">HOW TO <span>LOCK SECTORS</span></h2>
        <div class="ach-list">
          <div class="ach-item unlocked"><div><strong>1. Steer &amp; Loop</strong><br><span class="subtitle" style="margin:0">Move with Mouse, WASD/Arrows, or touch thumbstick. Cross back over your cyan trail to bank territory instantly.</span></div><span class="ach-badge">CORE</span></div>
          <div class="ach-item unlocked"><div><strong>2. Stack All Three Combos</strong><br><span class="subtitle" style="margin:0">Tight boxes trigger <b>Square ×2.5</b>. Trapping hazards triggers <b>Blast Capture</b> (+250 each + 1.85s shield). Repeat within 4.5s for up to <b>Chain ×5</b>.</span></div><span class="ach-badge">SCORING</span></div>
          <div class="ach-item unlocked"><div><strong>3. Protect Your Exposed Trail</strong><br><span class="subtitle" style="margin:0">Patrol Drones cut exposed trails! Watch Laser Gates charge (amber dashed beam) before firing hot magenta plasma.</span></div><span class="ach-badge">SURVIVAL</span></div>
        </div>
        <div class="btn-row">
          <button class="btn btn-primary" data-action="play-endless">Launch Endless Rush</button>
          <button class="btn" data-action="menu">Back to Menu</button>
        </div>
      </section>
    `;
    saveData.tutorialSeen = true;
    saveManager.save(saveData);
  } else if (activeModal === 'achievements') {
    const items = TERRITORY_ACHIEVEMENTS.map((a) => {
      const ok = saveData.unlockedAchievements.includes(a.id);
      return `<div class="ach-item ${ok ? 'unlocked' : ''}"><div><strong>${a.title}</strong><br><span style="color:var(--muted);font-size:0.78rem">${a.description}</span></div><span class="ach-badge">${ok ? 'UNLOCKED' : a.tier}</span></div>`;
    }).join('');
    uiRoot.innerHTML = `
      <section class="panel" aria-label="Territory Rush achievements">
        <p class="kicker">PILOT RECORDS · ${saveData.unlockedAchievements.length}/${TERRITORY_ACHIEVEMENTS.length} UNLOCKED</p>
        <h2 class="title-hero" style="font-size:1.8rem">ACHIEVE<span>MENTS</span></h2>
        <div class="ach-list">${items}</div>
        <p class="notice-small">Public competitive leaderboards are security-gated until server-side validation is deployed. Personal bests stay local.</p>
        <div class="btn-row"><button class="btn btn-primary" data-action="menu">Back to Menu</button></div>
      </section>
    `;
  } else if (activeModal === 'settings') {
    const s = a11y.get();
    uiRoot.innerHTML = `
      <section class="panel" aria-label="Settings and Accessibility">
        <p class="kicker">ACCESSIBILITY &amp; LOCAL DATA</p>
        <h2 class="title-hero" style="font-size:1.75rem">SETTINGS</h2>
        <label class="setting-row"><span>Mute Audio</span><input type="checkbox" id="set-muted" ${s.muted ? 'checked' : ''}></label>
        <label class="setting-row"><span>Master Volume (${Math.round(s.volume * 100)}%)</span><input type="range" id="set-vol" min="0" max="1" step="0.05" value="${s.volume}"></label>
        <label class="setting-row"><span>High Contrast Mode</span><input type="checkbox" id="set-hc" ${s.highContrast ? 'checked' : ''}></label>
        <label class="setting-row"><span>Reduced Motion (No Screen Shake)</span><input type="checkbox" id="set-rm" ${s.reduceMotion ? 'checked' : ''}></label>
        <label class="setting-row"><span>Visual Event Captions</span><input type="checkbox" id="set-cap" ${s.visualCaptions ? 'checked' : ''}></label>
        <div class="btn-row">
          <button class="btn" data-action="export-save">Export Save JSON</button>
          <button class="btn" data-action="reset-save">Reset Local Save</button>
          <button class="btn btn-primary" data-action="menu">Done</button>
        </div>
        <p class="notice-small">${LOCAL_STORAGE_WARNING}</p>
      </section>
    `;
  } else if (activeModal === 'paused') {
    uiRoot.innerHTML = `
      <section class="panel pause-panel" aria-label="Game paused">
        <p class="kicker">SIMULATION PAUSED</p>
        <h2 class="title-hero" style="font-size:2rem">SECTOR <span>HOLD</span></h2>
        <div class="btn-row">
          <button class="btn btn-primary" data-action="resume">Resume Run</button>
          <button class="btn" data-action="restart">Instant Restart (R)</button>
          <button class="btn" data-action="menu">Main Menu</button>
        </div>
      </section>
    `;
  } else if (activeModal === 'gameover' && engine) {
    const sum = engine.getSummary();
    uiRoot.innerHTML = `
      <section class="panel gameover-panel" aria-label="Run complete">
        <p class="kicker">${lastRunNewBest ? 'NEW PERSONAL RECORD!' : 'SECTOR TERMINATED'} · ${engine.deathReason}</p>
        <h2 class="title-hero" style="font-size:2.1rem">${sum.score.toLocaleString()} <span>PTS</span></h2>
        <div class="stats-grid">
          <div class="stat-box"><div class="hud-label">Captures</div><div class="hud-val">${sum.captures}</div></div>
          <div class="stat-box"><div class="hud-label">Squares</div><div class="hud-val gold">${sum.squareCaptures}</div></div>
          <div class="stat-box"><div class="hud-label">Blasts</div><div class="hud-val emerald">${sum.blastCaptures}</div></div>
          <div class="stat-box"><div class="hud-label">Peak Chain</div><div class="hud-val">×${sum.maxChain || 1}</div></div>
        </div>
        ${lastRunUnlocks.length ? `<p class="notice-small" style="color:var(--emerald)">Unlocked: ${lastRunUnlocks.join(' · ')}</p>` : ''}
        <div class="btn-row">
          <button class="btn btn-primary" data-action="restart">Instant Retry (R)</button>
          <button class="btn btn-gold" data-action="play-daily">Daily Challenge</button>
          <button class="btn" data-action="menu">Main Menu</button>
        </div>
      </section>
    `;
  }
}

uiRoot.addEventListener('click', (ev) => {
  const btn = (ev.target as HTMLElement).closest<HTMLElement>('[data-action]');
  if (!btn) return;
  const act = btn.dataset.action;
  if (act === 'play-endless') startRun('endless');
  else if (act === 'play-daily') startRun('daily');
  else if (act === 'restart') startRun(currentMode);
  else if (act === 'resume') resumeRun();
  else if (act === 'tutorial') { activeModal = 'tutorial'; renderOverlay(); }
  else if (act === 'achievements') { activeModal = 'achievements'; renderOverlay(); }
  else if (act === 'settings') { activeModal = 'settings'; renderOverlay(); }
  else if (act === 'menu') {
    lifecycle.transition('menu');
    setAppState('menu');
    activeModal = 'menu';
    renderOverlay();
  } else if (act === 'export-save') {
    const blob = new Blob([saveManager.exportJson(saveData)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'territory-rush-save.json';
    a.click();
    URL.revokeObjectURL(a.href);
  } else if (act === 'reset-save') {
    saveManager.clear();
    saveData = saveManager.load().data;
    syncHubSummary();
    renderOverlay();
  }
});

uiRoot.addEventListener('change', (ev) => {
  const el = ev.target as HTMLInputElement;
  if (!el.id.startsWith('set-')) return;
  const next = a11y.update({
    muted: (document.getElementById('set-muted') as HTMLInputElement | null)?.checked ?? a11y.get().muted,
    volume: Number((document.getElementById('set-vol') as HTMLInputElement | null)?.value ?? a11y.get().volume),
    highContrast: (document.getElementById('set-hc') as HTMLInputElement | null)?.checked ?? a11y.get().highContrast,
    reduceMotion: (document.getElementById('set-rm') as HTMLInputElement | null)?.checked ?? a11y.get().reduceMotion,
    visualCaptions: (document.getElementById('set-cap') as HTMLInputElement | null)?.checked ?? a11y.get().visualCaptions,
  });
  audioBus.setMuted(next.muted);
  audioBus.setVolume(next.volume);
  saveData.settings = next;
  saveManager.save(saveData);
  renderOverlay();
});

// Top bar controls
document.getElementById('btn-pause')?.addEventListener('click', () => {
  if (lifecycle.getState() === 'playing') pauseRun();
  else if (lifecycle.getState() === 'paused') resumeRun();
});
document.getElementById('btn-mute')?.addEventListener('click', (e) => {
  const next = a11y.update({ muted: !a11y.get().muted });
  audioBus.setMuted(next.muted);
  saveData.settings = next;
  saveManager.save(saveData);
  (e.currentTarget as HTMLButtonElement).textContent = next.muted ? 'Audio: OFF' : 'Audio: ON';
});
document.getElementById('btn-fullscreen')?.addEventListener('click', () => {
  void integration.toggleFullscreen(appEl);
});
const backLink = document.getElementById('back-to-arcade') as HTMLAnchorElement | null;
if (backLink) backLink.href = FDS_ARCADE_HUB_URL;

// Desktop mouse steer + mobile floating virtual thumbstick
const stageWrap = document.getElementById('stage-wrap')!;
stageWrap.addEventListener('pointerdown', (e) => {
  if (lifecycle.getState() !== 'playing') return;
  audioBus.unlock();
  if (e.pointerType === 'touch') {
    touchId = e.pointerId;
    const rect = stageWrap.getBoundingClientRect();
    touchOriginX = e.clientX - rect.left;
    touchOriginY = e.clientY - rect.top;
    thumbEl.style.left = `${touchOriginX}px`;
    thumbEl.style.top = `${touchOriginY}px`;
    thumbKnob.style.transform = 'translate(-50%, -50%)';
    thumbEl.classList.add('active');
    input.setTouchVector(0, 0);
  } else {
    mousePointerActive = true;
    updateMouseWorldCoords(e);
  }
});

stageWrap.addEventListener('pointermove', (e) => {
  if (lifecycle.getState() !== 'playing') return;
  if (e.pointerType === 'touch' && e.pointerId === touchId) {
    const rect = stageWrap.getBoundingClientRect();
    const dx = e.clientX - rect.left - touchOriginX;
    const dy = e.clientY - rect.top - touchOriginY;
    const maxR = 46;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(maxR, dist);
    const nx = dist > 1 ? dx / dist : 0;
    const ny = dist > 1 ? dy / dist : 0;
    thumbKnob.style.transform = `translate(calc(-50% + ${nx * clampedDist}px), calc(-50% + ${ny * clampedDist}px))`;
    input.setTouchVector((nx * clampedDist) / maxR, (ny * clampedDist) / maxR);
  } else if (e.pointerType === 'mouse' && (e.buttons > 0 || mousePointerActive)) {
    mousePointerActive = true;
    updateMouseWorldCoords(e);
  }
});

const releaseTouch = (e: PointerEvent) => {
  if (e.pointerId === touchId) {
    touchId = null;
    thumbEl.classList.remove('active');
    input.setTouchVector(0, 0);
  }
};
stageWrap.addEventListener('pointerup', releaseTouch);
stageWrap.addEventListener('pointercancel', releaseTouch);
stageWrap.addEventListener('pointerleave', () => {
  mousePointerActive = false;
});

function updateMouseWorldCoords(e: PointerEvent): void {
  const canvas = phaserRoot.querySelector('canvas');
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  mouseViewX = ((e.clientX - rect.left) / rect.width) * WORLD_WIDTH;
  mouseViewY = ((e.clientY - rect.top) / rect.height) * VIEW_HEIGHT;
}

lifecycle.bindVisibilityAutoPause(() => {
  activeModal = 'paused';
  setAppState('paused');
  renderOverlay();
});

// Boot Phaser 3 (WebGL with automatic Canvas fallback)
const scene = new TerritoryRushScene({
  getEngine: () => engine,
  getInput: pollSteerInput,
  getAccessibility: () => a11y.get(),
  lifecycle,
  perf,
  onEngineEvents: handleEngineEvents,
  onHudTick: updateHud,
});
sceneRef = scene;

const phaserGame = new Phaser.Game({
  type: Phaser.AUTO,
  parent: phaserRoot,
  width: WORLD_WIDTH,
  height: VIEW_HEIGHT,
  backgroundColor: '#050811',
  antialias: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: WORLD_WIDTH,
    height: VIEW_HEIGHT,
  },
  scene: [scene],
});

phaserRoot.dataset.renderer = phaserGame.renderer?.type === Phaser.WEBGL ? 'webgl' : 'canvas';
lifecycle.transition('menu');
setAppState('menu');
renderOverlay();
loadingScreen?.remove();

// Expose read-only diagnostics hook for automated Playwright QA & profiling
(window as unknown as Record<string, unknown>).__FDS_TERRITORY_RUSH__ = {
  getState: () => lifecycle.getState(),
  getScore: () => engine?.score ?? 0,
  getPerf: () => perf.snapshot(),
  getRenderer: () => phaserRoot.dataset.renderer,
};
