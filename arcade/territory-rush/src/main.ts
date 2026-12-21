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
  BetaAnalyticsClient,
  createFeedbackDraft,
  DailyChallengeService,
  ensureFeedbackStyles,
  FDS_ARCADE_HUB_URL,
  GameLifecycle,
  handleFeedbackInteraction,
  InputManager,
  LeaderboardClient,
  LOCAL_STORAGE_WARNING,
  PerfMonitor,
  renderFeedbackModalHtml,
  shouldPreferCanvasRenderer,
} from '@fds/arcade-sdk';
import { GAME_SLUG, GAME_TITLE, VIEW_HEIGHT, WORLD_WIDTH } from './game/constants';
import { createTerritoryAchievements, TERRITORY_ACHIEVEMENTS } from './game/achievements';
import {
  TerritoryGridEngine,
  type CardinalDir,
  type GridEvent,
  type GridSteerInput,
} from './game/gridEngine';
import { TerritoryRushScene } from './game/scene';
import { TerritoryAudio } from './game/sound';
import { applyRunToSave, createTerritorySaveManager, type TerritorySaveData } from './game/storage';
import './styles.css';

const saveManager = createTerritorySaveManager();
let saveData: TerritorySaveData = saveManager.load().data;

const a11y = new AccessibilityManager(saveData.settings);
a11y.applyDomClasses();

const audioBus = new AudioManager();
audioBus.setMuted(saveData.settings.muted);
audioBus.setVolume(saveData.settings.volume);
const sound = new TerritoryAudio(audioBus);

const dailySvc = new DailyChallengeService(GAME_SLUG, '2.0');
const achievements = createTerritoryAchievements();
const leaderboard = new LeaderboardClient(GAME_SLUG);
const integration = new ArcadeIntegration(GAME_SLUG, GAME_TITLE);
const beta = new BetaAnalyticsClient(GAME_SLUG, GAME_TITLE);
ensureFeedbackStyles();
const perf = new PerfMonitor();
const lifecycle = new GameLifecycle(60);
const input = new InputManager();
input.attach(window);

let engine: TerritoryGridEngine | null = null;
let sceneRef: TerritoryRushScene | null = null;
let currentMode: 'endless' | 'daily' = 'endless';
let activeModal: 'menu' | 'tutorial' | 'achievements' | 'settings' | 'feedback' | 'paused' | 'gameover' | null = 'menu';
let feedbackBackTarget: 'menu' | 'gameover' = 'menu';
let feedbackDraft = createFeedbackDraft();
let hasLaunchedOnce = false;
let lastRunNewBest = false;
let lastRunUnlocks: string[] = [];
let settingsMessage = '';

// Crisp cardinal direction tracking + swipe support
let queuedTapDir: CardinalDir | null = null;
let lastHeldDir: CardinalDir | null = null;
let swipeDir: CardinalDir | null = null;
let touchBoost = false;
let touchId: number | null = null;
let touchOriginX = 0;
let touchOriginY = 0;

const appEl = document.getElementById('app')!;
const uiRoot = document.getElementById('ui-root')!;
const phaserRoot = document.getElementById('phaser-root')!;
const hudScore = document.getElementById('hud-score')!;
const hudClaim = document.getElementById('hud-chain')!;
const hudClaimBar = document.getElementById('hud-chain-bar')!;
const hudTier = document.getElementById('hud-tier')!;
const captionBanner = document.getElementById('caption-banner')!;
const thumbEl = document.getElementById('thumbstick')!;
const thumbKnob = document.getElementById('thumbstick-knob')!;
const loadingScreen = document.getElementById('loading-screen');

let captionTimer: number | null = null;
function showCaption(text: string): void {
  if (!a11y.get().visualCaptions) return;
  captionBanner.textContent = text;
  captionBanner.classList.add('visible');
  if (captionTimer !== null) window.clearTimeout(captionTimer);
  captionTimer = window.setTimeout(() => captionBanner.classList.remove('visible'), 1700);
}

let phaserGameRef: Phaser.Game | null = null;

