# Devil's Country — Algorithmic Research Transfer Notes (From *The Hollow Woods*)

**Purpose:** Satisfies Section 27 of the FDS Arcade Directive — documenting verified, transferable gameplay algorithms prototyped in *The Hollow Woods* and grounded in the FDS Project Forge Game Engineering Knowledge Base for potential future Unreal Engine 5 adaptation in *Devil's Country*.
**Production Boundary:** Strictly architectural documentation. **Zero browser TypeScript code has been imported into Unreal Engine, and zero *Devil's Country* branches or files were modified.**

---

## 1. Transferable Systems & Project Forge Grounding

| System Prototyped in *The Hollow Woods* | Project Forge KB Reference | Core Algorithmic Principle | Relevance to *Devil's Country* (UE5 / C++) |
| :--- | :--- | :--- | :--- |
| **Light-Attenuated Stealth & Vision** | `ALG-0006` (Thief / Splinter Cell light-gem visibility) | Compute player visibility scalar $V \in [0,1]$ from nearest light sources (campfire inverse-square falloff + lantern cone + moonlight baseline + stance/crouch modifier), then scale AI sight acquisition rate by $V$. | Directly maps to *Devil's Country* nighttime campfires, lanterns, and frontier ambush stealth using UE5 `UAIPerceptionComponent` custom `IAISightTargetInterface` visibility scaling. |
| **Obstacle-Attenuated Sound Propagation** | `ALG-0015` (Portal / barrier acoustic attenuation) | Every noise emission (footsteps, chopping, decoys, gunshots) carries base radius $R_0$; line-of-sight intersections with structures/cabins/terrain ridges apply multiplicative dB attenuation before testing listener hearing thresholds. | Prevents immersion-breaking wildlife or outlaw detection through cabin walls or canyon rock faces without requiring expensive full acoustic raytracing. |
| **Graded Suspicion / Alert Accumulator** | `ALG-0016` (Continuous suspicion meter with asymmetric rise/decay) | Replace binary "unaware / aggro" switches with a continuous alert accumulator $A \in [0,1]$ (`Unaware < 0.25`, `Suspicious 0.25–0.65`, `Investigating 0.65–0.99`, `Hunting = 1.0`), fast rise on clear stimuli and slow decay when occluded. | Gives *Devil's Country* wildlife (bears, wolves, mountain lions) and hostile NPCs readable telegraphing, fair counterplay, and eerie stalking tension instead of robotic instant agro. |
| **Stimulus Memory & Last-Known-Position Investigation** | `ALG-0008` (Short-term spatial memory slots) | Listeners record timestamped `(pos, stimulusType, confidence)` entries and move to investigate the highest-confidence recent position rather than omnisciently tracking a hidden player. | Ensures frontier predators and outlaws investigate decoy sounds, disturbed brush, or last-seen campfire positions believably. |
| **Campfire Ecosystem State Coupling** | *The Hollow Woods* survival loop (`mystery.ts`) | Campfire fuel intensity simultaneously drives three coupled systems: (a) player warmth/morale recovery, (b) dynamic illumination radius ($V$), and (c) predator behavior polarity (repelling light-averse stalkers while attracting fire-drawn threats). | Provides rich risk/reward camp management for *Devil's Country* wilderness nights — lighting a fire staves off cold and nocturnal predators while signaling your camp to distant scouts. |
| **Seeded Narrative / Encounter Consistency Validator** | `verifyMysteryConsistency()` (`mystery.ts`) | Procedural clue/encounter generators pass through a deterministic post-generation invariant validator verifying solvability, non-contradictory environmental tells, and reachable counterplay tools before the level starts. | Prevents impossible or contradictory procedural side-encounters, tracking clues, or bounty trails in *Devil's Country*'s open frontier. |
| **Visual-Audio Accessibility Mirroring** | *The Hollow Woods* muted-play layer (`scene.ts`) | Every critical diegetic sound emits both an acoustic event and a lightweight world-space visual cue (disturbed foliage impulse, directional screen indicator, optional closed caption). | Strengthens accessibility compliance and gameplay clarity in dense UE5 forests where wind/rain ambience can mask subtle cues. |

---

## 2. Recommended UE5 Implementation Boundaries (When Production Team Is Ready)

1. **Decouple Math from Engine Tick (`ALG-0218`):** Keep suspicion accumulation, light-gem scoring, and sound attenuation in pure C++ structs/functions (`USTRUCT` / stateless helpers) runnable inside UE5 Automation Tests without spinning up full PIE worlds.
2. **Reuse UE5 Native Primitives:** Pair `UAIPerceptionComponent` (Sight + Hearing) with a lightweight `UVisibilityEstimatorComponent` (evaluating nearby `APointLight` / campfire actors) and a single `LineTraceSingleByChannel` barrier attenuation check per acoustic event.
3. **Preserve Production Ownership:** Any adoption into *Devil's Country* should be scoped and scheduled exclusively by the *Devil's Country* UE5 production team during Prologue/Act I AI polish.
