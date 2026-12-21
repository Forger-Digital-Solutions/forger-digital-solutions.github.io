# Reconstruction Design Document — Territory Rush (Vertical Slice Prototype)

**Design North Star:** *Qix* × *Volfied* × *Splix.io* — fast, permanent, flood-fill territory conquest with razor-sharp cardinal controls and escalating risk/reward.

## 1. Core Gameplay Loop
1. **Plan on Safe Territory:** You start on a glowing cyan perimeter rail bordering an open `60 × 38` unclaimed grid (`960 × 608` arena). On claimed territory you are safe from interior enemies and can pause freely to pick your cut angle.
2. **Carve Into Unclaimed Space:** Stepping off claimed land launches a smooth, continuous high-speed carving glide leaving a bright gold vulnerable trail behind you.
3. **Snap & Flood-Fill Conquest:** Touching ANY claimed tile snaps your trail closed and instantaneously **flood-fills** the enclosed region into permanent glowing safe territory:
   - Captures automatically claim the smaller enclosed side — OR if you enclose regular minions or **Golden Freeze Cores** inside a cut, they **SHATTER** for huge bonus points (`TRAP SHATTER! +500`) and a **4-second Time-Freeze Overdrive**!
   - Big slices (`>= 10%`), clean **Box/Square Cuts (`×2`)**, and consecutive **Chain Captures (`×2` to `×5` within `4.5 s`)** trigger micro-hitstop, radial tile-fill waves, and ascending synth chords.
4. **Clear the Sector:** Reach the sector conquest goal (**`75%`** in Sectors 1 & 2, **`80%`** in Sector 3) to shatter all remaining enemies and advance to the next sector (then endless escalating sectors).

## 2. Controls (Desktop & Mobile)
- **Desktop:** `WASD` or `Arrow Keys` (crisp 4-way cardinal movement with **turn-input buffering** and **reverse-suicide prevention** so tapping the opposite direction on an active trail never self-destructs), `Shift` or `Space` (**Boost Dash** for risky deep cuts), `P`/`Esc` Pause, `R` Instant Retry (`< 50 ms`).
- **Mobile:** Swipe anywhere on stage OR use responsive floating touch joystick / cardinal steer; single `BOOST` button.

## 3. Challenge Progression & Enemy Behavior (3 Playable Sectors)
- **Sector 1 — THE GRID (`75%` goal):** 2 **Ricochet Sparks** bouncing cleanly off unclaimed walls/borders + **2 Golden Freeze Cores** inside the field. Teaches safe vs. exposed, flood-fill, and trapping cores within 15 seconds.
- **Sector 2 — PERIMETER BREACH (`75%` goal):** Adds a **Border Sentinel** patrolling your claimed outer perimeter (prevents infinite safe camping) + a **Trail Seeker** that visibly telegraphs a dashed crimson lock line and hunts your exposed trail when you carve deep.
- **Sector 3 — CORE OVERLOAD (`80%` goal):** Adds a **Pulse Stalker** that telegraphs a rhythmic charge ring before lunging across open grid lanes + tighter speed + chained combo scoring.

## 4. Fairness, Win/Loss & Replayability
- **3 Integrity Shields:** If an enemy severs your exposed trail or a Border Sentinel hits you, you lose 1 shield, snap safely back to your last safe border anchor with `1.4 s` invulnerability, and see a clear shockwave showing *exactly* what hit you. Losing all 3 shields ends the run; `R` restarts immediately.
- **Replayability:** Chase faster sector clears, bigger single-slice records (`MEGA SLICE!`), higher Trap Shatter chains, Daily Seed mode, and endless post-Sector-3 survival.

## 5. Technical Architecture
- Pure deterministic `Uint8Array` grid (`0 = Unclaimed`, `1 = Claimed`, `2 = Active Trail`) with zero-allocation iterative BFS flood-fill in `arcade/territory-rush/src/game/gridEngine.ts` (decoupled from Phaser 3 rendering in `scene.ts`, reusing `@fds/arcade-sdk` audio/save/renderer/a11y).
