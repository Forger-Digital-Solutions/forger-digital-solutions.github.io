import { ACHIEVEMENTS, BUCKS, type BuckId } from '../game/achievements';
import type { GameMode } from '../game/constants';
import type { DamageSource } from '../game/engine';
import { formatDailyLabel, utcDateString } from '../game/daily';
import { HUNTER_PROFILES } from '../game/hunters';
import type { RunStats } from '../game/stats';
import type { LocalAnalyticsTotals } from '../game/analytics';
import type { SaveData } from '../game/storage';
import { fdsMark, icon } from './icons';

export type PortraitFn = (id: BuckId, large?: boolean) => string;

export interface PauseView {
  score: number;
  distanceM: number;
  hearts: number;
  mode: GameMode;
  dailyLabel?: string;
  muted: boolean;
}

export interface GameOverView {
  stats: RunStats;
  cause: DamageSource;
  portrait: string;
  newBest: boolean;
  newDailyBest: boolean;
  bestScore: number;
  mode: GameMode;
  dailyLabel?: string;
  newAchievements: string[];
  newBucks: BuckId[];
}

const fmt = (value: number): string => Math.round(value).toLocaleString('en-US');

export function brandBar(clickable = true): string {
  const inner = `${fdsMark(34)}<span class="brand-words"><span class="brand-name">FORGER DIGITAL SOLUTIONS</span><span class="brand-sub">ARCADE · ORIGINAL GAME</span></span>`;
  return `<header class="brand-bar">
    ${
      clickable
        ? `<button class="brand-home" type="button" data-action="menu" aria-label="Back to Buck Run main menu">${inner}</button>`
        : `<div class="brand-home">${inner}</div>`
    }
    <a class="site-link" href="https://forgerdigitalsolutions.com/">${icon('arrowLeft', 15)}<span>forgerdigitalsolutions.com</span></a>
  </header>`;
}

function menuBackdrop(): string {
  const pines = (items: Array<[number, number, number, string, number]>) =>
    items
      .map(([x, y, scale, color, opacity]) => `<use href="#pine-shape" transform="translate(${x} ${y}) scale(${scale})" fill="${color}" opacity="${opacity}"/>`)
      .join('');
  return `<div class="menu-backdrop" aria-hidden="true">
    <div class="backdrop-sun"></div>
    <div class="backdrop-haze"></div>
    <svg class="forest-svg" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" focusable="false">
      <defs>
        <radialGradient id="sun-glow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffe1a0" stop-opacity=".95"/><stop offset=".36" stop-color="#ffb45a" stop-opacity=".48"/><stop offset="1" stop-color="#ff9b45" stop-opacity="0"/></radialGradient>
        <linearGradient id="hill-far" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3d7660"/><stop offset="1" stop-color="#1c493c"/></linearGradient>
        <linearGradient id="hill-mid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#194b3b"/><stop offset="1" stop-color="#0c2920"/></linearGradient>
        <linearGradient id="road-grad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e3b270" stop-opacity=".5"/><stop offset="1" stop-color="#9a6239" stop-opacity=".28"/></linearGradient>
        <path id="pine-shape" d="M0 0 L-12 26 L-5 26 L-20 54 L-10 54 L-28 88 L28 88 L10 54 L20 54 L5 26 L12 26 Z"/>
      </defs>
      <circle cx="1030" cy="335" r="390" fill="url(#sun-glow)"/>
      <circle cx="1030" cy="335" r="106" fill="#ffe0a0" opacity=".9"/>
      <path d="M0 515 C 170 430 330 462 520 496 C 730 534 900 426 1120 446 C 1260 458 1360 492 1440 508 L1440 900 L0 900 Z" fill="url(#hill-far)"/>
      ${pines([
        [30, 420, 1.15, '#225744', 0.9],
        [95, 448, 0.95, '#1d4f3f', 0.9],
        [165, 432, 1.25, '#1f5242', 0.9],
        [250, 458, 0.85, '#1d4d3e', 0.85],
        [315, 446, 1.0, '#1b493b', 0.85],
        [1220, 440, 1.05, '#1d4d3e', 0.85],
        [1285, 424, 1.25, '#1f5242', 0.9],
        [1360, 440, 1.1, '#1b4b3c', 0.9],
        [1420, 430, 1.2, '#225744', 0.9],
        [505, 462, 0.72, '#225442', 0.75],
        [885, 460, 0.75, '#225442', 0.75],
      ])}
      <path d="M0 600 C 190 548 360 580 520 606 C 760 646 930 552 1160 566 C 1290 574 1380 602 1440 612 L1440 900 L0 900 Z" fill="url(#hill-mid)"/>
      ${pines([
        [-10, 520, 1.9, '#12382c', 1],
        [92, 556, 1.5, '#103328', 1],
        [172, 584, 1.25, '#0f3026', 1],
        [300, 612, 0.9, '#123a2d', 0.95],
        [1180, 590, 1.15, '#0f3026', 1],
        [1268, 552, 1.55, '#103328', 1],
        [1372, 526, 1.9, '#12382c', 1],
        [1470, 548, 2.1, '#0e2e25', 1],
      ])}
      <path d="M 652 556 C 658 640 610 742 286 900 L 892 900 C 760 752 704 646 696 556 Z" fill="url(#road-grad)"/>
      <path d="M 672 566 C 668 650 606 760 420 900 L 468 900 C 628 762 686 654 682 566 Z" fill="#ffe8bd" opacity=".2"/>
      <path d="M0 760 C 170 710 330 742 520 772 C 760 810 1000 730 1250 742 C 1340 746 1400 760 1440 770 L1440 900 L0 900 Z" fill="#092019"/>
      <path d="M 0 846 C 240 808 430 842 690 858 C 930 872 1180 828 1440 846 L1440 900 L0 900 Z" fill="#071812"/>
    </svg>
    <div class="leaf-field">
      <span class="leaf leaf-1"></span><span class="leaf leaf-2"></span><span class="leaf leaf-3"></span>
      <span class="leaf leaf-4"></span><span class="leaf leaf-5"></span><span class="leaf leaf-6"></span>
      <span class="leaf leaf-7"></span><span class="leaf leaf-8"></span><span class="leaf leaf-9"></span>
    </div>
  </div>`;
}

