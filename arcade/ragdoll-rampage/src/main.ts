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
import { RagdollCombatEngine, type CombatEvent, type CombatInput } from './game/physics';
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

let engine: RagdollCombatEngine | null = null;
let sceneRef: RagdollRampageScene | null = null;
let activeModal: 'menu' | 'achievements' | 'settings' | 'paused' | 'gameover' | null = 'menu';
let lastNewBest = false;
let lastUnlocks: string[] = [];

// Pointer & 2-region mobile touch controls
let aimAngle = 0;
let attackQueued = false;
let secondaryQueued = false;
let leftTouchId: number | null = null;
let leftOriginX = 0;
let leftOriginY = 0;
let rightTouchId: number | null = null;
let rightOriginX = 0;
let rightOriginY = 0;
let touchJump = false;

const appEl = document.getElementById('app')!;
const uiRoot = document.getElementById('ui-root')!;
const phaserRoot = document.getElementById('phaser-root')!;
const stageWrap = document.getElementById('stage-wrap')!;
const hudHp = document.getElementById('hud-hp')!;
const hudWave = document.getElementById('hud-wave')!;
const hudScore = document.getElementById('hud-score')!;
const contextPill = document.getElementById('context-pill')!;
const loadingScreen = document.getElementById('loading-screen');

function syncHubSummary(): void {
  integration.publishHubSummary({
    bestScore: saveData.bestScore,
    bestLabel: `${saveData.bestScore.toLocaleString()} pts · Wave ${saveData.career.bestWave}`,
    runs: saveData.career.runs,
    achievementsUnlocked: saveData.unlockedAchievements.length,
    achievementsTotal: RAGDOLL_ACHIEVEMENTS.length,
  });
}
syncHubSummary();

