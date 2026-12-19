# Sponsorship and press package

This file is the source summary for the public press & sponsor page at `public/press/index.html` (published at `/arcade/buck-run/press/`).

## One-line pitch

**Buck Run: Open Season** is a free, original browser arcade game from Forger Digital Solutions: a Frogger-style survival dash through an autumn backwoods where the hunter is no longer the one in charge.

## Game description

Players control a buck trying to travel as far as possible through **Backwoods Crossing**, an endless procedurally generated landscape of country roads, interstates, grassy clearings, hunting grounds, streams and ranger rest areas. Traffic, bear traps, water and three visually distinct hunter archetypes all threaten the run. Skillful play — near misses, dodging bullets, clean crossings, collecting acorns — fills the **Buck Fever** meter. Spending it slows hazards to 52% speed, cuts the dodge cooldown from 2.0 s to 1.0 s and doubles points for 5.5 seconds, but never makes the buck invincible.

The tone is humorous and cartoonish. There is no gore: hits produce stars, puffs and squash-and-stretch reactions.

## Fact sheet

| Item | Detail |
| --- | --- |
| Title | Buck Run: Open Season |
| Publisher | Forger Digital Solutions |
| Genre | 2D arcade, endless survival, road crossing |
| Platforms | Desktop and mobile web browsers (Chrome, Edge, Firefox, Safari target) |
| Technology | Phaser 3.90, TypeScript 5.9 (strict), Vite 7, HTML5 Canvas/WebGL, CSS3, Web Audio |
| Version | 1.0.0 |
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
  - *Sniper Hunter* — long range, high-accuracy shot, long and very visible warning.
- **Fairness rules:** minimum 1.2 s aim warning at any difficulty; at most one aimer early on and never more than two; the warning line tracks until lock, then the reticle jumps to the final target; hunters never fire at a buck on a rest row or while it is recovering from a hit; a deliberate miss lands far from the buck.
- **Traffic:** sedans, pickup trucks, delivery trucks, farm tractors and emergency vehicles with different speed, size and collision footprint; two-lane country roads and four-to-five-lane interstates with alternating directions; every lane keeps a gap of at least 96 px; each vehicle can be scored once per pass for a near miss.
- **World:** seeded, endless Backwoods Crossing with an identical safe opening for every run, heavy chunks separated by rest rows, forests, meadows, hunting grounds, streams with drifting logs and stepping stones, traps, acorns and environmental decoration.
- **Buck Fever:** 5.5 s of slowed hazards, faster dodge cooldown and double points; energy from skill actions; energy gain pauses while active; not invincible.
- **Scoring:** forward progress (+2 per 10 px), acorn (+10), vehicle near miss (+25), bullet dodge (+30), road crossing (+60), hunting/forest (+70/+40), stream (+90), interstate (+140), every 100 m (+100), Fever activation (+50); skill points double during Fever.
- **Replayability:** Daily Challenge (same UTC seed, same version), 12 achievements, 5 cosmetic buck skins (Classic, Albino, Golden, Midnight, Sunglasses) with no gameplay effect.
- **Full interface:** main menu, How to Play, gameplay HUD, pause, game over with run statistics, achievements, cosmetic selection, settings (volume, mute, reduce motion, reset progress, local analytics).
- **Audio:** fully synthesized menu music, forest ambience, footsteps, vehicles, gunshots, bullet near-miss, acorn, Fever, impacts, game-over jingle and UI sounds; mute and volume controls; audio unlocks on first input.
- **Saving:** local browser storage with graceful fallback when storage is blocked or unavailable.

## Technical capabilities summary

- Pure deterministic `GameEngine` separated from rendering; frame-rate independent timers; delta clamped to 50 ms.
- Strict TypeScript across app, engine and tests.
- 81 unit tests covering engine, world generation, scoring, hunters, Fever, storage, analytics, achievements and daily seeds.
- 18 Playwright browser tests for desktop and mobile (9 scenarios × 2 device projects; the 9 tests for each device ran and passed in headless Chromium, the other 9 are skipped by design; see `docs/TESTING.md`).
- Original procedural art generated at boot; no external image or audio downloads; no runtime network calls.
- Production build: 2.8 MB total; main app JS 52 kB gzip; Phaser vendor chunk 332 kB gzip.
- SEO/OG metadata, JSON-LD, favicon set, web manifest and press page included.
- Static integration into the existing Astro site verified: root Astro build passes (71 pages), 8326 internal links checked with 0 broken.

## Accessibility considerations

- Full keyboard path through every menu and all gameplay actions; real buttons; visible focus rings; ARIA labels; live regions for screen readers; focus moved to headings on screen changes.
- Hunter warnings are conveyed through shape, line, reticle and a text danger banner, not colour alone.
- “Reduce motion” setting and automatic `prefers-reduced-motion` support disable shake, flashes and decorative movement.
- Audio is optional and never carries gameplay-critical information; no audio-only cues.
- Pause button, `P`/`Esc`, and automatic pause on tab hide or window blur.
- Touch targets sized for thumbs; responsive layout from 390 px phones to wide desktops; no horizontal overflow verified at 390×844 and 1365×820.
- No accounts, chat, user-generated content, ads or purchases; local progress can be erased with a two-step reset.

## Analytics integration status

- **Implemented:** privacy-first local analytics interface. It keeps aggregate counters on the player's device: game starts, completed sessions, average session duration, returning sessions, device category, daily starts, achievements unlocked and gameplay errors.
- **Integration point:** `window.fdsBuckRunAnalytics` adapter with an allowlist of event names and coarse, non-personal properties. Global Privacy Control and Do Not Track suppress forwarding.
- **Current state:** no adapter is connected and no data leaves the browser. Settings labels the adapter as “Not active”.
- **What is not claimed:** local device numbers are not website traffic, player counts or unique users. No analytics vendor has been selected, installed or paid for. No sponsorship, partner or funding commitment exists for this game.
- **Needed for real reporting:** the site owner must approve and connect a consent-aware analytics provider on the FDS domain and update the site privacy notice. That is an open owner decision.

## Roadmap (not commitments)

| Horizon | Candidate work |
| --- | --- |
| Next release | Optional site analytics adapter after owner review; owner-approved go-live at `/arcade/buck-run/`; browser test pass on the live URL; share-your-run text card without a backend. |
| Later | New environment themes; new hunter gadgets; remappable keys and a high-contrast hazard mode; interface localisation. |
| Explore only | Opt-in offline install/PWA packaging; controller support; FDS-run community art contests. |

Nothing on this roadmap is promised, scheduled or funded. Version 1.0.0 is complete without these items.

## Screenshots

Captured from the built game (`screenshots/`, copies in `public/press/screenshots/`):

- `menu-desktop.png` — main menu, 1365×820
- `gameplay-desktop.png` — classic run on desktop
- `gameover.png` — game over summary
- `howto.png` — How to Play field guide
- `achievements.png` — trophy case
- `menu-mobile.png` — main menu, 390×844
- `gameplay-mobile.png`, `pause-mobile.png`, `howto-mobile.png` — phone layout and touch controls

Editorial use of these screenshots is allowed with credit to Forger Digital Solutions. Game art and audio are original FDS work; see `docs/ASSET_LICENSES.md`.

## Press contact

Use the official contact page: <https://forgerdigitalsolutions.com/contact>. No direct press email or phone number is published in this package.