export function renderMainMenu(save: SaveData, portrait: PortraitFn, today: Date = new Date()): string {
  const selected = BUCKS.find((buck) => buck.id === save.selectedBuck) ?? BUCKS[0];
  const dailyLabel = formatDailyLabel(today);
  const todayKey = utcDateString(today);
  const dailyBest = save.daily[todayKey]?.bestScore ?? 0;
  const bestScore = save.career.bestScore;
  const bestDistance = save.career.bestDistanceM;
  const hasRuns = save.career.runs > 0;
  const achievementCount = save.unlockedAchievements.length;

  return `<section class="screen menu-screen" role="region" aria-labelledby="menu-title">
    ${menuBackdrop()}
    <div class="menu-layout">
      ${brandBar(false)}
      <div class="menu-main">
        <div class="menu-panel">
          <p class="kicker"><span class="kicker-line"></span>FDS Arcade Presents</p>
          <h1 class="game-title" id="menu-title" aria-label="Buck Run: Open Season">
            <span class="title-buck" aria-hidden="true">BUCK</span>
            <span class="title-run" aria-hidden="true">RUN</span>
          </h1>
          <div class="title-ribbon" aria-hidden="true">OPEN SEASON</div>
          <p class="tagline">It's hunting season. <strong>You're the target.</strong></p>
          <div class="menu-actions">
            <button class="btn btn-primary" type="button" data-action="play" data-autofocus>
              <span class="btn-icon">${icon('play', 22)}</span>
              <span class="btn-text"><span class="btn-title">PLAY</span><small>Endless survival · Keyboard &amp; touch</small></span>
              <span class="btn-arrow">${icon('arrowRight', 20)}</span>
            </button>
            <button class="btn btn-daily" type="button" data-action="daily">
              <span class="btn-icon">${icon('calendar', 21)}</span>
              <span class="btn-text"><span class="btn-title">DAILY CHALLENGE</span><small>${dailyLabel} · same course for everyone${dailyBest > 0 ? ` · your best ${fmt(dailyBest)}` : ''}</small></span>
              <span class="btn-arrow">${icon('arrowRight', 20)}</span>
            </button>
            <div class="menu-quick">
              <button class="btn btn-soft" type="button" data-action="howto"><span class="btn-icon">${icon('book', 19)}</span><span>How to Play</span></button>
              <button class="btn btn-soft" type="button" data-action="achievements"><span class="btn-icon">${icon('trophy', 19)}</span><span>Achievements</span><span class="btn-count">${achievementCount}/${ACHIEVEMENTS.length}</span></button>
              <button class="btn btn-soft" type="button" data-action="bucks"><span class="btn-icon">${icon('deer', 19)}</span><span>Bucks</span><span class="btn-count">${save.unlockedBucks.length}/${BUCKS.length}</span></button>
              <button class="btn btn-soft" type="button" data-action="settings"><span class="btn-icon">${icon('gear', 19)}</span><span>Settings</span></button>
            </div>
          </div>
        </div>
        <aside class="menu-hero" aria-label="Your selected buck and personal best">
          <div class="hero-glow" aria-hidden="true"></div>
          <div class="hero-tag"><span class="hero-tag-dot"></span>Your buck · ${selected.name}</div>
          <img class="hero-buck" src="${portrait(selected.id, true)}" width="440" height="440" alt="${selected.name} with antlers raised" />
          <div class="hero-best">
            <div class="hero-best-head">${icon('trophy', 15)}<span>Personal best</span></div>
            <div class="hero-best-grid">
              <div><span>Score</span><strong>${fmt(bestScore)}</strong></div>
              <div><span>Distance</span><strong>${fmt(bestDistance)}<small>m</small></strong></div>
            </div>
            <p class="hero-best-note">${hasRuns ? `${fmt(save.career.runs)} run${save.career.runs === 1 ? '' : 's'} in the backwoods.` : 'No runs yet. The forest is waiting.'}</p>
          </div>
        </aside>
      </div>
      <footer class="menu-footer">
        <span>© 2026 Forger Digital Solutions · Buck Run: Open Season v1.0.0</span>
        <span class="menu-footer-links">
          <a href="press/" target="_blank" rel="noopener">Press &amp; Sponsor Kit ${icon('arrowRight', 13)}</a>
          <span class="dot-sep">·</span>
          <span>No accounts · No ads · Scores stay on this device</span>
        </span>
      </footer>
    </div>
  </section>`;
}

