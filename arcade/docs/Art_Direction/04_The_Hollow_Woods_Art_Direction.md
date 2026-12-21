# Art Direction Guide 04 — The Hollow Woods

**Genre:** Atmospheric Survival Horror & Procedural Mystery
**Studio Identity:** Restrained folk-horror woodland chiaroscuro — dread through shadow, fog, and uncertainty
**Reference Principles:** *Darkwood* oppressive top-down lighting · *Firewatch* atmospheric stillness · A24 folk-horror restraint

---

## 1. Visual Pillars
1. **Zero Neon / Zero Modern Dashboard UI:** Completely banish rounded glowing borders, cyan web pills, bright button bars, and modern tech typography. Everything feels like an authentic, weathered 1970s backwoods field expedition.
2. **True Chiaroscuro Darkness & Volumetric Firelight:** Use an offscreen multiplicative lightmap canvas (`lightmap` CanvasTexture updated smoothly) so nighttime pitch darkness genuinely swallows the forest outside the warm flickering burnt-amber campfire pool and directional brass-lantern cone—creating palpable tension right at the edge of visibility.
3. **Layered Textured Forest World:** Pre-bake 2× Canvas2D organic textures (`textures.ts`): damp pine-needle forest floor with moss patches and roots, worn dirt footpaths, corrugated weathered timber cabins with planks & dark interiors, multi-tiered jagged dark spruce & ghostly silver birch canopies, mossy boulders, stone firepit with glowing coals, and recognizable diegetic pickups (bundled split firewood, brass oil tins, linen bandage rolls, disturbing physical clue markers).
4. **Atmospheric Weather & Subtle Supernatural Dread:**
   - Slow drifting translucent mist sheets, slanted rain streaks, occasional distant lightning silhouette flash during storms, and subtly swaying foliage.
   - **The Watcher:** Never marches bluntly into bright light; lingers at the perimeter of vision with a tall gaunt antlered silhouette and two faint moonlight eye-glints that vanish when caught in the beam.
   - **The Mimic:** Projects subtle warm false-lantern glimmers and eerie rippling voice/footstep echoes from contradictory directions in the fog.
   - **The Hollow One:** Almost invisible dark-moss shadow mass revealed primarily through unnatural shuddering foliage ripples, concentric ground vibration rings, and cold breathless silence when you stop moving.
5. **Tactile Parchment Field Journal:** Opening the Journal (`J`) unfolds an aged cream-parchment notebook page with dark-ink handwritten/typewriter clue entries, charcoal creature sketches/notes, and a wax-seal / ink-stamp threat deduction lock-in—never a dark SaaS modal!

## 2. Typography & Color System
- **Display Font:** `Instrument Serif` (OFL, self-hosted via `@fontsource/instrument-serif`) — quiet, literary, unsettling folk-horror poise.
- **Journal & HUD Font:** `Special Elite` (OFL, self-hosted via `@fontsource/special-elite`) — distressed vintage mechanical typewriter.
- **Palette:** Hemlock Pitch `#070a09`, Damp Pine `#131f1a`, Pale Mist `#9cb0ad`, Burnt Ember `#d97c32`, Lantern Tallow `#f2c679`, Aged Parchment `#e8dcc6`, Dry Ink `#1f1a16`, Dried Crimson `#9c2f2f`.

## 3. Muted-Play Accessibility (100% Preserved)
- All acoustic warnings (twig snaps, circling stalker, mimic lure, heavy breath) appear as **diegetic world-space visual cues** (shuddering directional canopy ripples, soft concentric pulse arcs at screen edge) paired with a restrained typewriter whisper caption along the upper-center edge—zero neon pills, 100% readable without sound.