function setAppState(state: string): void {
  appEl.setAttribute('data-state', state);
  requestAnimationFrame(() => {
    phaserGameRef?.scale?.refresh();
  });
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

function syncMuteButton(): void {
  const btn = document.getElementById('btn-mute');
  if (btn) btn.textContent = a11y.get().muted ? 'SFX: OFF' : 'SFX: ON';
}
syncMuteButton();

function startRun(mode: 'endless' | 'daily', isRetry = false): void {
  audioBus.unlock();
  sound.playClick();
  (document.activeElement as HTMLElement | null)?.blur?.();
  if (isRetry && hasLaunchedOnce) beta.trackRetry();
  else {
    hasLaunchedOnce = true;
    beta.trackLaunch();
  }
  currentMode = mode;
  const seed = mode === 'daily' ? dailySvc.getSeed() : `tr-grid-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  engine = new TerritoryGridEngine({ mode, seed });
  sceneRef?.clearEffects();
  queuedTapDir = null;
  lastHeldDir = null;
  swipeDir = null;
  touchBoost = false;
  activeModal = null;
  lastRunNewBest = false;
  lastRunUnlocks = [];
  lifecycle.transition('playing');
  setAppState('playing');
  sound.startCorridorHum();
  updateHud(engine);
  renderOverlay();
  const isTouchUi = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  showCaption(
    isTouchUi
      ? 'DRAG ANYWHERE TO STEER · FAR DRAG TO BOOST · CLAIM 75% TO CLEAR SECTOR 1'
      : 'CARVE FROM THE CYAN BORDER · CLAIM 75% TO CLEAR SECTOR 1',
  );
}

function clearTouchStick(): void {
  touchId = null;
  swipeDir = null;
  touchBoost = false;
  thumbEl.classList.remove('active');
}

function pauseRun(): void {
  if (lifecycle.getState() !== 'playing') return;
  clearTouchStick();
  queuedTapDir = null;
  lastHeldDir = null;
  input.clearTransient();
  sound.stopCorridorHum();
  lifecycle.transition('paused');
  setAppState('paused');
  activeModal = 'paused';
  renderOverlay();
}

function resumeRun(): void {
  if (lifecycle.getState() !== 'paused') return;
  sound.playClick();
  queuedTapDir = null;
  lastHeldDir = null;
  input.clearTransient();
  activeModal = null;
  lifecycle.transition('playing');
  setAppState('playing');
  sound.startCorridorHum();
  renderOverlay();
}

function finishRun(): void {
  if (!engine) return;
  clearTouchStick();
  sound.stopCorridorHum();
  lifecycle.transition('gameover');
  setAppState('gameover');
  const summary = engine.getSummary();
  beta.trackSessionComplete(summary.durationSec, summary.highestTier >= 2);
  const dateKey = dailySvc.getDateKey();
  const applied = applyRunToSave(saveData, summary, dateKey);
  const evalAch = achievements.evaluate(applied.next.unlockedAchievements, {
    run: summary,
    career: applied.next.career,
  });
  applied.next.unlockedAchievements = evalAch.allUnlocked;
  saveData = applied.next;
  saveManager.save(saveData);
  leaderboard.recordLocalScore(summary.mode, summary.score, `Sector ${summary.highestTier} · ${summary.captures} claims`);
  syncHubSummary();
  lastRunNewBest = applied.isNewBest;
  lastRunUnlocks = evalAch.newlyUnlocked.map((a) => a.title);
  activeModal = 'gameover';
  renderOverlay();
}

function handleEngineEvents(events: GridEvent[]): void {
  for (const ev of events) {
    if (ev.type === 'claim') {
      sound.playCapture(ev.chain ?? 1, Boolean(ev.isSquare || ev.isMega));
      if (ev.isMega) showCaption(`MEGA SLICE +${ev.deltaPercent}% // +${ev.points}`);
    } else if (ev.type === 'trap-kill') {
      sound.playBlast(1);
      showCaption('ENEMY TRAPPED & SHATTERED! +500');
    } else if (ev.type === 'freeze') {
      sound.playTierUp();
      showCaption('FREEZE CORE CAPTURED — 4.5s OVERDRIVE!');
    } else if (ev.type === 'sector-clear' && ev.sector) {
      sound.playTierUp();
      showCaption(`SECTOR ${ev.sector.level} CLEARED! +1 SHIELD`);
    } else if (ev.type === 'hit') {
      sound.playDeath();
      showCaption(`SHIELD BREACHED (${ev.reason ?? 'IMPACT'}) — SNAPPED TO SAFE BORDER`);
    } else if (ev.type === 'death') {
      sound.playDeath();
      showCaption(`RUN OVER // ${ev.reason ?? 'IMPACT'}`);
      finishRun();
    }
  }
}

