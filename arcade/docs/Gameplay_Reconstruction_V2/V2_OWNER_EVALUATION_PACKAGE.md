# FDS Arcade — Gameplay Reconstruction V2: Owner Evaluation Package

**Date:** December 20, 2026
**Branch:** `antigravity/fds-arcade-v2-prototypes`
**Isolated Worktree:** `E:\FDS-Arcade-V2`
**PR #14 Status:** **RELEASE BLOCKED** — untouched, unmerged, undeployed (`codex/fds-arcade-final-release @ 5f7b16ea87c5b2278cdcda40e77c25be4ae2ca44`).
**Buck Run: Open Season:** **APPROVED — 100% PRESERVED UNTOUCHED** (`91/91` tests passing, zero modified files).
**Archival Preservation:** The superseded *The Hollow Woods* implementation remains cleanly preserved in Git history (`5f7b16e` and `11597ea`) and prior worktrees.
**Production Gate:** **STOPPED FOR OWNER EVALUATION.** No full-scale expansion, push, merge, or publication will occur until you play these prototypes and approve the core mechanics.

---

## 1. Local Preview Launch (1 Command)

Run inside `E:\FDS-Arcade-V2`:

```powershell
cd E:\FDS-Arcade-V2
npx astro preview --host 127.0.0.1 --port 4321
```

Open in your desktop or mobile browser:
- **Updated FDS Arcade Hub:** `http://127.0.0.1:4321/arcade/`
- **Jungle Swing (NEW — Replaces The Hollow Woods):** `http://127.0.0.1:4321/arcade/jungle-swing/`
- **Ragdoll Rampage (Redesigned Skill-Based Fighting Game):** `http://127.0.0.1:4321/arcade/ragdoll-rampage/`
- **Territory Rush (Polished Flood-Fill Conquest):** `http://127.0.0.1:4321/arcade/territory-rush/`
- **Buck Run: Open Season (Untouched Approved Baseline):** `http://127.0.0.1:4321/arcade/buck-run/`

---

## 2. Phase 1 Evidence — Before-and-After Analysis (From Owner Screen Recordings)

We directly extracted and inspected frames from your three screen recordings (`C:\Users\Daddy_FDS\Videos\Screen Recordings\Screen Recording 2026-12-20 180404.mp4`, `180521.mp4`, and `180711.mp4`):

### A. *The Hollow Woods* (`180404.mp4`, 70s) → **SCRAPPED & REPLACED WITH `Jungle Swing`**
- **Observed in Recording:** Even after the player collected all 3 fuses and held the cabin during the `BROADCAST SIEGE · 20s` countdown, the overhead camera showed a tiny circle with a flashlight stick navigating flat dark ring silhouettes and brown rectangles. Moment-to-moment play felt passive, dark, and visually unexciting.
- **Replacement (`Jungle Swing`):** A vibrant, sunlit tropical jungle adventure featuring original painted key art & parallax waterfall canyon scenery (`keyart.jpg`, `backdrop.jpg`), an animated crimson-bandana monkey, **real pendulum-physics vine swinging**, mid-air swing-to-swing transfers, bouncy palm fronds, climbable vine trunks, split upper-canopy vs. floor routes, and 6 progressive zones ending at the Sun Temple!

### B. *Ragdoll Rampage* (`180711.mp4`, 44.6s) → **COMPLETE REDESIGN INTO A SKILL-BASED FIGHTING GAME**
- **Observed in Recording:** Fighters were tiny ~65 px primitive red/orange/purple shapes dwarfed by an empty brown background; player and Scrapper enemies shared the same red silhouette; the floor was cluttered with bounce pads, saw, buggy, and overlapping text (`EQUIPPED: RECOIL BLUNDERBUSS` behind `E — DRIVE IRON HOG`); combat felt like chaotic sandbox physics rather than readable fighting.
- **Redesign (`Ragdoll Rampage V3`):**
  - **2.2× Larger Expressive Articulated Fighters (`~150 px` tall)** with unmistakable identities (**Cobalt-Blue Player `FORGER`** vs. distinct opponents `RUSTY`, `VIPER`, `CRUSHER`, and Boss `IRONCLAD`) on a painted industrial sunset foundry fighting ring (`stage-bg.jpg`).
  - **Dynamic Fighting Camera (`1.04×–1.36×` zoom)** tracking the duel midpoint cleanly.
  - **Exact Fighting-Game Controls:** `A/D` Footwork, `Space` Jump, `J` 3-Hit Punch Combo (Jab → Cross → Uppercut), `K` Launch Kick, `L` Grab & Power Throw (beats Blocking!), `Shift` Block & Timed Perfect Parry (`< 190 ms` staggers attacker!), `R` instant rematch.
  - **Structured 4-Round Tournament** with classic dual top health bars, guard meter, round timer, `ROUND 1 — FIGHT!`, `PERFECT PARRY!`, `GUARD BREAK!`, `POWER THROW!`, `K.O.!`, and recessed **Ring-Out** edges.

