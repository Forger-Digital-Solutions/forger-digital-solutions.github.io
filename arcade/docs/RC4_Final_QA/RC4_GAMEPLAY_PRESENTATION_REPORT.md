# FDS Arcade — RC4 Gameplay Presentation, UX & Audio Report

**Organization:** Forger Digital Solutions (FDS)
**Branch:** `antigravity/fds-arcade-rc4-final-qa` (`E:\FDS-Arcade-RC4`)
**Date:** December 20, 2026

---

## 1. End-to-End Player Journey Audit (Steps 1–9)

Every title was inspected across the full player journey: **Opening → Objective Clarity → Start → Learning Controls → Active Challenges → Feedback → Pause/Game-Over → Instant Restart → Return to `/arcade/` Hub**.

### Defects Discovered & Fixed in RC4

| ID | Severity | Affected Title(s) | Player-Facing UX / Gameplay Defect | RC4 Resolution & Verification |
| :--- | :---: | :--- | :--- | :--- |
| **RC4-01** | **P2** | *Ragdoll Rampage* | `bgImage.setTint()` was WebGL-only; players on Canvas2D fallback saw identical brown coloring across all 3 arenas. | Replaced with renderer-agnostic `bgWashGfx` atmospheric layer (`scene.ts`); visually matched across WebGL & Canvas2D. |
| **RC4-02** | **P1** | *Ragdoll Rampage* | In `Foundry Catwalk`, player spawned with head intersecting the left steel catwalk; wave-1 enemy #2 spawned with legs intersecting right catwalks (`ey = 400`). Also, 45 ms hitstop frames dropped urgent vehicle-eject `[E]` inputs. | Added explicit per-arena `playerSpawn` (`constants.ts`), safe overhead wave-drop spawns (`ey = 210+`), preserved urgent eject during hitstop (`physics.ts`), and added a Matter.js `Query.collides` regression test across all 3 arenas × 3 styles (`6/6` tests PASS). |
| **RC4-03** | **P2** | *Ragdoll Rampage* | Fighter welding helmets, visors, spikes, and chest straps stayed axis-aligned while tumbling; seated buggy driver legs overlapped chassis; buggy headlight ignored driving direction. | Rotated headgear/strap geometry by body angle, rendered seated driver inside roll cage without dangling legs, and added directional headlight cone + rear taillight (`scene.ts`). |
| **RC4-04** | **P1** | *The Hollow Woods* | Throttled lightmap lagged behind player movement/turning by up to `55 ms`; mouse lantern aiming assumed player was always centered in `stageWrap` (pointing inaccurately near forest map edges & cabins); `#btn-crouch` stayed labeled `"Stealth: On"` after starting a fresh expedition. | Updated lightmap immediately on player move/turn/toggle while keeping idle flicker throttled (`scene.ts`); computed true camera-clamped screen coordinates for lantern aiming (`main.ts`); reset `#btn-crouch` label on `startExpedition()`. |
| **RC4-05** | **P1** | *Buck Run: Open Season* | `onKeyDown` called `(event.target as HTMLElement | null)?.closest(...)` without checking `instanceof Element`, throwing `pageerror: s?.closest is not a function` when `KeyboardEvent` targeted `window`/`document`. | Added `instanceof Element` guards in `arcade/buck-run/src/main.ts` (`0` pageerrors in `rc4-deep-qa-final.json`; `91/91` Buck Run tests PASS). |
| **RC4-06** | **P1** | *Territory Rush*, *Ragdoll Rampage*, *The Hollow Woods* | Toggling **Mute** inside Settings (or reloading a muted save / importing a muted backup) did NOT update the top-right HUD `#btn-mute` label (`SFX: ON` / `Sound: On` lied when muted); pausing/resuming failed to stop & cleanly restart ambience in *Ragdoll Rampage* and *The Hollow Woods*; `Escape` did not close Settings/Tutorial/Achievements overlays. | Added `syncMuteButton()` called on boot, HUD toggle, Settings change, and Save Import (verified `3/3` `settingsMuteSyncedToHud: true` in `rc4-deep-qa-final.json`); wired clean ambience stop-on-pause & restart-on-resume; enabled `Escape` modal dismissal & cleared stale `settingsMessage`. |
| **RC4-07** | **P2** | *Territory Rush* | New players had no visual anchor cue showing where an open loop can close back on itself; Laser Gate charging pylons lacked an outer warning pulse at high speed. | Added pulsing closure anchor ring on `trail[0]` (`trail.length >= 8`) and charging pylon rings in `territory-rush/src/game/scene.ts`. |

---

## 2. Audio & Atmosphere Verification (Section 6 — Honest Disclosure)

### Verified Programmatically (Code + Browser Lifecycle)
- **Initialization & Autoplay Compliance:** All four games unlock `AudioContext` strictly inside user-gesture handlers (`Play` button / first pointer tap).
- **Clipping & Polyphony Safety:** Shared `@fds/arcade-sdk` `AudioManager` routes all voices through a `DynamicsCompressorNode` master limiter (`maxVoices = 18`) and disconnects finished nodes on `onended`.
- **Mute Control Synchronization:** Fixed and verified in live Chromium (`rc4-deep-qa-final.json`: `3/3` titles pass `settingsMuteSyncedToHud: true`).
- **Pause, Background Tab & Cleanup:** `visibilitychange` suspends `AudioContext` and halts ambient loops; manual Pause stops ambience and Resume cleanly restores it across all 3 new titles (Buck Run preserves `setDucked()` & `dispose()`). Zero Web Audio exceptions across 10 consecutive restarts per title.

### Explicitly Unverified (Requires Human Ears on Physical Hardware)
- **Subjective Audio Quality & Loudness Balance: UNVERIFIED.** Headless automated browser verification cannot hear physical audio output through speakers or headphones. Perceived timbre, SFX-vs-ambience loudness balance, spatial feel, and iOS Safari silent-switch / unlock behavior **must be verified by human listening during the owner hardware validation pass** before public launch.