function updateHud(eng: TerritoryGridEngine): void {
  const shieldIcons = '◆'.repeat(eng.shields) + '◇'.repeat(Math.max(0, 3 - eng.shields));
  hudScore.textContent = `${eng.score.toLocaleString()}  ${shieldIcons}`;
  const pct = Math.min(100, eng.claimedPercent);
  hudClaim.textContent = `${pct.toFixed(1)}% / ${eng.sector.targetPercent}%`;
  hudClaimBar.style.width = `${Math.min(100, (pct / eng.sector.targetPercent) * 100).toFixed(1)}%`;
  const status = eng.freezeTimer > 0 ? `FROZEN ${eng.freezeTimer.toFixed(1)}s` : eng.chainCount >= 2 ? `CHAIN ×${eng.getChainMultiplier()}` : `S${eng.sector.level} ${eng.sector.name}`;
  hudTier.textContent = status;
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && (activeModal === 'tutorial' || activeModal === 'achievements' || activeModal === 'settings' || activeModal === 'feedback')) {
    activeModal = activeModal === 'feedback' ? feedbackBackTarget : 'menu';
    renderOverlay();
    return;
  }
  if (lifecycle.getState() !== 'playing') return;
  if (e.repeat) return;
  const map: Record<string, CardinalDir> = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
  };
  const d = map[e.code];
  if (d) {
    queuedTapDir = d;
    lastHeldDir = d;
  }
});

function pollShortcuts(): void {
  const snap = input.poll();
  if (snap.pausePressed) {
    if (lifecycle.getState() === 'playing') pauseRun();
    else if (lifecycle.getState() === 'paused') resumeRun();
  }
  if (
    snap.retryPressed &&
    (lifecycle.getState() === 'playing' || lifecycle.getState() === 'paused' || lifecycle.getState() === 'gameover') &&
    activeModal !== 'feedback'
  ) {
    startRun(currentMode, true);
  }
}

