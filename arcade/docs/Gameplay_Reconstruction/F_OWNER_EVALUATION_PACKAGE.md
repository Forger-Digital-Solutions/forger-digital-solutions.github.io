# FDS Arcade — Emergency Gameplay Reconstruction: Owner Evaluation Package

**Date:** December 20, 2026
**Branch:** `antigravity/fds-arcade-gameplay-reconstruction`
**Worktree:** `E:\FDS-Arcade-Rebuild`
**PR #14 Status:** **RELEASE BLOCKED** — untouched, unmerged, undeployed (`codex/fds-arcade-final-release @ 5f7b16ea87c5b2278cdcda40e77c25be4ae2ca44`).
**Buck Run: Open Season:** **APPROVED — 100% PRESERVED UNTOUCHED** (`91/91` tests passing, zero file modifications).
**Production Gate:** **STOPPED FOR OWNER PLAYTEST APPROVAL.** No full-scale expansion, push, merge, or publication will occur until you play these three vertical-slice prototypes and approve the gameplay direction.

---

## 1. Quick Local Playtest Launch (1 Command)

Open a terminal in `E:\FDS-Arcade-Rebuild` and run:

```powershell
cd E:\FDS-Arcade-Rebuild
npx astro preview --host 127.0.0.1 --port 4321
```

Then open in your desktop or mobile browser:
- **Arcade Hub:** `http://127.0.0.1:4321/arcade/`
- **Territory Rush (Rebuilt Prototype):** `http://127.0.0.1:4321/arcade/territory-rush/`
- **Ragdoll Rampage (Rebuilt Prototype):** `http://127.0.0.1:4321/arcade/ragdoll-rampage/`
- **The Hollow Woods (Rebuilt Prototype):** `http://127.0.0.1:4321/arcade/the-hollow-woods/`
- **Buck Run: Open Season (Untouched Baseline):** `http://127.0.0.1:4321/arcade/buck-run/`

*(All three rebuilt prototypes are already built and mirrored into `public/arcade/` and `dist/`, so `astro preview` serves them immediately.)*

---

## 2. Recorded Gameplay Demonstrations & Design Docs

