# Buck Run visual system

Buck Run uses a handcrafted backwoods arcade look: printed roadside signs, warm paper, evergreen silhouettes, and bold character art. Gameplay stays the clearest layer on screen; decorative UI frames the action without covering hazards.

## Palette

| Role | Color | Use |
| --- | --- | --- |
| Night pine | `#07140f` | Game shell, deep forest and contrast fields |
| Backwoods green | `#173326` | Menu and forest surfaces |
| Roadside amber | `#ffe07a` / `#f3a02a` | Primary actions, Fever, important feedback |
| Trail rust | `#a7461f` | Score emphasis and road-result accents |
| Field-paper | `#f0dfb8` | Game-over run report and editorial panels |
| River blue | `#247e91` | Water defeat and dodge feedback |
| Hunter red | `#a83b34` | Projectile-related results and danger |

Cream text is reserved for dark scenery; dark ink is used on paper surfaces. Color is paired with labels, shapes, or icons for hazard meaning.

## Type and shape

- `Lilita One` carries game titles, scores, and arcade labels; `Nunito` carries instructions and longer UI copy.
- The title screen uses a two-line wordmark and illustrated buck. The FDS mark stays small and publisher-facing.
- Primary controls look like raised cabinet buttons. Secondary actions use quieter paper or forest treatments.
- Avoid repeating rounded cards. Menus use open scenery; the game-over screen uses one framed roadside report, a score, two lead results, and an unboxed supporting stat line.

## Results and awards

- Fatal source (`vehicle`, `bullet`, `trap`, or `water`) selects a short heading, a labeled cause stamp, and a matching accent. This source is presentation data only; it does not change the simulation.
- The buck portrait anchors the left side of the report. Score and personal-best status lead the right side; distance and roads crossed remain the only large supporting numbers.
- Additional run facts stay in one six-column desktop strip, collapsing to three columns on small screens.
- New achievements and buck unlocks use circular seal marks with a readable label. They are not pill chips.
- Actions order as **Run Again**, **Share Score**, then **Main Menu**. Sharing uses the system share sheet when available, clipboard copy next, and a visible selectable text field when clipboard access is denied.
- When the results content is taller than the panel, the details area scrolls independently while the actions remain visible. That scroll area is keyboard-focusable so Safari keyboard users can reach the clipped details.

## Gameplay and responsive behavior

- Preserve the 960×640 logical world and `Phaser.Scale.FIT`; do not stretch or crop the playfield to fill tall screens.
- On narrow portrait screens, a custom illustrated woodland-road underlay fills the space below the width-fitted playfield. The D-pad and action buttons remain at the bottom within thumb reach.
- Keep the HUD to score, hearts, Fever, dodge readiness, and pause/mute controls. Hunter aim warnings use motion, reticle shape, and a text banner rather than color alone.
- Decorative animation is short, subtle, and outside the active hazard area. `.reduce-motion` and `prefers-reduced-motion` disable nonessential movement.

## Accessibility and focus

- Use semantic buttons, visible focus rings, accessible names for icon-only controls, and the existing live region for status changes.
- Maintain readable contrast on both dark scenery and paper surfaces. Do not make sound or color the only way to understand an event.
- Keep every menu reachable with keyboard controls and all gameplay actions available through keyboard and touch.
- Verify the 390×844 portrait layout for horizontal overflow and check the actual score/results text at display size.