export function renderHowTo(): string {
  const hunterCards: Array<{ type: keyof typeof HUNTER_PROFILES; blurb: string }> = [
    { type: 'rookie', blurb: 'Slow to lock on and easy to fool. Fires late, misses wide, and sometimes aims at the wrong tree on purpose.' },
    { type: 'experienced', blurb: 'Leads his shot based on where you are hopping. Change direction after the target reticle locks.' },
    { type: 'sniper', blurb: 'Long range, fast bullet, tiny spread. You get the longest, brightest warning line — use it and move two steps.' },
  ];
  return `<section class="screen sub-screen" role="region" aria-labelledby="screen-title">
    <div class="sub-topbar">${brandBar(true)}<button class="btn btn-back" type="button" data-action="menu">${icon('arrowLeft', 17)} Back to Menu</button></div>
    <div class="sub-inner">
      <p class="kicker">Field Guide</p>
      <h1 id="screen-title" tabindex="-1">How to Play</h1>
      <p class="lead">You're not the hunter anymore. Guide the buck through the backwoods, read the warnings, and turn panic into points. Every run is endless and every layout is fair.</p>

      <div class="howto-top">
        <article class="info-card controls-card">
          <h2>${icon('target', 20)} Controls</h2>
          <div class="control-cols">
            <div>
              <h3>Desktop</h3>
              <ul class="key-list">
                <li><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or <kbd>↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd></span><em>Move one hop</em></li>
                <li><span><kbd>Shift</kbd> or <kbd>Space</kbd></span><em>Dodge two cells</em></li>
                <li><span><kbd>F</kbd> or <kbd>E</kbd></span><em>Activate Buck Fever</em></li>
                <li><span><kbd>P</kbd> or <kbd>Esc</kbd></span><em>Pause / resume</em></li>
              </ul>
            </div>
            <div>
              <h3>Touch</h3>
              <ul class="key-list">
                <li><span>${icon('footprints', 17)} D-pad or swipe</span><em>Move one hop</em></li>
                <li><span>${icon('bolt', 17)} DODGE button</span><em>Dash two cells</em></li>
                <li><span>${icon('flame', 17)} FEVER button</span><em>Activate when full</em></li>
                <li><span>${icon('pause', 17)} Pause button</span><em>Take a break</em></li>
              </ul>
            </div>
          </div>
        </article>

        <article class="info-card fever-card">
          <h2>${icon('flame', 20)} Buck Fever</h2>
          <p>Fill the Fever meter by playing dangerously well, then unleash it. The world slows down, your dodge recharges faster, and every point doubles.</p>
          <p class="mini-heading">Earn energy</p>
          <div class="chip-row"><span class="chip">Bullet dodge +16</span><span class="chip">Near miss +12</span><span class="chip">Acorn +3</span><span class="chip">Crossing +5–12</span><span class="chip">Milestone +6</span></div>
          <p class="mini-heading">While active · 5.5 seconds</p>
          <ul class="tick-list"><li>Hazards, bullets and hunter timers run at 52% speed.</li><li>Dodge cooldown drops from 2.0s to 1.0s.</li><li>Score is doubled. Energy gain pauses until Fever ends.</li></ul>
          <p class="warn-note">${icon('shield', 17)} You are <strong>not invincible</strong>. Cars, traps, water and bullets still cost a heart.</p>
        </article>
      </div>

      <h2 class="section-title">Know your hazards</h2>
      <div class="howto-grid">
        <article class="info-card">
          <h2>${icon('road', 20)} Traffic</h2>
          <p>Country roads have 2–3 lanes. Interstates have 4–5. Adjacent lanes run in opposite directions, and every lane always keeps a gap of at least 96 px.</p>
          <p>Slide past a moving vehicle without touching it for a <strong>near miss</strong>. Each vehicle can only be scored once per pass.</p>
        </article>
        <article class="info-card">
          <h2>${icon('water', 20)} Streams &amp; traps</h2>
          <p>Hop across drifting logs and fixed stepping stones. If you land on water with nothing underfoot, a blue warning bar fills for 0.6 seconds — then you're soaked, lose one heart, and return to the last rest area.</p>
          <p>Bear traps snap once and re-arm after 2.6 seconds. Look for the open metal jaws before you hop.</p>
        </article>
        <article class="info-card">
          <h2>${icon('acorn', 20)} Acorns &amp; rest areas</h2>
          <p>Acorns are worth 10 points and 3 Fever. Some sit right beside traffic or traps.</p>
          <p>Ranger Rest rows are safe. Hunters cancel their aim while you stand on one, and your respawn point updates there.</p>
        </article>
      </div>

      <h2 class="section-title">Hunter archetypes</h2>
      <div class="hunters-grid">
        ${hunterCards
          .map(({ type, blurb }) => {
            const profile = HUNTER_PROFILES[type];
            return `<article class="info-card hunter-card hunter-${type}">
              <div class="hunter-head"><span class="hunter-dot"></span><h3>${profile.label}</h3><span class="hunter-range">${Math.round(profile.aimMin)}–${profile.aimBase.toFixed(1)}s aim</span></div>
              <p>${blurb}</p>
              <dl class="stat-list"><div><dt>Aim warning</dt><dd>${profile.aimBase.toFixed(2)}s → ${profile.aimMin.toFixed(2)}s</dd></div><div><dt>Spread</dt><dd>${profile.errorRadius}px base</dd></div><div><dt>Range</dt><dd>${profile.range}px+</dd></div></dl>
            </article>`;
          })
          .join('')}
      </div>

      <div class="howto-grid scoring-grid">
        <article class="info-card">
          <h2>${icon('star', 20)} Scoring</h2>
          <ul class="score-list">
            <li><span>Forward progress</span><strong>+2 <small>per 10 px</small></strong></li>
            <li><span>Acorn</span><strong>+10</strong></li>
            <li><span>Vehicle near miss</span><strong>+25</strong></li>
            <li><span>Bullet dodge</span><strong>+30</strong></li>
            <li><span>Country road crossing</span><strong>+60</strong></li>
            <li><span>Hunting grounds / Forest</span><strong>+70 / +40</strong></li>
            <li><span>Stream / Interstate</span><strong>+90 / +140</strong></li>
            <li><span>Every 100 m</span><strong>+100</strong></li>
          </ul>
          <p class="fine-print">Crossing points scale up as you travel deeper, and all skill points double during Buck Fever.</p>
        </article>
        <article class="info-card fair-card">
          <h2>${icon('shield', 20)} Fair play promises</h2>
          <ul class="tick-list">
            <li>Every hunter shows a warning line for at least 1.2 seconds before firing.</li>
            <li>Only one hunter aims at once early on; never more than two at any time.</li>
            <li>Aim lines follow you until they lock, then the reticle jumps to the final target so you can step away.</li>
            <li>Hunters never fire at a buck on a rest row or while you are still recovering from a hit.</li>
            <li>Early chunks always appear in the same order, so you can learn one hazard at a time.</li>
            <li>Seeded layouts make the Daily Challenge identical for every player on the same UTC date.</li>
          </ul>
        </article>
      </div>

      <div class="sub-actions">
        <button class="btn btn-primary btn-inline" type="button" data-action="play"><span class="btn-icon">${icon('play', 20)}</span><span>PLAY NOW</span></button>
        <button class="btn btn-soft btn-inline" type="button" data-action="menu">${icon('arrowLeft', 17)} Back to Menu</button>
      </div>
    </div>
  </section>`;
}

