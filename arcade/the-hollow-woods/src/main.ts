import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource/special-elite/latin-400.css';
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
import {
  ALL_THREAT_IDS,
  GAME_SLUG,
  GAME_TITLE,
  MAP_SIZE,
  THREAT_SPECS,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  type ThreatId,
} from './game/constants';
import { createHollowAchievements, HOLLOW_ACHIEVEMENTS } from './game/achievements';
import { HollowWoodsEngine, type HollowEvent, type HollowInput } from './game/mystery';
import { HollowWoodsScene } from './game/scene';
import { HollowAudio } from './game/sound';
import { applyHollowRunToSave, createHollowSaveManager, type HollowSaveData } from './game/storage';
import './styles.css';

const saveManager = createHollowSaveManager();
let saveData: HollowSaveData = saveManager.load().data;

const a11y = new AccessibilityManager(saveData.settings);
a11y.applyDomClasses();
const audioBus = new AudioManager();
audioBus.setMuted(saveData.settings.muted);
audioBus.setVolume(saveData.settings.volume);
const sound = new HollowAudio(audioBus);

const dailySvc = new DailyChallengeService(GAME_SLUG, '1.0');
const achievements = createHollowAchievements();
const leaderboard = new LeaderboardClient(GAME_SLUG);
const integration = new ArcadeIntegration(GAME_SLUG, GAME_TITLE);
const perf = new PerfMonitor();
const lifecycle = new GameLifecycle(60);
const input = new InputManager();
input.attach(window);

let engine: HollowWoodsEngine | null = null;
let currentMode: 'expedition' | 'daily' = 'expedition';
let activeModal: 'menu' | 'journal' | 'achievements' | 'settings' | 'paused' | 'gameover' | null = 'menu';
let lastUnlocks: string[] = [];
let settingsMessage = '';

let aimAngle = -Math.PI / 2;
let lanternToggleQueued = false;
let decoyQueued = false;
let mobileCrouch = false;
let touchId: number | null = null;
let touchOriginX = 0;
let touchOriginY = 0;

const appEl = document.getElementById('app')!;
const uiRoot = document.getElementById('ui-root')!;
const phaserRoot = document.getElementById('phaser-root')!;
const stageWrap = document.getElementById('stage-wrap')!;
const hudPhase = document.getElementById('hud-phase')!;
const hudVitals = document.getElementById('hud-vitals')!;
const hudSupplies = document.getElementById('hud-supplies')!;
const cueBanner = document.getElementById('cue-banner')!;
const btnInteract = document.getElementById('btn-interact')!;
const loadingScreen = document.getElementById('loading-screen');

let cueTimer: number | null = null;
function showVisualCue(text: string, severity: 'info' | 'warn' | 'danger' = 'info'): void {
  cueBanner.textContent = text;
  cueBanner.className = `visible ${severity}`;
  if (cueTimer !== null) window.clearTimeout(cueTimer);
  cueTimer = window.setTimeout(() => { cueBanner.className = ''; }, 2600);
}

function syncHubSummary(): void {
  integration.publishHubSummary({
    bestScore: saveData.bestScore,
    bestLabel: `${saveData.bestScore.toLocaleString()} pts · ${saveData.career.threatsIdentified.length}/3 Threats`,
    runs: saveData.career.runs,
    achievementsUnlocked: saveData.unlockedAchievements.length,
    achievementsTotal: HOLLOW_ACHIEVEMENTS.length,
  });
}
syncHubSummary();

