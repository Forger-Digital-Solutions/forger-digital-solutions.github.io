import '@fontsource/lilita-one/400.css';
import '@fontsource/nunito/400.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import './styles.css';
import Phaser from 'phaser';
import { AnalyticsClient, ANALYTICS_KEY, detectDeviceCategory, type AnalyticsAdapter } from './game/analytics';
import { evaluateAchievements, getAchievement, getBuck, type BuckId } from './game/achievements';
import { buckDataUrl } from './game/art/buck';
import { SoundEngine } from './game/audio';
import { DODGE_COOLDOWN, VIEW_H, VIEW_W, type Direction, type GameMode } from './game/constants';
import { formatDailyLabel, utcDateString } from './game/daily';
import { GameEngine } from './game/engine';
import { shouldPreferCanvasRenderer } from './game/renderer';
import { BootScene, GameScene, type GameSceneLaunch } from './game/scene';
import { shareRunScore } from './game/share';
import type { RunStats } from './game/stats';
import {
  clearSave,
  createDefaultSave,
  getBrowserStorage,
  loadSave,
  persistSave,
  recordRun,
  selectBuck,
  updateSettings,
  type RunRecordResult,
  type SaveData,
  type StorageLike,
} from './game/storage';
import { icon } from './ui/icons';
import {
  renderAchievements,
  renderBucks,
  renderGameOverOverlay,
  renderHowTo,
  renderMainMenu,
  renderPauseOverlay,
  renderSettings,
  type GameOverView,
  type PortraitFn,
  type PauseView,
} from './ui/templates';

type AppState = 'loading' | 'menu' | 'starting' | 'playing' | 'paused' | 'gameover';
type MenuScreen = 'menu' | 'howto' | 'achievements' | 'bucks' | 'settings';

interface ToastInput {
  icon: string;
  title: string;
  message: string;
}

function must<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element as T;
}

function hasCoarsePrimaryPointer(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  );
}

// ---------------------------------------------------------------- DOM

const app = must<HTMLDivElement>('app');
const uiRoot = must<HTMLDivElement>('ui-root');
const gameScreen = must<HTMLDivElement>('game-screen');
const phaserRoot = must<HTMLDivElement>('phaser-root');
const gameLoading = must<HTMLDivElement>('game-loading');
const toastRoot = must<HTMLElement>('toast-root');
const srStatus = must<HTMLDivElement>('sr-status');
const dangerBanner = must<HTMLDivElement>('danger-banner');
const touchControls = must<HTMLDivElement>('touch-controls');
const touchFeverBtn = must<HTMLButtonElement>('touch-fever');
const touchDodgeBtn = must<HTMLButtonElement>('touch-dodge');
const btnPause = must<HTMLButtonElement>('btn-pause');
const btnMute = must<HTMLButtonElement>('btn-mute');
const hudFeverBtn = must<HTMLButtonElement>('hud-fever-btn');
const hudScore = must<HTMLElement>('hud-score');
const hudBest = must<HTMLElement>('hud-best');
const hudHearts = must<HTMLElement>('hud-hearts');
const hudChunk = must<HTMLElement>('hud-chunk');
const hudMode = must<HTMLElement>('hud-mode');
const hudFeverFill = must<HTMLElement>('hud-fever-fill');
const hudFeverPct = must<HTMLElement>('hud-fever-pct');
const hudFeverWidget = must<HTMLElement>('fever-widget');
const hudDodgeFill = must<HTMLElement>('hud-dodge-fill');
const hudDodgeWidget = must<HTMLElement>('dodge-widget');
const desktopHint = must<HTMLElement>('desktop-hint');

// ---------------------------------------------------------------- persistent services

const storage: StorageLike | null = getBrowserStorage();
const loaded = loadSave(storage);
let save: SaveData = loaded.save;
let persistent = loaded.persistent;
const audio = new SoundEngine(save.settings.muted, save.settings.volume);
const externalAdapter: AnalyticsAdapter | null = typeof window !== 'undefined' ? window.fdsBuckRunAnalytics ?? null : null;
let analytics = new AnalyticsClient(storage, externalAdapter);
const deviceCategory = detectDeviceCategory();
const touchEnabled = hasCoarsePrimaryPointer();
const reducedBySystem =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
const preferCanvasRenderer = shouldPreferCanvasRenderer();

const fmt = (value: number): string => Math.round(value).toLocaleString('en-US');

const portraitCache = new Map<string, string>();
const portrait: PortraitFn = (id, large = false) => {
  const key = `${id}:${large ? 'L' : 'S'}`;
  let url = portraitCache.get(key);
  if (!url) {
    url = buckDataUrl(id, 'down', 'idle', large ? 1 : 0, large ? 540 : 280);
    portraitCache.set(key, url);
  }
  return url;
};

// ---------------------------------------------------------------- runtime state

let state: AppState = 'loading';
let menuScreen: MenuScreen = 'menu';
let currentEngine: GameEngine | null = null;
let currentRunRecorded = true;
let currentRunAchievements = new Set<string>();
let toastedAchievements = new Set<string>();
let hudBestBaseline = 0;
let hudRaf = 0;
let launchToken = 0;
let bootComplete = false;
let errorReported = false;
let resetTimer: number | null = null;
let swipeStart: { id: number; x: number; y: number } | null = null;
let touchDir: Direction | null = null;
let touchRepeatAt = 0;
let heldRepeatAt = 0;
let heldDirs: Direction[] = [];

