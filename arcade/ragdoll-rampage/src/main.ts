import '@fontsource/black-ops-one/latin-400.css';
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
import { GAME_SLUG, GAME_TITLE, VIEW_HEIGHT, VIEW_WIDTH } from './game/constants';
import { createRagdollAchievements, RAGDOLL_ACHIEVEMENTS } from './game/achievements';
import { RagdollFighterEngine, type FightEvent, type FightInput } from './game/fightingEngine';
import { RagdollRampageScene } from './game/scene';
import { RagdollAudio } from './game/sound';
import { applyRagdollRunToSave, createRagdollSaveManager, type RagdollSaveData } from './game/storage';
import './styles.css';

const saveManager = createRagdollSaveManager();
let saveData: RagdollSaveData = saveManager.load().data;

const a11y = new AccessibilityManager(saveData.settings);
a11y.applyDomClasses();
const audioBus = new AudioManager();
audioBus.setMuted(saveData.settings.muted);
audioBus.setVolume(saveData.settings.volume);
const sound = new RagdollAudio(audioBus);

const achievements = createRagdollAchievements();
const leaderboard = new LeaderboardClient(GAME_SLUG);
const integration = new ArcadeIntegration(GAME_SLUG, GAME_TITLE);
const beta = new BetaAnalyticsClient(GAME_SLUG, GAME_TITLE);
ensureFeedbackStyles();
const perf = new PerfMonitor();
const lifecycle = new GameLifecycle(60);
const input = new InputManager();
input.attach(window);

let engine: RagdollFighterEngine | null = null;
let sceneRef: RagdollRampageScene | null = null;
let activeModal: 'menu' | 'achievements' | 'settings' | 'feedback' | 'paused' | 'gameover' | null = 'menu';
let feedbackBackTarget: 'menu' | 'gameover' = 'menu';
let feedbackDraft = createFeedbackDraft();
let hasLaunchedOnce = false;
let lastNewBest = false;
let lastUnlocks: string[] = [];
let settingsMessage = '';

// Touch arcade pad flags (pointerId-tracked so multi-touch attacks never cancel movement/block!)
let padMoveX = 0;
let movePointerId: number | null = null;
let blockPointerId: number | null = null;
let padJumpQueued = false;
let padPunchQueued = false;
let padKickQueued = false;
let padGrabQueued = false;
let padBlockHeld = false;

const appEl = document.getElementById('app')!;
const uiRoot = document.getElementById('ui-root')!;
const phaserRoot = document.getElementById('phaser-root')!;
const stageWrap = document.getElementById('stage-wrap')!;
const hudHp = document.getElementById('hud-hp')!;
const hudHpBar = document.getElementById('hud-hp-bar')!;
const hudGuardBar = document.getElementById('hud-guard-bar')!;
const hudFoeName = document.getElementById('hud-foe-name')!;
const hudFoeRole = document.getElementById('hud-foe-role')!;
const hudFoeHp = document.getElementById('hud-foe-hp')!;
const hudFoeBar = document.getElementById('hud-foe-bar')!;
const hudWave = document.getElementById('hud-wave')!;
const hudTimer = document.getElementById('hud-timer')!;
const hudScore = document.getElementById('hud-score')!;
const loadingScreen = document.getElementById('loading-screen');

function syncHubSummary(): void {
  integration.publishHubSummary({
    bestScore: saveData.bestScore,
    bestLabel: `${saveData.bestScore.toLocaleString()} pts · Round ${saveData.career.bestWave}`,
    runs: saveData.career.runs,
    achievementsUnlocked: saveData.unlockedAchievements.length,
    achievementsTotal: RAGDOLL_ACHIEVEMENTS.length,
  });
}
syncHubSummary();

