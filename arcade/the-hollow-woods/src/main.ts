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
import {
  ALL_THREAT_IDS,
  GAME_SLUG,
  GAME_TITLE,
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
  cueTimer = window.setTimeout(() => { cueBanner.className = ''; }, 2400);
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
  lifecycle.transition('playing');
  appEl.setAttribute('data-state', 'playing');
  updateHud(engine);
  renderOverlay();
  showVisualCue(`DAY 1 · WEATHER: ${engine.weather.toUpperCase()} · FIND 3 CLUES`, 'info');
}

function finishRun(): void {
  if (!engine) return;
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
  const sec = Math.ceil(eng.phaseTimer);
  hudPhase.textContent = `${eng.phase.toUpperCase()} ${eng.dayNumber} · ${sec}s (${eng.weather})`;
  hudVitals.textContent = `HP ${Math.round(eng.hp)} · FIRE ${eng.fireState.toUpperCase()} ${Math.round(eng.fireFuel)}%`;
  hudSupplies.textContent = `WOOD ${eng.wood} · OIL ${eng.oilCans} · CLUES ${eng.clues.filter((c) => c.discovered).length}/3`;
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
    toggleLanternPressed: lanternToggleQueued || input.isKeyDown('KeyL'),
    throwDecoyPressed: decoyQueued || input.isKeyDown('KeyQ'),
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
      <section class="panel menu-screen" aria-label="The Hollow Woods main menu">
        <p class="kicker">FDS ARCADE · ATMOSPHERIC SURVIVAL HORROR &amp; MYSTERY</p>
        <h1 class="title-hero">THE HOLLOW <span>WOODS</span></h1>
        <p class="subtitle">Every expedition hides one of three supernatural stalkers. Scavenge supplies by day, uncover three logical clues, adapt your campfire and stealth rules by night, and identify the threat in your Field Journal.</p>
        <div class="threat-grid">
          ${ALL_THREAT_IDS.map((id) => `<div class="threat-card"><strong>${THREAT_SPECS[id].name}</strong><span>${THREAT_SPECS[id].archetype}</span></div>`).join('')}
        </div>
        <div class="btn-row">
          <button class="btn btn-primary" data-action="play-expedition">Enter The Woods</button>
          <button class="btn btn-mist" data-action="play-daily">Daily Mystery (${today})</button>
          <button class="btn" data-action="achievements">Archive (${saveData.career.threatsIdentified.length}/3)</button>
          <button class="btn" data-action="settings">Accessibility &amp; Save</button>
        </div>
        <p class="notice-small">100% playable muted via environmental ripples &amp; directional visual captions. WASD move · Shift sprint · C crouch · E interact/fire · L lantern · Q decoy/flare · J journal. ${LOCAL_STORAGE_WARNING}</p>
      </section>
    `;
  } else if (activeModal === 'journal' && engine) {
    const found = engine.clues.filter((c) => c.discovered);
    const clueHtml =
      found.length > 0
        ? found.map((c, idx) => `<div class="clue-item"><strong>Clue #${idx + 1}:</strong> ${c.text}</div>`).join('')
        : '<div class="clue-item">No physical clues examined yet. Explore near the Ranger Cabin, Fire Watchtower, and Old Stone Shelter during daylight.</div>';
    const picks = ALL_THREAT_IDS.map(
      (id) =>
        `<button type="button" class="threat-card ${engine!.deducedThreat === id ? 'selected' : ''}" data-deduce="${id}"><strong>${THREAT_SPECS[id].name}</strong><span>${THREAT_SPECS[id].counterplaySummary}</span></button>`,
    ).join('');
    uiRoot.innerHTML = `
      <section class="panel" aria-label="Field Journal and Crafting">
        <p class="kicker">FIELD JOURNAL · DEDUCE &amp; CRAFT</p>
        <h2 class="title-hero" style="font-size:1.75rem">EVIDENCE <span>(${found.length}/3)</span></h2>
        <div class="clue-list">${clueHtml}</div>
        <div class="hud-label" style="margin-top:0.6rem">Mark Your Threat Deduction (Survive Night + Correct Match = Victory)</div>
        <div class="threat-grid">${picks}</div>
        <div class="btn-row">
          <button class="btn" data-craft="decoy">Craft Decoy (2 Wood · Have ${engine.decoys})</button>
          <button class="btn" data-craft="flare">Craft Flare (1 Wood+1 Oil · Have ${engine.flares})</button>
          <button class="btn" data-craft="eat">Eat Rations (+30 HP · Have ${engine.rations})</button>
          <button class="btn btn-primary" data-action="resume">Return to Woods</button>
        </div>
      </section>
    `;
  } else if (activeModal === 'achievements') {
    const items = HOLLOW_ACHIEVEMENTS.map((a) => {
      const ok = saveData.unlockedAchievements.includes(a.id);
      return `<div class="clue-item" style="border-color:${ok ? 'var(--moss)' : 'rgba(255,255,255,0.12)'}"><strong>${a.title}</strong> (${ok ? 'UNLOCKED' : a.tier}) — <span style="color:var(--muted)">${a.description}</span></div>`;
    }).join('');
    uiRoot.innerHTML = `<section class="panel"><p class="kicker">WOODLAND ARCHIVE</p><h2 class="title-hero" style="font-size:1.8rem">ACHIEVE<span>MENTS</span></h2><div class="clue-list">${items}</div><div class="btn-row"><button class="btn btn-primary" data-action="menu">Back</button></div></section>`;
  } else if (activeModal === 'settings') {
    const s = a11y.get();
    uiRoot.innerHTML = `
      <section class="panel"><p class="kicker">ACCESSIBILITY &amp; MUTED PLAY</p><h2 class="title-hero" style="font-size:1.75rem">SETTINGS</h2>
        <label class="setting-row"><span>Mute Audio (Visual Ripples &amp; Captions Always Active)</span><input type="checkbox" id="set-muted" ${s.muted ? 'checked' : ''}></label>
        <label class="setting-row"><span>Volume (${Math.round(s.volume * 100)}%)</span><input type="range" id="set-vol" min="0" max="1" step="0.05" value="${s.volume}"></label>
        <label class="setting-row"><span>High Contrast Visibility</span><input type="checkbox" id="set-hc" ${s.highContrast ? 'checked' : ''}></label>
        <label class="setting-row"><span>Reduced Motion (Calm Trees &amp; Rain)</span><input type="checkbox" id="set-rm" ${s.reduceMotion ? 'checked' : ''}></label>
        <div class="btn-row"><button class="btn" data-action="export-save">Export Save</button><button class="btn btn-primary" data-action="menu">Done</button></div>
        <p class="notice-small">${LOCAL_STORAGE_WARNING}</p>
      </section>
    `;
  } else if (activeModal === 'paused') {
    uiRoot.innerHTML = `<section class="panel pause-panel"><p class="kicker">EXPEDITION PAUSED</p><h2 class="title-hero" style="font-size:1.95rem">HOLD <span>BREATH</span></h2><div class="btn-row"><button class="btn btn-primary" data-action="resume">Resume</button><button class="btn" data-action="restart">New Expedition (R)</button><button class="btn" data-action="menu">Main Menu</button></div></section>`;
  } else if (activeModal === 'gameover' && engine) {
    const sum = engine.getSummary(a11y.get().muted);
    uiRoot.innerHTML = `
      <section class="panel gameover-panel">
        <p class="kicker">${sum.victory ? 'EXPEDITION SURVIVED' : 'LOST IN THE WOODS'}</p>
        <h2 class="title-hero" style="font-size:1.95rem">${THREAT_SPECS[sum.threat].name} <span>(${sum.score.toLocaleString()} PTS)</span></h2>
        <p class="subtitle">${engine.endReason}</p>
        <div class="clue-item"><strong>Counterplay Rule:</strong> ${THREAT_SPECS[sum.threat].counterplaySummary}</div>
        ${lastUnlocks.length ? `<p class="notice-small" style="color:var(--moss)">Unlocked: ${lastUnlocks.join(' · ')}</p>` : ''}
        <div class="btn-row"><button class="btn btn-primary" data-action="restart">New Expedition (R)</button><button class="btn" data-action="menu">Main Menu</button></div>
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
    a.download = 'the-hollow-woods-save.json';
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

// Action bar & header buttons
btnInteract.addEventListener('click', () => input.triggerContextual());
document.getElementById('btn-lantern')?.addEventListener('click', () => { lanternToggleQueued = true; });
document.getElementById('btn-crouch')?.addEventListener('click', (e) => {
  mobileCrouch = !mobileCrouch;
  (e.currentTarget as HTMLButtonElement).textContent = mobileCrouch ? 'Stealth: ON' : 'Crouch [C]';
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
const backLink = document.getElementById('back-to-arcade') as HTMLAnchorElement | null;
if (backLink) backLink.href = FDS_ARCADE_HUB_URL;

// Mouse lantern aim + touch floating move stick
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
    const rect = stageWrap.getBoundingClientRect();
    aimAngle = Math.atan2(e.clientY - (rect.top + rect.height * 0.5), e.clientX - (rect.left + rect.width * 0.5));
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

lifecycle.bindVisibilityAutoPause(() => {
  activeModal = 'paused';
  appEl.setAttribute('data-state', 'paused');
  renderOverlay();
});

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
  type: Phaser.AUTO,
  parent: phaserRoot,
  width: VIEW_WIDTH,
  height: VIEW_HEIGHT,
  backgroundColor: '#070b0d',
  antialias: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: VIEW_WIDTH, height: VIEW_HEIGHT },
  scene: [scene],
});

phaserRoot.dataset.renderer = game.renderer?.type === Phaser.WEBGL ? 'webgl' : 'canvas';
lifecycle.transition('menu');
appEl.setAttribute('data-state', 'menu');
renderOverlay();
loadingScreen?.remove();