export function renderAchievements(save: SaveData): string {
  const unlocked = new Set(save.unlockedAchievements);
  const count = ACHIEVEMENTS.filter((a) => unlocked.has(a.id)).length;
  const pct = Math.round((count / ACHIEVEMENTS.length) * 100);
  return `<section class="screen sub-screen" role="region" aria-labelledby="screen-title">
    <div class="sub-topbar">${brandBar(true)}<button class="btn btn-back" type="button" data-action="menu">${icon('arrowLeft', 17)} Back to Menu</button></div>
    <div class="sub-inner">
      <p class="kicker">Trophy Case</p>
      <h1 id="screen-title" tabindex="-1">Achievements</h1>
      <p class="lead">Twelve badges for twelve kinds of reckless. Every achievement is earned in play — there is nothing to buy.</p>
      <div class="progress-card">
        <div class="progress-copy"><strong>${count} / ${ACHIEVEMENTS.length} unlocked</strong><span>${pct}% of the trophy case</span></div>
        <div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="${ACHIEVEMENTS.length}" aria-valuenow="${count}" aria-label="Achievements unlocked"><i style="width:${pct}%"></i></div>
      </div>
      <div class="achievements-grid">
        ${ACHIEVEMENTS.map((achievement) => {
          const has = unlocked.has(achievement.id);
          return `<article class="achievement-card ${has ? 'is-unlocked' : 'is-locked'}">
            <div class="achievement-icon">${icon(has ? achievement.icon : 'lock', 24)}</div>
            <div class="achievement-text">
              <h2>${achievement.name}</h2>
              <p>${achievement.description}</p>
            </div>
            <span class="achievement-state">${has ? `${icon('check', 13)} Unlocked` : 'Locked'}</span>
          </article>`;
        }).join('')}
      </div>
      <div class="sub-actions">
        <button class="btn btn-primary btn-inline" type="button" data-action="play"><span class="btn-icon">${icon('play', 20)}</span><span>HUNT FOR MORE</span></button>
        <button class="btn btn-soft btn-inline" type="button" data-action="menu">${icon('arrowLeft', 17)} Back to Menu</button>
      </div>
    </div>
  </section>`;
}