function startArena(): void {
  audioBus.unlock();
  sound.playClick();
  const seed = `rr-${saveData.selectedArena}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  engine = new RagdollCombatEngine({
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
  updateHud(engine);
  renderOverlay();
}

function finishRun(): void {
  if (!engine) return;
  lifecycle.transition('gameover');
  appEl.setAttribute('data-state', 'gameover');
  const sum = engine.getSummary();
  const res = applyRagdollRunToSave(saveData, sum);
  const ach = achievements.evaluate(res.next.unlockedAchievements, { run: sum, career: res.next.career });
  res.next.unlockedAchievements = ach.allUnlocked;
  saveData = res.next;
  saveManager.save(saveData);
  leaderboard.recordLocalScore('survival', sum.score, `Wave ${sum.wave} · ${sum.style}`);
  syncHubSummary();
  lastNewBest = res.isNewBest;
  lastUnlocks = ach.newlyUnlocked.map((a) => a.title);
  activeModal = 'gameover';
  renderOverlay();
}

function handleEvents(events: CombatEvent[]): void {
  for (const ev of events) {
    if (ev.type === 'hit') sound.playHit(ev.intensity ?? 0.7);
    else if (ev.type === 'arrow') sound.playArrow();
    else if (ev.type === 'explosion') sound.playExplosion();
    else if (ev.type === 'collapse') sound.playCollapse();
    else if (ev.type === 'ko') sound.playKo();
    else if (ev.type === 'mount') sound.playMount();
    else if (ev.type === 'player-ko') {
      sound.playExplosion();
      finishRun();
    }
  }
}

function updateHud(eng: RagdollCombatEngine): void {
  hudHp.textContent = `${Math.max(0, Math.round(eng.player.hp))}/${eng.player.maxHp}`;
  hudWave.textContent = `W${eng.wave} · ${eng.enemies.filter((e) => e.alive).length} left`;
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
      lifecycle.transition('paused');
      appEl.setAttribute('data-state', 'paused');
      activeModal = 'paused';
      renderOverlay();
    } else if (lifecycle.getState() === 'paused') {
      activeModal = null;
      lifecycle.transition('playing');
      appEl.setAttribute('data-state', 'playing');
      renderOverlay();
    }
  }
  if (snap.retryPressed && lifecycle.getState() !== 'menu') {
    startArena();
  }
  const ci: CombatInput = {
    moveX: snap.move.x,
    jump: snap.move.y < -0.45 || input.isKeyDown('KeyW') || input.isKeyDown('ArrowUp') || touchJump,
    aimAngle,
    attackPressed: attackQueued || snap.actionPrimary,
    secondaryPressed: secondaryQueued || snap.actionSecondary,
    contextualPressed: snap.contextualPressed,
  };
  attackQueued = false;
  secondaryQueued = false;
  touchJump = false;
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
        `<button type="button" class="pick-card ${saveData.selectedStyle === s.id ? 'selected' : ''}" data-pick-style="${s.id}"><strong>${s.name}</strong><span>${s.tagline}</span></button>`,
    ).join('');
    const arenaCards = ARENAS.map(
      (a) =>
        `<button type="button" class="pick-card ${saveData.selectedArena === a.id ? 'selected' : ''}" data-pick-arena="${a.id}"><strong>${a.name}</strong><span>${a.subtitle}</span></button>`,
    ).join('');
    uiRoot.innerHTML = `
      <section class="panel menu-screen" aria-label="Ragdoll Rampage main menu">
        <p class="kicker">FDS ARCADE · MATTER.JS PHYSICS ARENA COMBAT</p>
        <h1 class="title-hero">RAGDOLL <span>RAMPAGE</span></h1>
        <p class="subtitle">Articulated ragdoll brawling, destructible steel catwalks, explosive barrels, and the Iron Hog suspension buggy. Pick your fighting style and arena.</p>
        <div class="hud-label">Fighting Style</div>
        <div class="pick-grid">${styleCards}</div>
        <div class="hud-label">Arena</div>
        <div class="pick-grid">${arenaCards}</div>
        <div class="btn-row">
          <button class="btn btn-primary" data-action="play-arena">Enter Arena Survival</button>
          <button class="btn" data-action="achievements">Achievements (${saveData.unlockedAchievements.length}/${RAGDOLL_ACHIEVEMENTS.length})</button>
          <button class="btn" data-action="settings">Accessibility &amp; Save</button>
        </div>
        <p class="notice-small">Desktop: A/D move, W jump, Mouse aim + Left Click attack, Shift special, E enter buggy / grab &amp; hurl crates. Mobile: Left half = move/jump, Right half = aim/attack + contextual button. ${LOCAL_STORAGE_WARNING}</p>
      </section>
    `;
  } else if (activeModal === 'achievements') {
    const items = RAGDOLL_ACHIEVEMENTS.map((a) => {
      const ok = saveData.unlockedAchievements.includes(a.id);
      return `<div class="ach-item ${ok ? 'unlocked' : ''}"><div><strong>${a.title}</strong><br><span style="color:var(--muted);font-size:0.78rem">${a.description}</span></div><span class="ach-badge">${ok ? 'UNLOCKED' : a.tier}</span></div>`;
    }).join('');
    uiRoot.innerHTML = `
      <section class="panel"><p class="kicker">ARENA TROPHIES</p><h2 class="title-hero" style="font-size:1.8rem">ACHIEVE<span>MENTS</span></h2><div class="ach-list">${items}</div><div class="btn-row"><button class="btn btn-primary" data-action="menu">Back</button></div></section>
    `;
  } else if (activeModal === 'settings') {
    const s = a11y.get();
    uiRoot.innerHTML = `
      <section class="panel"><p class="kicker">ACCESSIBILITY &amp; SAVE</p><h2 class="title-hero" style="font-size:1.75rem">SETTINGS</h2>
        <label class="setting-row"><span>Mute Audio</span><input type="checkbox" id="set-muted" ${s.muted ? 'checked' : ''}></label>
        <label class="setting-row"><span>Volume (${Math.round(s.volume * 100)}%)</span><input type="range" id="set-vol" min="0" max="1" step="0.05" value="${s.volume}"></label>
        <label class="setting-row"><span>High Contrast</span><input type="checkbox" id="set-hc" ${s.highContrast ? 'checked' : ''}></label>
        <label class="setting-row"><span>Reduced Motion</span><input type="checkbox" id="set-rm" ${s.reduceMotion ? 'checked' : ''}></label>
        <div class="btn-row"><button class="btn" data-action="export-save">Export Save</button><button class="btn btn-primary" data-action="menu">Done</button></div>
        <p class="notice-small">${LOCAL_STORAGE_WARNING}</p>
      </section>
    `;
  } else if (activeModal === 'paused') {
    uiRoot.innerHTML = `
      <section class="panel pause-panel"><p class="kicker">ARENA PAUSED</p><h2 class="title-hero" style="font-size:1.95rem">TIME <span>OUT</span></h2>
        <div class="btn-row"><button class="btn btn-primary" data-action="resume">Resume</button><button class="btn" data-action="restart">Restart (R)</button><button class="btn" data-action="menu">Main Menu</button></div>
      </section>
    `;
  } else if (activeModal === 'gameover' && engine) {
    const sum = engine.getSummary();
    uiRoot.innerHTML = `
      <section class="panel gameover-panel">
        <p class="kicker">${lastNewBest ? 'NEW ARENA RECORD!' : 'KNOCKED OUT'} · WAVE ${sum.wave}</p>
        <h2 class="title-hero" style="font-size:2rem">${sum.score.toLocaleString()} <span>PTS</span></h2>
        <div class="stats-grid">
          <div class="stat-box"><div class="hud-label">KOs</div><div class="hud-val emerald">${sum.kos}</div></div>
          <div class="stat-box"><div class="hud-label">Buggy KOs</div><div class="hud-val amber">${sum.vehicleKos}</div></div>
          <div class="stat-box"><div class="hud-label">Hazard KOs</div><div class="hud-val">${sum.hazardKos}</div></div>
          <div class="stat-box"><div class="hud-label">Props Smashed</div><div class="hud-val">${sum.propsSmashed}</div></div>
        </div>
        ${lastUnlocks.length ? `<p class="notice-small" style="color:var(--emerald)">Unlocked: ${lastUnlocks.join(' · ')}</p>` : ''}
        <div class="btn-row"><button class="btn btn-primary" data-action="restart">Rematch (R)</button><button class="btn" data-action="menu">Change Style / Arena</button></div>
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
    activeModal = null;
    lifecycle.transition('playing');
    appEl.setAttribute('data-state', 'playing');
    renderOverlay();
  } else if (act === 'achievements') { activeModal = 'achievements'; renderOverlay(); }
  else if (act === 'settings') { activeModal = 'settings'; renderOverlay(); }
  else if (act === 'menu') {
    lifecycle.transition('menu');
    appEl.setAttribute('data-state', 'menu');
    activeModal = 'menu';
    renderOverlay();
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
  if (!el.id.startsWith('set-')) return;
  const next = a11y.update({
    muted: (document.getElementById('set-muted') as HTMLInputElement | null)?.checked ?? a11y.get().muted,
    volume: Number((document.getElementById('set-vol') as HTMLInputElement | null)?.value ?? a11y.get().volume),
    highContrast: (document.getElementById('set-hc') as HTMLInputElement | null)?.checked ?? a11y.get().highContrast,
    reduceMotion: (document.getElementById('set-rm') as HTMLInputElement | null)?.checked ?? a11y.get().reduceMotion,
  });
  audioBus.setMuted(next.muted);
  audioBus.setVolume(next.volume);
  saveData.settings = next;
  saveManager.save(saveData);
  renderOverlay();
});