function pollGridInput(): GridSteerInput {
  let held: CardinalDir | null = null;
  const up = input.isKeyDown('ArrowUp') || input.isKeyDown('KeyW');
  const down = input.isKeyDown('ArrowDown') || input.isKeyDown('KeyS');
  const left = input.isKeyDown('ArrowLeft') || input.isKeyDown('KeyA');
  const right = input.isKeyDown('ArrowRight') || input.isKeyDown('KeyD');

  if (lastHeldDir === 'up' && up) held = 'up';
  else if (lastHeldDir === 'down' && down) held = 'down';
  else if (lastHeldDir === 'left' && left) held = 'left';
  else if (lastHeldDir === 'right' && right) held = 'right';
  else if (up) held = 'up';
  else if (down) held = 'down';
  else if (left) held = 'left';
  else if (right) held = 'right';
  else if (swipeDir) held = swipeDir;

  const tap = queuedTapDir;
  queuedTapDir = null;
  const boost = input.isKeyDown('ShiftLeft') || input.isKeyDown('ShiftRight') || input.isKeyDown('Space') || touchBoost;
  return { dir: held, tapDir: tap, boost };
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
          <div class="fds-beta-pill">PUBLIC BETA — HELP SHAPE THE GAME</div>
          <img class="tr-logo-img" src="./logo.svg" alt="Territory Rush" width="440" height="110" />
          <p class="tr-hook">Leave your glowing cyan safe rail, carve clean flood-fill territory, trap enemies &amp; Freeze Cores inside your cuts, and claim 75% to clear each sector.</p>
          <div class="tr-telemetry">
            <div class="tr-telemetry-item"><span>BEST SCORE</span><strong class="gold">${saveData.endlessBest.toLocaleString()}</strong></div>
            <div class="tr-telemetry-item"><span>DAILY (${today})</span><strong class="cyan">${dailyBest.toLocaleString()}</strong></div>
            <div class="tr-telemetry-item"><span>RECORDS</span><strong>${saveData.unlockedAchievements.length}/${TERRITORY_ACHIEVEMENTS.length}</strong></div>
          </div>
          <div class="tr-cta-stack">
            <button class="tr-btn tr-btn--primary" data-action="play-endless">Play Sector Run</button>
            <button class="tr-btn tr-btn--gold" data-action="play-daily">Daily Seed</button>
          </div>
          <div class="tr-cta-stack">
            <button class="tr-btn tr-btn--sub" data-action="feedback">Beta Feedback</button>
            <button class="tr-btn tr-btn--sub" data-action="tutorial">How to Play</button>
            <button class="tr-btn tr-btn--sub" data-action="achievements">Achievements</button>
            <button class="tr-btn tr-btn--sub" data-action="settings">Accessibility &amp; Save</button>
          </div>
          <p class="tr-note">WASD / Arrows steer · Shift / Space Boost · Swipe on touch · 3 Shields · R instant retry.</p>
        </div>
      </section>
    `;
  } else if (activeModal === 'tutorial') {
    uiRoot.innerHTML = `
      <section class="tr-sheet" aria-label="How to play Territory Rush">
        <h2>Conquest <span>Briefing</span></h2>
        <div class="tr-list">
          <div class="tr-list-item"><strong>Safe Cyan Territory:</strong> You are safe on your glowing cyan territory and stop cleanly when releasing keys.</div>
          <div class="tr-list-item"><strong>Gold Carving Trail:</strong> Step into dark unclaimed space to cut a gold trail. Re-enter ANY cyan edge to flood-fill the smaller side!</div>
          <div class="tr-list-item"><strong>Trap Shatter &amp; Freeze Cores:</strong> Enclose enemies inside your claimed cut to shatter them (+500), or enclose Golden Cores for 4.5s Time Freeze!</div>
          <div class="tr-list-item"><strong>Boost &amp; 3 Shields:</strong> Hold Shift/Space for burst speed during risky deep slices. You start with 3 Shields and earn +1 on Sector Clear.</div>
        </div>
        <div class="tr-cta-stack">
          <button class="tr-btn tr-btn--primary" data-action="play-endless">Launch Sector 1</button>
          <button class="tr-btn tr-btn--sub" data-action="menu">Back</button>
        </div>
      </section>
    `;
  } else if (activeModal === 'achievements') {
    const rows = TERRITORY_ACHIEVEMENTS.map((a) => {
      const ok = saveData.unlockedAchievements.includes(a.id);
      return `<div class="tr-list-item ${ok ? 'unlocked' : ''}"><strong>${a.title}</strong> (${ok ? 'UNLOCKED' : a.tier.toUpperCase()}) — ${a.description}</div>`;
    }).join('');
    uiRoot.innerHTML = `
      <section class="tr-sheet" aria-label="Achievements">
        <h2>Pilot <span>Records</span> (${saveData.unlockedAchievements.length}/${TERRITORY_ACHIEVEMENTS.length})</h2>
        <div class="tr-list">${rows}</div>
        <div class="tr-cta-stack"><button class="tr-btn tr-btn--primary" data-action="menu">Back</button></div>
      </section>
    `;
  } else if (activeModal === 'settings') {
    const s = a11y.get();
    uiRoot.innerHTML = `
      <section class="tr-sheet" aria-label="Accessibility and save settings">
        <h2>Accessibility <span>&amp; Save</span></h2>
        <label class="tr-setting-row"><span>Mute Audio</span><input type="checkbox" id="set-muted" ${s.muted ? 'checked' : ''} /></label>
        <label class="tr-setting-row"><span>Master Volume (${Math.round(s.volume * 100)}%)</span><input type="range" id="set-vol" min="0" max="1" step="0.05" value="${s.volume}" /></label>
        <label class="tr-setting-row"><span>High Contrast Mode</span><input type="checkbox" id="set-hc" ${s.highContrast ? 'checked' : ''} /></label>
        <label class="tr-setting-row"><span>Reduced Motion</span><input type="checkbox" id="set-rm" ${s.reduceMotion ? 'checked' : ''} /></label>
        <label class="tr-setting-row"><span>Visual Event Captions</span><input type="checkbox" id="set-cap" ${s.visualCaptions ? 'checked' : ''} /></label>
        <div class="tr-cta-stack" style="margin-top:0.9rem">
          <button class="tr-btn tr-btn--sub" data-action="export-save">Export Save</button>
          <button class="tr-btn tr-btn--sub" data-action="import-save">Import Save</button>
          <input type="file" id="import-save-file" accept=".json,application/json" hidden />
          <button class="tr-btn tr-btn--sub" data-action="reset-save">Reset Local Save</button>
          <button class="tr-btn tr-btn--primary" data-action="menu">Done</button>
        </div>
        ${settingsMessage ? `<p class="tr-note" style="color:var(--emerald)">${settingsMessage}</p>` : ''}
        <p class="tr-note">${LOCAL_STORAGE_WARNING}</p>
      </section>
    `;
  } else if (activeModal === 'feedback') {
    uiRoot.innerHTML = renderFeedbackModalHtml(GAME_TITLE, feedbackDraft, feedbackBackTarget);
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
        <span class="tr-tag">${lastRunNewBest ? 'NEW PERSONAL BEST' : 'SECTOR LOST'} // ${engine.deathReason}</span>
        <h2 style="margin-top:0.35rem">${sum.score.toLocaleString()} <span>PTS</span></h2>
        <div class="tr-stats-row">
          <div class="tr-stat"><span class="tr-tag">SECTOR</span><span class="tr-num">S${sum.highestTier}</span></div>
          <div class="tr-stat gold"><span class="tr-tag">BIG SLICE</span><span class="tr-num tr-num--gold">${engine.bestSlicePercent.toFixed(1)}%</span></div>
          <div class="tr-stat emerald"><span class="tr-tag">TRAPPED</span><span class="tr-num">${sum.hazardsDestroyed}</span></div>
          <div class="tr-stat"><span class="tr-tag">MAX CHAIN</span><span class="tr-num">×${sum.maxChain || 1}</span></div>
        </div>
        ${lastRunUnlocks.length ? `<p class="tr-note" style="color:var(--emerald);margin:0 0 0.85rem">Unlocked: ${lastRunUnlocks.join(' · ')}</p>` : ''}
        <div class="fds-quick-fb">
          <span>Public Beta — How did territory carving feel?</span>
          <button type="button" data-quick-fb="up">👍 Enjoyed it</button>
          <button type="button" data-quick-fb="down">👎 Needs work</button>
          <button type="button" data-action="feedback-from-end">⭐ Rate / 🐛 Report Bug</button>
        </div>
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
  const target = ev.target as HTMLElement;
  if (activeModal === 'feedback') {
    void handleFeedbackInteraction(target, feedbackDraft, beta, engine?.getSummary().durationSec ?? 0, renderOverlay);
  }
  const quickFb = target.closest<HTMLElement>('[data-quick-fb]');
  if (quickFb) {
    feedbackBackTarget = 'gameover';
    feedbackDraft = createFeedbackDraft(quickFb.dataset.quickFb as 'up' | 'down');
    activeModal = 'feedback';
    renderOverlay();
    return;
  }
  const btn = target.closest<HTMLElement>('[data-action]');
  if (!btn) return;
  const act = btn.dataset.action;
  if (act === 'play-endless') startRun('endless', false);
  else if (act === 'play-daily') startRun('daily', false);
  else if (act === 'restart') startRun(currentMode, true);
  else if (act === 'feedback') { feedbackBackTarget = 'menu'; feedbackDraft = createFeedbackDraft(); activeModal = 'feedback'; renderOverlay(); }
  else if (act === 'feedback-from-end') { feedbackBackTarget = 'gameover'; feedbackDraft = createFeedbackDraft(); activeModal = 'feedback'; renderOverlay(); }
  else if (act === 'gameover') { activeModal = 'gameover'; renderOverlay(); }
  else if (act === 'resume') resumeRun();
  else if (act === 'tutorial') { activeModal = 'tutorial'; renderOverlay(); }
  else if (act === 'achievements') { activeModal = 'achievements'; renderOverlay(); }
  else if (act === 'settings') { settingsMessage = ''; activeModal = 'settings'; renderOverlay(); }
  else if (act === 'menu') {
    clearTouchStick();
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
    a11y.update(saveData.settings);
    audioBus.setMuted(saveData.settings.muted);
    audioBus.setVolume(saveData.settings.volume);
    syncMuteButton();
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

document.getElementById('btn-pause')?.addEventListener('click', (e) => {
  (e.currentTarget as HTMLElement).blur();
  if (lifecycle.getState() === 'playing') pauseRun();
  else if (lifecycle.getState() === 'paused') resumeRun();
});
document.getElementById('btn-mute')?.addEventListener('click', (e) => {
  (e.currentTarget as HTMLElement).blur();
  const next = a11y.update({ muted: !a11y.get().muted });
  audioBus.setMuted(next.muted);
  syncMuteButton();
  saveData.settings = next;
  saveManager.save(saveData);
});
document.getElementById('btn-fullscreen')?.addEventListener('click', (e) => {
  (e.currentTarget as HTMLElement).blur();
  void integration.toggleFullscreen(appEl);
});
const backLink = document.getElementById('back-to-arcade') as HTMLAnchorElement | null;
if (backLink) backLink.href = FDS_ARCADE_HUB_URL;

// Crisp touch swipe / floating cardinal stick steering
const stageWrap = document.getElementById('stage-wrap')!;
stageWrap.addEventListener('pointerdown', (e) => {
  if (lifecycle.getState() !== 'playing' || (e.target as HTMLElement).closest('button')) return;
  audioBus.unlock();
  if (e.pointerType === 'touch') {
    if (touchId !== null) return;
    touchId = e.pointerId;
    try {
      stageWrap.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture failure on synthetic test events
    }
    const rect = stageWrap.getBoundingClientRect();
    touchOriginX = e.clientX - rect.left;
    touchOriginY = e.clientY - rect.top;
    thumbEl.style.left = `${touchOriginX}px`;
    thumbEl.style.top = `${touchOriginY}px`;
    thumbKnob.style.transform = 'translate(-50%, -50%)';
    thumbEl.classList.add('active');
  }
});

stageWrap.addEventListener('pointermove', (e) => {
  if (lifecycle.getState() !== 'playing') return;
  if (e.pointerType === 'touch' && e.pointerId === touchId) {
    const rect = stageWrap.getBoundingClientRect();
    const dx = e.clientX - rect.left - touchOriginX;
    const dy = e.clientY - rect.top - touchOriginY;
    const maxR = 44;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const nx = dist > 1 ? dx / dist : 0;
    const ny = dist > 1 ? dy / dist : 0;
    thumbKnob.style.transform = `translate(calc(-50% + ${nx * clamped}px), calc(-50% + ${ny * clamped}px))`;
    if (dist > 14) {
      const nextDir: CardinalDir = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      if (nextDir !== swipeDir) queuedTapDir = nextDir;
      swipeDir = nextDir;
      touchBoost = dist > 56;
    }
  }
});

const releaseTouch = (e: PointerEvent) => {
  if (e.pointerId === touchId) {
    clearTouchStick();
  }
};
stageWrap.addEventListener('pointerup', releaseTouch);
stageWrap.addEventListener('pointercancel', releaseTouch);
window.addEventListener('pointerup', releaseTouch);
window.addEventListener('pointercancel', releaseTouch);
window.addEventListener('blur', () => {
  clearTouchStick();
  queuedTapDir = null;
  lastHeldDir = null;
});

lifecycle.bindVisibilityAutoPause(
  () => {
    clearTouchStick();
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
  getInput: pollGridInput,
  onPollShortcuts: pollShortcuts,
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
phaserGameRef = phaserGame;

phaserRoot.dataset.renderer = phaserGame.renderer?.type === Phaser.WEBGL ? 'webgl' : 'canvas';
lifecycle.transition('menu');
setAppState('menu');
renderOverlay();
loadingScreen?.remove();

(window as unknown as Record<string, unknown>).__FDS_TERRITORY_RUSH__ = {
  getState: () => lifecycle.getState(),
  getScore: () => engine?.score ?? 0,
  getClaimedPercent: () => engine?.claimedPercent ?? 0,
  getSector: () => engine?.sectorLevel ?? 1,
  getShields: () => engine?.shields ?? 0,
  getCarving: () => engine?.carving ?? false,
  getAlive: () => engine?.alive ?? false,
  getPerf: () => perf.snapshot(),
  getRenderer: () => phaserRoot.dataset.renderer,
};