### C. *Territory Rush* (`180521.mp4`, 49s) → **POLISHED FLOOD-FILL CONQUEST**
- **Observed in Recording:** Core flood-fill conquest, `ENEMY TRAPPED & SHATTERED +500`, and Sector 2 progression worked well, while the top-right HUD slightly clipped at narrower widths and claimed territory fill looked dim dark teal.
- **Polish Applied:** Brighter luminous teal circuit-checkerboard claimed territory fill and clamped HUD margins so telemetry never clips.

---

## 3. Jungle Swing — Rendering Architecture Decision

- **Chosen Architecture:** **Phaser 3 + TypeScript + Vite — 2.5D Layered Multi-Route Side-Scrolling Canopy** with seamless mirrored painted canyon parallax (`backdrop.jpg`), animated sunbeams & wildlife (scarlet macaws, boars, crocs, hornbills), and deterministic `60 Hz` pendulum vine physics (`swingEngine.ts`).
- **Why 2.5D Side-Scroll Canopy over Raw 3D WebGL:**
  1. **Swinging Readability:** True pendulum swinging (`α = -(g/L)·sin(θ) + pump`) requires reading vine anchor angles, pendulum peak release timing, waterfall chasm width, and the next vine's position simultaneously. Side-scrolling 2.5D (*Donkey Kong Country: Tropical Freeze* / *Rayman Legends*) gives 100% clear spatial depth for real swing arcs plus multi-elevation routes (Upper Canopy Branches / Mid-Air Vines / Lower Floor).
  2. **Performance & Bundle Discipline:** Runs smoothly at `60 FPS` on both WebGL and Canvas2D desktop/mobile browsers with zero heavy 3D engine dependencies (`~20.7 KB` gzipped game code + original painted backdrops).

---

## 4. Controls & Core Mechanics to Test

### 1. Jungle Swing (`/arcade/jungle-swing/`)
- **Desktop:** `Space` / `W` / `↑` (or Left-Click) **Jump & Grab Vine** (hold while airborne to latch onto a vine, **release at the forward upswing peak** along the glowing golden guide dots to launch!), `A`/`D` or `←`/`→` adjust run pace & **pump swing momentum**, `S`/`↓` **Slide** under mossy logs & hornbills (or drop down through canopy branches), `W`/`S` climb up/down vine length, `R` instant retry.
- **Mobile:** `JUMP / HOLD VINE` and `SLIDE / DROP` buttons (plus tap/hold & swipe-down anywhere on screen).
- **Try Specifically:**
  - Sliding under the low mossy branch in Zone 1, bouncing off the springy Palm Frond onto the high banana canopy.
  - Grabbing the Waterfall Crossing vine, watching the **6 golden release trajectory beads**, pumping forward (`D`), and releasing at peak for **`SWEET LAUNCH!`**.
  - Chaining all 3 vines across the **Triple Vine Chasm** for **`VINE TRANSFER ×2! ×3!`** multipliers!

### 2. Ragdoll Rampage V3 (`/arcade/ragdoll-rampage/`)
- **Desktop:** `A`/`D` Move, `Space` Jump, `J` Punch (tap 3× for Jab → Cross → Uppercut!), `K` Launch Kick, `L` Grab / Power Throw, `Shift` Block (tap just before impact for **Perfect Parry**!), `R` instant rematch. *(Optional Mouse: Left-Click Punch, Right-Click Kick.)*
- **Mobile:** Dedicated on-screen arcade fight pad (`◀` `▶` `JUMP` · `PUNCH` `KICK` `GRAB` `BLOCK`).
- **Try Specifically:**
  - Landing a **3-hit `J-J-J` combo** into an Uppercut ragdoll launch against **Round 1 Rusty**.
  - Pressing **`L` Grab/Throw** against **Round 2 Viper** when she blocks your punches — hurl her through the corner crate or straight off the Ring-Out cliff!
  - Timing **`Shift` Perfect Parry** against **Round 3 Crusher**'s heavy strikes to stagger him wide open!

### 3. Territory Rush (`/arcade/territory-rush/`)
- **Desktop:** `WASD` / Arrows crisp cardinal steer (`160 ms` turn buffer, zero reverse-suicide), `Shift` / `Space` Boost Dash, `R` instant retry.
- **Mobile:** Swipe anywhere to steer + touch Boost.

