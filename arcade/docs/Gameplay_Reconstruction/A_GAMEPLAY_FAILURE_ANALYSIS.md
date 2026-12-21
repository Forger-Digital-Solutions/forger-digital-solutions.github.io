# FDS Arcade — Gameplay Failure Analysis (v1.0 Rejected Titles)

**Date:** December 20, 2026
**Scope:** Root-cause gameplay audit of the three owner-rejected v1.0 titles (*Territory Rush*, *Ragdoll Rampage*, *The Hollow Woods*) compared against the owner-approved benchmark (*Buck Run: Open Season*).

---

## 1. Cross-Title Systemic Failure (Observed in Code)

- **SDK Input Focus Lockout (`arcade/shared-sdk/src/input.ts:38-52` — Observed):** The RC3 `isInteractiveFocus()` guard returned early on *every* keyboard event whenever `document.activeElement` was any `<button>` or `<a>`. Clicking any HUD control (`SFX: ON`, `Lantern [L]`, `Crouch [C]`, `ENTER BUGGY [E]`) left browser focus on that button and silently froze all `WASD`, Arrow, `Space`, and `E` keyboard controls until the player clicked empty canvas space.
- **Why *Buck Run* Succeeded (Benchmark Observation):** Buck Run delivers instant 1-frame hop responsiveness, unmistakable lane-crossing spatial rules (green safe grass vs. moving cars vs. flowing river logs), crisp risk/reward (acorns + Buck Fever meter + hunter laser telegraphing), and zero wall-of-text prerequisites. Within 3 seconds a player feels in control and immediately wants another run.

---

## 2. Territory Rush — Failure Analysis

### Observed Mechanical Failures (Verified in `territory-rush/src/game/engine.ts`)
1. **No Persistent Safe Territory Existed:** Despite being named *Territory Rush*, closing a loop only appended a `0.78 s` translucent visual flash (`capturedZones`) and immediately deleted it. There was no claimed floor, no safe border, no home zone, and no `% Claimed` territorial conquest.
2. **Continuous Vertical Scroll Fought Loop Drawing:** `targetVy = dirY * PLAYER_SPEED - scrollSpeed` with sluggish exponential damping (`dt * 16`) pulled the ship and its older trail vertices downward while the player tried to draw closed shapes, making simple rectangular captures awkward and erasing older trail anchors off the bottom edge mid-loop.
3. **One-Hit Trail-Cut Deaths Without Spatial Ownership:** Because there was no safe territory, the player's trail was *always* exposed. Touching a patrol drone anywhere along a stale trailing segment ended the run in one hit, creating sudden deaths that felt disconnected from player decisions.
4. **No Stage Goals or Escalating Enemy Archetypes:** Only passive score-threshold speed bumps existed — no clear sector clear objective (`Claim 75%`) and no contrasting enemy roles (interior bouncer vs. border crawler vs. trail hunter).

### Player-Experience Hypotheses
- *Hypothesis:* Players expect a territory-capture game (*Qix* / *Paper.io* / *Splix.io*) to create a visceral **Safe ↔ Exposed ↔ Conquest Snap** heartbeat where conquering more of the arena permanently shrinks enemy space and visibly progresses toward clearing a sector. Without persistent land and crisp directional turning, the loop felt like dodging shapes in an empty black box.

---

## 3. Ragdoll Rampage — Failure Analysis

### Observed Mechanical Failures (Verified in `ragdoll-rampage/src/game/physics.ts` & `scene.ts`)
1. **Unresponsive, Drifting Character Control:** Horizontal movement applied a tiny raw Matter.js force (`0.0082`) to a dangling 6-body ragdoll with no coyote time, no jump buffer, no procedural running leg drive, and inconsistent ground detection (`footY >= ARENA_HEIGHT - 42`). Fighters slid sluggishly with stiff hanging legs instead of running and jumping crisply.
2. **Invisible, Zero-Telegraph Combat:** `performPrimaryAttack()` executed an instant distance check (`dist <= 76`) on the click frame with no windup animation, no visible weapon swing arc, no active hitbox timing, and only a tiny `0.045` arm twitch. Players could neither read their own attack reach nor visually anticipate incoming hits cleanly.
3. **Weak Physics Comedy & Static Arena Floor:** The arena was a sealed rectangular box with no ring-out drop ledges, no bounce pads, no chain-suspended breakable bridges, no arena weapon drops (*Stick Fight* recoil cannons / mega hammers), and no enemy grapple-throwing. Physics happened *to* players as awkward stumbling rather than being a weapon players actively exploited for comedy.

### Player-Experience Hypotheses
- *Hypothesis:* Physics combat games (*Stick Fight: The Game*, *Gang Beasts*) are fun when **player locomotion feels super tight and intentional** while **impacts, weapon recoil, environmental launches, and ragdoll knockback create hilarious chain reactions**. Making locomotion itself feel sloppy destroyed agency before any physics comedy could land.

---

## 4. The Hollow Woods — Failure Analysis

### Observed Mechanical Failures (Verified in `the-hollow-woods/src/game/mystery.ts` & `scene.ts`)
1. **Empty Procedural Scatter With Unenterable Box Cabins:** `generateWoodland()` placed 3 solid rectangular blocks (`cabin-nw`, `tower-ne`, `shrine-s`) that players could not enter, surrounded by 115 random green tree sprites and 10 tiny scattered icons. "Hiding" only checked standing outside a door coordinate (`dist < 42`).
2. **Tedious Micro-Interactions & Passive Day Timer:** Gathering every single wood/oil icon required walking up and pressing `[E]` repeatedly while waiting 45 seconds for Night to start, with no urgent shelter preparation, no barricading, no meaningful spatial landmarks, and no immediate tension.
3. **Darkness + Text Banners Substituted for Real Horror:** The monster was a small 26 px shape drifting toward the player when a hidden alert counter crossed `18`, accompanied by floating text banners (`BRANCHES CRACKING — NE`). Light did not occlude against solid walls, doors could not be slammed shut, and barricades did not splinter under attack.

### Player-Experience Hypotheses
- *Hypothesis:* Atmospheric survival horror (*Darkwood*, *Don't Starve*) succeeds through **deliberate spatial vulnerability and hard resource tradeoffs** — venturing out from a real enterable shelter along eerie landmarks by day, then locking doors, boarding windows, placing traps, and sweeping a wall-occluded flashlight through an active cabin siege by night.
