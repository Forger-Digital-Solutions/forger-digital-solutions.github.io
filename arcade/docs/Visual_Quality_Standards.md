# FDS Arcade — Visual Quality & UX Standards

**Scope:** All FDS Arcade original titles (`Territory Rush`, `Ragdoll Rampage`, `The Hollow Woods`) and the `/arcade/` web showcase.

---

## 1. Studio Art Direction Principles

Every FDS Arcade title maintains a distinct, genre-authentic visual identity rather than reusing generic engine templates or low-effort placeholder shapes:

| Title | Visual Identity | Palette Anchors | Key Atmospheric & Feedback Elements |
| :--- | :--- | :--- | :--- |
| **Territory Rush** | High-contrast futuristic neon-electronic corridor | Void Obsidian (`#070a14`), Electric Cyan (`#2ff5ff`), Solar Gold (`#ffb830`), Magenta Hazard (`#ff3e7f`) | Layered scrolling cyber-grid parallax, additive energy trails, crisp polygon capture flashes, distinct Square (`×2.5`), Blast shockwave, and Chain (`×5`) callouts, animated patrol drones & pulsing laser gates |
| **Ragdoll Rampage** | Gritty industrial scrapyard comic-arena action | Foundry Charcoal (`#16100e`), Forged Amber (`#f5b82e`), Hazard Red (`#e8483c`), Emerald Boost (`#52ffa8`) | Articulated armored ragdoll fighters with helmets/visors and distinct style silhouettes, spoked-wheel Iron Hog suspension buggy, parallax foundry gantries, splintering crates, chain-exploding fuel barrels, rotating buzzsaws, floating hit numbers & hitstop sparks |
| **The Hollow Woods** | Moody twilight-to-midnight woodland survival horror | Deep Pine (`#080e0c`), Campfire Ember (`#f59f42`), Moonlit Mist (`#7eb2c9`), Spectral Crimson (`#e04a4a`) | Multi-layered pine silhouettes, dynamic radial campfire & lantern light falloff, drifting fog/rain particles, distinct non-generic threat silhouettes (Watcher eye-glint, Mimic lantern distortion, Hollow One stag-antlered shadow), directional foliage ripples & visual sound waves |

---

## 2. Branding, Typography & Cover Art

- **Typography:** Unified with `BRAND_GUIDELINES.md` — `Space Grotesk` for crisp display headlines/HUD emphasis and `JetBrains Mono` for scores, timers, status telemetry, and controls.
- **Original Cover Artwork & Favicons:** Each title ships custom vector cover art (`public/cover.svg`) and matching favicon (`public/favicon.svg`) tailored to its palette and gameplay hook.
- **Unified Brand Bar:** Persistent compact `44px` top chrome across every game with `← Arcade` return navigation, stylized title lockup, `Audio` toggle, `Pause`, and `Fullscreen` (gracefully hidden on narrow `< 520px` viewports to prevent text wrapping).

---

## 3. Readability, Accessibility & Mobile Ergonomics

- **Gameplay Readability First:** Background effects stay lower-contrast than player avatars, active trails, hazards, and visual cues so visual polish never obscures failure conditions.
- **High-Contrast & Reduced-Motion Modes:** Toggleable via `AccessibilityManager`, updating panel borders/text contrast and dampening camera shake/flashes.
- **Muted-Play Guarantee (Critical for *The Hollow Woods*):** Every gameplay-critical audio event (stalker proximity, twig snap, mimic lure, campfire crackle warning) renders a synchronized on-screen visual ripple and directional caption banner.
- **Mobile Safe-Area & Touch Discipline:**
  - `touch-action: none`, `user-select: none`, and `env(safe-area-inset-*)` padding prevent accidental pinch-zoom, pull-to-refresh, and notch overlap.
  - Zero horizontal overflow verified at `390×844` mobile viewports.
  - *Territory Rush*: floating virtual thumbstick steering.
  - *Ragdoll Rampage*: strictly two primary touch zones (Left: Move/Jump; Right: Aim/Attack) plus one elevated contextual action pill (`bottom: 3.5rem`) cleanly separated from bottom touch hints.
  - *The Hollow Woods*: left virtual stick + compact right action bar (Interact/Scavenge, Lantern/Fire toggle, Decoy/Journal) with >= `44px` hit targets.
