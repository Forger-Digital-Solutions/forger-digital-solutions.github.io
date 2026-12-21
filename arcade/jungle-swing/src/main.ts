import '@fontsource/russo-one/latin-400.css';
import Phaser from 'phaser';
import {
  AccessibilityManager,
  ArcadeIntegration,
  AudioManager,
  BetaAnalyticsClient,
  createFeedbackDraft,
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
import { GAME_SLUG, GAME_TITLE, VIEW_HEIGHT, VIEW_WIDTH, type ModeId } from './game/constants';
import { createJungleAchievements, JUNGLE_ACHIEVEMENTS } from './game/achievements';
import { JungleSwingEngine, type JungleEvent, type JungleInput } from './game/swingEngine';
import { JungleSwingScene } from './game/scene';
import { JungleAudio } from './game/sound';
import { applyJungleRunToSave, createJungleSaveManager, type JungleSaveData } from './game/storage';
import './styles.css';

const saveManager = createJungleSaveManager();
let saveData: JungleSaveData = saveManager.load().data;

const a11y = new AccessibilityManager(saveData.settings);
a11y.applyDomClasses();
const audioBus = new AudioManager();
audioBus.setMuted(saveData.settings.muted);
audioBus.setVolume(saveData.settings.volume);
const sound = new JungleAudio(audioBus);

const achievements = createJungleAchievements();
const leaderboard = new LeaderboardClient(GAME_SLUG);
const integration = new ArcadeIntegration(GAME_SLUG, GAME_TITLE);
const beta = new BetaAnalyticsClient(GAME_SLUG, GAME_TITLE);
ensureFeedbackStyles();
const perf = new PerfMonitor();
const lifecycle = new GameLifecycle(60);
const input = new InputManager();
input.attach(window);

let engine: JungleSwingEngine | null = null;
let sceneRef: JungleSwingScene | null = null;
let currentMode: ModeId = 'course';
let activeModal: 'menu' | 'achievements' | 'settings' | 'feedback' | 'paused' | 'gameover' | null = 'menu';
let feedbackBackTarget: 'menu' | 'gameover' = 'menu';
let feedbackDraft = createFeedbackDraft();
let hasLaunchedOnce = false;
let lastNewBest = false;
let lastUnlocks: string[] = [];
let settingsMessage = '';

let pointerJumpQueued = false;
let pointerJumpHeld = false;
let pointerSlideQueued = false;
let pointerSlideHeld = false;
let jumpPointerId: number | null = null;
let slidePointerId: number | null = null;
let stagePointerId: number | null = null;
let swipeStartY: number | null = null;

const appEl = document.getElementById('app')!;
const uiRoot = document.getElementById('ui-root')!;
const phaserRoot = document.getElementById('phaser-root')!;
const stageWrap = document.getElementById('stage-wrap')!;
const hudBananas = document.getElementById('hud-bananas')!;
const hudChain = document.getElementById('hud-chain')!;
const hudZone = document.getElementById('hud-zone')!;
const hudDist = document.getElementById('hud-dist')!;
const hudProgressBar = document.getElementById('hud-progress-bar')!;
const hudScore = document.getElementById('hud-score')!;
const cueBanner = document.getElementById('cue-banner')!;
const loadingScreen = document.getElementById('loading-screen');

let cueTimer: number | null = null;
function showCue(text: string): void {
  cueBanner.textContent = text;
  cueBanner.classList.add('visible');
  if (cueTimer !== null) window.clearTimeout(cueTimer);
  cueTimer = window.setTimeout(() => cueBanner.classList.remove('visible'), 2500);
}

function syncHubSummary(): void {
  integration.publishHubSummary({
    bestScore: saveData.bestScore,
    bestLabel: `${saveData.bestScore.toLocaleString()} pts · ${saveData.career.bestDistanceM}m`,
    runs: saveData.career.runs,
    achievementsUnlocked: saveData.unlockedAchievements.length,
    achievementsTotal: JUNGLE_ACHIEVEMENTS.length,
  });
}
syncHubSummary();

function startRun(mode: ModeId, isRetry = false): void {
  audioBus.unlock();
  sound.playClick();
  (document.activeElement as HTMLElement | null)?.blur?.();
  if (isRetry && hasLaunchedOnce) beta.trackRetry();
  else {
    hasLaunchedOnce = true;
    beta.trackLaunch();
  }
  currentMode = mode;
  const seed = `js-${mode}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  engine = new JungleSwingEngine({ mode, seed });
  sceneRef?.clearEffects();
  clearTouchInputs();
  input.clearTransient();
  activeModal = null;
  lastNewBest = false;
  lastUnlocks = [];
  lifecycle.transition('playing');
  appEl.setAttribute('data-state', 'playing');
  sound.startJungleAmbience();
  updateHud(engine);
  renderOverlay();
  const isTouchUi = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  showCue(
    isTouchUi
      ? 'HOLD SWING TO GRAB VINES · RELEASE AT PEAK · HOLD SLIDE FOR LOW LOGS!'
      : 'SPACE / CLICK TO JUMP & GRAB VINES · RELEASE AT PEAK TO LAUNCH!',
  );
}

function clearTouchInputs(): void {
  swipeStartY = null;
  jumpPointerId = null;
  slidePointerId = null;
  stagePointerId = null;
  pointerJumpQueued = false;
  pointerJumpHeld = false;
  pointerSlideQueued = false;
  pointerSlideHeld = false;
}

function finishRun(): void {
  if (!engine) return;
  clearTouchInputs();
  sound.stopJungleAmbience();
  lifecycle.transition('gameover');
  appEl.setAttribute('data-state', 'gameover');
  const sum = engine.getSummary();
  beta.trackSessionComplete(sum.durationSec, sum.courseCleared);
  const res = applyJungleRunToSave(saveData, sum);
  const ach = achievements.evaluate(res.next.unlockedAchievements, { run: sum, career: res.next.career });
  res.next.unlockedAchievements = ach.allUnlocked;
  saveData = res.next;
  saveManager.save(saveData);
  leaderboard.recordLocalScore(currentMode, sum.score, `${sum.distanceM}m · ×${sum.maxSwingChain} Chain`);
  syncHubSummary();
  lastNewBest = res.isNewBest;
  lastUnlocks = ach.newlyUnlocked.map((a) => a.title);
  activeModal = 'gameover';
  renderOverlay();
}

function handleEvents(events: JungleEvent[]): void {
  for (const ev of events) {
    if (ev.type === 'jump') sound.playJump();
    else if (ev.type === 'slide') sound.playSlide();
    else if (ev.type === 'vine-grab') sound.playVineGrab();
    else if (ev.type === 'vine-release') sound.playVineRelease(Boolean(ev.sweetSpot), ev.chain ?? 1);
    else if (ev.type === 'bounce') sound.playBounce();
    else if (ev.type === 'banana') sound.playBanana(ev.combo ?? 1);
    else if (ev.type === 'crumble') sound.playCrumble();
    else if (ev.type === 'zone' && ev.label) showCue(`ENTERING: ${ev.label}`);
    else if (ev.type === 'crash') {
      sound.playCrash();
      finishRun();
    } else if (ev.type === 'finish') {
      sound.playFinish();
      finishRun();
    }
  }
}

function updateHud(eng: JungleSwingEngine): void {
  hudBananas.textContent = eng.bananasCollected.toLocaleString();
  hudChain.textContent = `×${Math.max(1, eng.swingChain)}`;
  hudZone.textContent = eng.currentZone;
  hudDist.textContent = `${eng.getDistanceM()}m`;
  hudProgressBar.style.width = `${(eng.getCourseProgress() * 100).toFixed(1)}%`;
  hudScore.textContent = Math.round(eng.score + eng.getDistanceM() * 4).toLocaleString();
}

let lastMoveX = 0;

function pollShortcuts(): void {
  const snap = input.poll();
  lastMoveX = snap.move.x;
  if (snap.pausePressed) {
    if (lifecycle.getState() === 'playing') {
      clearTouchInputs();
      input.clearTransient();
      sound.stopJungleAmbience();
      lifecycle.transition('paused');
      appEl.setAttribute('data-state', 'paused');
      activeModal = 'paused';
      renderOverlay();
    } else if (lifecycle.getState() === 'paused') {
      input.clearTransient();
      activeModal = null;
      lifecycle.transition('playing');
      appEl.setAttribute('data-state', 'playing');
      sound.startJungleAmbience();
      renderOverlay();
    }
  }
  if (
    snap.retryPressed &&
    (lifecycle.getState() === 'playing' || lifecycle.getState() === 'paused' || lifecycle.getState() === 'gameover') &&
    activeModal !== 'feedback'
  ) {
    startRun(currentMode, true);
  }
}

function pollJungleInput(): JungleInput {
  const jumpPressed =
    input.consumeKeyPress('Space') ||
    input.consumeKeyPress('KeyW') ||
    input.consumeKeyPress('ArrowUp') ||
    pointerJumpQueued;
  const jumpHeld =
    input.isKeyDown('Space') || input.isKeyDown('KeyW') || input.isKeyDown('ArrowUp') || pointerJumpHeld;
  const slidePressed = input.consumeKeyPress('KeyS') || input.consumeKeyPress('ArrowDown') || pointerSlideQueued;
  const slideHeld = input.isKeyDown('KeyS') || input.isKeyDown('ArrowDown') || pointerSlideHeld;

  const res: JungleInput = {
    leanX: lastMoveX,
    climbY: (input.isKeyDown('KeyS') || input.isKeyDown('ArrowDown') ? 1 : 0) - (input.isKeyDown('KeyW') || input.isKeyDown('ArrowUp') ? 1 : 0),
    jumpPressed,
    jumpHeld,
    slideHeld,
    slidePressed,
  };
  pointerJumpQueued = false;
  pointerSlideQueued = false;
  return res;
}

function renderOverlay(): void {
  if (!activeModal) {
    uiRoot.innerHTML = '';
    return;
  }
  if (activeModal === 'menu') {
    uiRoot.innerHTML = `
      <section class="js-title-stage menu-screen" aria-label="Jungle Swing main menu">
        <div class="js-title-col">
          <div class="fds-beta-pill">PUBLIC BETA — HELP SHAPE THE GAME</div>
          <img class="js-logo-img" src="./logo.svg" alt="Jungle Swing" width="410" height="118" />
          <p class="js-hook">Grab swinging canopy vines, pump real pendulum momentum, launch across sparkling waterfalls, bounce off palm fronds, and race to the Sun Temple!</p>
          <div class="js-telemetry">
            <div class="js-stat-chip"><span>BEST SCORE</span><strong>${saveData.bestScore.toLocaleString()}</strong></div>
            <div class="js-stat-chip"><span>MAX CHAIN</span><strong>×${Math.max(1, saveData.career.bestSwingChain)}</strong></div>
            <div class="js-stat-chip"><span>BANANAS</span><strong>${saveData.career.totalBananas}</strong></div>
          </div>
          <div class="js-actions">
            <button class="js-btn js-btn--play" data-action="play-course">Play Jungle Course</button>
            <button class="js-btn" data-action="play-endless">Endless Canopy</button>
          </div>
          <div class="js-actions">
            <button class="js-btn js-btn--sm" data-action="feedback">Beta Feedback</button>
            <button class="js-btn js-btn--sm" data-action="achievements">Trophies (${saveData.unlockedAchievements.length}/${JUNGLE_ACHIEVEMENTS.length})</button>
            <button class="js-btn js-btn--sm" data-action="settings">Settings &amp; Save</button>
          </div>
          <p class="js-note">SPACE / W / Click: Jump &amp; Grab Vines (release at forward peak to soar!) · S / Down: Slide or drop through branches · A / D: Pace &amp; pump swing · R: Instant retry. ${LOCAL_STORAGE_WARNING}</p>
        </div>
      </section>
    `;
  } else if (activeModal === 'achievements') {
    const items = JUNGLE_ACHIEVEMENTS.map((a) => {
      const ok = saveData.unlockedAchievements.includes(a.id);
      return `<div class="js-ach ${ok ? 'unlocked' : ''}"><div><strong>${a.title}</strong><br><span style="color:var(--mist);font-size:0.78rem">${a.description}</span></div><span style="color:var(--banana);font-weight:700">${ok ? 'UNLOCKED' : a.tier}</span></div>`;
    }).join('');
    uiRoot.innerHTML = `<section class="js-modal"><h2>JUNGLE TROPHIES</h2><div class="js-list">${items}</div><div class="js-actions"><button class="js-btn js-btn--play" data-action="menu">Back</button></div></section>`;
  } else if (activeModal === 'settings') {
    const s = a11y.get();
    uiRoot.innerHTML = `
      <section class="js-modal"><h2>CANOPY SETTINGS</h2>
        <label class="js-setting"><span>Mute Sound</span><input type="checkbox" id="set-muted" ${s.muted ? 'checked' : ''}></label>
        <label class="js-setting"><span>Volume (${Math.round(s.volume * 100)}%)</span><input type="range" id="set-vol" min="0" max="1" step="0.05" value="${s.volume}"></label>
        <label class="js-setting"><span>High Contrast</span><input type="checkbox" id="set-hc" ${s.highContrast ? 'checked' : ''}></label>
        <label class="js-setting"><span>Reduced Motion</span><input type="checkbox" id="set-rm" ${s.reduceMotion ? 'checked' : ''}></label>
        <div class="js-actions">
          <button class="js-btn js-btn--sm" data-action="export-save">Export Save</button>
          <button class="js-btn js-btn--sm" data-action="import-save">Import Save</button>
          <input type="file" id="import-save-file" accept=".json,application/json" hidden />
          <button class="js-btn js-btn--play" data-action="menu">Done</button>
        </div>
        ${settingsMessage ? `<p class="js-note" style="color:var(--banana)">${settingsMessage}</p>` : ''}
        <p class="js-note">${LOCAL_STORAGE_WARNING}</p>
      </section>
    `;
  } else if (activeModal === 'feedback') {
    uiRoot.innerHTML = renderFeedbackModalHtml(GAME_TITLE, feedbackDraft, feedbackBackTarget);
  } else if (activeModal === 'paused') {
    uiRoot.innerHTML = `
      <section class="js-modal pause-panel"><h2>CANOPY PAUSED</h2>
        <div class="js-actions"><button class="js-btn js-btn--play" data-action="resume">Resume</button><button class="js-btn" data-action="restart">Restart (R)</button><button class="js-btn js-btn--sm" data-action="menu">Title</button></div>
      </section>
    `;
  } else if (activeModal === 'gameover' && engine) {
    const sum = engine.getSummary();
    uiRoot.innerHTML = `
      <section class="js-modal gameover-panel">
        <h2>${sum.courseCleared ? 'SUN TEMPLE REACHED!' : lastNewBest ? 'NEW JUNGLE RECORD!' : 'TUMBLED IN THE CANOPY!'}</h2>
        <p class="js-note" style="margin-top:0">${sum.courseCleared ? 'You swung all the way across the sunlit canyon!' : engine.failReason}</p>
        <div class="js-stats-grid">
          <div class="js-stat-box"><span class="js-lbl">SCORE</span><strong style="color:var(--banana)">${sum.score.toLocaleString()}</strong></div>
          <div class="js-stat-box"><span class="js-lbl">BANANAS</span><strong>${sum.bananas}</strong></div>
          <div class="js-stat-box"><span class="js-lbl">MAX CHAIN</span><strong style="color:var(--leaf)">×${Math.max(1, sum.maxSwingChain)}</strong></div>
          <div class="js-stat-box"><span class="js-lbl">DISTANCE</span><strong>${sum.distanceM}m</strong></div>
        </div>
        ${lastUnlocks.length ? `<p class="js-note" style="color:var(--banana)">Unlocked: ${lastUnlocks.join(' · ')}</p>` : ''}
        <div class="fds-quick-fb">
          <span>Public Beta — How did it feel?</span>
          <button type="button" data-quick-fb="up">👍 Enjoyed it</button>
          <button type="button" data-quick-fb="down">👎 Needs work</button>
          <button type="button" data-action="feedback-from-end">⭐ Rate / 🐛 Report Bug</button>
        </div>
        <div class="js-actions">
          <button class="js-btn js-btn--play" data-action="restart">Swing Again (R)</button>
          ${sum.courseCleared ? `<button class="js-btn" data-action="play-endless">Try Endless Canopy</button>` : ''}
          <button class="js-btn js-btn--sm" data-action="menu">Title</button>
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
  if (act === 'play-course') startRun('course', false);
  else if (act === 'play-endless') startRun('endless', false);
  else if (act === 'restart') startRun(currentMode, true);
  else if (act === 'feedback') { feedbackBackTarget = 'menu'; feedbackDraft = createFeedbackDraft(); activeModal = 'feedback'; renderOverlay(); }
  else if (act === 'feedback-from-end') { feedbackBackTarget = 'gameover'; feedbackDraft = createFeedbackDraft(); activeModal = 'feedback'; renderOverlay(); }
  else if (act === 'gameover') { activeModal = 'gameover'; renderOverlay(); }
  else if (act === 'resume') {
    btn.blur();
    activeModal = null;
    lifecycle.transition('playing');
    appEl.setAttribute('data-state', 'playing');
    sound.startJungleAmbience();
    renderOverlay();
  } else if (act === 'achievements') { activeModal = 'achievements'; renderOverlay(); }
  else if (act === 'settings') { settingsMessage = ''; activeModal = 'settings'; renderOverlay(); }
  else if (act === 'menu') {
    clearTouchInputs();
    sound.stopJungleAmbience();
    lifecycle.transition('menu');
    appEl.setAttribute('data-state', 'menu');
    activeModal = 'menu';
    renderOverlay();
  } else if (act === 'import-save') {
    (document.getElementById('import-save-file') as HTMLInputElement | null)?.click();
  } else if (act === 'export-save') {
    const blob = new Blob([saveManager.exportJson(saveData)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'jungle-swing-save.json';
    a.click();
    URL.revokeObjectURL(a.href);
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
  if (e.code === 'Escape' && (activeModal === 'settings' || activeModal === 'achievements' || activeModal === 'feedback')) {
    activeModal = activeModal === 'feedback' ? feedbackBackTarget : 'menu';
    renderOverlay();
  }
});

// Touch & Mouse click/hold-to-swing + vertical swipe slide support (pointerId-isolated with pointer capture!)
const touchSwingBtn = document.getElementById('touch-swing');
touchSwingBtn?.addEventListener('pointerdown', (e) => {
  if (lifecycle.getState() !== 'playing') return;
  e.stopPropagation();
  touchSwingBtn.blur();
  audioBus.unlock();
  if (jumpPointerId !== null) return;
  jumpPointerId = e.pointerId;
  try { touchSwingBtn.setPointerCapture(e.pointerId); } catch { /* synthetic event */ }
  pointerJumpQueued = true;
  pointerJumpHeld = true;
});
const releaseJumpBtn = (e: PointerEvent) => {
  if (jumpPointerId === e.pointerId) {
    jumpPointerId = null;
    if (stagePointerId === null) pointerJumpHeld = false;
  }
};
touchSwingBtn?.addEventListener('pointerup', releaseJumpBtn);
touchSwingBtn?.addEventListener('pointercancel', releaseJumpBtn);

const touchSlideBtn = document.getElementById('touch-slide');
touchSlideBtn?.addEventListener('pointerdown', (e) => {
  if (lifecycle.getState() !== 'playing') return;
  e.stopPropagation();
  touchSlideBtn.blur();
  audioBus.unlock();
  if (slidePointerId !== null) return;
  slidePointerId = e.pointerId;
  try { touchSlideBtn.setPointerCapture(e.pointerId); } catch { /* synthetic event */ }
  pointerSlideQueued = true;
  pointerSlideHeld = true;
});
const releaseSlideBtn = (e: PointerEvent) => {
  if (slidePointerId === e.pointerId) {
    slidePointerId = null;
    if (stagePointerId === null || swipeStartY === null) pointerSlideHeld = false;
  }
};
touchSlideBtn?.addEventListener('pointerup', releaseSlideBtn);
touchSlideBtn?.addEventListener('pointercancel', releaseSlideBtn);

stageWrap.addEventListener('pointerdown', (e) => {
  if (lifecycle.getState() !== 'playing' || (e.target as HTMLElement).closest('button')) return;
  if (stagePointerId !== null) return;
  audioBus.unlock();
  stagePointerId = e.pointerId;
  swipeStartY = e.clientY;
  pointerJumpQueued = true;
  pointerJumpHeld = true;
});
stageWrap.addEventListener('pointermove', (e) => {
  if (stagePointerId === e.pointerId && swipeStartY !== null && e.clientY - swipeStartY > 42) {
    pointerJumpHeld = false;
    if (!pointerSlideHeld) pointerSlideQueued = true;
    pointerSlideHeld = true;
  }
});
const releasePointer = (e: PointerEvent) => {
  if (e.pointerId === stagePointerId) {
    stagePointerId = null;
    swipeStartY = null;
    if (jumpPointerId === null) pointerJumpHeld = false;
    if (slidePointerId === null) pointerSlideHeld = false;
  }
  if (e.pointerId === jumpPointerId) {
    jumpPointerId = null;
    if (stagePointerId === null) pointerJumpHeld = false;
  }
  if (e.pointerId === slidePointerId) {
    slidePointerId = null;
    if (stagePointerId === null || swipeStartY === null) pointerSlideHeld = false;
  }
};
stageWrap.addEventListener('pointerup', releasePointer);
stageWrap.addEventListener('pointercancel', releasePointer);
window.addEventListener('pointerup', releasePointer);
window.addEventListener('pointercancel', releasePointer);
window.addEventListener('blur', clearTouchInputs);

document.getElementById('btn-pause')?.addEventListener('click', (e) => {
  (e.currentTarget as HTMLElement).blur();
  if (lifecycle.getState() === 'playing') {
    clearTouchInputs();
    input.clearTransient();
    sound.stopJungleAmbience();
    lifecycle.transition('paused');
    appEl.setAttribute('data-state', 'paused');
    activeModal = 'paused';
    renderOverlay();
  } else if (lifecycle.getState() === 'paused') {
    input.clearTransient();
    activeModal = null;
    lifecycle.transition('playing');
    appEl.setAttribute('data-state', 'playing');
    sound.startJungleAmbience();
    renderOverlay();
  }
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
const backEl = document.getElementById('back-to-arcade') as HTMLAnchorElement | null;
if (backEl) backEl.href = FDS_ARCADE_HUB_URL;

lifecycle.bindVisibilityAutoPause(
  () => {
    clearTouchInputs();
    sound.stopJungleAmbience();
    activeModal = 'paused';
    appEl.setAttribute('data-state', 'paused');
    renderOverlay();
  },
  (hidden) => {
    if (hidden) audioBus.suspend();
    else audioBus.resume();
  },
);

const scene = new JungleSwingScene({
  getEngine: () => engine,
  getInput: pollJungleInput,
  onPollShortcuts: pollShortcuts,
  getAccessibility: () => a11y.get(),
  lifecycle,
  perf,
  onEvents: handleEvents,
  onHudTick: updateHud,
});
sceneRef = scene;

const game = new Phaser.Game({
  type: shouldPreferCanvasRenderer() ? Phaser.CANVAS : Phaser.AUTO,
  parent: phaserRoot,
  width: VIEW_WIDTH,
  height: VIEW_HEIGHT,
  backgroundColor: '#102b1c',
  antialias: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: VIEW_WIDTH, height: VIEW_HEIGHT },
  scene: [scene],
});

phaserRoot.dataset.renderer = game.renderer?.type === Phaser.WEBGL ? 'webgl' : 'canvas';
lifecycle.transition('menu');
appEl.setAttribute('data-state', 'menu');
renderOverlay();
loadingScreen?.remove();

(window as unknown as Record<string, unknown>).__FDS_JUNGLE_SWING__ = {
  getState: () => lifecycle.getState(),
  getScore: () => (engine ? Math.round(engine.score + engine.getDistanceM() * 4) : 0),
  getDistanceM: () => engine?.getDistanceM() ?? 0,
  getBananas: () => engine?.bananasCollected ?? 0,
  getSwingChain: () => engine?.swingChain ?? 0,
  getMonkeyState: () => engine?.monkey.state ?? 'idle',
  getAlive: () => engine?.alive ?? false,
  getPerf: () => perf.snapshot(),
  getRenderer: () => phaserRoot.dataset.renderer,
};
