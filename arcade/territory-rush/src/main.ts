import '@fontsource/chakra-petch/latin-600.css';
import '@fontsource/chakra-petch/latin-700.css';
import '@fontsource/chakra-petch/latin-700-italic.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '@fontsource/ibm-plex-mono/latin-700.css';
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
  shouldPreferCanvasRenderer,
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
let settingsMessage = '';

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
const hudChainBar = document.getElementById('hud-chain-bar')!;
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
  sound.startCorridorHum();
  updateHud(engine);
  renderOverlay();
}

function pauseRun(): void {
  if (lifecycle.getState() !== 'playing') return;
  sound.stopCorridorHum();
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
  sound.startCorridorHum();
  renderOverlay();
}

function finishRun(): void {
  if (!engine) return;
  sound.stopCorridorHum();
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
      if (ev.isSquare) showCaption(`SQUARE LOCK ×2.5 // +${ev.points ?? 0}`);
      else if ((ev.chain ?? 0) >= 2) showCaption(`CHAIN ×${engine?.getChainMultiplier() ?? 1} // +${ev.points ?? 0}`);
    } else if (ev.type === 'blast') {
      sound.playBlast(ev.hazardsDestroyed ?? 1);
      showCaption(`BLAST CAPTURE ×${ev.hazardsDestroyed ?? 1} // SHIELD ACTIVE`);
    } else if (ev.type === 'tier-up' && ev.tier) {
      sound.playTierUp();
      showCaption(`SECTOR ${ev.tier.level} // ${ev.tier.name}`);
    } else if (ev.type === 'death') {
      sound.playDeath();
      showCaption(`SIGNAL LOST // ${ev.reason ?? 'IMPACT'}`);
      finishRun();
    }
  }
}