function startArena(isRetry = false): void {
  audioBus.unlock();
  sound.playClick();
  (document.activeElement as HTMLElement | null)?.blur?.();
  if (isRetry && hasLaunchedOnce) beta.trackRetry();
  else {
    hasLaunchedOnce = true;
    beta.trackLaunch();
  }
  const seed = `rr3-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  engine = new RagdollFighterEngine({ seed });
  sceneRef?.clearEffects();
  clearPadInputs();
  input.clearTransient();
  activeModal = null;
  lastNewBest = false;
  lastUnlocks = [];
  lifecycle.transition('playing');
  appEl.setAttribute('data-state', 'playing');
  sound.startFoundryAmbience();
  updateHud(engine);
  renderOverlay();
}

function clearPadInputs(): void {
  padMoveX = 0;
  movePointerId = null;
  blockPointerId = null;
  padJumpQueued = false;
  padPunchQueued = false;
  padKickQueued = false;
  padGrabQueued = false;
  padBlockHeld = false;
}

function finishRun(): void {
  if (!engine) return;
  clearPadInputs();
  sound.stopFoundryAmbience();
  lifecycle.transition('gameover');
  appEl.setAttribute('data-state', 'gameover');
  const sum = engine.getSummary();
  beta.trackSessionComplete(sum.durationSec, engine.victory);
  const res = applyRagdollRunToSave(saveData, sum);
  const ach = achievements.evaluate(res.next.unlockedAchievements, { run: sum, career: res.next.career });
  res.next.unlockedAchievements = ach.allUnlocked;
  saveData = res.next;
  saveManager.save(saveData);
  leaderboard.recordLocalScore('tournament', sum.score, `Round ${sum.wave} · ${engine.victory ? 'CHAMPION' : 'K.O.'}`);
  syncHubSummary();
  lastNewBest = res.isNewBest;
  lastUnlocks = ach.newlyUnlocked.map((a) => a.title);
  activeModal = 'gameover';
  renderOverlay();
}

function handleEvents(events: FightEvent[]): void {
  for (const ev of events) {
    if (ev.type === 'whoosh') sound.playWhoosh();
    else if (ev.type === 'hit') sound.playHit(false);
    else if (ev.type === 'heavy-hit') sound.playHit(true);
    else if (ev.type === 'block') sound.playBlock();
    else if (ev.type === 'parry') sound.playParry();
    else if (ev.type === 'throw') sound.playThrow();
    else if (ev.type === 'crate-break') sound.playCrateBreak();
    else if (ev.type === 'bell') sound.playBell();
    else if (ev.type === 'ko' || ev.type === 'ringout') sound.playKo();
    else if (ev.type === 'victory') {
      sound.playVictory();
      finishRun();
    } else if (ev.type === 'defeat') {
      sound.playKo();
      finishRun();
    }
  }
}

function updateHud(eng: RagdollFighterEngine): void {
  const pHp = Math.max(0, Math.round(eng.player.hp));
  hudHp.textContent = `${pHp}/${eng.player.maxHp}`;
  hudHpBar.style.width = `${Math.max(0, Math.min(100, (pHp / eng.player.maxHp) * 100)).toFixed(1)}%`;
  hudGuardBar.style.width = `${Math.max(0, Math.min(100, eng.player.guard)).toFixed(1)}%`;

  const fHp = Math.max(0, Math.round(eng.opponent.hp));
  hudFoeName.textContent = eng.opponent.name;
  hudFoeRole.textContent = eng.opponent.title;
  hudFoeHp.textContent = `${fHp}/${eng.opponent.maxHp}`;
  hudFoeBar.style.width = `${Math.max(0, Math.min(100, (fHp / eng.opponent.maxHp) * 100)).toFixed(1)}%`;

  hudWave.textContent = `ROUND ${eng.round}`;
  hudTimer.textContent = String(Math.ceil(eng.roundTimer));
  hudScore.textContent = `${eng.score.toLocaleString()} PTS`;
}

let lastMoveX = 0;

function pollShortcuts(): void {
  const snap = input.poll();
  lastMoveX = snap.move.x;
  if (snap.pausePressed) {
    if (lifecycle.getState() === 'playing') {
      clearPadInputs();
      input.clearTransient();
      sound.stopFoundryAmbience();
      lifecycle.transition('paused');
      appEl.setAttribute('data-state', 'paused');
      activeModal = 'paused';
      renderOverlay();
    } else if (lifecycle.getState() === 'paused') {
      input.clearTransient();
      activeModal = null;
      lifecycle.transition('playing');
      appEl.setAttribute('data-state', 'playing');
      sound.startFoundryAmbience();
      renderOverlay();
    }
  }
  if (
    snap.retryPressed &&
    (lifecycle.getState() === 'playing' || lifecycle.getState() === 'paused' || lifecycle.getState() === 'gameover') &&
    activeModal !== 'feedback'
  ) {
    startArena(true);
  }
}

function pollCombatInput(): FightInput {
  const ci: FightInput = {
    moveX: padMoveX !== 0 ? padMoveX : lastMoveX,
    jumpPressed:
      input.consumeKeyPress('Space') ||
      input.consumeKeyPress('KeyW') ||
      input.consumeKeyPress('ArrowUp') ||
      padJumpQueued,
    punchPressed: input.consumeKeyPress('KeyJ') || padPunchQueued,
    kickPressed: input.consumeKeyPress('KeyK') || padKickQueued,
    grabPressed: input.consumeKeyPress('KeyL') || padGrabQueued,
    blockHeld: input.isKeyDown('ShiftLeft') || input.isKeyDown('ShiftRight') || padBlockHeld,
  };
  padJumpQueued = false;
  padPunchQueued = false;
  padKickQueued = false;
  padGrabQueued = false;
  return ci;
}

function renderOverlay(): void {
  if (!activeModal) {
    uiRoot.innerHTML = '';
    return;
  }
  if (activeModal === 'menu') {
    uiRoot.innerHTML = `
      <section class="rr-title-stage menu-screen" aria-label="Ragdoll Rampage main menu">
        <div class="rr-title-col">
          <div class="fds-beta-pill">PUBLIC BETA — HELP SHAPE THE GAME</div>
          <img class="rr-logo-img" src="./logo.svg" alt="Ragdoll Rampage" width="410" height="122" />
          <p class="rr-hook">Skill-based physics fighting tournament. Face four distinct rivals across structured combat rounds—chain 3-hit combos, time Perfect Parries, break blocks with Power Throws, and launch foes for Ring-Out K.O.s.</p>
          <div class="rr-controls-card">
            <div class="rr-ctrl-chip"><strong>A / D · SPACE</strong><span>Footwork &amp; Jump</span></div>
            <div class="rr-ctrl-chip"><strong>J · K</strong><span>3-Hit Punch &amp; Launch Kick</span></div>
            <div class="rr-ctrl-chip"><strong>L · SHIFT</strong><span>Grab/Throw &amp; Block/Parry</span></div>
          </div>
          <div class="rr-actions">
            <button class="rr-btn rr-btn--fight" data-action="play-arena">Enter Ring</button>
            <button class="rr-btn rr-btn--sm" data-action="feedback">Beta Feedback</button>
            <button class="rr-btn rr-btn--sm" data-action="achievements">Trophies (${saveData.unlockedAchievements.length}/${RAGDOLL_ACHIEVEMENTS.length})</button>
            <button class="rr-btn rr-btn--sm" data-action="settings">Config &amp; Save</button>
          </div>
          <p class="rr-note">Tip: Left-Click also Punches &amp; Right-Click Kicks. Grab (L) beats Blocking rivals! Tap Shift right as an attack lands for a Perfect Parry stagger. ${LOCAL_STORAGE_WARNING}</p>
        </div>
      </section>
    `;
  } else if (activeModal === 'achievements') {
    const items = RAGDOLL_ACHIEVEMENTS.map((a) => {
      const ok = saveData.unlockedAchievements.includes(a.id);
      return `<div class="rr-ach ${ok ? 'unlocked' : ''}"><div><strong>${a.title}</strong><br><span style="color:var(--ash);font-size:0.78rem">${a.description}</span></div><span style="color:var(--emerald);font-weight:700">${ok ? 'UNLOCKED' : a.tier}</span></div>`;
    }).join('');
    uiRoot.innerHTML = `
      <section class="rr-plate-modal"><h2>RING TROPHIES</h2><div class="rr-list">${items}</div><div class="rr-actions"><button class="rr-btn rr-btn--fight" data-action="menu">Back</button></div></section>
    `;
  } else if (activeModal === 'settings') {
    const s = a11y.get();
    uiRoot.innerHTML = `
      <section class="rr-plate-modal"><h2>RING SETTINGS</h2>
        <label class="rr-setting"><span>Mute Sound</span><input type="checkbox" id="set-muted" ${s.muted ? 'checked' : ''}></label>
        <label class="rr-setting"><span>Volume (${Math.round(s.volume * 100)}%)</span><input type="range" id="set-vol" min="0" max="1" step="0.05" value="${s.volume}"></label>
        <label class="rr-setting"><span>High Contrast Outlines</span><input type="checkbox" id="set-hc" ${s.highContrast ? 'checked' : ''}></label>
        <label class="rr-setting"><span>Reduced Motion (No Screen Shake)</span><input type="checkbox" id="set-rm" ${s.reduceMotion ? 'checked' : ''}></label>
        <div class="rr-actions">
          <button class="rr-btn rr-btn--sm" data-action="export-save">Export Save</button>
          <button class="rr-btn rr-btn--sm" data-action="import-save">Import Save</button>
          <input type="file" id="import-save-file" accept=".json,application/json" hidden />
          <button class="rr-btn rr-btn--fight" data-action="menu">Done</button>
        </div>
        ${settingsMessage ? `<p class="rr-note" style="color:var(--emerald)">${settingsMessage}</p>` : ''}
        <p class="rr-note">${LOCAL_STORAGE_WARNING}</p>
      </section>
    `;
  } else if (activeModal === 'feedback') {
    uiRoot.innerHTML = renderFeedbackModalHtml(GAME_TITLE, feedbackDraft, feedbackBackTarget);
  } else if (activeModal === 'paused') {
    uiRoot.innerHTML = `
      <section class="rr-plate-modal pause-panel"><h2>TIME OUT</h2>
        <div class="rr-actions"><button class="rr-btn rr-btn--fight" data-action="resume">Resume</button><button class="rr-btn" data-action="restart">Rematch (R)</button><button class="rr-btn rr-btn--sm" data-action="menu">Title</button></div>
      </section>
    `;
  } else if (activeModal === 'gameover' && engine) {
    const sum = engine.getSummary();
    uiRoot.innerHTML = `
      <section class="rr-plate-modal gameover-panel">
        <div class="rr-section-lbl">${engine.victory ? 'TOURNAMENT CHAMPION!' : lastNewBest ? 'NEW RING RECORD!' : 'KNOCKED OUT'} · ROUND ${sum.wave}</div>
        <h2>${sum.score.toLocaleString()} PTS</h2>
        <div class="rr-stats-grid">
          <div class="rr-stat-box"><span class="rr-lbl">KOs</span><strong style="color:var(--emerald)">${sum.kos}</strong></div>
          <div class="rr-stat-box"><span class="rr-lbl">RING OUTS</span><strong style="color:var(--yellow)">${engine.ringOutKos}</strong></div>
          <div class="rr-stat-box"><span class="rr-lbl">THROWS</span><strong>${engine.throwsLanded}</strong></div>
          <div class="rr-stat-box"><span class="rr-lbl">PARRIES</span><strong style="color:var(--cobalt)">${engine.parriesLanded}</strong></div>
        </div>
        ${lastUnlocks.length ? `<p class="rr-note" style="color:var(--emerald)">Unlocked: ${lastUnlocks.join(' · ')}</p>` : ''}
        <div class="fds-quick-fb">
          <span>Public Beta — How did the fighting feel?</span>
          <button type="button" data-quick-fb="up">👍 Enjoyed it</button>
          <button type="button" data-quick-fb="down">👎 Needs work</button>
          <button type="button" data-action="feedback-from-end">⭐ Rate / 🐛 Report Bug</button>
        </div>
        <div class="rr-actions"><button class="rr-btn rr-btn--fight" data-action="restart">Rematch (R)</button><button class="rr-btn rr-btn--sm" data-action="menu">Title</button></div>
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
  if (act === 'play-arena') startArena(false);
  else if (act === 'restart') startArena(true);
  else if (act === 'feedback') { feedbackBackTarget = 'menu'; feedbackDraft = createFeedbackDraft(); activeModal = 'feedback'; renderOverlay(); }
  else if (act === 'feedback-from-end') { feedbackBackTarget = 'gameover'; feedbackDraft = createFeedbackDraft(); activeModal = 'feedback'; renderOverlay(); }
  else if (act === 'gameover') { activeModal = 'gameover'; renderOverlay(); }
  else if (act === 'resume') {
    btn.blur();
    activeModal = null;
    lifecycle.transition('playing');
    appEl.setAttribute('data-state', 'playing');
    sound.startFoundryAmbience();
    renderOverlay();
  } else if (act === 'achievements') { activeModal = 'achievements'; renderOverlay(); }
  else if (act === 'settings') { settingsMessage = ''; activeModal = 'settings'; renderOverlay(); }
  else if (act === 'menu') {
    clearPadInputs();
    sound.stopFoundryAmbience();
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
    a.download = 'ragdoll-rampage-save.json';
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

// Optional Mouse Left=Punch, Right=Kick (never replaces J/K/L/Shift keyboard controls!)
stageWrap.addEventListener('pointerdown', (e) => {
  if (lifecycle.getState() !== 'playing' || (e.target as HTMLElement).closest('button')) return;
  if (e.pointerType === 'mouse') {
    audioBus.unlock();
    if (e.button === 2) padKickQueued = true;
    else padPunchQueued = true;
  }
});
stageWrap.addEventListener('contextmenu', (e) => e.preventDefault());

// Mobile Arcade Fight Pad Bindings (independent pointerId tracking + pointer capture for true two-thumb play)
const bindMoveHold = (id: string, dir: -1 | 1) => {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('pointerdown', (e) => {
    if (lifecycle.getState() !== 'playing') return;
    e.stopPropagation();
    el.blur();
    audioBus.unlock();
    if (movePointerId !== null) return;
    movePointerId = e.pointerId;
    try { el.setPointerCapture(e.pointerId); } catch { /* synthetic event */ }
    padMoveX = dir;
  });
  const release = (e: PointerEvent) => {
    if (movePointerId === e.pointerId && padMoveX === dir) {
      movePointerId = null;
      padMoveX = 0;
    }
  };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
};
bindMoveHold('pad-left', -1);
bindMoveHold('pad-right', 1);

const blockPad = document.getElementById('pad-block');
if (blockPad) {
  blockPad.addEventListener('pointerdown', (e) => {
    if (lifecycle.getState() !== 'playing') return;
    e.stopPropagation();
    blockPad.blur();
    audioBus.unlock();
    if (blockPointerId !== null) return;
    blockPointerId = e.pointerId;
    try { blockPad.setPointerCapture(e.pointerId); } catch { /* synthetic event */ }
    padBlockHeld = true;
  });
  const releaseBlock = (e: PointerEvent) => {
    if (blockPointerId === e.pointerId) {
      blockPointerId = null;
      padBlockHeld = false;
    }
  };
  blockPad.addEventListener('pointerup', releaseBlock);
  blockPad.addEventListener('pointercancel', releaseBlock);
}
const releaseGlobalPad = (e: PointerEvent) => {
  if (e.pointerId === movePointerId) {
    movePointerId = null;
    padMoveX = 0;
  }
  if (e.pointerId === blockPointerId) {
    blockPointerId = null;
    padBlockHeld = false;
  }
};
window.addEventListener('pointerup', releaseGlobalPad);
window.addEventListener('pointercancel', releaseGlobalPad);
window.addEventListener('blur', clearPadInputs);
document.getElementById('pad-jump')?.addEventListener('pointerdown', (e) => { if (lifecycle.getState() !== 'playing') return; e.stopPropagation(); (e.currentTarget as HTMLElement).blur(); audioBus.unlock(); padJumpQueued = true; });
document.getElementById('pad-punch')?.addEventListener('pointerdown', (e) => { if (lifecycle.getState() !== 'playing') return; e.stopPropagation(); (e.currentTarget as HTMLElement).blur(); audioBus.unlock(); padPunchQueued = true; });
document.getElementById('pad-kick')?.addEventListener('pointerdown', (e) => { if (lifecycle.getState() !== 'playing') return; e.stopPropagation(); (e.currentTarget as HTMLElement).blur(); audioBus.unlock(); padKickQueued = true; });
document.getElementById('pad-grab')?.addEventListener('pointerdown', (e) => { if (lifecycle.getState() !== 'playing') return; e.stopPropagation(); (e.currentTarget as HTMLElement).blur(); audioBus.unlock(); padGrabQueued = true; });

document.getElementById('btn-pause')?.addEventListener('click', (e) => {
  (e.currentTarget as HTMLElement).blur();
  if (lifecycle.getState() === 'playing') {
    clearPadInputs();
    input.clearTransient();
    sound.stopFoundryAmbience();
    lifecycle.transition('paused');
    appEl.setAttribute('data-state', 'paused');
    activeModal = 'paused';
    renderOverlay();
  } else if (lifecycle.getState() === 'paused') {
    input.clearTransient();
    activeModal = null;
    lifecycle.transition('playing');
    appEl.setAttribute('data-state', 'playing');
    sound.startFoundryAmbience();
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
    clearPadInputs();
    sound.stopFoundryAmbience();
    activeModal = 'paused';
    appEl.setAttribute('data-state', 'paused');
    renderOverlay();
  },
  (hidden) => {
    if (hidden) audioBus.suspend();
    else audioBus.resume();
  },
);

const scene = new RagdollRampageScene({
  getEngine: () => engine,
  getInput: pollCombatInput,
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
  backgroundColor: '#140f0d',
  antialias: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: VIEW_WIDTH, height: VIEW_HEIGHT },
  scene: [scene],
});

phaserRoot.dataset.renderer = game.renderer?.type === Phaser.WEBGL ? 'webgl' : 'canvas';
lifecycle.transition('menu');
appEl.setAttribute('data-state', 'menu');
renderOverlay();
loadingScreen?.remove();

(window as unknown as Record<string, unknown>).__FDS_RAGDOLL_RAMPAGE__ = {
  getState: () => lifecycle.getState(),
  getRound: () => engine?.round ?? 1,
  getRoundPhase: () => engine?.roundPhase ?? 'intro',
  getScore: () => engine?.score ?? 0,
  getPlayerHp: () => engine?.player.hp ?? 0,
  getPlayerX: () => engine?.player.x ?? 0,
  getPlayerMove: () => engine?.player.move ?? 'idle',
  getOpponentHp: () => engine?.opponent.hp ?? 0,
  getKos: () => engine?.kos ?? 0,
  getRingOutKos: () => engine?.ringOutKos ?? 0,
  getPerf: () => perf.snapshot(),
  getRenderer: () => phaserRoot.dataset.renderer,
};
