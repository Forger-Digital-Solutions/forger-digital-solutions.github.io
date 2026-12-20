# FDS Arcade — Production Roadmap

**Organization:** Forger Digital Solutions (FDS)
**Branch:** `antigravity/fds-arcade-production` (branched from `origin/main` @ `135e8e1`)
**Operating Budget:** \$0.00 additional expenditure
**Target Platform:** Static web (`https://forgerdigitalsolutions.com/arcade/`) — Desktop & Mobile browsers

---

## 1. Portfolio Strategy & Sequential Gate Model

The FDS Arcade expands from its inaugural title (**Buck Run: Open Season**) into a four-title original browser catalog built on a single versioned shared SDK (`@fds/arcade-sdk`). Development follows strict sequential production gates so no title enters full production until its core gameplay loop, deterministic simulation, input ergonomics, and browser compatibility are proven.

| Priority | Title | Genre | Physics Engine | Status |
| :--- | :--- | :--- | :--- | :--- |
| Baseline | **Buck Run: Open Season** | Backwoods arcade survival | Custom (existing) | Preserved untouched (`origin/main`) |
| 1 | **Territory Rush** | Endless reflex strategy & territory capture | Deterministic fixed-timestep geometry (`0 B` Matter.js) | **v1.0 Release Candidate** |
| 2 | **Ragdoll Rampage** | Physics-based 2D arena & vehicle combat | Matter.js 0.20 (isolated to this title only) | **v1.0 Release Candidate** |
| 3 | **The Hollow Woods** | Atmospheric survival horror & procedural mystery | Deterministic stealth/light/sound simulation (`0 B` Matter.js) | **v1.0 Release Candidate** |

---

## 2. Executed Production Phases

### Phase 0 — Shared FDS Arcade Foundation (`@fds/arcade-sdk`)
- Created npm workspace (`arcade/package.json`) covering `shared-sdk`, `territory-rush`, `ragdoll-rampage`, and `the-hollow-woods`, keeping `arcade/buck-run` isolated and undisturbed.
- Implemented 11 shared TypeScript modules (`rng`, `save`, `daily`, `achievements`, `leaderboard`, `accessibility`, `perf`, `audio`, `input`, `integration`, `lifecycle`).
- Enforced security-gated leaderboard posture (`PUBLIC_LEADERBOARD_ENABLED = false`) — local personal records only, zero unvalidated client-checksum remote submissions.
- Verified with Vitest (`9/9` passing) and `tsc --noEmit`.

### Phase 1 — Territory Rush v1.0
- Built deterministic corridor geometry engine (segment intersection, self-closing trail loop detection, Shoelace polygon area, winding-safe point-in-polygon, bounding-box efficiency, invalid micro-loop rejection, strict tick ordering).
- Implemented all three interlocking capture combos: **Square Capture** (`×2.5`), **Blast Capture** (hazard destruction + shield window), and **Chain Capture** (escalating multiplier up to `×5`).
- Delivered 4 difficulty tiers (`Circuit`, `Overclock`, `Hypergrid`, `Singularity`), Endless Rush + UTC-seeded Daily Challenge, Patrol Drones, Laser Gates, Static Barriers, interactive tutorial, accessibility settings, instant restart, and floating touch thumbstick.

### Phase 2 — Ragdoll Rampage v1.0
- Built Matter.js articulated 5-joint ragdoll fighters (`head`, `torso`, `leftArm`, `rightArm`, `legs` with revolute constraints), procedural upright balance torque, hitstop/stagger impulses, and environmental knockback interactions.
- Implemented 3 tactically distinct fighting styles (**Brawler**, **Marksman**, **Road Warrior**) and 1 polished 4-spring suspension combat vehicle (**Iron Hog** buggy with contextual entry/exit, boost ram, and impact damage).
- Built 3 destructible arenas (*Scrapyard Foundry*, *Overpass Wreck*, *Quarry Pit*) with crates, explosive fuel barrels, collapsible catwalks, and spinning saw hazards, plus hazard-aware AI (`ALG-0164` positioning).
- Locked mobile ergonomics to two primary touch zones (Left: Move/Jump; Right: Aim/Attack) plus a single dynamic contextual action pill.

### Phase 3 — The Hollow Woods v1.0
- Built atmospheric woodland day/night survival & procedural mystery loop featuring dynamic campfire/lantern lighting, rain/fog weather, resource scavenging, crafting (Torch, Decoy Chime, Firewood), and an interactive Field Journal for threat identification.
- Implemented all 3 required supernatural threats with distinct rules, clues, silhouettes, and counterplay: **The Watcher** (light-averse stalker), **The Mimic** (deceptive lure signals), and **The Hollow One** (noise/motion hunter).
- Built seeded mystery consistency validation (`30`-seed unit test verified: zero contradictory clues, zero impossible survival states).
- Guaranteed 100% muted-play playability via directional foliage ripples, visual sound rings, threat silhouettes, and accessible directional captions.
- Extracted clean algorithmic design notes for *Devil's Country* (`Devils_Country_Research_Transfer.md`) without altering Unreal Engine production branches.

### Phase 4 — Unified Website Integration & Release Candidate Verification
- Upgraded `/arcade/` (`src/pages/arcade/index.astro`) into a 4-title FDS Arcade showcase preserving Buck Run as Featured `01` while lazily loading each game only on navigation.
- Added client-side local personal record & achievement summary badges hydrated from `localStorage`.
- Built multi-title Playwright + Astro site regression verification (`scripts/arcade-site-qa.mjs`) alongside full `npm run validate` and `npm test`.

---

## 3. Deferred & Post-v1.0 Roadmap (Owner-Gated)

| Item | Status | Gate / Requirement |
| :--- | :--- | :--- |
| Public Website Publication (merge & deploy) | **Held for Owner Approval** | Explicit owner authorization after RC1 review |
| Physical Mobile Device QA (iOS Safari / Android Chrome) | **Pending Real Hardware** | Run on physical iPhone/Android devices; do not extrapolate from headless emulation |
| Remote Competitive Leaderboards | **Security-Gated / Deferred** | Requires server-side replay/score verification & anti-abuse rate limiting |
| Online Multiplayer / Boss Rush / Skill Trees | **Deferred (Post-v1.0)** | Requires dedicated multiplayer transport budget and post-launch player telemetry |
