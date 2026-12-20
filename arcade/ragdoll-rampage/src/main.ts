import '@fontsource/black-ops-one/latin-400.css';
import '@fontsource/russo-one/latin-400.css';
import Phaser from 'phaser';
import {
  AccessibilityManager,
  ArcadeIntegration,
  AudioManager,
  FDS_ARCADE_HUB_URL,
  GameLifecycle,
  InputManager,
  LeaderboardClient,
  LOCAL_STORAGE_WARNING,
  PerfMonitor,
  shouldPreferCanvasRenderer,
} from '@fds/arcade-sdk';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  ARENAS,
  FIGHTING_STYLES,
  GAME_SLUG,
  GAME_TITLE,
  type ArenaId,
  type FightingStyleId,
} from './game/constants';
import { createRagdollAchievements, RAGDOLL_ACHIEVEMENTS } from './game/achievements';
import { RagdollBrawlEngine, type CombatEvent, type CombatInput } from './game/brawlEngine';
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
const perf = new PerfMonitor();
const lifecycle = new GameLifecycle(60);
const input = new InputManager();
input.attach(window);

let engine: RagdollBrawlEngine | null = null;
let sceneRef: RagdollRampageScene | null = null;
let activeModal: 'menu' | 'achievements' | 'settings' | 'paused' | 'gameover' | null = 'menu';
let lastNewBest = false;
let lastUnlocks: string[] = [];
let settingsMessage = '';

let aimAngle = 0;
let attackQueued = false;
let secondaryQueued = false;
let touchJumpQueued = false;
let leftTouchId: number | null = null;
let leftOriginX = 0;
let leftOriginY = 0;
let rightTouchId: number | null = null;
let rightOriginX = 0;
let rightOriginY = 0;

const appEl = document.getElementById('app')!;
const uiRoot = document.getElementById('ui-root')!;
const phaserRoot = document.getElementById('phaser-root')!;
const stageWrap = document.getElementById('stage-wrap')!;
const hudHp = document.getElementById('hud-hp')!;
const hudHpBar = document.getElementById('hud-hp-bar')!;
const hudWave = document.getElementById('hud-wave')!;
const hudScore = document.getElementById('hud-score')!;
const contextPill = document.getElementById('context-pill')!;
const loadingScreen = document.getElementById('loading-screen');

function syncHubSummary(): void {
  integration.publishHubSummary({
    bestScore: saveData.bestScore,
    bestLabel: `${saveData.bestScore.toLocaleString()} pts · Stage ${saveData.career.bestWave}`,
    runs: saveData.career.runs,
    achievementsUnlocked: saveData.unlockedAchievements.length,
    achievementsTotal: RAGDOLL_ACHIEVEMENTS.length,
  });
}
syncHubSummary();

