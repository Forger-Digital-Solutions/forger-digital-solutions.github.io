# Art Direction Guide 01 — Buck Run: Open Season

**Genre:** Endless Cartoon Arcade Survival
**Studio Identity:** Expressive, sun-drenched, humorous hand-inked Saturday-morning backwoods animation
**Reference Principles:** Nintendo clarity & joyful kinesthetics · Cuphead/storybook bold ink silhouettes

---

## 1. Visual Pillars
1. **Alive Cartoon Character:** Buck is the star—every hop, landing, dodge, near-miss, and idle pause carries tactile squash-and-stretch, directional lean, shadow contraction, and hoof dust puffs.
2. **High-Contrast Daylight Readability:** Warm meadow greens, sun-bleached gravel asphalt, cobalt creek currents, and autumn foliage keep vehicles, bear traps, acorns, and hunter aim beams instantaneously readable at high speed.
3. **Cohesive Hub Key Art:** On `/arcade/`, Buck Run takes center stage as a dramatic full-bleed cinematic hero stage combining bespoke painted autumn-forest key art with Buck Run's chunky 3D-extruded outdoor woodcut emblem.

## 2. Typography & Color System
- **Display Font:** `Lilita One` (OFL, already self-hosted in `arcade/buck-run`)
- **UI Body Font:** `Nunito` (OFL, already self-hosted)
- **Palette:** Meadow Pine `#1f3b2b`, Golden Amber `#f5b82e`, Autumn Maple `#d96b27`, Creek Cyan `#4aa6c4`, Storybook Cream `#fff6e0`, Deep Ink `#1b1410`.

## 3. RC2 Animation & Polish Scope (Baseline-Safe)
- **Protected Invariants:** Zero modifications to `engine.ts` simulation rules, collision geometry, `buck-run:save:v1` storage schema, or public routes/press kit. All 91 existing unit tests must pass unchanged.
- **RC2 Visual Upgrades (`scene.ts`):**
  - Spring-damped **takeoff stretch (`scaleX 0.45 / scaleY 0.56`)** and **landing squash (`scaleX 0.57 / scaleY 0.43`)** when hops complete, plus directional dodge tilt (`±0.14 rad`) and subtle idle breathing rhythm (`±1.8%`).
  - Hoof dust kickup puffs on hop takeoff/landing and water ripple rings when crossing logs.
  - Subtle engine suspension rumble (`±0.7 px`) on moving vehicles and enhanced near-miss comic burst feedback (respecting `reduceMotion`).