contextPill.addEventListener('click', () => input.triggerContextual());
document.getElementById('btn-pause')?.addEventListener('click', () => {
  if (lifecycle.getState() === 'playing') {
    lifecycle.transition('paused');
    appEl.setAttribute('data-state', 'paused');
    activeModal = 'paused';
    renderOverlay();
  } else if (lifecycle.getState() === 'paused') {
    activeModal = null;
    lifecycle.transition('playing');
    appEl.setAttribute('data-state', 'playing');
    renderOverlay();
  }
});
document.getElementById('btn-mute')?.addEventListener('click', (e) => {
  const next = a11y.update({ muted: !a11y.get().muted });
  audioBus.setMuted(next.muted);
  saveData.settings = next;
  saveManager.save(saveData);
  (e.currentTarget as HTMLButtonElement).textContent = next.muted ? 'Audio: OFF' : 'Audio: ON';
});
document.getElementById('btn-fullscreen')?.addEventListener('click', () => void integration.toggleFullscreen(appEl));
const backEl = document.getElementById('back-to-arcade') as HTMLAnchorElement | null;
if (backEl) backEl.href = FDS_ARCADE_HUB_URL;

// Desktop mouse aim/attack + Mobile 2-region controls (Left: move/jump, Right: aim/attack)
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
      const dx = (e.clientX - leftOriginX) / 48;
      const dy = (e.clientY - leftOriginY) / 48;
      input.setTouchVector(Math.max(-1, Math.min(1, dx)), Math.max(-1, Math.min(1, dy)));
      if (dy < -0.55) touchJump = true;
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

lifecycle.bindVisibilityAutoPause(() => {
  activeModal = 'paused';
  appEl.setAttribute('data-state', 'paused');
  renderOverlay();
});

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
  type: Phaser.AUTO,
  parent: phaserRoot,
  width: ARENA_WIDTH,
  height: ARENA_HEIGHT,
  backgroundColor: '#16100e',
  antialias: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: ARENA_WIDTH, height: ARENA_HEIGHT },
  scene: [scene],
});

phaserRoot.dataset.renderer = game.renderer?.type === Phaser.WEBGL ? 'webgl' : 'canvas';
lifecycle.transition('menu');
appEl.setAttribute('data-state', 'menu');
renderOverlay();
loadingScreen?.remove();