let phaserGame: Phaser.Game | null = null;
let phaserReady: Promise<Phaser.Game> | null = null;

const KEY_TO_DIR: Record<string, Direction | undefined> = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

let hudPrev = {
  score: NaN,
  best: NaN,
  hearts: -1,
  feverWidth: NaN,
  feverLabel: '',
  feverState: '',
  feverReady: null as boolean | null,
  feverPct: '',
  dodgeWidth: NaN,
  dodgeReady: null as boolean | null,
  chunk: '',
  mode: '',
  danger: '',
  dangerLocked: null as boolean | null,
};

// ---------------------------------------------------------------- helpers

function dailyLabelFor(date: string | undefined): string | undefined {
  if (!date) return undefined;
  return formatDailyLabel(new Date(`${date}T12:00:00Z`));
}

function announce(message: string): void {
  srStatus.textContent = '';
  window.setTimeout(() => {
    srStatus.textContent = message;
  }, 30);
}

function syncBodyClasses(): void {
  app.classList.toggle('reduce-motion', save.settings.reduceMotion);
  app.classList.toggle('touch-enabled', touchEnabled);
  app.classList.toggle('persistent-storage', persistent);
  app.classList.toggle('canvas-renderer', preferCanvasRenderer);
}

function updateMuteButton(): void {
  const muted = save.settings.muted;
  btnMute.innerHTML = icon(muted ? 'volumeOff' : 'volumeOn', 20);
  btnMute.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
  btnMute.setAttribute('title', muted ? 'Unmute sound' : 'Mute sound');
  btnMute.setAttribute('aria-pressed', String(muted));
}

function showToast(input: ToastInput): void {
  while (toastRoot.children.length >= 4) toastRoot.firstElementChild?.remove();
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = `<span class="toast-icon">${icon(input.icon, 20)}</span><span class="toast-text"><strong>${input.title}</strong><span>${input.message}</span></span>`;
  toastRoot.appendChild(toast);
  window.setTimeout(() => {
    toast.classList.add('is-leaving');
    window.setTimeout(() => toast.remove(), 320);
  }, 3800);
}

async function shareScore(): Promise<void> {
  const engine = currentEngine;
  if (state !== 'gameover' || !engine) return;
  const result = await shareRunScore(engine.stats.score, engine.stats.distanceM, navigator);
  if (state !== 'gameover' || currentEngine !== engine || result.kind === 'cancelled') return;
  if (result.kind === 'select') {
    const field = must<HTMLTextAreaElement>('go-share-text');
    field.value = result.text;
    field.closest<HTMLElement>('.go-share-copy')!.hidden = false;
    field.focus();
    field.select();
    announce('Score text selected. Copy it using your browser controls.');
    return;
  }
  if (result.kind === 'shared') {
    showToast({ icon: 'check', title: 'Score shared', message: 'Your run is out in the woods.' });
    announce('Score shared.');
  } else {
    showToast({ icon: 'check', title: 'Score copied', message: 'Score and game link copied to your clipboard.' });
    announce('Score and game link copied.');
  }
}

function focusInitial(root: HTMLElement, selector?: string): void {
  const target =
    (selector ? root.querySelector<HTMLElement>(selector) : null) ??
    root.querySelector<HTMLElement>('[data-autofocus]') ??
    root.querySelector<HTMLElement>('h1[tabindex], h2[tabindex]');
  if (!target) return;
  try {
    target.focus({ preventScroll: true });
  } catch {
    target.focus();
  }
}

function setTouchControlsVisible(visible: boolean): void {
  touchControls.hidden = !(visible && touchEnabled);
  desktopHint.hidden = touchEnabled;
}

function resetHeldInput(): void {
  heldDirs = [];
  touchDir = null;
  swipeStart = null;
  document.querySelectorAll('.dpad-btn.is-pressed').forEach((button) => button.classList.remove('is-pressed'));
}

// ---------------------------------------------------------------- Phaser bootstrap

function ensurePhaser(): Promise<Phaser.Game> {
  if (phaserReady) return phaserReady;
  phaserReady = new Promise<Phaser.Game>((resolve) => {
    const rendererType = preferCanvasRenderer ? Phaser.CANVAS : Phaser.AUTO;
    phaserRoot.dataset.renderer = rendererType === Phaser.CANVAS ? 'canvas' : 'auto';
    const game = new Phaser.Game({
      type: rendererType,
      parent: 'phaser-root',
      width: VIEW_W,
      height: VIEW_H,
      backgroundColor: '#1f3b2b',
      banner: false,
      audio: { noAudio: true },
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_HORIZONTALLY,
        width: VIEW_W,
        height: VIEW_H,
      },
      render: {
        antialias: true,
        pixelArt: false,
        roundPixels: false,
        powerPreference: 'high-performance',
      },
      scene: [BootScene],
    });
    phaserGame = game;
    let settled = false;
    const done = (): void => {
      if (settled) return;
      settled = true;
      resolve(game);
    };
    game.events.once('buck:phaser-ready', done);
    game.events.on('buck:gameover', (engine: GameEngine) => handleGameOver(engine));
    window.setTimeout(done, 3500);
  });
  return phaserReady;
}

