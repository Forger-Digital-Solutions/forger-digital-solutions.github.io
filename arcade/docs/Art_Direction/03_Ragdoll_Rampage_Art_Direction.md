# Art Direction Guide 03 — Ragdoll Rampage

**Genre:** Physics-Based 2D Arena & Vehicle Combat
**Studio Identity:** Gritty hand-inked industrial scrapyard slapstick chaos
**Reference Principles:** *Mad Max* scrapyard metalwork × *Borderlands* bold comic ink × *Castle Crashers* kinetic readability

---

## 1. Visual Pillars
1. **Welded Industrial UI Language:** Zero sleek glass panels or rounded pill buttons. Menus and HUD use bolted dark iron plates, diagonal yellow-and-black hazard tape edges, distressed stencil lettering, and punchy high-contrast fighting-style emblem cards.
2. **Tactile Scrapyard Arena Craft:** Pre-baked 2× comic-inked procedural textures give every arena real depth—corrugated sheet-metal backdrop walls, towering gantry cranes, glowing orange furnace vents, oil-stained concrete floor with caution chevrons, slatted wooden crates, ribbed crimson fuel barrels, bolted steel catwalks, and gleaming toothed buzzsaws.
3. **Expressive Articulated Silhouettes:** Each fighting style reads unmistakably at a glance in both menu and live physics:
   - **Brawler:** Bulky riveted welding helmet, heavy amber pauldrons, oversized rebar sledgehammer that swings with arc trails and shockwave ground slams.
   - **Marksman:** Hooded tactical scout visor, slung arrow quiver, drawn steel recurve bow firing high-velocity feathered shafts with crisp streak trails.
   - **Road Warrior:** Spiked scrap-leather jacket, flame-visor goggles, and reinforced bumper mastery piloting the **Iron Hog** desert buggy (visible roll cage, headlights, exhaust puffs, spinning knobby tires, flexing coil springs).
4. **Exaggerated Slapstick Feedback (Non-Graphic):** Hitstop impact freeze, bright white hit-flash, flying timber splinters, comic multi-ring barrel fireballs, ground scorch decals, dust clouds, camera kick, and punchy comic callout bursts (`SMASH!`, `CRACK!`, `BOOM!`, `KO!`).

## 2. Typography & Color System
- **Display Font:** `Black Ops One` (OFL, self-hosted via `@fontsource/black-ops-one`) — heavy industrial stencil impact.
- **Action UI Font:** `Russo One` (OFL, self-hosted via `@fontsource/russo-one`).
- **Palette:** Oil-Stained Iron `#140f0d`, Rust Steel `#2d201a`, Hazard Yellow `#f5b82e`, Furnace Orange `#ef6c2f`, Barrel Crimson `#d93829`, Chalk Bone `#f5ece0`, Ink Outline `#090706`.

## 3. Controls & Ergonomics
- Maintain the locked 2-region mobile touch architecture (Left: Move/Jump; Right: Aim/Attack) + single bold yellow-striped contextual action lever (`ENTER BUGGY [E]` / `EXIT BUGGY [E]` / `GRAB CRATE [E]`) elevated cleanly above the bottom edge.