---

## 5. Recorded Live Gameplay Demonstrations & Visuals

All recordings and screenshots live in `E:\FDS-Arcade-V2\arcade\docs\Gameplay_Reconstruction_V2\demos\`:
- **Jungle Swing:** `jungle-swing-demo.webm` · `jungle-swing-midswing.png` · `jungle-swing-active.png`
- **Ragdoll Rampage V3:** `ragdoll-rampage-demo.webm` · `ragdoll-rampage-duel.png` · `ragdoll-rampage-active.png`
- **Territory Rush V2:** `territory-rush-demo.webm` · `territory-rush-active.png`
- **Updated 4-Game Arcade Hub:** `arcade-hub-v2.png`
- **Verification Report:** `demo-report.json`

---

## 6. Automated Technical Verification Results

*Reminder: Automated tests verify mechanical correctness, stability, and zero regressions — **not** subjective entertainment value. Your playtest determines whether these prototypes earn full production.*

| Suite | Result | Details |
|---|---:|---|
| `@fds/arcade-sdk` | **10 / 10 PASS** | Focus-lockout fix preserved |
| `jungle-swing` | **5 / 5 PASS** | Run/jump/slide, real pendulum vine grab & release arc, swing-to-swing transfer chain, bounce fronds, pit fail & save |
| `ragdoll-rampage` V3 | **5 / 5 PASS** | Footwork/jump, Punch combo & Kick ragdoll launch, Grab/Throw beating Block, Perfect Parry stagger, Ring-Out & Round 2 advance |
| `territory-rush` V2 | **6 / 6 PASS** | Flood-fill capture, safe rail, anti-reverse, Trap Shatter, Freeze Core, Sector clear |
| `buck-run` (Untouched) | **91 / 91 PASS** | Zero modified files; 10,000-seed fairness sweep intact |
| Root Website `npm run validate` | **PASS (0 errors)** | `astro check`, Kayla 392/392 golden, 72 pages, 8,598 links (0 broken), `live-qa-pass` 5/5 |
| Root Website `npm test` | **1,091 / 1,091 PASS** | 68 / 68 test files |
| Playwright V2 Live Demo + 5× `R` Restarts | **PASS (0 errors)** | All 3 prototypes + `/arcade/` hub + untouched Buck Run |
| **Total Automated Tests** | **1,208 / 1,208 PASS** | Zero console/page errors |

---

## 7. Honest Known Prototype Weaknesses

1. **Jungle Swing:**
   - The monkey & jungle critters currently use crisp procedural multi-part vector shapes on top of the painted canyon backdrop rather than hand-illustrated sprite sheets; upgrading to multi-frame painted sprites, foreground parallax leaves, and swinging jungle music loops is the top full-production art step if you approve the vine feel.
   - Left/right movement currently adjusts run pace and pumps pendulum momentum (2.5D canopy platformer style) with vertical multi-route elevation (`Upper Canopy / Mid Vines / Lower Floor`) rather than 3D behind-the-back lanes; tell us if this side-scrolling *Donkey Kong Country / Rayman* vine feel hits the mark or if you prefer a 3D chase camera.
2. **Ragdoll Rampage V3:**
   - Fighters use large bold articulated vector combat rigs (`~150 px` tall) on top of the painted Foundry Stage backdrop; custom shaded fighter sprite limbs, additional distinct arena stages (with varied interactive hazards), and directional aerial kicks/throws await approval of this core fighting feel.
   - Prototype currently features 1 focused Foundry Ring arena and 4 sequential opponents (Rusty, Viper, Crusher, Ironclad).
3. **Territory Rush V2:**
   - Conquered floor uses clean luminous grid-circuit styling; revealing themed sector artwork underneath claimed zones and adding sector boss hazards await full-production approval.

---

## 8. Recommended Next Production Steps (Pending Owner Approval)

1. **You playtest** `Jungle Swing`, `Ragdoll Rampage V3`, and `Territory Rush V2` locally via `npx astro preview --host 127.0.0.1 --port 4321` in `E:\FDS-Arcade-V2`.
2. **Focus first on the two new core mechanics:**
   - Does **Jungle Swing's pendulum vine grab/pump/release** feel genuinely thrilling and fun?
   - Do **Ragdoll Rampage's `J/K/L/Shift` fighting controls, large characters, and tight camera** feel like a real fighting game?
3. Once you approve (or request specific mechanical tuning), we will expand the approved prototypes into full commercial v1.0 releases before touching PR #14 or deploying.
