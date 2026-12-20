# Sponsorship and press package

This file is the source summary for the public press and sponsor page at `public/press/index.html` (published as `/arcade/buck-run/press/`). It deliberately separates verified release facts from future ideas.

## One-line pitch

**Buck Run: Open Season** is a free, original browser arcade game from Forger Digital Solutions: a Frogger-style survival dash through an autumn backwoods where the hunter is no longer the one in charge.

## Game description

Players control a buck trying to travel as far as possible through **Backwoods Crossing**, an endless procedurally generated landscape of country roads, interstates, grassy clearings, hunting grounds, streams and ranger rest areas. Traffic, bear traps, water and three visually distinct hunter archetypes threaten the run. Skillful play — near misses, dodging bullets, clean crossings and collecting acorns — fills the **Buck Fever** meter. Spending it slows hazards to 52% speed, cuts the dodge cooldown from 2.0 s to 1.0 s and doubles points for 5.5 seconds, but never makes the buck invincible.

The tone is humorous and cartoonish. There is no gore: hits produce stars, puffs and squash-and-stretch reactions. The results screen is framed as an illustrated roadside report rather than a generic dashboard.

## Fact sheet

| Item | Detail |
| --- | --- |
| Title | Buck Run: Open Season |
| Publisher | Forger Digital Solutions |
| Genre | 2D arcade, endless survival, road crossing |
| Platforms | Desktop and mobile web browsers. Automated release verification covers Chromium desktop/mobile, Firefox desktop and WebKit desktop/mobile emulation. |
| Technology | Phaser 3.90, TypeScript 5.9 strict, Vite 7, HTML5 Canvas/WebGL, CSS3, Web Audio |
| Renderer | Hardware WebGL through Phaser AUTO when appropriate; Canvas when the browser exposes known software WebGL rasterizers |
| Version | 1.0.0 release candidate |
| Price | Free; no ads, purchases, loot boxes or accounts |
| Backend | None required |
| Proposed URL | `https://forgerdigitalsolutions.com/arcade/buck-run/` |
| Press page | `https://forgerdigitalsolutions.com/arcade/buck-run/press/` |
| Controls | Arrow keys / WASD, Shift / Space dodge, F / E Fever, P / Esc pause; touch D-pad, swipe, DODGE and FEVER buttons, HUD pause |
| Session style | Short endless runs; Daily Challenge repeats per UTC date |
| Players | Single player, local only |

## Gameplay feature list

- **Role reversal:** the buck is the player; hunters are the hazard.
- **Three hunter archetypes:**
  - *Rookie Hunter* — slow aim, wide spread, occasional comic deliberate misses.
  - *Experienced Hunter* — leads a moving target, moderate spread, shorter aim.
  - *Sniper Hunter* — long range, high-accuracy shot, long and visible warning.
- **Readable hunter rules:** minimum 1.2 s aim warning at any difficulty; at most one aimer early and never more than two; the warning line tracks until lock, then the reticle jumps to the final target; hunters do not fire at a buck on a rest row or while it is recovering; deliberate misses land far from the buck.
- **Traffic:** sedans, pickup trucks, delivery trucks, farm tractors and emergency vehicles with different speed, size and collision footprint; two-lane country roads and four-to-five-lane interstates with alternating directions; generated lanes maintain at least 96 px of physical edge-to-edge clearance.
- **World:** seeded, endless Backwoods Crossing with a fixed safe opening, heavy chunks separated by rest rows, forests, meadows, hunting grounds, streams with drifting logs and stepping stones, traps, acorns and environmental decoration.
- **Buck Fever:** 5.5 s of slowed hazards, faster dodge cooldown and double points; energy from skill actions; energy gain pauses while active; not invincible.
- **Scoring:** forward progress, acorns, vehicle near misses, bullet dodges, crossing bonuses, 100 m milestones and a Fever activation bonus; skill points double during Fever.
- **Replayability:** Daily Challenge (same UTC seed, same version), 12 achievements and 5 cosmetic buck skins (Classic, Albino, Golden, Midnight, Sunglasses) with no gameplay effect.
- **Share your score:** native Web Share when available, clipboard copy next, and a visible selectable text field when clipboard access is unavailable. Score, distance and game link are included.
- **Full interface:** main menu, How to Play, gameplay HUD, pause, cause-specific results, achievements, cosmetic selection and settings (volume, mute, reduce motion, reset progress, local analytics).
- **Audio:** fully synthesized menu music, forest ambience, footsteps, vehicles, gunshots, bullet near-miss, acorn, Fever, impacts, game-over jingle and UI sounds; mute and volume controls; audio unlocks on first input.
- **Saving:** versioned local browser storage with graceful fallback when storage is blocked or unavailable.

## Technical capabilities summary

