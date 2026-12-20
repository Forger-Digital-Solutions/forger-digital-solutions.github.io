# Reconstruction Design Document — The Hollow Woods (Vertical Slice Prototype)

**Design North Star:** *Darkwood* × *Don't Starve* — purposeful handcrafted exploration by day, genuine wall-occluded shelter defense and hard resource tradeoffs by night.

## 1. Core Gameplay Loop ("Restore the Watchman's Radio Beacon")
1. **Daylight Scavenging & Discovery (`75 s` per Day):** Leave the central **Watchman's Homestead** along marked forest trails to explore three handcrafted landmarks (**Derelict Sawmill** West, **Sunken Watchtower** North, **Root Chapel** East).
   - **Auto-pickup** small wood scraps & oil tins cleanly by walking over them (zero tedious spam clicking); use crisp in-world floating `[E]` prompts for **doors, window barricades, story notes, and the 3 Signal Fuses**.
   - **Environmental Storytelling:** Each landmark contains a short, eerie physical clue (clawed saw table, static radio log, bone altar) revealing the nature of **The Pale Stalker** haunting the valley.
2. **Dusk Shelter Preparation:** Return to the **real enterable Homestead cabin** before nightfall. Close the heavy timber doors (`[E]`), spend scarce **Wood** to **board up windows (`3 HP` barricades)** or fuel the **Cabin Stove**, or set a **Bear Trap (`[Q]`)** outside a breach point.
3. **Nighttime Siege Survival (`50 s` per Night):**
   - **Wall-Occluded Directional Flashlight (`Mouse Aim` + `F`/Right-Click toggle):** Cabin walls cast **real hard shadow occlusion** — you only see inside the beam and a faint dim personal aura, while hearing & seeing muffled dust/ripple pulses where the Stalker circles outside!
   - **Active Cabin Defense:** The Stalker tests unboarded doors and claws at window barricades (`CRACK! → SPLINTERING! → BREACHED!`). Drive it back by **searing it with your focused beam / throwing a Flare**, luring it into a **Bear Trap (`CLANG! — 4.5s STUN`)**, or sprinting out the back door when a wall gives way!
4. **Climax & Escape:** Install all **3 Signal Fuses** into the Homestead Radio Console (`[E]`) to trigger the **35-second Emergency Broadcast Finale** — the blaring radio draws the Stalker relentlessly until Dawn breaks and the rescue flare launches!

## 2. Controls (Desktop & Mobile)
- **Desktop:** `WASD` / `Arrows` Move, `Shift` Sprint (drains stamina, makes loud footsteps), `Mouse` Aim Flashlight, `F` or `Right-Click` Toggle Flashlight (hide in darkness vs. see ahead), `E` Context Action (shown directly in-world next to doors/windows/fuses/stove/radio), `Q` Place Bear Trap (costs `2 Wood`) or Throw Flare (if carrying Flare), `Space` Emergency Dodge-Dash (`1.4 s` cooldown), `R` Instant Retry.
- **Mobile:** Left drag virtual stick (auto-aims flashlight along movement), contextual `[E]` button, `Flashlight`, `Trap/Flare`, `Dash` buttons.

## 3. Meaningful Resource Tradeoffs
- **Wood Planks:** Needed simultaneously to **board broken cabin windows** (`1 Wood`), **fuel the Cabin Stove** (`1 Wood` — restores cabin warm aura & slows stamina chill), and **build Bear Traps** (`2 Wood`).
- **Lantern Oil:** Fuels your bright wide flashlight beam; running dry shrinks visibility to a terrifying dim ember halo unless you find more Oil Cans.
- **Health & Bandages/Rations:** Taking a claw slash leaves you bleeding/shaken; healing requires scarce Medical Kits found in landmarks.

## 4. Technical Architecture
- Handcrafted tile/wall valley geometry (`1600 × 1200`) with **true 2D raycast visibility polygon** against cabin wall segments in `arcade/the-hollow-woods/src/game/survivalEngine.ts` + offscreen lightmap composition in `scene.ts`, running cleanly at `60 FPS` on both WebGL and Canvas2D.