export function renderBucks(save: SaveData, portrait: PortraitFn): string {
  const unlocked = new Set(save.unlockedBucks);
  return `<section class="screen sub-screen" role="region" aria-labelledby="screen-title">
    <div class="sub-topbar">${brandBar(true)}<button class="btn btn-back" type="button" data-action="menu">${icon('arrowLeft', 17)} Back to Menu</button></div>
    <div class="sub-inner">
      <p class="kicker">The Herd</p>
      <h1 id="screen-title" tabindex="-1">Unlockable Bucks</h1>
      <p class="lead">Five looks, zero gameplay advantages. Pick the attitude you want to bring to the treeline.</p>
      <div class="bucks-grid">
        ${BUCKS.map((buck) => {
          const has = unlocked.has(buck.id);
          const selected = save.selectedBuck === buck.id;
          return `<article class="buck-card buck-${buck.id} ${has ? 'is-unlocked' : 'is-locked'} ${selected ? 'is-selected' : ''}">
            <span class="buck-state-tag">${selected ? `${icon('check', 13)} Equipped` : has ? 'Unlocked' : `${icon('lock', 12)} Locked`}</span>
            <div class="buck-art"><img src="${portrait(buck.id)}" width="220" height="220" alt="${has ? `${buck.name} portrait` : `${buck.name} silhouette (locked)`}" /></div>
            <h2>${buck.name}</h2>
            <p class="buck-tagline">“${buck.tagline}”</p>
            <p class="buck-unlock">${has ? `${icon('check', 14)} ${buck.unlockText}` : `${icon('lock', 14)} ${buck.unlockText}`}</p>
            <button class="btn btn-soft buck-select" type="button" data-action="select-buck" data-buck="${buck.id}" ${!has || selected ? 'disabled' : ''} aria-pressed="${selected}">${selected ? 'Equipped' : has ? 'Equip' : 'Locked'}</button>
          </article>`;
        }).join('')}
      </div>
      <p class="fine-print center">Unlocks are saved in this browser. Cosmetics never change speed, hitbox, scoring or Fever gain.</p>
      <div class="sub-actions">
        <button class="btn btn-primary btn-inline" type="button" data-action="play"><span class="btn-icon">${icon('play', 20)}</span><span>RUN WITH THIS BUCK</span></button>
        <button class="btn btn-soft btn-inline" type="button" data-action="menu">${icon('arrowLeft', 17)} Back to Menu</button>
      </div>
    </div>
  </section>`;
}