function stopScene(): void {
  if (!phaserGame) return;
  try {
    if (phaserGame.scene.isActive('GameScene') || phaserGame.scene.isPaused('GameScene')) {
      phaserGame.scene.stop('GameScene');
    }
  } catch {
    // The scene may not exist before first boot; nothing to stop.
  }
}

// ---------------------------------------------------------------- run lifecycle

async function startRun(mode: GameMode, dailyDate?: string, seed?: string): Promise<void> {
  if (state === 'starting') return;
  const token = ++launchToken;
  audio.unlock();
  audio.setDucked(false);
  stopHudLoop();
  resetHeldInput();
  hideOverlay();

  state = 'starting';
  app.dataset.state = 'starting';
  menuScreen = 'menu';

  const date = mode === 'daily' ? dailyDate ?? utcDateString() : undefined;
  const engine = new GameEngine(mode === 'daily' ? { mode, dailyDate: date, seed } : { mode, seed });
  currentEngine = engine;
  currentRunRecorded = false;
  currentRunAchievements = new Set();
  hudBestBaseline =
    mode === 'daily' && date ? save.daily[date]?.bestScore ?? 0 : save.classic.bestScore;

  analytics.track('game_start', { mode, device: deviceCategory });
  if (mode === 'daily') analytics.track('daily_start', { mode, device: deviceCategory, duration_ms: 0 });

  uiRoot.hidden = true;
  uiRoot.innerHTML = '';
  gameScreen.hidden = false;
  gameScreen.classList.add('is-active');
  app.classList.add('is-playing');
  setTouchControlsVisible(false);
  dangerBanner.hidden = true;
  showGameLoading(true);

  try {
    const game = await ensurePhaser();
    if (token !== launchToken || currentEngine !== engine) return;
    game.scale.refresh();

    const launch: GameSceneLaunch = {
      engine,
      selectedBuck: save.selectedBuck,
      reduceMotion: save.settings.reduceMotion,
      audio,
    };

    const ready = new Promise<void>((resolve) => {
      let settled = false;
      const handler = (): void => {
        if (settled) return;
        settled = true;
        game.events.off('buck:scene-ready', handler);
        resolve();
      };
      game.events.on('buck:scene-ready', handler);
      window.setTimeout(() => {
        if (settled) return;
        settled = true;
        game.events.off('buck:scene-ready', handler);
        resolve();
      }, 3200);
    });

    if (game.scene.isActive('GameScene') || game.scene.isPaused('GameScene')) game.scene.stop('GameScene');
    game.scene.start('GameScene', launch);
    await ready;
  } catch {
    reportError('scene_start');
    showGameLoading(false);
    if (token === launchToken) {
      showToast({ icon: 'info', title: 'Could not start the game', message: 'Your browser blocked the game canvas. Reload and try again.' });
      currentEngine = null;
      showMenu('menu');
    }
    return;
  }

  if (token !== launchToken || currentEngine !== engine) return;
  showGameLoading(false);
  state = 'playing';
  app.dataset.state = 'playing';
  resetHudSnapshot();
  startHudLoop();
  setTouchControlsVisible(touchEnabled);
  syncHud(true);
  announce(`Run started. ${mode === 'daily' ? 'Daily Challenge' : 'Classic mode'}.`);
  try {
    gameScreen.focus({ preventScroll: true });
  } catch {
    // Ignore focus failures.
  }
}

function showGameLoading(visible: boolean): void {
  gameLoading.hidden = !visible;
}

function latestSave(): SaveData {
  if (!persistent) return save;
  const current = loadSave(storage);
  if (current.persistent) return current.save;
  persistent = false;
  return save;
}

function commitSave(next: SaveData): void {
  save = next;
  if (persistent && !persistSave(storage, save)) persistent = false;
}

function recordCurrentRun(force: boolean): { result: RunRecordResult; stats: RunStats } | null {
  if (!currentEngine || currentRunRecorded) return null;
  const engine = currentEngine;
  if (!force && engine.score <= 0 && engine.elapsed < 2) {
    currentRunRecorded = true;
    return null;
  }
  currentRunRecorded = true;
  const stats: RunStats = {
    ...engine.stats,
    mode: engine.mode,
    score: engine.score,
    distanceM: engine.distanceM,
    durationSec: engine.elapsed,
  };
  const unlocked = Array.from(new Set([...evaluateAchievements(stats), ...currentRunAchievements]));
  const result = recordRun(latestSave(), stats, unlocked, engine.dailyDate);
  commitSave(result.save);
  analytics.track('session_complete', {
    mode: engine.mode,
    duration_ms: Math.round(stats.durationSec * 1000),
    score: stats.score,
    device: deviceCategory,
  });
  return { result, stats };
}