function updateHud(eng: TerritoryRushEngine): void {
  hudScore.textContent = eng.score.toLocaleString();
  hudChain.textContent = eng.chainCount > 0 ? `×${eng.getChainMultiplier()}` : '×1';
  hudChainBar.style.width = `${Math.max(0, Math.min(100, (eng.chainTimer / 4.5) * 100)).toFixed(1)}%`;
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
      <section class="tr-title-stage menu-screen" aria-label="Territory Rush main menu">
        <div class="tr-title-col">
          <img class="tr-logo-img" src="./logo.svg" alt="Territory Rush" width="440" height="110" />
          <p class="tr-hook">Slice loops down an accelerating corridor. Lock clean Squares (×2.5), detonate enclosed hazards for a shield, and chain before your trail snaps.</p>
          <div class="tr-telemetry">
            <div class="tr-telemetry-item"><span>ENDLESS BEST</span><strong class="gold">${saveData.endlessBest.toLocaleString()}</strong></div>
            <div class="tr-telemetry-item"><span>DAILY (${today})</span><strong class="cyan">${dailyBest.toLocaleString()}</strong></div>
            <div class="tr-telemetry-item"><span>RECORDS</span><strong>${saveData.unlockedAchievements.length}/${TERRITORY_ACHIEVEMENTS.length}</strong></div>
          </div>
          <div class="tr-cta-stack">
            <button class="tr-btn tr-btn--primary" data-action="play-endless">Play Endless Rush</button>
            <button class="tr-btn tr-btn--gold" data-action="play-daily">Daily Seed</button>
          </div>
          <div class="tr-cta-stack">
            <button class="tr-btn tr-btn--sub" data-action="tutorial">How to Play</button>
            <button class="tr-btn tr-btn--sub" data-action="achievements">Achievements</button>
            <button class="tr-btn tr-btn--sub" data-action="settings">Accessibility &amp; Save</button>
          </div>
          <p class="tr-note">Mouse · WASD · Arrows · Drag touch thumbstick · R instant retry. ${LOCAL_STORAGE_WARNING}</p>
        </div>
      </section>
    `;
  } else if (activeModal === 'tutorial') {
    uiRoot.innerHTML = `
      <section class="tr-sheet" aria-label="How to play Territory Rush">
        <h2>Pilot <span>Briefing</span></h2>
        <div class="tr-list">
          <div class="tr-row unlocked"><div><strong>1. Loop &amp; Bank</strong><br><span style="color:var(--muted)">Cross back over your glowing trail to seal territory immediately.</span></div><span class="tr-badge">CORE</span></div>
          <div class="tr-row unlocked"><div><strong>2. Stack All 3 Combos</strong><br><span style="color:var(--muted)">Tight rectangles lock <b>Square ×2.5</b>. Enclosing hazards triggers <b>Blast + Shield</b>. Chain within 4.5s up to <b>×5</b>.</span></div><span class="tr-badge">COMBO</span></div>
          <div class="tr-row unlocked"><div><strong>3. Guard Exposed Trails</strong><br><span style="color:var(--muted)">Patrol Drones slice open trails; amber dashed Laser Gates charge before firing hot crimson beams.</span></div><span class="tr-badge">THREAT</span></div>
        </div>
        <div class="tr-cta-stack">
          <button class="tr-btn tr-btn--primary" data-action="play-endless">Launch Run</button>
          <button class="tr-btn" data-action="menu">Back</button>
        </div>
      </section>
    `;
    saveData.tutorialSeen = true;
    saveManager.save(saveData);
  } else if (activeModal === 'achievements') {
    const items = TERRITORY_ACHIEVEMENTS.map((a) => {
      const ok = saveData.unlockedAchievements.includes(a.id);
      return `<div class="tr-row ${ok ? 'unlocked' : ''}"><div><strong>${a.title}</strong><br><span style="color:var(--muted);font-size:0.78rem">${a.description}</span></div><span class="tr-badge">${ok ? 'UNLOCKED' : a.tier}</span></div>`;
    }).join('');
    uiRoot.innerHTML = `
      <section class="tr-sheet" aria-label="Territory Rush achievements">
        <h2>Pilot <span>Records</span></h2>
        <div class="tr-list">${items}</div>
        <div class="tr-cta-stack"><button class="tr-btn tr-btn--primary" data-action="menu">Back</button></div>
      </section>
    `;
  } else if (activeModal === 'settings') {
    const s = a11y.get();
    uiRoot.innerHTML = `
      <section class="tr-sheet" aria-label="Settings and Accessibility">
        <h2>System <span>Config</span></h2>
        <label class="tr-setting"><span>Mute Audio</span><input type="checkbox" id="set-muted" ${s.muted ? 'checked' : ''}></label>
        <label class="tr-setting"><span>Master Volume (${Math.round(s.volume * 100)}%)</span><input type="range" id="set-vol" min="0" max="1" step="0.05" value="${s.volume}"></label>
        <label class="tr-setting"><span>High Contrast Mode</span><input type="checkbox" id="set-hc" ${s.highContrast ? 'checked' : ''}></label>
        <label class="tr-setting"><span>Reduced Motion</span><input type="checkbox" id="set-rm" ${s.reduceMotion ? 'checked' : ''}></label>
        <label class="tr-setting"><span>Visual Event Captions</span><input type="checkbox" id="set-cap" ${s.visualCaptions ? 'checked' : ''}></label>
        <div class="tr-cta-stack" style="margin-top:1rem">
          <button class="tr-btn tr-btn--sub" data-action="export-save">Export Save</button>
          <button class="tr-btn tr-btn--sub" data-action="import-save">Import Save</button>
          <input type="file" id="import-save-file" accept=".json,application/json" hidden />
          <button class="tr-btn tr-btn--sub" data-action="reset-save">Reset Save</button>
          <button class="tr-btn tr-btn--primary" data-action="menu">Done</button>
        </div>
        ${settingsMessage ? `<p class="tr-note" style="color:var(--emerald)">${settingsMessage}</p>` : ''}
        <p class="tr-note">${LOCAL_STORAGE_WARNING}</p>
      </section>
    `;
  } else if (activeModal === 'paused') {
    uiRoot.innerHTML = `
      <section class="tr-sheet pause-panel" aria-label="Game paused">
        <h2>Sector <span>Hold</span></h2>
        <div class="tr-cta-stack">
          <button class="tr-btn tr-btn--primary" data-action="resume">Resume</button>
          <button class="tr-btn" data-action="restart">Instant Retry (R)</button>
          <button class="tr-btn tr-btn--sub" data-action="menu">Main Title</button>
        </div>
      </section>
    `;
  } else if (activeModal === 'gameover' && engine) {
    const sum = engine.getSummary();
    uiRoot.innerHTML = `
      <section class="tr-sheet gameover-panel" aria-label="Run complete">
        <span class="tr-tag">${lastRunNewBest ? 'NEW PERSONAL BEST' : 'CORRIDOR TERMINATED'} // ${engine.deathReason}</span>
        <h2 style="margin-top:0.35rem">${sum.score.toLocaleString()} <span>PTS</span></h2>
        <div class="tr-stats-row">
          <div class="tr-stat"><span class="tr-tag">CAPTURES</span><span class="tr-num">${sum.captures}</span></div>
          <div class="tr-stat gold"><span class="tr-tag">SQUARES</span><span class="tr-num tr-num--gold">${sum.squareCaptures}</span></div>
          <div class="tr-stat emerald"><span class="tr-tag">BLASTS</span><span class="tr-num">${sum.blastCaptures}</span></div>
          <div class="tr-stat"><span class="tr-tag">MAX CHAIN</span><span class="tr-num">×${sum.maxChain || 1}</span></div>
        </div>
        ${lastRunUnlocks.length ? `<p class="tr-note" style="color:var(--emerald);margin:0 0 0.85rem">Unlocked: ${lastRunUnlocks.join(' · ')}</p>` : ''}
        <div class="tr-cta-stack">
          <button class="tr-btn tr-btn--primary" data-action="restart">Instant Retry (R)</button>
          <button class="tr-btn tr-btn--gold" data-action="play-daily">Daily Seed</button>
          <button class="tr-btn tr-btn--sub" data-action="menu">Title</button>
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
  else if (act === 'settings') { settingsMessage = ''; activeModal = 'settings'; renderOverlay(); }
  else if (act === 'menu') {
    sound.stopCorridorHum();
    lifecycle.transition('menu');
    setAppState('menu');
    activeModal = 'menu';
    renderOverlay();
  } else if (act === 'import-save') {
    (document.getElementById('import-save-file') as HTMLInputElement | null)?.click();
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
  if (el.id === 'import-save-file') {
    const file = el.files?.[0];
    if (!file) return;
    void file.text().then((txt) => {
      const res = saveManager.importJson(txt);
      if (res.ok) {
        saveData = res.data;
        a11y.update(saveData.settings);
        audioBus.setMuted(saveData.settings.muted);
        audioBus.setVolume(saveData.settings.volume);
        syncMuteButton();
        syncHubSummary();
        settingsMessage = 'Backup restored successfully.';
      } else {
        settingsMessage = res.error;
      }
      renderOverlay();
    });
    return;
  }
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
  syncMuteButton();
  saveData.settings = next;
  saveManager.save(saveData);
  renderOverlay();
});