function startArena(): void {
  audioBus.unlock();
  sound.playClick();
  (document.activeElement as HTMLElement | null)?.blur?.();
  const seed = `rr2-${saveData.selectedArena}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  engine = new RagdollBrawlEngine({
    style: saveData.selectedStyle,
    arenaId: saveData.selectedArena,
    seed,
  });
  sceneRef?.clearEffects();
  activeModal = null;
  lastNewBest = false;
  lastUnlocks = [];
  lifecycle.transition('playing');
  appEl.setAttribute('data-state', 'playing');
  sound.startFoundryAmbience();
  updateHud(engine);
  renderOverlay();
}

function finishRun(): void {
  if (!engine) return;
  sound.stopFoundryAmbience();
  lifecycle.transition('gameover');
  appEl.setAttribute('data-state', 'gameover');
  const sum = engine.getSummary();
  const res = applyRagdollRunToSave(saveData, sum);
  const ach = achievements.evaluate(res.next.unlockedAchievements, { run: sum, career: res.next.career });
  res.next.unlockedAchievements = ach.allUnlocked;
  saveData = res.next;
  saveManager.save(saveData);
  leaderboard.recordLocalScore('survival', sum.score, `Stage ${sum.wave} · ${sum.style}`);
  syncHubSummary();
  lastNewBest = res.isNewBest;
  lastUnlocks = ach.newlyUnlocked.map((a) => a.title);
  activeModal = 'gameover';
  renderOverlay();
}

function handleEvents(events: CombatEvent[]): void {
  for (const ev of events) {
    if (ev.type === 'swing') sound.playSwing();
    else if (ev.type === 'hit') sound.playHit(ev.intensity ?? 0.7);
    else if (ev.type === 'arrow') sound.playArrow();
    else if (ev.type === 'shotgun') sound.playShotgun();
    else if (ev.type === 'explosion') sound.playExplosion();
    else if (ev.type === 'collapse') sound.playCollapse();
    else if (ev.type === 'bounce') sound.playBounce();
    else if (ev.type === 'pickup') sound.playPickup();
    else if (ev.type === 'ko' || ev.type === 'wave-clear') sound.playKo();
    else if (ev.type === 'ringout') sound.playRingOut();
    else if (ev.type === 'mount') sound.playMount();
    else if (ev.type === 'player-ko') {
      sound.playExplosion();
      finishRun();
    }
  }
}

function updateHud(eng: RagdollBrawlEngine): void {
  const hp = Math.max(0, Math.round(eng.player.hp));
  hudHp.textContent = `${hp}/${eng.player.maxHp}`;
  hudHpBar.style.width = `${Math.max(0, Math.min(100, (hp / eng.player.maxHp) * 100)).toFixed(1)}%`;
  hudWave.textContent = `S${eng.wave} · ${eng.enemies.filter((e) => e.alive).length} LEFT`;
  hudScore.textContent = eng.score.toLocaleString();
  if (eng.contextualPrompt) {
    contextPill.textContent = eng.contextualPrompt;
    contextPill.classList.add('visible');
  } else {
    contextPill.classList.remove('visible');
  }
}

function pollCombatInput(): CombatInput {
  const snap = input.poll();
  if (snap.pausePressed) {
    if (lifecycle.getState() === 'playing') {
      sound.stopFoundryAmbience();
      lifecycle.transition('paused');
      appEl.setAttribute('data-state', 'paused');
      activeModal = 'paused';
      renderOverlay();
    } else if (lifecycle.getState() === 'paused') {
      activeModal = null;
      lifecycle.transition('playing');
      appEl.setAttribute('data-state', 'playing');
      sound.startFoundryAmbience();
      renderOverlay();
    }
  }
  if (snap.retryPressed && lifecycle.getState() !== 'menu') {
    startArena();
  }

  const jumpPressed =
    input.consumeKeyPress('KeyW') ||
    input.consumeKeyPress('ArrowUp') ||
    input.consumeKeyPress('Space') ||
    touchJumpQueued;
  const jumpHeld = input.isKeyDown('KeyW') || input.isKeyDown('ArrowUp') || input.isKeyDown('Space');

  const ci: CombatInput = {
    moveX: snap.move.x,
    jumpPressed,
    jumpHeld,
    aimAngle,
    attackPressed: attackQueued || input.consumeKeyPress('KeyJ'),
    secondaryPressed: secondaryQueued || input.consumeKeyPress('KeyK'),
    contextualPressed: snap.contextualPressed,
  };
  attackQueued = false;
  secondaryQueued = false;
  touchJumpQueued = false;
  return ci;
}

function renderOverlay(): void {
  if (!activeModal) {
    uiRoot.innerHTML = '';
    return;
  }
  if (activeModal === 'menu') {
    const styleCards = FIGHTING_STYLES.map(
      (s) =>
        `<button type="button" class="rr-tag-card ${saveData.selectedStyle === s.id ? 'selected' : ''}" data-pick-style="${s.id}"><strong>${s.name}</strong><span>${s.tagline}</span></button>`,
    ).join('');
    const arenaCards = ARENAS.map(
      (a) =>
        `<button type="button" class="rr-tag-card ${saveData.selectedArena === a.id ? 'selected' : ''}" data-pick-arena="${a.id}"><strong>${a.name}</strong><span>${a.subtitle}</span></button>`,
    ).join('');
    uiRoot.innerHTML = `
      <section class="rr-title-stage menu-screen" aria-label="Ragdoll Rampage main menu">
        <div class="rr-title-col">
          <img class="rr-logo-img" src="./logo.svg" alt="Ragdoll Rampage" width="410" height="122" />
          <div class="rr-section-lbl">1. Fighting Style</div>
          <div class="rr-pick-row">${styleCards}</div>
          <div class="rr-section-lbl">2. Arena Stage</div>
          <div class="rr-pick-row">${arenaCards}</div>
          <div class="rr-actions">
            <button class="rr-btn rr-btn--fight" data-action="play-arena">Enter Arena</button>
            <button class="rr-btn rr-btn--sm" data-action="achievements">Trophies (${saveData.unlockedAchievements.length}/${RAGDOLL_ACHIEVEMENTS.length})</button>
            <button class="rr-btn rr-btn--sm" data-action="settings">Config &amp; Save</button>
          </div>
          <p class="rr-note">A/D Run · W/Space Jump (+Double Hop!) · Click/J Swing or Shoot · Right-Click/K Power Slam · E Drive Iron Hog or Grab Barrels · Launch foes into RING-OUT pits! ${LOCAL_STORAGE_WARNING}</p>
        </div>
      </section>
    `;
  } else if (activeModal === 'achievements') {
    const items = RAGDOLL_ACHIEVEMENTS.map((a) => {
      const ok = saveData.unlockedAchievements.includes(a.id);
      return `<div class="rr-ach ${ok ? 'unlocked' : ''}"><div><strong>${a.title}</strong><br><span style="color:var(--ash);font-size:0.78rem">${a.description}</span></div><span style="color:var(--emerald);font-weight:700">${ok ? 'UNLOCKED' : a.tier}</span></div>`;
    }).join('');
    uiRoot.innerHTML = `
      <section class="rr-plate-modal"><h2>SCRAPYARD TROPHIES</h2><div class="rr-list">${items}</div><div class="rr-actions"><button class="rr-btn rr-btn--fight" data-action="menu">Back</button></div></section>
    `;
  } else if (activeModal === 'settings') {
    const s = a11y.get();
    uiRoot.innerHTML = `
      <section class="rr-plate-modal"><h2>RIG SETTINGS</h2>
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
  } else if (activeModal === 'paused') {
    uiRoot.innerHTML = `
      <section class="rr-plate-modal pause-panel"><h2>TIME OUT</h2>
        <div class="rr-actions"><button class="rr-btn rr-btn--fight" data-action="resume">Resume</button><button class="rr-btn" data-action="restart">Rematch (R)</button><button class="rr-btn rr-btn--sm" data-action="menu">Hangar</button></div>
      </section>
    `;
  } else if (activeModal === 'gameover' && engine) {
    const sum = engine.getSummary();
    uiRoot.innerHTML = `
      <section class="rr-plate-modal gameover-panel">
        <div class="rr-section-lbl" style="margin-top:0">${lastNewBest ? 'NEW SCRAPYARD RECORD!' : 'KNOCKED OUT'} · STAGE ${sum.wave}</div>
        <h2>${sum.score.toLocaleString()} PTS</h2>
        <div class="rr-stats-grid">
          <div class="rr-stat-box"><span class="rr-lbl">KOs</span><strong style="color:var(--emerald)">${sum.kos}</strong></div>
          <div class="rr-stat-box"><span class="rr-lbl">RING OUTS</span><strong class="rr-amber">${engine.ringOutKos}</strong></div>
          <div class="rr-stat-box"><span class="rr-lbl">BUGGY KOs</span><strong>${sum.vehicleKos}</strong></div>
          <div class="rr-stat-box"><span class="rr-lbl">WRECKED</span><strong>${sum.propsSmashed}</strong></div>
        </div>
        ${lastUnlocks.length ? `<p class="rr-note" style="color:var(--emerald)">Unlocked: ${lastUnlocks.join(' · ')}</p>` : ''}
        <div class="rr-actions"><button class="rr-btn rr-btn--fight" data-action="restart">Rematch (R)</button><button class="rr-btn rr-btn--sm" data-action="menu">Switch Style</button></div>
      </section>
    `;
  }
}