function announceUnlocks(result: RunRecordResult): void {
  for (const id of result.newAchievements) {
    if (toastedAchievements.has(id)) continue;
    const definition = getAchievement(id);
    toastedAchievements.add(id);
    showToast({
      icon: definition?.icon ?? 'trophy',
      title: 'Achievement unlocked',
      message: definition?.name ?? id,
    });
  }
  for (const id of result.newBucks) {
    const buck = getBuck(id);
    showToast({
      icon: 'sparkles',
      title: 'New buck unlocked',
      message: `${buck?.name ?? id} is ready in the Bucks menu.`,
    });
  }
}

function handleGameOver(engine: GameEngine): void {
  if (engine !== currentEngine || state !== 'playing') return;
  const recorded = recordCurrentRun(true);
  if (!recorded) return;

  state = 'gameover';
  app.dataset.state = 'gameover';
  stopHudLoop();
  resetHeldInput();
  setTouchControlsVisible(false);
  dangerBanner.hidden = true;

  const { stats, result } = recorded;
  audio.setDucked(false);
  audio.play('gameover_music');

  const isDaily = engine.mode === 'daily';
  const bestScore = isDaily && engine.dailyDate ? save.daily[engine.dailyDate]?.bestScore ?? stats.score : save.classic.bestScore;
  const view: GameOverView = {
    stats,
    cause: engine.deathCause ?? 'vehicle',
    portrait: portrait(save.selectedBuck, true),
    newBest: result.newBest,
    newDailyBest: result.newDailyBest,
    bestScore,
    mode: engine.mode,
    dailyLabel: dailyLabelFor(engine.dailyDate),
    newAchievements: result.newAchievements,
    newBucks: result.newBucks,
  };
  showOverlay(renderGameOverOverlay(view), 'gameover');
  announce(`Run complete. Score ${fmt(stats.score)}.`);
}

function pauseGame(): void {
  if (state !== 'playing' || !currentEngine || currentEngine.status !== 'playing' || currentEngine.paused) return;
  currentEngine.pause();
  state = 'paused';
  app.dataset.state = 'paused';
  stopHudLoop();
  resetHeldInput();
  setTouchControlsVisible(false);
  dangerBanner.hidden = true;
  audio.setDucked(true);
  audio.play('ui_back');
  showOverlay(renderPauseOverlay(buildPauseView()), 'pause');
  announce('Game paused.');
}

function resumeGame(): void {
  if (state !== 'paused' || !currentEngine) return;
  hideOverlay();
  currentEngine.resume();
  state = 'playing';
  app.dataset.state = 'playing';
  audio.setDucked(false);
  audio.play('ui_click');
  setTouchControlsVisible(touchEnabled);
  startHudLoop();
  syncHud(true);
  announce('Game resumed.');
  try {
    gameScreen.focus({ preventScroll: true });
  } catch {
    // Ignore.
  }
}

function buildPauseView(): PauseView {
  const engine = currentEngine;
  return {
    score: engine?.score ?? 0,
    distanceM: engine?.distanceM ?? 0,
    hearts: engine?.hearts ?? 0,
    mode: engine?.mode ?? 'classic',
    dailyLabel: dailyLabelFor(engine?.dailyDate),
    muted: save.settings.muted,
  };
}

function restartRun(): void {
  if (!currentEngine) return;
  if (state === 'paused') {
    const recorded = recordCurrentRun(false);
    if (recorded) announceUnlocks(recorded.result);
  }
  const mode = currentEngine.mode;
  const date = currentEngine.mode === 'daily' ? currentEngine.dailyDate ?? utcDateString() : undefined;
  const seed = currentEngine.mode === 'daily' ? currentEngine.seed : undefined;
  audio.setDucked(false);
  hideOverlay();
  void startRun(mode, date, seed);
}

function quitToMenu(): void {
  if (state === 'paused') {
    const recorded = recordCurrentRun(false);
    if (recorded) announceUnlocks(recorded.result);
  }
  audio.setDucked(false);
  hideOverlay();
  showMenu('menu');
}

function toggleMute(): void {
  const current = latestSave();
  commitSave(updateSettings(current, { muted: !current.settings.muted }));
  audio.unlock();
  audio.setMuted(save.settings.muted);
  updateMuteButton();
  audio.play('ui_click');
  if (state === 'paused') {
    showOverlay(renderPauseOverlay(buildPauseView()), 'pause', '[data-action="toggle-mute"]');
  }
}

// ---------------------------------------------------------------- menu & overlays

function renderMenuMarkup(screen: MenuScreen): string {
  switch (screen) {
    case 'howto':
      return renderHowTo();
    case 'achievements':
      return renderAchievements(save);
    case 'bucks':
      return renderBucks(save, portrait);
    case 'settings':
      return renderSettings(save, persistent, analytics.getTotals(), analytics.localOnly, reducedBySystem);
    case 'menu':
    default:
      return renderMainMenu(save, portrait, new Date());
  }
}

function screenTitle(screen: MenuScreen): string {
  switch (screen) {
    case 'howto':
      return 'How to Play';
    case 'achievements':
      return 'Achievements';
    case 'bucks':
      return 'Unlockable Bucks';
    case 'settings':
      return 'Settings';
    default:
      return 'Main menu';
  }
}

