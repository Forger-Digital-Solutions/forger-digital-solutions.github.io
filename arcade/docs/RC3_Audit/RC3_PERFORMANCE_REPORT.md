# FDS Arcade — RC3 Performance, Bundle & Profiling Report

**Organization:** Forger Digital Solutions (FDS)
**Branch:** `codex/fds-arcade-rc3-production` (`E:\FDS-Arcade-RC3`)
**Date:** December 20, 2026

---

## 1. Test Environment & Honest Hardware Disclosure

| Property | Measured Value |
| :--- | :--- |
| **Host OS** | Microsoft Windows 11 Pro |
| **CPU** | Intel(R) Core(TM) i7-9850H CPU @ 2.60 GHz (6C/12T) |
| **System RAM** | 31.7 GB |
| **Installed Host GPUs** | Intel(R) UHD Graphics 630; NVIDIA Quadro T2000 (4 GB VRAM) |
| **Node.js Runtime** | `v24.19.0` |
| **Headless Playwright Renderer** | Headless Chromium defaults to software WebGL (**SwiftShader**) rather than the host NVIDIA/Intel GPU. |

> **Critical Integrity Notice:** Automated Playwright metrics below were captured in headless Chromium on this host workstation. Under RC2, headless Chromium forced software WebGL (SwiftShader). Under RC3, the shared `shouldPreferCanvasRenderer()` probe detects software WebGL and automatically routes software-rasterized environments to Phaser's Canvas2D backend—while **leaving real hardware-GPU desktop and mobile browsers on hardware WebGL**. True hardware-GPU desktop (`60 FPS`) and physical mobile (`30–60 FPS`) performance targets **must still be verified on physical devices** before public launch.

---

## 2. RC2 vs. RC3 Measured Performance Comparison

All measurements captured via `arcade/scripts/verify-arcade-title.mjs` (`1365×820`, 3.2 s active input drive, 10 consecutive instant restarts, zero page/console errors):

| Title | RC2 Renderer & FPS (SwiftShader WebGL) | RC3 Renderer & FPS (Auto-Canvas on SwiftShader) | RC3 `p50` / `p95` Frame Time | RC2 Max Restart (10×) | RC3 Max Restart (10×) | Speedup |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Territory Rush** | `webgl` · `27.4 FPS` | **`canvas` · `59.7 FPS`** (`192` frames) | **`16.7 ms` / `16.7 ms`** | `498 ms` | **`67 ms`** | **2.2× FPS · 7.4× restart** |
| **Ragdoll Rampage** | `webgl` · `21.5 FPS` | **`canvas` · `60.0 FPS`** (`193` frames) | **`16.7 ms` / `16.8 ms`** | `653 ms` | **`66 ms`** | **2.8× FPS · 9.9× restart** |
| **The Hollow Woods** | `webgl` · `13.0 FPS` | **`canvas` · `53.8 FPS`** (`173` frames) | **`16.7 ms` / `33.3 ms`** | `1,094 ms` | **`250 ms`** | **4.1× FPS · 4.4× restart** |