uiRoot.addEventListener('click', (ev) => {
  const styleBtn = (ev.target as HTMLElement).closest<HTMLElement>('[data-pick-style]');
  if (styleBtn) {
    saveData.selectedStyle = styleBtn.dataset.pickStyle as FightingStyleId;
    saveManager.save(saveData);
    renderOverlay();
    return;
  }
  const arenaBtn = (ev.target as HTMLElement).closest<HTMLElement>('[data-pick-arena]');
  if (arenaBtn) {
    saveData.selectedArena = arenaBtn.dataset.pickArena as ArenaId;
    saveManager.save(saveData);
    renderOverlay();
    return;
  }
  const btn = (ev.target as HTMLElement).closest<HTMLElement>('[data-action]');
  if (!btn) return;
  const act = btn.dataset.action;
  if (act === 'play-arena' || act === 'restart') startArena();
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
  if (e.code === 'Escape' && (activeModal === 'settings' || activeModal === 'achievements')) {
    activeModal = 'menu';
    renderOverlay();
  }
});

contextPill.addEventListener('click', (e) => {
  (e.currentTarget as HTMLElement).blur();
  input.triggerContextual();
});
document.getElementById('btn-pause')?.addEventListener('click', (e) => {
  (e.currentTarget as HTMLElement).blur();
  if (lifecycle.getState() === 'playing') {
    sound.stopFoundryAmbience();
    lifecycle.transition('paused');
    appEl.setAttribute('data-state', 'paused');
    activeModal = 'paused';
    renderOverlay();
  } else if (lifecycle.getState() === 'paused') {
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

stageWrap.addEventListener('pointerdown', (e) => {
  if (lifecycle.getState() !== 'playing' || (e.target as HTMLElement).closest('button')) return;
  audioBus.unlock();
  if (e.pointerType === 'touch') {
    const rect = stageWrap.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    if (relX < rect.width * 0.5 && leftTouchId === null) {
      leftTouchId = e.pointerId;
      leftOriginX = e.clientX;
      leftOriginY = e.clientY;
    } else if (rightTouchId === null) {
      rightTouchId = e.pointerId;
      rightOriginX = e.clientX;
      rightOriginY = e.clientY;
    }
  } else {
    updateAimFromMouse(e);
    if (e.button === 2) secondaryQueued = true;
    else attackQueued = true;
  }
});

stageWrap.addEventListener('pointermove', (e) => {
  if (lifecycle.getState() !== 'playing') return;
  if (e.pointerType === 'touch') {
    if (e.pointerId === leftTouchId) {
      const dx = (e.clientX - leftOriginX) / 44;
      const dy = (e.clientY - leftOriginY) / 44;
      input.setTouchVector(Math.max(-1, Math.min(1, dx)), Math.max(-1, Math.min(1, dy)));
      if (dy < -0.58) touchJumpQueued = true;
    } else if (e.pointerId === rightTouchId) {
      const dx = e.clientX - rightOriginX;
      const dy = e.clientY - rightOriginY;
      if (Math.hypot(dx, dy) > 10) aimAngle = Math.atan2(dy, dx);
    }
  } else {
    updateAimFromMouse(e);
  }
});

const endTouch = (e: PointerEvent) => {
  if (e.pointerId === leftTouchId) {
    leftTouchId = null;
    input.setTouchVector(0, 0);
  } else if (e.pointerId === rightTouchId) {
    rightTouchId = null;
    attackQueued = true;
  }
};
stageWrap.addEventListener('pointerup', endTouch);
stageWrap.addEventListener('pointercancel', endTouch);
stageWrap.addEventListener('contextmenu', (e) => e.preventDefault());

function updateAimFromMouse(e: PointerEvent): void {
  const canvas = phaserRoot.querySelector('canvas');
  if (!canvas || !engine) return;
  const rect = canvas.getBoundingClientRect();
  const wx = ((e.clientX - rect.left) / rect.width) * ARENA_WIDTH;
  const wy = ((e.clientY - rect.top) / rect.height) * ARENA_HEIGHT;
  aimAngle = Math.atan2(wy - engine.player.torso.position.y, wx - engine.player.torso.position.x);
}

lifecycle.bindVisibilityAutoPause(
  () => {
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
  width: ARENA_WIDTH,
  height: ARENA_HEIGHT,
  backgroundColor: '#140f0d',
  antialias: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: ARENA_WIDTH, height: ARENA_HEIGHT },
  scene: [scene],
});

phaserRoot.dataset.renderer = game.renderer?.type === Phaser.WEBGL ? 'webgl' : 'canvas';
lifecycle.transition('menu');
appEl.setAttribute('data-state', 'menu');
renderOverlay();
loadingScreen?.remove();