function showMenu(screen: MenuScreen = 'menu', moveFocus = true): void {
  if (resetTimer !== null) window.clearTimeout(resetTimer);
  resetTimer = null;
  launchToken++;
  stopHudLoop();
  stopScene();
  resetHeldInput();
  currentEngine = null;
  currentRunRecorded = true;
  hideOverlay();
  state = 'menu';
  menuScreen = screen;
  app.dataset.state = 'menu';
  app.dataset.screen = screen;
  app.classList.remove('is-playing');
  gameScreen.hidden = true;
  gameScreen.classList.remove('is-active');
  setTouchControlsVisible(false);
  dangerBanner.hidden = true;
  audio.setDucked(false);
  syncBodyClasses();

  uiRoot.hidden = false;
  uiRoot.className = 'ui-root';
  uiRoot.innerHTML = renderMenuMarkup(screen);
  uiRoot.scrollTop = 0;
  if (moveFocus) {
    requestAnimationFrame(() => {
      if (state !== 'menu') return;
      focusInitial(uiRoot, screen === 'menu' ? '[data-autofocus]' : '#screen-title');
    });
  }
  announce(`${screenTitle(screen)} opened.`);
}

function showOverlay(html: string, kind: 'pause' | 'gameover', focusSelector?: string): void {
  uiRoot.hidden = false;
  uiRoot.className = 'ui-root is-overlay';
  gameScreen.inert = true;
  uiRoot.innerHTML = html;
  uiRoot.scrollTop = 0;
  app.dataset.overlay = kind;
  requestAnimationFrame(() => {
    if (state !== 'paused' && state !== 'gameover') return;
    focusInitial(uiRoot, focusSelector ?? '[data-autofocus]');
  });
}

function hideOverlay(): void {
  gameScreen.inert = false;
  if (uiRoot.classList.contains('is-overlay') || uiRoot.hidden) {
    uiRoot.hidden = true;
    uiRoot.innerHTML = '';
    uiRoot.className = 'ui-root';
  }
  delete app.dataset.overlay;
}

// ---------------------------------------------------------------- HUD

function resetHudSnapshot(): void {
  hudPrev = {
    score: NaN,
    best: NaN,
    hearts: -1,
    feverWidth: NaN,
    feverLabel: '',
    feverState: '',
    feverReady: null,
    feverPct: '',
    dodgeWidth: NaN,
    dodgeReady: null,
    chunk: '',
    mode: '',
    danger: '',
    dangerLocked: null,
  };
}

function currentChunkTitle(engine: GameEngine): string {
  for (const chunk of engine.chunks) {
    if (engine.player.y <= chunk.yEnd) return chunk.title;
  }
  return 'Deep Backwoods';
}

function syncHud(force = false): void {
  const engine = currentEngine;
  if (!engine) return;
  if (force) resetHudSnapshot();

  const score = engine.score;
  if (hudPrev.score !== score) {
    hudPrev.score = score;
    hudScore.textContent = fmt(score);
  }

  const best = Math.max(hudBestBaseline, score);
  if (hudPrev.best !== best) {
    hudPrev.best = best;
    hudBest.textContent = fmt(best);
  }

  const hearts = engine.hearts;
  if (hudPrev.hearts !== hearts) {
    hudPrev.hearts = hearts;
    hudHearts.innerHTML = [0, 1, 2]
      .map((index) => `<span class="heart ${index < hearts ? 'is-full' : 'is-empty'}">${icon('heart', 22)}</span>`)
      .join('');
    hudHearts.setAttribute('aria-label', `${hearts} heart${hearts === 1 ? '' : 's'} remaining`);
  }

  const feverActive = engine.feverActive;
  const feverReady = engine.feverMeter >= 100 && !feverActive;
  const feverWidth = Math.round(feverActive ? (engine.feverRemaining / 5.5) * 100 : engine.feverMeter);
  const feverState = feverActive ? 'is-active' : feverReady ? 'is-ready' : '';
  if (hudPrev.feverWidth !== feverWidth) {
    hudPrev.feverWidth = feverWidth;
    hudFeverFill.style.width = `${Math.max(0, Math.min(100, feverWidth))}%`;
  }
  if (hudPrev.feverState !== feverState) {
    hudPrev.feverState = feverState;
    hudFeverWidget.className = `fever-widget ${feverState}`;
  }
  if (hudPrev.feverReady !== feverReady) {
    hudPrev.feverReady = feverReady;
    hudFeverBtn.disabled = !feverReady;
    hudFeverBtn.classList.toggle('is-ready', feverReady);
    touchFeverBtn.classList.toggle('is-ready', feverReady);
    touchFeverBtn.setAttribute('aria-disabled', String(!feverReady));
  }
  const feverPct = feverActive ? `${Math.max(0, engine.feverRemaining).toFixed(1)}s` : `${Math.round(engine.feverMeter)}%`;
  if (hudPrev.feverPct !== feverPct) {
    hudPrev.feverPct = feverPct;
    hudFeverPct.textContent = feverPct;
  }

  const cooldown = Math.max(0, engine.dodgeCooldown);
  const dodgeWidth = Math.round((1 - Math.min(1, cooldown / DODGE_COOLDOWN)) * 100);
  const dodgeReady = cooldown <= 0.02;
  if (hudPrev.dodgeWidth !== dodgeWidth) {
    hudPrev.dodgeWidth = dodgeWidth;
    hudDodgeFill.style.width = `${dodgeWidth}%`;
  }
  if (hudPrev.dodgeReady !== dodgeReady) {
    hudPrev.dodgeReady = dodgeReady;
    hudDodgeWidget.classList.toggle('is-ready', dodgeReady);
  }

  const chunk = currentChunkTitle(engine);
  if (hudPrev.chunk !== chunk) {
    hudPrev.chunk = chunk;
    hudChunk.textContent = chunk;
  }
  const modeLabel = engine.mode === 'daily' ? dailyLabelFor(engine.dailyDate) ?? 'Daily Challenge' : 'Classic';
  if (hudPrev.mode !== modeLabel) {
    hudPrev.mode = modeLabel;
    hudMode.textContent = modeLabel;
  }

  let dangerText = '';
  let dangerLocked = false;
  if (state === 'playing' && phaserGame) {
    try {
      if (phaserGame.scene.isActive('GameScene')) {
        const scene = phaserGame.scene.getScene('GameScene') as GameScene;
        dangerText = scene.dangerText ?? '';
        dangerLocked = Boolean(scene.dangerLocked);
      }
    } catch {
      dangerText = '';
    }
  }
  if (hudPrev.danger !== dangerText || hudPrev.dangerLocked !== dangerLocked) {
    hudPrev.danger = dangerText;
    hudPrev.dangerLocked = dangerLocked;
    if (!dangerText) {
      dangerBanner.hidden = true;
      dangerBanner.textContent = '';
    } else {
      dangerBanner.hidden = false;
      dangerBanner.textContent = dangerText;
      dangerBanner.classList.toggle('is-locked', dangerLocked);
    }
  }
}

