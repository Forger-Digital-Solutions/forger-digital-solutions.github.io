# FDS Arcade v1.0 — Owner Manual Acceptance Checklist

**Branch Under Test:** `codex/fds-arcade-final-release` (`E:\FDS-Arcade-Release`)
**Disclosure:** None of the physical-device or audible listening checks below have been claimed as completed by automation. Complete these checks before authorizing `git push` / PR merge.

---

## Quick Local & LAN Preview Setup

```powershell
Set-Location E:\FDS-Arcade-Release
# Desktop local preview:
npx astro preview --host 127.0.0.1 --port 4321

# Optional trusted Wi-Fi LAN preview for physical iPhone / Android testing:
npx astro preview --host 0.0.0.0 --port 4321
# Then open http://<YOUR-PC-LAN-IP>:4321/arcade/ on your phone
```

---

## 1. Desktop Gameplay (`http://127.0.0.1:4321/arcade/`)
- [ ] **Arcade Hub (`/arcade/`):** Buck Run hero, The Hollow Woods centerpiece, Territory Rush stage, and Ragdoll Rampage stage load sharp artwork/logos and navigate cleanly into each title.
- [ ] **Buck Run:** Smooth 60 FPS hops, squash-and-stretch landing recoil, dodge (`Space`/`Shift`), and Buck Fever (`F`/`E`) feel responsive.
- [ ] **Territory Rush:** Mouse hover/drag and `WASD`/Arrows steer crisply; closing a Square flashes gold calipers (`×2.5`); enclosing a drone/hex triggers a green Blast shockwave + temporary shield; Laser Gate warning rings telegraph clearly before firing.
- [ ] **Ragdoll Rampage:** Test **Brawler** (melee + `[E]` crate/barrel throw), **Marksman** (aimed parabolic arrows on Foundry Catwalk), and **Road Warrior** (mounted Iron Hog buggy driving, coil suspension bounce, `Space` turbo ram, `[E]` eject/remount).
- [ ] **The Hollow Woods:** Gather wood/oil/clues during Day 1, toggle brass lantern (`L`), verify zero-lag lantern cone tracking with mouse movement, open parchment Field Journal (`J`) to craft/deduce, stoke/bank campfire (`E`), and survive into Night 1.

## 2. iOS Safari (Physical iPhone / iPad)
- [ ] `/arcade/` and all 4 games load without WebKit layout clipping or notch/home-indicator overlap.
- [ ] First tap on **Play** unlocks Web Audio cleanly (and device physical Silent Switch is respected).
- [ ] Dragging inside gameplay canvases does **not** trigger accidental Safari page bounce, pinch-zoom, or back-swipe navigation.

## 3. Android Chrome (Physical Android Phone)
- [ ] Smooth `30–60 FPS` gameplay across all 4 titles without stutter or thermal hitching.
- [ ] Dragging downward on the thumbstick / combat zones does **not** trigger Chrome pull-to-refresh.
- [ ] Fullscreen button (`FULL`) enters/exits cleanly where supported.

## 4. Touch Controls
- [ ] **Buck Run:** Left D-pad + right `FEVER` / `DODGE` buttons register taps reliably without edge clipping.
- [ ] **Territory Rush:** Floating virtual thumbstick appears smoothly wherever your thumb touches and steers accurately.
- [ ] **Ragdoll Rampage:** Left-half drag moves/jumps, right-half drag aims & releases attack, and bottom contextual pill (`ENTER BUGGY` / `GRAB CRATE`) is easy to tap.
- [ ] **The Hollow Woods:** Touch-drag movement + bottom 5-button survival bar (`Interact`, `Lantern`, `Crouch`, `Decoy`, `Field Journal`) are comfortable and legible.

## 5. Orientation
- [ ] Rotate phone **Portrait → Landscape → Portrait** mid-run in each game: single canvas rescales cleanly with zero horizontal overflow, zero frozen input, and unobstructed HUD controls.

## 6. Audio Balance (Speakers / Headphones)
- [ ] Volume levels across all 4 games feel balanced (ambient wind/foundry/corridor hum sits comfortably underneath gameplay SFX).
- [ ] Multi-barrel explosions (*Ragdoll Rampage*) and Blast combos (*Territory Rush*) play punchily with zero distortion or clipping.
- [ ] Toggling **Mute** in Settings updates the top-right HUD button (`SFX: OFF` / `Sound: Off`), pausing stops ambience, and switching browser tabs mutes audio immediately.

## 7. Game Saves
- [ ] Complete at least one scored run in each of the 4 games, return to `/arcade/`, and confirm all 4 cards display `Best: ...` records.
- [ ] Reload each game (`F5` / mobile refresh) and verify personal bests, unlocked achievements, and volume/accessibility settings persist.
- [ ] Test **Export Save** → **Import Save** in Settings on one new title and confirm `"Backup restored successfully."`

## 8. Restart Behavior
- [ ] Press `R` (or tap **Instant Retry / Rematch / Enter Again**) 5 times in a row: restarts complete in well under `1 second` with fresh state and zero slowdown.