function startExpedition(mode: 'expedition' | 'daily'): void {
  audioBus.unlock();
  currentMode = mode;
  const seed = mode === 'daily' ? dailySvc.getSeed() : `hw-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  engine = new HollowWoodsEngine({ seed });
  activeModal = null;
  lastUnlocks = [];
  mobileCrouch = false;
  const crouchBtn = document.getElementById('btn-crouch');
  if (crouchBtn) crouchBtn.textContent = 'Crouch [C]';
  lifecycle.transition('playing');
  appEl.setAttribute('data-state', 'playing');
  sound.syncAmbience(engine.phase, engine.weather);
  updateHud(engine);
  renderOverlay();
  showVisualCue(`Day 1 · ${engine.weather} · Search the structures before dusk.`, 'info');
}

function finishRun(): void {
  if (!engine) return;
  sound.stopAmbience();
  lifecycle.transition('gameover');
  appEl.setAttribute('data-state', 'gameover');
  const sum = engine.getSummary(a11y.get().muted);
  const res = applyHollowRunToSave(saveData, sum, currentMode === 'daily' ? dailySvc.getDateKey() : undefined);
  const ach = achievements.evaluate(res.next.unlockedAchievements, { run: sum, career: res.next.career });
  res.next.unlockedAchievements = ach.allUnlocked;
  saveData = res.next;
  saveManager.save(saveData);
  leaderboard.recordLocalScore(currentMode, sum.score, `${sum.victory ? 'ESCAPED' : 'LOST'} · ${THREAT_SPECS[sum.threat].name}`);
  syncHubSummary();
  lastUnlocks = ach.newlyUnlocked.map((a) => a.title);
  activeModal = 'gameover';
  renderOverlay();
}

function handleEvents(events: HollowEvent[]): void {
  for (const ev of events) {
    if (ev.type === 'pickup') sound.playPickup();
    else if (ev.type === 'clue') sound.playClue();
    else if (ev.type === 'fire-toggle') sound.playFireToggle();
    else if (ev.type === 'damage') sound.playDamage();
    else if (ev.type === 'victory') {
      sound.playVictory();
      finishRun();
    } else if (ev.type === 'defeat') {
      sound.playDamage();
      finishRun();
    }
    if (ev.cue) {
      showVisualCue(ev.cue.text, ev.cue.severity);
      if (ev.type === 'cue') sound.playStalkerCue(ev.cue.severity);
    } else if (ev.message && ev.type !== 'victory' && ev.type !== 'defeat') {
      showVisualCue(ev.message, 'info');
    }
  }
}

function updateHud(eng: HollowWoodsEngine): void {
  sound.syncAmbience(eng.phase, eng.weather);
  const sec = Math.ceil(eng.phaseTimer);
  const phaseWord = eng.phase === 'day' ? 'Day' : 'Night';
  hudPhase.textContent = `${phaseWord} ${eng.dayNumber} · ${sec}s · ${eng.weather}`;
  hudVitals.textContent = `Health ${Math.round(eng.hp)} · Fire ${eng.fireState} (${Math.round(eng.fireFuel)}%)`;
  hudSupplies.textContent = `Wood ${eng.wood} · Oil ${eng.oilCans} · Clues ${eng.clues.filter((c) => c.discovered).length}/3`;
  if (eng.contextualPrompt) {
    btnInteract.textContent = eng.contextualPrompt;
    btnInteract.classList.add('highlight');
  } else {
    btnInteract.textContent = 'Interact [E]';
    btnInteract.classList.remove('highlight');
  }
}

function pollHollowInput(): HollowInput {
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
  if (snap.retryPressed && lifecycle.getState() !== 'menu') startExpedition(currentMode);

  if (Math.hypot(snap.move.x, snap.move.y) > 0.2 && touchId !== null) {
    aimAngle = Math.atan2(snap.move.y, snap.move.x);
  }
  const res: HollowInput = {
    moveX: snap.move.x,
    moveY: snap.move.y,
    sprint: snap.actionSecondary,
    crouch: input.isKeyDown('KeyC') || input.isKeyDown('ControlLeft') || mobileCrouch,
    aimAngle,
    interactPressed: snap.contextualPressed,
    toggleLanternPressed: lanternToggleQueued || input.consumeKeyPress('KeyL'),
    throwDecoyPressed: decoyQueued || input.consumeKeyPress('KeyQ'),
  };
  lanternToggleQueued = false;
  decoyQueued = false;
  return res;
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyJ' && (lifecycle.getState() === 'playing' || activeModal === 'journal')) {
    if (activeModal === 'journal') {
      activeModal = null;
      lifecycle.transition('playing');
      appEl.setAttribute('data-state', 'playing');
    } else {
      lifecycle.transition('paused');
      appEl.setAttribute('data-state', 'paused');
      activeModal = 'journal';
    }
    renderOverlay();
  }
});

function renderOverlay(): void {
  if (!activeModal) {
    uiRoot.innerHTML = '';
    return;
  }
  if (activeModal === 'menu') {
    const today = dailySvc.getDateKey();
    uiRoot.innerHTML = `
      <section class="hw-title-stage menu-screen" aria-label="The Hollow Woods main menu">
        <div class="hw-title-content">
          <img class="hw-logo-img" src="./logo.svg" alt="The Hollow Woods" width="440" height="117" />
          <p class="hw-premise">Three nights. One unseen stalker in the pines. Gather evidence by daylight, tend or snuff the fire at dusk, and trust only your Field Journal.</p>
          <div class="hw-menu-actions">
            <button class="hw-btn-primary" data-action="play-expedition">Enter The Woods</button>
            <div class="hw-menu-secondary">
              <button class="hw-btn-ghost" data-action="play-daily">Daily Mystery · ${today}</button>
              <button class="hw-btn-ghost" data-action="achievements">Field Archive (${saveData.career.threatsIdentified.length}/3)</button>
              <button class="hw-btn-ghost" data-action="settings">Accessibility &amp; Save</button>
            </div>
          </div>
          <p class="hw-footnote">Playable completely muted via foliage ripples &amp; whisper captions. ${LOCAL_STORAGE_WARNING}</p>
        </div>
      </section>
    `;
  } else if (activeModal === 'journal' && engine) {
    const found = engine.clues.filter((c) => c.discovered);
    const clueHtml =
      found.length > 0
        ? found.map((c, idx) => `<div class="hw-entry"><strong>Entry ${idx + 1}:</strong> ${c.text}</div>`).join('')
        : '<div class="hw-entry">Pages blank. Inspect the Ranger Cabin, Fire Watchtower, and Old Stone Shelter while daylight holds.</div>';
    const picks = ALL_THREAT_IDS.map(
      (id) =>
        `<button type="button" class="hw-stamp ${engine!.deducedThreat === id ? 'selected' : ''}" data-deduce="${id}"><strong>${THREAT_SPECS[id].name}</strong><span>${THREAT_SPECS[id].counterplaySummary}</span></button>`,
    ).join('');
    uiRoot.innerHTML = `
      <section class="hw-journal" aria-label="Ranger Field Journal">
        <div class="hw-journal-head">
          <h2>Ranger Field Journal</h2>
          <span class="hw-journal-sub">Clues logged: ${found.length} of 3 · Day ${engine.dayNumber}</span>
        </div>
        ${clueHtml}
        <div class="hw-deduce-label">Stamp Suspected Threat (Survive Night + Match = Escape)</div>
        <div class="hw-deduce-grid">${picks}</div>
        <div class="hw-journal-actions">
          <button class="hw-ink-btn" data-craft="decoy">Craft Decoy (2 Wood · ${engine.decoys})</button>
          <button class="hw-ink-btn" data-craft="flare">Craft Flare (1W+1O · ${engine.flares})</button>
          <button class="hw-ink-btn" data-craft="eat">Eat Rations (+30 HP · ${engine.rations})</button>
          <button class="hw-ink-btn hw-ink-btn--close" data-action="resume">Close Journal</button>
        </div>
      </section>
    `;
  } else if (activeModal === 'achievements') {
    const items = HOLLOW_ACHIEVEMENTS.map((a) => {
      const ok = saveData.unlockedAchievements.includes(a.id);
      return `<div class="hw-archive-item ${ok ? 'unlocked' : ''}"><strong>${a.title}</strong> (${ok ? 'Recorded' : a.tier}) — ${a.description}</div>`;
    }).join('');
    uiRoot.innerHTML = `<section class="hw-folio"><h2>Field Archive</h2><p class="hw-folio-sub">Threats identified: ${saveData.career.threatsIdentified.length} of 3</p>${items}<div class="hw-menu-secondary" style="margin-top:1rem"><button class="hw-btn-primary" data-action="menu">Return</button></div></section>`;
  } else if (activeModal === 'settings') {
    const s = a11y.get();
    uiRoot.innerHTML = `
      <section class="hw-folio">
        <h2>Accessibility &amp; Record</h2>
        <p class="hw-folio-sub">Visual environmental ripples and whisper captions remain active even when muted.</p>
        <label class="hw-setting-row"><span>Mute Sound</span><input type="checkbox" id="set-muted" ${s.muted ? 'checked' : ''}></label>
        <label class="hw-setting-row"><span>Volume (${Math.round(s.volume * 100)}%)</span><input type="range" id="set-vol" min="0" max="1" step="0.05" value="${s.volume}"></label>
        <label class="hw-setting-row"><span>High Contrast Night Visibility</span><input type="checkbox" id="set-hc" ${s.highContrast ? 'checked' : ''}></label>
        <label class="hw-setting-row"><span>Reduced Motion (Calm Foliage &amp; Storm)</span><input type="checkbox" id="set-rm" ${s.reduceMotion ? 'checked' : ''}></label>
        <div class="hw-menu-secondary" style="margin-top:1.1rem">
          <button class="hw-btn-ghost" data-action="export-save">Export Save</button>
          <button class="hw-btn-ghost" data-action="import-save">Import Save</button>
          <input type="file" id="import-save-file" accept=".json,application/json" hidden />
          <button class="hw-btn-primary" data-action="menu">Done</button>
        </div>
        ${settingsMessage ? `<p class="hw-footnote" style="color:var(--tallow)">${settingsMessage}</p>` : ''}
        <p class="hw-footnote">${LOCAL_STORAGE_WARNING}</p>
      </section>
    `;
  } else if (activeModal === 'paused') {
    uiRoot.innerHTML = `
      <section class="hw-folio pause-panel">
        <h2>Hold Your Breath</h2>
        <p class="hw-folio-sub">The forest waits beyond the embers.</p>
        <div class="hw-menu-secondary">
          <button class="hw-btn-primary" data-action="resume">Resume</button>
          <button class="hw-btn-ghost" data-action="restart">New Expedition (R)</button>
          <button class="hw-btn-ghost" data-action="menu">Leave Clearing</button>
        </div>
      </section>
    `;
  } else if (activeModal === 'gameover' && engine) {
    const sum = engine.getSummary(a11y.get().muted);
    uiRoot.innerHTML = `
      <section class="hw-folio gameover-panel">
        <h2>${sum.victory ? 'You Made Dawn' : 'Lost to the Timberline'}</h2>
        <p class="hw-folio-sub">${THREAT_SPECS[sum.threat].name} · ${sum.score.toLocaleString()} pts — ${engine.endReason}</p>
        <div class="hw-archive-item unlocked"><strong>Survival Rule:</strong> ${THREAT_SPECS[sum.threat].counterplaySummary}</div>
        ${lastUnlocks.length ? `<p class="hw-footnote" style="color:var(--tallow)">Recorded: ${lastUnlocks.join(' · ')}</p>` : ''}
        <div class="hw-menu-secondary" style="margin-top:1.1rem">
          <button class="hw-btn-primary" data-action="restart">Enter Again (R)</button>
          <button class="hw-btn-ghost" data-action="menu">Main Title</button>
        </div>
      </section>
    `;
  }
}

uiRoot.addEventListener('click', (ev) => {
  const ded = (ev.target as HTMLElement).closest<HTMLElement>('[data-deduce]');
  if (ded && engine) {
    engine.setDeduction(ded.dataset.deduce as ThreatId);
    renderOverlay();
    return;
  }
  const cr = (ev.target as HTMLElement).closest<HTMLElement>('[data-craft]');
  if (cr && engine) {
    engine.craftItem(cr.dataset.craft as 'decoy' | 'flare' | 'eat');
    updateHud(engine);
    renderOverlay();
    return;
  }
  const btn = (ev.target as HTMLElement).closest<HTMLElement>('[data-action]');
  if (!btn) return;
  const act = btn.dataset.action;
  if (act === 'play-expedition') startExpedition('expedition');
  else if (act === 'play-daily') startExpedition('daily');
  else if (act === 'restart') startExpedition(currentMode);
  else if (act === 'resume') {
    activeModal = null;
    lifecycle.transition('playing');
    appEl.setAttribute('data-state', 'playing');
    if (engine) sound.syncAmbience(engine.phase, engine.weather);
    renderOverlay();
  } else if (act === 'achievements') { activeModal = 'achievements'; renderOverlay(); }
  else if (act === 'settings') { settingsMessage = ''; activeModal = 'settings'; renderOverlay(); }
  else if (act === 'menu') {
    sound.stopAmbience();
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
    a.download = 'the-hollow-woods-save.json';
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
  if (btn) btn.textContent = a11y.get().muted ? 'Sound: Off' : 'Sound: On';
}
syncMuteButton();

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && (activeModal === 'settings' || activeModal === 'achievements')) {
    activeModal = 'menu';
    renderOverlay();
  }
});

btnInteract.addEventListener('click', () => input.triggerContextual());
document.getElementById('btn-lantern')?.addEventListener('click', () => { lanternToggleQueued = true; });
document.getElementById('btn-crouch')?.addEventListener('click', (e) => {
  mobileCrouch = !mobileCrouch;
  (e.currentTarget as HTMLButtonElement).textContent = mobileCrouch ? 'Stealth: On' : 'Crouch [C]';
});
document.getElementById('btn-decoy')?.addEventListener('click', () => { decoyQueued = true; });
document.getElementById('btn-journal')?.addEventListener('click', () => {
  if (!engine) return;
  lifecycle.transition('paused');
  appEl.setAttribute('data-state', 'paused');
  activeModal = 'journal';
  renderOverlay();
});
document.getElementById('btn-pause')?.addEventListener('click', () => {
  if (lifecycle.getState() === 'playing') {
    sound.stopAmbience();
    lifecycle.transition('paused');
    appEl.setAttribute('data-state', 'paused');
    activeModal = 'paused';
    renderOverlay();
  } else if (lifecycle.getState() === 'paused') {
    activeModal = null;
    lifecycle.transition('playing');
    appEl.setAttribute('data-state', 'playing');
    if (engine) sound.syncAmbience(engine.phase, engine.weather);
    renderOverlay();
  }
});
document.getElementById('btn-mute')?.addEventListener('click', () => {
  const next = a11y.update({ muted: !a11y.get().muted });
  audioBus.setMuted(next.muted);
  syncMuteButton();
  saveData.settings = next;
  saveManager.save(saveData);
});
document.getElementById('btn-fullscreen')?.addEventListener('click', () => void integration.toggleFullscreen(appEl));
const backLink = document.getElementById('back-to-arcade') as HTMLAnchorElement | null;
if (backLink) backLink.href = FDS_ARCADE_HUB_URL;

stageWrap.addEventListener('pointerdown', (e) => {
  if (lifecycle.getState() !== 'playing' || (e.target as HTMLElement).closest('button')) return;
  audioBus.unlock();
  if (e.pointerType === 'touch' && touchId === null) {
    touchId = e.pointerId;
    touchOriginX = e.clientX;
    touchOriginY = e.clientY;
  }
});
stageWrap.addEventListener('pointermove', (e) => {
  if (lifecycle.getState() !== 'playing') return;
  if (e.pointerType === 'touch' && e.pointerId === touchId) {
    const dx = (e.clientX - touchOriginX) / 48;
    const dy = (e.clientY - touchOriginY) / 48;
    input.setTouchVector(Math.max(-1, Math.min(1, dx)), Math.max(-1, Math.min(1, dy)));
  } else if (e.pointerType === 'mouse') {
    const canvas = phaserRoot.querySelector('canvas');
    const rect = (canvas ?? stageWrap).getBoundingClientRect();
    let originX = rect.left + rect.width * 0.5;
    let originY = rect.top + rect.height * 0.5;
    if (engine && rect.width > 0 && rect.height > 0) {
      const camX = Math.max(0, Math.min(MAP_SIZE - VIEW_WIDTH, engine.playerX - VIEW_WIDTH * 0.5));
      const camY = Math.max(0, Math.min(MAP_SIZE - VIEW_HEIGHT, engine.playerY - VIEW_HEIGHT * 0.5));
      originX = rect.left + ((engine.playerX - camX) / VIEW_WIDTH) * rect.width;
      originY = rect.top + ((engine.playerY - camY) / VIEW_HEIGHT) * rect.height;
    }
    aimAngle = Math.atan2(e.clientY - originY, e.clientX - originX);
  }
});
const endTouch = (e: PointerEvent) => {
  if (e.pointerId === touchId) {
    touchId = null;
    input.setTouchVector(0, 0);
  }
};
stageWrap.addEventListener('pointerup', endTouch);
stageWrap.addEventListener('pointercancel', endTouch);

lifecycle.bindVisibilityAutoPause(
  () => {
    sound.stopAmbience();
    activeModal = 'paused';
    appEl.setAttribute('data-state', 'paused');
    renderOverlay();
  },
  (hidden) => {
    if (hidden) audioBus.suspend();
    else audioBus.resume();
  },
);

const scene = new HollowWoodsScene({
  getEngine: () => engine,
  getInput: pollHollowInput,
  getAccessibility: () => a11y.get(),
  lifecycle,
  perf,
  onEvents: handleEvents,
  onHudTick: updateHud,
});

const game = new Phaser.Game({
  type: shouldPreferCanvasRenderer() ? Phaser.CANVAS : Phaser.AUTO,
  parent: phaserRoot,
  width: VIEW_WIDTH,
  height: VIEW_HEIGHT,
  backgroundColor: '#060908',
  antialias: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: VIEW_WIDTH, height: VIEW_HEIGHT },
  scene: [scene],
});

phaserRoot.dataset.renderer = game.renderer?.type === Phaser.WEBGL ? 'webgl' : 'canvas';
lifecycle.transition('menu');
appEl.setAttribute('data-state', 'menu');
renderOverlay();
loadingScreen?.remove();