function evaluateRunAchievements(engine: GameEngine): void {
  const unlocked = evaluateAchievements(engine.stats);
  for (const id of unlocked) {
    if (currentRunAchievements.has(id)) continue;
    currentRunAchievements.add(id);
    const definition = getAchievement(id);
    if (!definition) continue;
    if (!save.unlockedAchievements.includes(id) && !toastedAchievements.has(id)) {
      toastedAchievements.add(id);
      showToast({ icon: definition.icon, title: 'Achievement unlocked', message: definition.name });
      analytics.track('achievement_unlocked', { achievement_id: id, device: deviceCategory });
    }
  }
}

function startHudLoop(): void {
  if (hudRaf) return;
  const frame = (now: number): void => {
    hudRaf = requestAnimationFrame(frame);
    if (state !== 'playing' || !currentEngine) return;

    if (heldDirs.length > 0 && now >= heldRepeatAt) {
      if (!currentEngine.player.moving) currentEngine.queueMove(heldDirs[heldDirs.length - 1]);
      heldRepeatAt = now + 140;
    }
    if (touchDir && now >= touchRepeatAt) {
      if (!currentEngine.player.moving) currentEngine.queueMove(touchDir);
      touchRepeatAt = now + 140;
    }

    evaluateRunAchievements(currentEngine);
    syncHud();
  };
  hudRaf = requestAnimationFrame(frame);
}

function stopHudLoop(): void {
  if (hudRaf) {
    cancelAnimationFrame(hudRaf);
    hudRaf = 0;
  }
}

// ---------------------------------------------------------------- input

function addHeldDir(dir: Direction): void {
  heldDirs = heldDirs.filter((item) => item !== dir);
  heldDirs.push(dir);
}

function reportError(kind: string): void {
  if (errorReported) return;
  errorReported = true;
  analytics.track('gameplay_error', { error_kind: kind, device: deviceCategory });
}

function onKeyDown(event: KeyboardEvent): void {
  const target = event.target instanceof Element ? event.target : null;
  const inField = Boolean(target?.closest('input, textarea, select'));

  if (state === 'playing' && currentEngine) {
    const dir = KEY_TO_DIR[event.code];
    if (dir) {
      event.preventDefault();
      if (!inField && !event.repeat) {
        addHeldDir(dir);
        currentEngine.queueMove(dir);
        heldRepeatAt = performance.now() + 165;
      }
      return;
    }
    if (event.code === 'Space' && target?.closest('button, a, input, textarea, select')) return;
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight' || event.code === 'Space') {
      event.preventDefault();
      if (!event.repeat) currentEngine.queueDodge(heldDirs[heldDirs.length - 1]);
      return;
    }
    if (event.code === 'KeyF' || event.code === 'KeyE') {
      event.preventDefault();
      if (!event.repeat) currentEngine.queueFever();
      return;
    }
    if (event.code === 'KeyP' || event.code === 'Escape') {
      event.preventDefault();
      if (!event.repeat) pauseGame();
      return;
    }
    return;
  }

  if ((state === 'paused' || state === 'gameover') && event.code === 'Tab') {
    const controls = [...uiRoot.querySelectorAll<HTMLElement>('button:not(:disabled), textarea, a[href], [tabindex]:not([tabindex="-1"])')].filter((element) => element.getClientRects().length > 0);
    const first = controls[0];
    const last = controls.at(-1);
    if (first && last && (!uiRoot.contains(target) || target === (event.shiftKey ? first : last))) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
    return;
  }

  if (state === 'paused') {
    if (event.code === 'KeyP' || event.code === 'Escape') {
      event.preventDefault();
      if (!event.repeat) resumeGame();
    }
    return;
  }

  if (state === 'gameover') {
    if (event.code === 'Enter' && !event.repeat && !inField) {
      const active = document.activeElement instanceof Element ? document.activeElement : null;
      if (!active?.closest('button, a[href]')) {
        event.preventDefault();
        uiRoot.querySelector<HTMLButtonElement>('[data-action="retry"]')?.click();
      }
    }
    return;
  }

  if (state === 'menu' && event.code === 'Escape' && menuScreen !== 'menu' && !inField) {
    event.preventDefault();
    audio.play('ui_back');
    showMenu('menu');
  }
}

