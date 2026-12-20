# Reconstruction Design Document — Ragdoll Rampage (Vertical Slice Prototype)

**Design North Star:** *Stick Fight: The Game* × *Gang Beasts* — ultra-snappy player control paired with hilarious, readable ragdoll physics impacts, recoil weaponry, and interactive arena destruction.

## 1. Core Gameplay Loop
1. **Snappy Active-Ragdoll Locomotion:** Move left/right with immediate horizontal responsiveness, energetic procedural striding legs, **110 ms coyote time**, **120 ms jump buffering**, and a crisp mid-air boost/double-hop.
2. **Telegraphed, High-Impact Combat:** Every melee swing, grapple throw, and weapon shot displays a clear **windup pose → visible smeared swing arc / tracer projectile → 55–85 ms hitstop impact freeze → full physics ragdoll launch!**
3. **Exploit Weapons & Arena Chaos:** Smash or shoot **red fuel barrels**, bounce enemies off **spring-loaded Hydraulic Bounce Pads**, sever **destructible hanging bridge chains**, grab **parachuting Weapon Crates** (**Mega Hammer**, **Recoil Blunderbuss**, **Kinetic Bow**), or mount the **Iron Hog Suspension Buggy** to launch enemies straight into **`RING OUT!`** pits!
4. **Clear 3 Escalating Prototype Rounds** (then endless rounds with escalating waves & boss modifiers).

## 2. Controls (Desktop & Mobile)
- **Desktop:** `A`/`D` or `←`/`→` Run, `W`/`↑`/`Space` Jump (press again mid-air for Boost Hop; inside Iron Hog `Space` = Turbo Ram Hop), **Mouse Aim + Left Click** (or `J`) Primary Attack / Shoot / Throw held object, **Right Click** (or `K`) Power Slam / Grapple Toss, `E` Mount/Exit Iron Hog OR Grab/Pickup Weapon Crate or Stunned Enemy/Barrel, `R` Instant Rematch.
- **Mobile:** Left-side move/jump pad, right-side aim & fire/swing zone, plus single large contextual `[E]` action pill (`GRAB WEAPON` / `ENTER BUGGY` / `THROW!`).

## 3. Player Objectives & 3-Stage Progression
- **Stage 1 — SCRAPYARD PIT:** Solid central floor flanked by **two lethal Ring-Out pits**, twin **Hydraulic Bounce Pads**, red fuel barrels, and the **Iron Hog buggy**. Fight 3 **Scrappers** (telegraphed bat swings) + 1 **Boomer** (carries a live explosive barrel you can detonate right in his hands!).
- **Stage 2 — HANGING GANTRY:** Twin steel catwalk bridges suspended by **destructible anchor chains** over a center drop pit + parachuting **Recoil Blunderbuss** & **Mega Hammer** crates. Fight Scrappers, Boomers, and a laser-sighted **Sniper**.
- **Stage 3 — CRUCIBLE BOSS GAUNTLET:** Arena showdown against the **Scrap Juggernaut** (oversized armored brute with a telegraphed red-zone ground-pound leap) plus minion waves — bounce him into barrels or launch him off the edge!

## 4. Enemy Readability & Win/Loss
- Every enemy displays an unmistakable **`!` windup flash** (`0.38 s`) and raises their weapon (or paints a laser sight line for `0.65 s`) before striking — zero cheap instant damage.
- Knocking enemies off the arena edges (`RING OUT!`) or depleting their HP clears the round and restores `+35` armor; losing all armor ends the run with instant rematch (`R`).

## 5. Technical Architecture
- Hybrid **Active-Ragdoll Kinematics + Matter.js Impulse Physics** in `arcade/ragdoll-rampage/src/game/brawlEngine.ts`: crisp kinematic-assisted torso drive with velocity clamping while upright, transitioning seamlessly into full unconstrained Matter.js ragdoll tumbling during stagger/launch (`staggerTimer > 0`) and KO, with guaranteed recovery spring-up.
