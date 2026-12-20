# FDS Arcade — RC4 Performance & Hardware WebGL Verification Report

**Organization:** Forger Digital Solutions (FDS)
**Branch:** `antigravity/fds-arcade-rc4-final-qa` (`E:\FDS-Arcade-RC4`)
**Date:** December 20, 2026

---

## 1. Verified Host Hardware & Renderer Backends

| Environment | Measured Hardware / Renderer String |
| :--- | :--- |
| **Host Workstation** | Microsoft Windows 11 Pro · Intel(R) Core(TM) i7-9850H @ 2.60 GHz · 31.7 GB RAM · Intel(R) UHD Graphics 630 + NVIDIA Quadro T2000 · Node `v24.19.0` |
| **Hardware-Accelerated WebGL Probe (`rc4-deep-qa.mjs`)** | **Hardware GPU Verified:** `ANGLE (Intel, Intel(R) UHD Graphics 630 (0x00003E9B) Direct3D11 vs_5_0 ps_5_0, D3D11)` (`hardware: true`) |
| **Software Rasterizer Auto-Fallback (`verify-arcade-title.mjs`)** | Headless Chromium default SwiftShader WebGL → automatically routed to Phaser **`canvas`** backend via `shouldPreferCanvasRenderer()` |
| **Forced Canvas2D Parity (`--disable-webgl`)** | Phaser **`canvas`** backend (`WebGL` & `WebGL2` disabled) |

> **Honest Scope Disclosure:** Desktop WebGL metrics below were measured on **real integrated laptop GPU hardware (`Intel UHD Graphics 630 Direct3D11`)** via Chromium ANGLE — NOT SwiftShader. However, **physical mobile phones (iOS Safari, Android Chrome), macOS Safari, and discrete-GPU human playtesting have NOT been executed** and remain required before public launch.

---

## 2. Real Hardware GPU WebGL Benchmarks (`Intel UHD Graphics 630 · D3D11`)

Captured via `scripts/rc4-deep-qa.mjs final` (`1365×820`, 3.2 s active input drive, `performance.memory` enabled, 10 consecutive restarts, `0` errors):

| Title | Active Renderer | Mean FPS | `p50` / `p95` / `p99` Frame Time | Input-to-Frame Latency | Max 10× Restart | JS Heap Delta (Post 10× Restarts) | Errors |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Buck Run: Open Season** | `auto` (WebGL) | **`60.0 FPS`** (`193` frames) | `16.7 / 16.8 / 16.8 ms` | `12.3 ms` | N/A (single run) | `+1.84 MB` | **0** |
| **Territory Rush** | **`webgl`** | **`60.0 FPS`** (`193` frames) | `16.7 / 16.8 / 16.8 ms` | `13.0 ms` | **`50 ms`** | `+3.00 MB` | **0** |
| **Ragdoll Rampage** | **`webgl`** | **`60.0 FPS`** (`192` frames) | `16.7 / 16.7 / 16.8 ms` | `14.4 ms` | **`46 ms`** | `+4.12 MB` | **0** |
| **The Hollow Woods** | **`webgl`** | **`60.0 FPS`** (`193` frames) | `16.7 / 16.8 / 16.8 ms` | `14.7 ms` | **`41 ms`** | `+8.54 MB` | **0** |

*Note on JS heap delta:* Measured without forced GC between cold boot and 10 consecutive rapid restarts (`+1.84–8.54 MB` transient V8 nursery allocation prior to minor/major GC; single `<canvas>` DOM element count remained strictly `1` across all restarts).

---

## 3. Software-Rasterized Auto-Canvas2D & Forced-Canvas Parity Benchmarks

Captured via `arcade/scripts/verify-arcade-title.mjs` (default headless Chromium where `shouldPreferCanvasRenderer()` engages) and `rc4-deep-qa.mjs` (`--disable-webgl`):

| Title | RC2 Software WebGL | RC3 Auto-Canvas | **RC4 Auto-Canvas (`verify-arcade-title`)** | **RC4 Forced Canvas (`--disable-webgl`)** | RC4 Max 10× Restart |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Territory Rush** | `27.4 FPS` (`498 ms`) | `59.7 FPS` (`67 ms`) | **`60.0 FPS`** (`p95: 16.7 ms`) | PASS | **`40 ms`** |
| **Ragdoll Rampage** | `21.5 FPS` (`653 ms`) | `60.0 FPS` (`66 ms`) | **`60.0 FPS`** (`p95: 16.8 ms`) | PASS | **`46 ms`** |
| **The Hollow Woods** | `13.0 FPS` (`1,094 ms`) | `53.8 FPS` (`250 ms`) | **`60.0 FPS`** (`p95: 16.7 ms`) | **`60.0 FPS`** (`p95: 16.7 ms`, `85 ms` restart) | **`96 ms`** |

Even with the new zero-lag movement-tracked lantern lightmap (`RC4-04`), *The Hollow Woods* sustained a **locked `60.0 FPS`** on both real hardware Intel UHD 630 WebGL (`41 ms` max restart) AND Canvas2D fallback (`85–96 ms` max restart).

---

## 4. Remaining Hardware & Device Verification Limitations

1. **Physical Mobile Devices:** Emulated Chromium mobile viewports (`320×568` through `430×932` + `1024×768` tablet + orientation switches) verify layout and touch wiring, **not** physical mobile GPU fill-rate, thermal throttling, or iOS WebKit memory limits.
2. **Real Safari (iOS & macOS):** Playwright verified Chromium (WebGL + Canvas2D) and Firefox smoke, not native Apple WebKit on physical iPhones/iPads.
3. **Long-Session Memory Profiling:** 10-restart heap stability was measured over ~10 seconds; a 15-minute interactive playtest session using Chrome DevTools Heap Snapshots is recommended during owner validation.