function onKeyUp(event: KeyboardEvent): void {
  const dir = KEY_TO_DIR[event.code];
  if (dir) heldDirs = heldDirs.filter((item) => item !== dir);
}

function onUiClick(event: MouseEvent): void {
  const target = event.target as HTMLElement | null;
  if (!target) return;
  const element = target.closest<HTMLElement>('[data-action]');
  if (!element || !uiRoot.contains(element) || element.hasAttribute('disabled')) return;
  const action = element.dataset.action;

  switch (action) {
    case 'play':
      if (state !== 'menu') return;
      audio.unlock();
      audio.play('ui_click');
      void startRun('classic');
      break;
    case 'daily':
      if (state !== 'menu') return;
      audio.unlock();
      audio.play('ui_click');
      void startRun('daily', utcDateString());
      break;
    case 'howto':
    case 'achievements':
    case 'bucks':
    case 'settings':
      if (state !== 'menu') return;
      audio.play('ui_click');
      showMenu(action);
      break;
    case 'menu':
      if (state !== 'menu') return;
      audio.play('ui_back');
      showMenu('menu');
      break;
    case 'select-buck': {
      const buckId = element.dataset.buck as BuckId | undefined;
      const current = latestSave();
      if (!buckId || !current.unlockedBucks.includes(buckId) || current.selectedBuck === buckId) return;
      commitSave(selectBuck(current, buckId));
      audio.play('ui_click');
      uiRoot.innerHTML = renderBucks(save, portrait);
      uiRoot.scrollTop = 0;
      announce(`${getBuck(buckId)?.name ?? 'Buck'} equipped.`);
      requestAnimationFrame(() => focusInitial(uiRoot, '#screen-title'));
      break;
    }
    case 'reset-progress':
      handleResetProgress(element);
      break;
    case 'resume':
      if (state === 'paused') resumeGame();
      break;
    case 'restart':
      if (state === 'paused') restartRun();
      break;
    case 'quit':
      if (state === 'paused' || state === 'gameover') quitToMenu();
      break;
    case 'retry':
      if (state === 'gameover') restartRun();
      break;
    case 'share-score':
      void shareScore();
      break;
    case 'toggle-mute':
      if (state === 'paused') toggleMute();
      break;
    default:
      break;
  }
}

function onUiInput(event: Event): void {
  const target = event.target as HTMLInputElement | null;
  if (!target || state !== 'menu' || menuScreen !== 'settings') return;
  switch (target.id) {
    case 'opt-volume': {
      const value = Math.max(0, Math.min(100, Number(target.value)));
      commitSave(updateSettings(latestSave(), { volume: value / 100 }));
      audio.unlock();
      audio.setVolume(save.settings.volume);
      const output = document.getElementById('volume-out');
      if (output) output.textContent = `${Math.round(value)}%`;
      break;
    }
    case 'opt-mute': {
      commitSave(updateSettings(latestSave(), { muted: target.checked }));
      audio.unlock();
      audio.setMuted(save.settings.muted);
      updateMuteButton();
      break;
    }
    case 'opt-motion': {
      commitSave(updateSettings(latestSave(), { reduceMotion: target.checked }));
      syncBodyClasses();
      break;
    }
    default:
      break;
  }
}

function handleResetProgress(button: HTMLElement): void {
  if (!button.classList.contains('is-armed')) {
    button.classList.add('is-armed');
    button.innerHTML = `${icon('retry', 17)} Click again to erase all progress`;
    if (resetTimer !== null) window.clearTimeout(resetTimer);
    resetTimer = window.setTimeout(() => {
      resetTimer = null;
      button.classList.remove('is-armed');
      button.innerHTML = `${icon('retry', 17)} Reset progress…`;
    }, 4500);
    return;
  }
  if (resetTimer !== null) window.clearTimeout(resetTimer);
  resetTimer = null;

  const previousSettings = { ...latestSave().settings };
  let next = createDefaultSave(previousSettings.reduceMotion);
  next = updateSettings(next, previousSettings);
  if (storage) {
    clearSave(storage);
    try {
      storage.removeItem(ANALYTICS_KEY);
    } catch {
      // Ignore unavailable storage.
    }
  }
  commitSave(next);
  audio.setMuted(save.settings.muted);
  audio.setVolume(save.settings.volume);
  updateMuteButton();
  analytics = new AnalyticsClient(storage, externalAdapter);
  toastedAchievements = new Set();
  syncBodyClasses();
  uiRoot.innerHTML = renderSettings(save, persistent, analytics.getTotals(), analytics.localOnly, reducedBySystem);
  uiRoot.scrollTop = 0;
  showToast({ icon: 'retry', title: 'Progress reset', message: 'Scores, unlocks and local analytics were cleared.' });
  announce('Progress reset.');
  requestAnimationFrame(() => focusInitial(uiRoot, '#screen-title'));
}