### Root-Cause Analysis of *The Hollow Woods* Bottleneck (Section 6)
1. **Software WebGL Texture Upload Overhead:** Every dynamic lightmap redraw called `CanvasTexture.refresh()`, triggering full-canvas CPU→SwiftShader GPU texture uploads at 30 Hz and stalling frame times to ~77 ms (`13 FPS`) and restart allocations to `1,094 ms`.
2. **RC3 Optimizations Applied (Zero Atmospheric Compromise):**
   - Added `@fds/arcade-sdk` `shouldPreferCanvasRenderer()` (matching *Buck Run*'s proven strategy) so software-rasterized browsers bypass SwiftShader WebGL upload stalls cleanly.
   - Reduced drifting mist overdraw (`9 → 5` tighter wisps) in `the-hollow-woods/src/game/scene.ts`.
   - Throttled dynamic campfire/lantern lightmap flicker updates to `~18 Hz` (with immediate initial draw on boot/restart), eliminating unnecessary per-frame redraw churn while keeping firelight organic and responsive.
3. **Single-Canvas Restart Stability:** All 3 titles passed 10 consecutive restarts asserting exactly `1` `<canvas>` element (`0` DOM/canvas leaks) and max restart latency `66–250 ms` (well below the `< 1,000 ms` target).

---

## 3. Bundle Sizes & Font Payload Optimization (`AUD-10`)

Switching the 3 new titles to Latin-only `@fontsource/*/latin-*.css` imports purged **42 unused non-Latin `.woff`/`.woff2` files** from `public/arcade/*/assets/` while keeping all visual typography identical:

| Title | Core JS + CSS + HTML (gzip) | Dedicated Physics Engine | Key Art WebP | Font Files (`RC2 → RC3`) | Total Mirrored Dir Size | Lazy-Load Isolation |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Buck Run** | `408.26 kB` gz (`phaser` `332.16` + `index` `54.34` + `css` `17.75` + `html` `4.01`) | `0 B` | `230.3 kB` (hub hero) | Existing preserved | Standalone | Independent route |
| **Territory Rush** | **`356.71 kB` gz** (`phaser` `332.16` + `index` `20.40` + `css` `2.82` + `html` `1.33`) | `0 B` | `65.3 kB` | **`40 → 10`** (`-30` files) | `1,447.7 kB` | Independent route |
| **Ragdoll Rampage** | **`385.64 kB` gz** (`phaser` `332.23` + `matter` `26.71` + `index` `22.89` + `css` `2.63` + `html` `1.18`) | `matter-js` `26.71 kB` gz | `230.4 kB` | **`12 → 4`** (`-8` files) | `1,657.3 kB` | Independent route (`matter-js` isolated) |
| **The Hollow Woods** | **`360.42 kB` gz** (`phaser` `332.16` + `index` `24.00` + `css` `3.11` + `html` `1.15`) | `0 B` | `107.3 kB` | **`8 → 4`** (`-4` files) | `1,527.5 kB` | Independent route |

---

## 4. Reproducible Hardware Profiling Instructions (Owner / Physical Device Validation)

To verify real hardware-GPU WebGL 60 FPS and physical mobile 30–60 FPS on the local RC3 build:

```powershell
# 1. Start local static preview of the built RC3 site (no deploy required)
Set-Location E:\FDS-Arcade-RC3
npx astro preview --host 127.0.0.1 --port 4321
```

1. **Desktop Hardware GPU (Chrome / Edge / Firefox):** Open `http://127.0.0.1:4321/arcade/`, open DevTools → Performance / Rendering → enable **Frame Rendering Stats**, confirm `#phaser-root[data-renderer="webgl"]` on hardware GPU, play each title for 2–3 minutes through Wave 3 / Night 2 / Tier 3, and verify steady `60 FPS`, zero memory growth across 10 restarts, and `< 1 s` restart latency.
2. **Physical Mobile (iOS Safari + Android Chrome on LAN):** Bind `--host 0.0.0.0` on a trusted local network, open `http://<LAN-IP>:4321/arcade/` on physical iOS and Android phones, verify `30–60 FPS` gameplay, safe-area insets (notch/home indicator), orientation switches, mute/audio unlock after first tap, and zero accidental browser pull-to-refresh or pinch-zoom.
3. **Automated CLI Regression Re-Run:**
   - `npm --prefix E:\FDS-Arcade-RC3\arcade run test:all`
   - `npm --prefix E:\FDS-Arcade-RC3\arcade\buck-run test`
   - `npm --prefix E:\FDS-Arcade-RC3 run validate && npm --prefix E:\FDS-Arcade-RC3 test`
   - `node E:\FDS-Arcade-RC3\scripts\arcade-site-qa.mjs && node E:\FDS-Arcade-RC3\scripts\rc3-viewport-qa.mjs`
