# Art Direction Guide 02 — Territory Rush

**Genre:** Endless Reflex Strategy & Territory Capture
**Studio Identity:** Razor-sharp Swiss geometric vector arcade — speed, precision, kinetic risk
**Reference Principles:** *Rez* / *Wipeout* / *Geometry Wars* precision minimalism

---

## 1. Visual Pillars
1. **Zero Rounded Web Cards:** All UI surfaces use razor-sharp `0px` / chamfered `45°` diagonal-cut architectural corners, crisp `1px` hairline telemetry dividers, and zero bloated explanatory paragraphs.
2. **Live Attract-Mode Title Screen:** Booting opens directly into a live animated corridor grid with shimmering capture geometry and drifting vector drones behind an asymmetric left-anchored title stack—never a modal dialog blocking a dark rectangle.
3. **Unmistakable Combo Grammar:**
   - **Standard Capture:** Crisp cyan polygon fill sweep + interior geometric hatch lines + score pop.
   - **Square Capture (`×2.5`):** Molten gold architectural caliper brackets snap around the captured rectangle + crisp golden harmonic flash + `SQUARE ×2.5` kinetic stamp.
   - **Blast Capture (+ Shield):** Expanding concentric shockwave ring + angular enemy shatter shards + rotating hexagonal energy shield halo around the player craft.
   - **Chain Capture (`×2`–`×5`):** Escalating top-edge velocity streak meter pulsing warmer as the chain window counts down.

## 2. Typography & Color System
- **Display Font:** `Chakra Petch` (OFL, self-hosted via `@fontsource/chakra-petch`) — angular geometric arcade precision.
- **Telemetry Font:** `IBM Plex Mono` (OFL, self-hosted via `@fontsource/ibm-plex-mono`).
- **Palette:** Deep Obsidian `#050811`, Slate Grid `#0c172a`, Plasma Cyan `#24f0ff`, Pure Arc White `#f3fdff`, Molten Capture Gold `#ffb830`, Hostile Crimson `#ff2e63`.

## 3. Procedural Sprite & Rendering Architecture
- Pre-bake crisp 2× Canvas2D sprites (`textures.ts`) for the delta dart ship (with glowing thruster core), articulated rotating tri-blade patrol drones, armored hexagonal monolith obstacles, laser emitter pylons, and polygonal explosion shards.
- Layered parallax corridor background with converging speed-rail highlights, sector-tier color shift (`T1 Cyan -> T2 Emerald -> T3 Amber -> T4 Crimson`), subtle camera velocity lead, and micro screen-recoil on Blast detonations (disabled under `reduceMotion`).
- **HUD:** Minimalist top-corner chamfered numeric telemetry (`SCORE`, `CHAIN`, `TIER`) + thin chain-timer bar + tiny unobtrusive icon controls (`←`, `SFX`, `PAUSE`) that never compete with the playfield.