function bindEvents(): void {
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('pointerdown', () => audio.unlock(), { passive: true });
  window.addEventListener('keydown', () => audio.unlock());

  uiRoot.addEventListener('click', onUiClick);
  uiRoot.addEventListener('input', onUiInput);

  btnPause.addEventListener('click', () => {
    btnPause.blur();
    if (state === 'playing') pauseGame();
    else if (state === 'paused') resumeGame();
  });

  btnMute.addEventListener('click', () => {
    btnMute.blur();
    toggleMute();
  });

  hudFeverBtn.addEventListener('click', () => {
    hudFeverBtn.blur();
    if (state === 'playing') currentEngine?.queueFever();
  });

  // D-pad: each press is one hop; hold repeats through the HUD loop.
  touchControls.querySelectorAll<HTMLButtonElement>('.dpad-btn').forEach((button) => {
    const dir = button.dataset.dir as Direction | undefined;
    if (!dir) return;
    const release = (event: PointerEvent): void => {
      if (touchDir === dir) touchDir = null;
      button.classList.remove('is-pressed');
      try {
        if (button.hasPointerCapture(event.pointerId)) button.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore capture errors.
      }
    };
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      if (state !== 'playing' || !currentEngine) return;
      touchDir = dir;
      touchRepeatAt = performance.now() + 170;
      currentEngine.queueMove(dir);
      button.classList.add('is-pressed');
      try {
        button.setPointerCapture(event.pointerId);
      } catch {
        // Ignore capture errors.
      }
    });
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
    button.addEventListener('contextmenu', (event) => event.preventDefault());
  });

  touchDodgeBtn.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    if (state !== 'playing' || !currentEngine) return;
    touchDodgeBtn.classList.add('is-pressed');
    currentEngine.queueDodge(heldDirs[heldDirs.length - 1] ?? touchDir ?? undefined);
  });
  const clearDodgePressed = (): void => touchDodgeBtn.classList.remove('is-pressed');
  touchDodgeBtn.addEventListener('pointerup', clearDodgePressed);
  touchDodgeBtn.addEventListener('pointercancel', clearDodgePressed);
  touchDodgeBtn.addEventListener('contextmenu', (event) => event.preventDefault());

  touchFeverBtn.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    if (state !== 'playing' || !currentEngine) return;
    touchFeverBtn.classList.add('is-pressed');
    currentEngine.queueFever();
  });
  const clearFeverPressed = (): void => touchFeverBtn.classList.remove('is-pressed');
  touchFeverBtn.addEventListener('pointerup', clearFeverPressed);
  touchFeverBtn.addEventListener('pointercancel', clearFeverPressed);
  touchFeverBtn.addEventListener('contextmenu', (event) => event.preventDefault());

  // Swipe on the play field (touch and pen only).
  phaserRoot.addEventListener('pointerdown', (event) => {
    if (state !== 'playing' || event.pointerType === 'mouse') return;
    swipeStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  phaserRoot.addEventListener('pointerup', (event) => {
    if (!swipeStart || swipeStart.id !== event.pointerId) {
      swipeStart = null;
      return;
    }
    const dx = event.clientX - swipeStart.x;
    const dy = event.clientY - swipeStart.y;
    swipeStart = null;
    if (state !== 'playing' || !currentEngine) return;
    if (Math.hypot(dx, dy) < 22) return;
    const dir: Direction = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy < 0 ? 'up' : 'down';
    currentEngine.queueMove(dir);
  });
  phaserRoot.addEventListener('pointercancel', () => {
    swipeStart = null;
  });

  window.addEventListener('blur', () => {
    heldDirs = [];
    touchDir = null;
    if (state === 'playing') pauseGame();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'playing') pauseGame();
  });

  window.addEventListener('error', () => {
    if (bootComplete) reportError('runtime');
  });
  window.addEventListener('unhandledrejection', () => {
    if (bootComplete) reportError('promise');
  });
}

// ---------------------------------------------------------------- boot

async function boot(): Promise<void> {
  syncBodyClasses();
  updateMuteButton();
  btnPause.innerHTML = icon('pause', 20);
  bindEvents();

  const loading = document.getElementById('loading-screen');
  try {
    await Promise.race([
      document.fonts.ready,
      new Promise<void>((resolve) => window.setTimeout(resolve, 1400)),
    ]);
  } catch {
    // Continue even if the font loading API is unavailable.
  }
  await new Promise<void>((resolve) => window.setTimeout(resolve, 450));
  loading?.classList.add('is-hidden');
  window.setTimeout(() => loading?.remove(), 550);
  showMenu('menu');
  bootComplete = true;
}

void boot();