All reconstruction deliverables live in `E:\FDS-Arcade-Rebuild\arcade\docs\Gameplay_Reconstruction\`:
- **Failure Analysis (Deliverable A):** `A_GAMEPLAY_FAILURE_ANALYSIS.md`
- **Reconstruction Designs (Deliverable B):**
  - `B1_TERRITORY_RUSH_RECONSTRUCTION_DESIGN.md`
  - `B2_RAGDOLL_RAMPAGE_RECONSTRUCTION_DESIGN.md`
  - `B3_THE_HOLLOW_WOODS_RECONSTRUCTION_DESIGN.md`
- **Real Playwright Gameplay Videos & Active Screenshots (Deliverable D):**
  - `demos/territory-rush-demo.webm` & `demos/territory-rush-active.png`
  - `demos/ragdoll-rampage-demo.webm` & `demos/ragdoll-rampage-active.png`
  - `demos/the-hollow-woods-demo.webm` & `demos/the-hollow-woods-active.png`
  - `demos/demo-report.json`

---

## 3. Systemic Fix Shared Across All Three Games

- **Fixed SDK Keyboard Focus Lockout (`arcade/shared-sdk/src/input.ts`):** Previously, clicking any HUD button (`SFX: ON`, `Lantern`, `Enter Buggy`, etc.) left browser focus on that button and caused `InputManager` to drop every `WASD`, Arrow, `Space`, and `E` keypress. Now only actual text inputs capture gameplay keys, and every HUD button calls `.blur()` on click.

---

## 4. Prototype-by-Prototype Evaluation Guide

### A. Territory Rush — *Qix* × *Volfied* × *Splix.io* Conquest Prototype

- **Controls:**
  - **Desktop:** `WASD` or `Arrow Keys` (crisp 4-way cardinal steering with `160 ms` turn buffering & reverse-suicide prevention), `Shift` or `Space` **Boost Dash**, `P`/`Esc` Pause, `R` Instant Retry.
  - **Mobile:** Swipe anywhere on the board to steer + `BOOST` touch hold.
- **Core Loop to Test:**
  1. Start safely on the glowing cyan outer rail. You can pause on claimed territory anytime to plan your slice.
  2. Step into the dark grid to carve a gold exposed trail, then reconnect to ANY claimed border to instantaneously **flood-fill** permanent glowing territory.
  3. Enclose a **Golden Freeze Core** or an interior **Ricochet Spark** inside a slice to trigger **`TIME FREEZE (4.6s)`** or **`TRAP SHATTER! +500`**.
  4. Hit **`75%` Claimed** to clear Sector 1 → Sector 2 (adds a **Border Sentinel** patrolling your rail + a laser-locking **Trail Seeker**) → Sector 3 (`80%` goal + charging **Pulse Stalker**).
- **What Changed From Rejected v1.0:**
  - Replaced the endless scrolling empty corridor (where loops vanished after `0.78 s` with zero safe territory) with a real deterministic `64 × 40` `Uint8Array` flood-fill conquest board (`gridEngine.ts`).
  - Replaced sluggish damped vector steering and sudden 1-hit deaths with crisp cardinal grid movement, turn buffering, anti-reverse protection, **3 Integrity Shields** with safe-anchor snapback, and Boost Dash.
- **Why It Should Play Better:**
  - Within 10 seconds you feel the genuine **Safe Rail ↔ Risky Gold Cut ↔ Instant Flood-Fill Snap** tension that makes *Qix* / *Splix.io* addictive, with clear sector goals and huge dopamine payoffs for enclosing enemies or Freeze Cores.
- **Honest Remaining Prototype Weaknesses:**
  - Visual presentation of the conquered field is intentionally clean geometric grid-tech (no rich background parallax artwork revealed underneath claimed regions yet — planned for full production if approved).
  - Enemy roster is currently 4 core archetypes across 3 authored sectors + endless scaling; boss encounters and extra power-up cores await approval.

---

### B. Ragdoll Rampage — *Stick Fight* × *Gang Beasts* Active-Ragdoll Prototype

- **Controls:**
  - **Desktop:** `A`/`D` or `←`/`→` Run, `W`/`↑`/`Space` Jump + **Mid-Air Double-Hop** (inside Iron Hog: `Space` = **Turbo Ram Hop**), **Mouse Aim + Left-Click** (or `J`) Primary Attack / Shoot / Hurl grabbed barrel, **Right-Click** (or `K`) Meteor Ground Slam / Triple Arrow Spread, `E` Mount/Exit Iron Hog OR Grab Barrel/Crate/Weapon Drop, `R` Instant Rematch.
  - **Mobile:** Left drag/up for move & jump, Right drag/release to aim & strike, center yellow contextual `[E]` lever.
- **Core Loop to Test:**
  1. Run & double-hop across the steel deck (`Scrapyard Pit`, `Hanging Gantry`, or `Crucible Boss` selectable on the title screen) — notice immediate velocity-driven striding control.
  2. Step onto green **Hydraulic Bounce Pads** (or punch a red Fuel Barrel onto one!) to launch sky-high.
  3. Land telegraphed comic swings (`55–85 ms` hitstop + smeared swing arcs + impact stars) to send enemies tumbling in full Matter.js ragdoll spin straight off the yellow hazard edges for **`RING OUT!`** KOs.
  4. Watch for **Boomers** carrying live ticking barrels overhead (hit them to detonate the barrel in their hands!), shoot/smash the **suspension chains** holding overhead catwalks to drop enemies, catch **parachuting Weapon Crates** (**Mega Hammer**, **Recoil Blunderbuss** that blasts YOU backward too!, **Kinetic Bow**), or press `E` to drive the **Iron Hog buggy**.
  5. Clear Stage 1 & Stage 2 to face the oversized **Scrap Juggernaut** mini-boss in Stage 3!
- **What Changed From Rejected v1.0:**
  - Replaced sluggish raw Matter.js force (`0.0082`) on dragging legs with a hybrid **Active-Ragdoll controller** (`brawlEngine.ts`): direct horizontal velocity across torso + legs, `110 ms` coyote time, `120 ms` jump buffering, double-hop, seamless full-ragdoll tumble when staggered, and reliable spring recovery.
  - Replaced invisible distance-check attacks with visible windups, bold comic swing arcs, hitstop freeze frames, enemy **`!` telegraphs** & Sniper crimson aiming lasers, Ring-Out drop pits, Hydraulic Bounce Pads, breakable catwalk chains, and parachuting recoil weapons.
- **Why It Should Play Better:**
  - You finally feel 100% in control of your fighter while physics chaos happens *to your enemies* (and hilariously to you when you fire the Recoil Blunderbuss or misjudge a bounce pad).
- **Honest Remaining Prototype Weaknesses:**
  - Fighter visuals use stylized articulated geometric ragdoll rigs rather than textured multi-sprite cartoon armor (intentional vertical-slice focus on game feel first).
  - Grapple currently grabs crates/barrels cleanly; enemy-to-enemy two-handed grapple throws and more arena props (conveyor belts, wrecking balls) are scoped for full production if approved.

---

### C. The Hollow Woods — *Darkwood* × *Don't Starve* Enterable Cabin & Siege Prototype

- **Controls:**
  - **Desktop:** `WASD` / `Arrows` Move, `Shift` Sprint (drains stamina, leaves acoustic ripples), **Mouse Aim** Wall-Occluded Flashlight, `F` / `L` / **Right-Click** Toggle Flashlight, `E` Context Interact (shown right in-world next to doors, windows, fuses, stove, clues, radio), `Q` Arm **Bear Trap** (`2 Wood`), `X` Throw **Crimson Flare**, `Space` Emergency Dodge-Dash (`1.35 s` cooldown), `H` Use Medkit, `J` Field Journal, `R` Instant Retry.
  - **Mobile:** Touch drag stick (auto-aims beam along movement) + bottom action buttons.
- **Core Loop to Test:**
  1. You begin **inside the enterable Watchman's Homestead Cabin** with two closeable timber doors, two boardable windows (`1/3` weathered planks), an interior Wood Stove, and the Emergency Radio Console.
  2. Walk out the South Front Door along the three clear dirt footpaths (**← Sawmill**, **↑ Watchtower**, **→ Root Chapel**). Small wood planks, oil cans, flares, and medkits **auto-pickup on walk-over** (no tedious E-spam!).
  3. Recover the **3 glowing green Signal Fuses** (`[E]`) and inspect landmark clues before Nightfall (`75 s`).
  4. Return to the Homestead before night, slam the doors shut (`[E]`), spend Wood to reinforce both windows (`1 → 3` boards), arm **Bear Traps (`[Q]`)** inside doorways/windows, and sweep your **true wall-occluded raycast flashlight** through the dark!
  5. When **The Pale Stalker** claws down window boards at night, **hold your flashlight beam directly on it** to wince & sear it back into the pines, lure it into a **Bear Trap (`4.5s STUN`)**, or toss a **Crimson Flare (`[X]`)**.
  6. Install all **3 Signal Fuses** into the cabin Radio Console (`[E]`) to trigger the **35-second Emergency Broadcast Siege Finale** and survive until the Rescue Flare launches!
- **What Changed From Rejected v1.0:**
  - Replaced unenterable solid-box cabins and random empty tree scatter with a handcrafted valley (`survivalEngine.ts`) featuring a **real enterable cabin**, swinging solid doors, destructible `0..3` plank window barricades, marked footpaths, and 3 distinct landmarks with clear Signal Fuse objectives.
  - Replaced circular fog blobs with a **true 2D raycast wall-occluded flashlight lightmap** (cabin walls and closed doors cast real hard shadow occlusion at `60 FPS`), auto-pickup small resources, in-world floating `[E]` prompts, Bear Traps, Dodge-Dash, and an active Broadcast Siege climax.
- **Why It Should Play Better:**
  - The game now has an unmistakable **Scavenge by Day → Fortify Cabin → Wall-Occluded Night Siege → Broadcast Extraction Climax** tension arc where every plank of Wood is a real tradeoff (Window Barricade vs. Cabin Stove vs. Bear Trap).
- **Honest Remaining Prototype Weaknesses:**
  - Environmental art uses stylized top-down procedural vector shapes (pine canopies, plank floors, walls) rather than custom illustrated tilesets — deliberately kept readable while proving the core exploration/barricade/raycast horror loop first.
  - All three threat archetypes share the core Stalker siege skeleton with distinct lore clues and colors; deeper threat-specific nighttime behaviors (e.g., Echo Mimic fake door knocks) are scoped for full production once you approve the core loop.

---

## 5. Automated Verification Summary (Pre-Playtest)

*Note: Passing automated tests verifies stability, mechanics, and zero regressions — **not** subjective fun. Your hands-on playtest is the authoritative decision gate.*

| Check | Result | Notes |
|---|---:|---|
| `@fds/arcade-sdk` unit tests | **10 / 10 PASS** | Includes SDK focus-lockout fix |
| `territory-rush` v2 prototype tests | **6 / 6 PASS** | Flood-fill, safe rail, zero reverse-suicide, Trap Shatter, Freeze Core, Sector clear |
| `ragdoll-rampage` v2 prototype tests | **6 / 6 PASS** | Snappy run/jump, swing arcs & knockback, Bounce Pads, Ring-Out KO, Blunderbuss recoil, Iron Hog |
| `the-hollow-woods` v2 prototype tests | **5 / 5 PASS** | Enterable cabin & wall LOS occlusion, auto-pickup & window boarding, Bear Trap stun, flashlight sear, 35s Broadcast Finale |
| `buck-run` (untouched baseline) | **91 / 91 PASS** | Includes 10,000-seed fairness sweep; zero files modified |
| Root website `npm run validate` | **PASS (0 errors)** | `astro check`, Kayla inventory, 392/392 golden query |
| Root website `npm test` | **1,091 / 1,091 PASS** | 68 / 68 test files |
| Playwright Live Demo + 5× Restart Verification | **PASS (0 errors)** | Recorded real `.webm` videos + screenshots across all 3 prototypes + Buck Run smoke |
| **Total Automated Tests** | **1,209 / 1,209 PASS** | Zero console/page errors |

---

## 6. Next Step — Awaiting Owner Decision

Please playtest all three prototypes locally via `npx astro preview --host 127.0.0.1 --port 4321` and tell us for each title:
1. **Approved for full production expansion**,
2. **Needs mechanical tuning first** (and specifically what felt off), or
3. **Different direction requested**.

**PR #14 remains blocked and untouched until you authorize the next phase.**