function syncMuteButton(): void {
  const btn = document.getElementById('btn-mute');
  if (btn) btn.textContent = a11y.get().muted ? 'SFX: OFF' : 'SFX: ON';
}
syncMuteButton();

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && (activeModal === 'tutorial' || activeModal === 'achievements' || activeModal === 'settings')) {
    activeModal = 'menu';
    renderOverlay();
  }
});

document.getElementById('btn-pause')?.addEventListener('click', () => {
  if (lifecycle.getState() === 'playing') pauseRun();
  else if (lifecycle.getState() === 'paused') resumeRun();
});
document.getElementById('btn-mute')?.addEventListener('click', () => {
  const next = a11y.update({ muted: !a11y.get().muted });
  audioBus.setMuted(next.muted);
  syncMuteButton();
  saveData.settings = next;
  saveManager.save(saveData);
});
document.getElementById('btn-fullscreen')?.addEventListener('click', () => {
  void integration.toggleFullscreen(appEl);
});
const backLink = document.getElementById('back-to-arcade') as HTMLAnchorElement | null;
if (backLink) backLink.href = FDS_ARCADE_HUB_URL;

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
  } else if (e.pointerType === 'mouse') {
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
stageWrap.addEventListener('pointerleave', () => { mousePointerActive = false; });

function updateMouseWorldCoords(e: PointerEvent): void {
  const canvas = phaserRoot.querySelector('canvas');
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  mouseViewX = ((e.clientX - rect.left) / rect.width) * WORLD_WIDTH;
  mouseViewY = ((e.clientY - rect.top) / rect.height) * VIEW_HEIGHT;
}

lifecycle.bindVisibilityAutoPause(
  () => {
    sound.stopCorridorHum();
    activeModal = 'paused';
    setAppState('paused');
    renderOverlay();
  },
  (hidden) => {
    if (hidden) audioBus.suspend();
    else audioBus.resume();
  },
);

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
  type: shouldPreferCanvasRenderer() ? Phaser.CANVAS : Phaser.AUTO,
  parent: phaserRoot,
  width: WORLD_WIDTH,
  height: VIEW_HEIGHT,
  backgroundColor: '#040710',
  antialias: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: WORLD_WIDTH, height: VIEW_HEIGHT },
  scene: [scene],
});

phaserRoot.dataset.renderer = phaserGame.renderer?.type === Phaser.WEBGL ? 'webgl' : 'canvas';
lifecycle.transition('menu');
setAppState('menu');
renderOverlay();
loadingScreen?.remove();

(window as unknown as Record<string, unknown>).__FDS_TERRITORY_RUSH__ = {
  getState: () => lifecycle.getState(),
  getScore: () => engine?.score ?? 0,
  getPerf: () => perf.snapshot(),
  getRenderer: () => phaserRoot.dataset.renderer,
};