- Pure deterministic `GameEngine` separated from rendering; frame-rate-independent timers; each frame step clamped to 50 ms.
- Strict TypeScript across app, engine, tests and browser harnesses.
- 90 unit tests covering engine rules, swept projectile collision, dodge blockage, world generation, traffic spacing, hunter timing, Buck Fever, storage, analytics, achievements, daily seeds and renderer selection.
- A deterministic 10,000-seed fairness sweep validates legal terrain sequences, fixed safe openings, lane directions, edge-to-edge traffic spacing, stream support reachability, hunter warning bounds, simultaneous-aimer caps and daily reproducibility.
- Playwright release matrix: 55 discovered entries across five projects; **29 executed, 29 passed, 0 failed, 26 skipped by desktop/mobile project design**. Chromium desktop/mobile, Firefox desktop and WebKit desktop/mobile emulation are covered.
- Original procedural art generated at boot; no external image or audio downloads; no runtime network calls required by gameplay.
- Adaptive renderer selection avoids the measured software-WebGL bottleneck while retaining hardware WebGL where appropriate.
- Production transfer measured locally at about 470 kB for the initial same-origin resources; the full static directory is larger because it includes all font subsets, press materials, documentation and social assets.
- SEO/Open Graph metadata, JSON-LD, favicon set, web manifest, canonical URL and press page are included.

Exact command output, environment details and limitations are recorded in `docs/TESTING.md` and `docs/FINAL_RELEASE_REPORT.md`; this sponsor summary must not be read as a substitute for those reports.

## Accessibility considerations

- Full keyboard path through menus and gameplay actions; real buttons; visible focus rings; ARIA labels; live regions; focus moved deliberately on screen changes; overlay Tab/Shift+Tab containment.
- Results details use a keyboard-focusable scroll region when the panel is too short for all content, while the three primary actions remain visible.
- Hunter warnings are conveyed through shape, line, reticle motion and a text danger banner, not colour alone.
- “Reduce motion” setting and automatic `prefers-reduced-motion` support disable shake, flashes and decorative movement.
- Audio is optional and never carries gameplay-critical information; no audio-only cues.
- Pause button, `P`/`Esc`, and automatic pause on tab hide or window blur.
- Touch targets sized for thumbs; responsive portrait, landscape and desktop layouts; no horizontal overflow in the automated mobile checks.
- axe-core 4.11 scans of 12 final menu/gameplay/results/settings states reported 0 violations in the local Chromium release pass.
- No accounts, chat, user-generated content, ads or purchases; local progress can be erased with a two-step reset.

## Analytics integration status

- **Implemented:** privacy-first local analytics interface. It keeps aggregate counters on the player's device: game starts, completed sessions, total session duration, returning sessions, device category, daily starts, achievements unlocked and gameplay errors.
- **Integration point:** optional `window.fdsBuckRunAnalytics` adapter with an allowlist of event names and coarse, non-personal properties. Global Privacy Control and Do Not Track suppress forwarding.
- **Current state:** no adapter is connected and no data leaves the browser. Settings labels the adapter as “Not active”.
- **What is not claimed:** local device numbers are not website traffic, player counts or unique users. No analytics vendor has been selected, installed or paid for. No sponsorship, partner or funding commitment exists for this game.
- **Needed for real reporting:** the site owner must approve and connect a consent-aware analytics provider on the FDS domain and update the site privacy notice. That is an open owner decision.

## Business and sponsorship facts

Forger Digital Solutions is currently a solo-founded, unincorporated independent publisher with no reported revenue, no paid user base, no sponsor commitments and no verified audience metrics for this unreleased game. Do not describe it as an LLC, an established commercial studio or a game with existing traction. The accurate pitch is the quality of the playable artifact, its original presentation, its engineering discipline and its potential as a first public arcade title.

## Roadmap (not commitments)

| Horizon | Candidate work |
| --- | --- |
| Next release | Owner-approved go-live at `/arcade/buck-run/`; browser test pass on the live URL; optional site analytics adapter after owner review. |
| Later | New environment themes; new hunter gadgets; remappable keys and a high-contrast hazard mode; interface localisation. |
| Explore only | Opt-in offline install/PWA packaging; controller support; server-verified leaderboards only if a secure backend is intentionally added. |

Nothing on this roadmap is promised, scheduled or funded. Version 1.0.0 is complete without these items.

## Screenshot index

Captured from the final local build (`screenshots/`, press copies in `public/press/screenshots/`):

- `menu-desktop.png`, `menu-mobile.png` — responsive main menu
- `gameplay-desktop.png`, `gameplay-mobile.png`, `gameplay-landscape.png` — desktop and phone gameplay
- `hunter-targeting.png` — hunter warning/reticle presentation
- `buck-fever.png` — Buck Fever state
- `gameover.png`, `gameover-mobile.png`, `gameover-landscape.png`, `gameover-new-best.png` — results layouts
- `gameover-share-fallback.png` — selectable share fallback
- `howto.png`, `howto-mobile.png` — instructions
- `achievements.png`, `bucks.png`, `settings.png` — menu systems
- `pause-desktop.png`, `pause-mobile.png` — pause/touch layout
- `website-home-feature.png`, `website-arcade-page.png`, `website-arcade-mobile.png` — FDS website integration
- `press.png`, `press-full.png` — press kit rendering

Editorial use of these screenshots is allowed with credit to Forger Digital Solutions. Game art and audio are original FDS work; see `docs/ASSET_LICENSES.md`.

## Press contact

Use the official contact page: <https://forgerdigitalsolutions.com/contact>. No direct press email or phone number is published in this package.