function formatAvgSession(totals: LocalAnalyticsTotals): string {
  if (totals.sessionsCompleted <= 0) return '—';
  const seconds = Math.round(totals.totalSessionMs / totals.sessionsCompleted / 1000);
  if (seconds < 60) return `${seconds}s`;
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

export function renderSettings(
  save: SaveData,
  persistent: boolean,
  analytics: LocalAnalyticsTotals,
  localOnly: boolean,
  reducedBySystem: boolean,
): string {
  const pct = Math.round(save.settings.volume * 100);
  return `<section class="screen sub-screen" role="region" aria-labelledby="screen-title">
    <div class="sub-topbar">${brandBar(true)}<button class="btn btn-back" type="button" data-action="menu">${icon('arrowLeft', 17)} Back to Menu</button></div>
    <div class="sub-inner">
      <p class="kicker">Your Setup</p>
      <h1 id="screen-title" tabindex="-1">Settings</h1>
      <p class="lead">Audio, motion, saving and privacy — all handled on this device.</p>
      <div class="settings-grid">
        <article class="info-card settings-card">
          <h2>${icon('volumeOn', 20)} Audio</h2>
          <div class="setting-row">
            <div class="setting-copy"><label for="opt-volume" class="setting-label">Master volume</label><p>Sound effects, forest ambience and music are synthesized live in your browser. No audio files are downloaded.</p></div>
            <div class="volume-wrap"><input id="opt-volume" type="range" min="0" max="100" step="5" value="${pct}" aria-describedby="volume-out" /><output id="volume-out" for="opt-volume">${pct}%</output></div>
          </div>
          <div class="setting-row">
            <div class="setting-copy"><span class="setting-label" id="mute-label">Mute all audio</span><p>You can also mute from the speaker button in the game HUD.</p></div>
            <label class="switch"><input id="opt-mute" type="checkbox" ${save.settings.muted ? 'checked' : ''} aria-labelledby="mute-label" /><span class="switch-track" aria-hidden="true"></span></label>
          </div>
          <div class="setting-row">
            <div class="setting-copy"><span class="setting-label" id="motion-label">Reduce motion</span><p>Turns off camera shake, heavy flashes and decorative movement where possible.${reducedBySystem ? ' Your device asks for reduced motion, so this started on.' : ''}</p></div>
            <label class="switch"><input id="opt-motion" type="checkbox" ${save.settings.reduceMotion ? 'checked' : ''} aria-labelledby="motion-label" /><span class="switch-track" aria-hidden="true"></span></label>
          </div>
        </article>

        <article class="info-card settings-card">
          <h2>${icon('shield', 20)} Local saving</h2>
          <p class="status-line ${persistent ? 'is-ok' : 'is-warn'}">${icon(persistent ? 'check' : 'info', 16)} ${persistent ? 'Browser storage is available on this device.' : 'Browser storage is unavailable. Progress will last for this visit only.'}</p>
          <p>Scores, daily bests, achievements, unlocked bucks, settings and local analytics are stored only in this browser. There is no account and no server profile.</p>
          <p class="fine-print">Clearing site data or using a different browser will start you fresh.</p>
          <button class="btn btn-danger-soft" type="button" data-action="reset-progress" id="reset-progress-btn">${icon('retry', 17)} Reset progress…</button>
        </article>

        <article class="info-card settings-card settings-wide">
          <h2>${icon('eye', 20)} Privacy-first analytics</h2>
          <p>Buck Run keeps a small, aggregate-only record on this device to help FDS understand whether the game is being played and where it can improve. <strong>These local numbers are not website traffic</strong> and are not shared unless the site operator installs an approved analytics adapter.</p>
          <div class="analytics-grid">
            <div><span>Game starts</span><strong>${fmt(analytics.gameStarts)}</strong></div>
            <div><span>Completed sessions</span><strong>${fmt(analytics.sessionsCompleted)}</strong></div>
            <div><span>Avg. session</span><strong>${formatAvgSession(analytics)}</strong></div>
            <div><span>Daily starts</span><strong>${fmt(analytics.dailyStarts)}</strong></div>
            <div><span>Achievements unlocked</span><strong>${fmt(analytics.achievementsUnlocked)}</strong></div>
            <div><span>Gameplay errors</span><strong>${fmt(analytics.errors)}</strong></div>
            <div><span>Returning sessions</span><strong>${fmt(analytics.returningSessions)}</strong></div>
            <div><span>External adapter</span><strong>${localOnly ? 'Not active' : 'Active'}</strong></div>
          </div>
          <p class="fine-print">${localOnly ? 'No site analytics adapter is connected. Events stay in this browser. Global Privacy Control and Do Not Track are respected when an adapter is present.' : 'A site analytics adapter is connected and receives only allowlisted event names with coarse, non-personal properties. Global Privacy Control / Do Not Track suppresses the hand-off.'}</p>
        </article>
      </div>
      <div class="sub-actions">
        <button class="btn btn-primary btn-inline" type="button" data-action="play"><span class="btn-icon">${icon('play', 20)}</span><span>PLAY NOW</span></button>
        <button class="btn btn-soft btn-inline" type="button" data-action="menu">${icon('arrowLeft', 17)} Back to Menu</button>
      </div>
    </div>
  </section>`;
}

export function renderPauseOverlay(view: PauseView): string {
  return `<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="pause-title">
    <div class="overlay-panel pause-panel">
      <div class="overlay-badge">${icon('pause', 26)}</div>
      <p class="kicker">Take a breath</p>
      <h2 id="pause-title">PAUSED</h2>
      <p class="overlay-sub">${view.mode === 'daily' && view.dailyLabel ? `Daily Challenge · ${view.dailyLabel} (UTC)` : 'Classic endless run'}</p>
      <div class="mini-stats">
        <div><span>Score</span><strong>${fmt(view.score)}</strong></div>
        <div><span>Distance</span><strong>${fmt(view.distanceM)}<small>m</small></strong></div>
        <div><span>Hearts</span><strong class="hearts-inline">${[0, 1, 2].map((i) => `<span class="${i < view.hearts ? 'is-on' : ''}">${icon('heart', 19)}</span>`).join('')}</strong></div>
      </div>
      <div class="pause-reminder">
        <span><kbd>WASD</kbd> / <kbd>Arrows</kbd> hop</span><span><kbd>Shift</kbd> / <kbd>Space</kbd> dodge</span><span><kbd>F</kbd> Buck Fever</span><span><kbd>P</kbd> / <kbd>Esc</kbd> resume</span>
      </div>
      <div class="overlay-actions">
        <button class="btn btn-primary" type="button" data-action="resume" data-autofocus><span class="btn-icon">${icon('play', 22)}</span><span>RESUME RUN</span></button>
        <div class="overlay-row">
          <button class="btn btn-soft" type="button" data-action="restart">${icon('retry', 18)} Restart Run</button>
          <button class="btn btn-soft" type="button" data-action="toggle-mute">${icon(view.muted ? 'volumeOff' : 'volumeOn', 18)} Sound: ${view.muted ? 'Off' : 'On'}</button>
        </div>
        <button class="btn btn-quiet" type="button" data-action="quit">Quit to Menu</button>
      </div>
    </div>
  </div>`;
}

export function renderGameOverOverlay(view: GameOverView): string {
  const { stats } = view;
  const newAchievements = view.newAchievements
    .map((id) => ACHIEVEMENTS.find((achievement) => achievement.id === id))
    .filter((achievement): achievement is (typeof ACHIEVEMENTS)[number] => Boolean(achievement));
  const newBucks = view.newBucks.map((id) => BUCKS.find((buck) => buck.id === id)).filter((buck) => Boolean(buck));
  const headlines: Record<DamageSource, string> = {
    vehicle: 'ROAD WINS THIS ROUND',
    bullet: "YOU'VE BEEN SPOTTED!",
    trap: 'THE TRAIL BIT BACK!',
    water: 'SPLASH LANDING!',
  };
  const causeLabels: Record<DamageSource, string> = {
    vehicle: 'TRAFFIC STOP',
    bullet: 'HUNTER SPOTTED',
    trap: 'TRAIL TROUBLE',
    water: 'RIVER CROSSING',
  };
  const timeLabel = `${Math.floor(stats.durationSec / 60)}:${String(Math.floor(stats.durationSec % 60)).padStart(2, '0')}`;

  return `<div class="overlay gameover-overlay" data-cause="${view.cause}" role="dialog" aria-modal="true" aria-labelledby="go-title">
    <div class="overlay-panel gameover-panel">
      <div class="go-scroll" tabindex="0">
      <div class="go-poster" data-cause="${view.cause}">
        <div class="go-portrait-side">
          <span class="go-cause-stamp">${icon(view.cause === 'water' ? 'water' : view.cause === 'vehicle' ? 'truck' : view.cause === 'bullet' ? 'target' : 'warning', 17)} ${causeLabels[view.cause]}</span>
          <img class="go-portrait" src="${view.portrait}" alt="Your buck after the run" />
          <span class="go-poster-caption">BACKWOODS CROSSING · RUN REPORT</span>
        </div>
        <div class="go-results">
          <div class="go-head">
            <div>
              <p class="kicker">${view.newBest || view.newDailyBest ? 'NEW PERSONAL BEST' : view.mode === 'daily' ? `DAILY RUN · ${view.dailyLabel ?? 'TODAY'} UTC` : 'RUN REPORT'}</p>
              <h2 id="go-title">${headlines[view.cause]}</h2>
            </div>
          </div>
          <div class="go-score">
            <span class="go-score-label">FINAL SCORE</span>
            <strong id="go-score-value">${fmt(stats.score)}</strong>
            <span class="go-best">${view.newBest || view.newDailyBest ? 'Personal best saved — run it back.' : `Personal best ${fmt(view.bestScore)}`}</span>
          </div>
          <div class="go-primary-stats" aria-label="Run distance and roads crossed">
            <div><span>Distance</span><strong>${fmt(stats.distanceM)}<small>m</small></strong></div>
            <div><span>Roads crossed</span><strong>${stats.roadsCrossed + stats.highwaysCrossed}</strong></div>
          </div>
        </div>
      </div>
      <dl class="go-secondary-stats" aria-label="More run results">
        <div><dt>Near misses</dt><dd>${stats.nearMisses}</dd></div>
        <div><dt>Bullets dodged</dt><dd>${stats.bulletsDodged}</dd></div>
        <div><dt>Acorns</dt><dd>${stats.acorns}</dd></div>
        <div><dt>Run time</dt><dd>${timeLabel}</dd></div>
        <div><dt>Buck Fever</dt><dd>${stats.feverActivations}×</dd></div>
        <div><dt>Clean streams</dt><dd>${stats.streamsClean}/${stats.streamsCrossed}</dd></div>
      </dl>
      ${
        newAchievements.length > 0 || newBucks.length > 0
          ? `<div class="go-unlocks">
          ${newAchievements.length > 0 ? `<div><span class="unlock-label">${icon('trophy', 15)} New trail badges</span><div class="unlock-list" role="list">${newAchievements.map((achievement) => `<div class="unlock-token" role="listitem"><span class="unlock-token__seal">${icon(achievement.icon, 20)}</span><span>${achievement.name}</span></div>`).join('')}</div></div>` : ''}
          ${newBucks.length > 0 ? `<div><span class="unlock-label">${icon('deer', 15)} New buck${newBucks.length > 1 ? 's' : ''} unlocked</span><div class="unlock-list" role="list">${newBucks.map((buck) => `<div class="unlock-token is-buck" role="listitem"><span class="unlock-token__seal">${icon('sparkles', 20)}</span><span>${buck?.name ?? ''}</span></div>`).join('')}</div></div>` : ''}
        </div>`
          : ''
      }
      ${view.mode === 'daily' ? `<p class="daily-note">${icon('calendar', 15)} Everyone gets the same course on this UTC date. Come back tomorrow for a new one.</p>` : ''}
      <div class="go-share-copy" hidden><label for="go-share-text">Copy your score</label><textarea id="go-share-text" readonly rows="3"></textarea></div>
      </div>
      <div class="overlay-actions">
        <button class="btn btn-primary" type="button" data-action="retry" data-autofocus><span class="btn-icon">${icon('retry', 22)}</span><span>${view.mode === 'daily' ? 'RUN THE DAILY AGAIN' : 'RUN AGAIN'}</span></button>
        <button class="btn btn-soft" type="button" data-action="share-score">${icon('share', 18)} Share Score</button>
        <button class="btn btn-quiet" type="button" data-action="quit">${icon('home', 18)} Main Menu</button>
      </div>
    </div>
  </div>`;
}

export function hudChunkLabel(title: string): string {
  return title;
}

export function footerNote(): string {
  return `© 2026 Forger Digital Solutions · Buck Run: Open Season`;
}
