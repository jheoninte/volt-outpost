---
name: volt-outpost-visuals
description: >
  Visual direction, arcade game-feel (juice), anti-AI-slop HUD/card UI design,
  and Playwright screenshot self-verification loop tailored for VOLT OUTPOST
  (Vite + TypeScript + Vanilla HTML5 Canvas, Poki HTML5 constraints).
  Use when polishing visuals, particles, turrets, HUD, roguelite card modals,
  or verifying desktop/mobile rendering quality.
---

# VOLT OUTPOST — Visual Direction, Juice & Visual QA Skill

## Latest caliber override (2026-12-03)

`docs/caliber-tuning.md` supersedes earlier weapon durations and recoil rules: Gatling uses staggered independent 3px barrel recoil, +/-1.8 degree spread, two-tick muzzle flashes and a 120-slot ring with 12 seconds at rest plus fade. Six-segment Tesla lasts 120ms with 30Hz jitter, 100ms end sparks and golden slowed-target criticals. Cryo has a thin 2px ring, transparent fill and glass shatter. Rail has 250ms charge, one-render-frame 14px white core, 280ms shrinking glow and 10px reverse kick; request 40ms hit-stop only for heavies or 3+ pierces. Allow bounded micro trauma for Tesla synergy, ice death and every-fifth explosive round; ordinary Gatling stays shake/stop free. Preserve weapon-specific procedural SFX, shared compressor and mute state. Atlas is 1024x768; QA now covers 20 scenes, with --scene=evolution for desktop/portrait checks.
## Latest material craft override (2026-12-03)

Read `docs/material-craft.md` before applying older examples below. Preserve industrial slate/gunmetal/olive/amber surfaces, cached bevels and weathering, a persistent decalCanvas with light wave fading, distinct caliber FX and the 120-slot 15-second brass ring. Strong camera shake/50ms hit-stop is reserved for rail fire, turret evolution and boss landing; ordinary fire/deaths/core hits request no shake. Keep bosses rigid, with a 1-second floor warning plus 180ms drop, never paper squash. Cached frost overlays stay thin/translucent. Current local BGM is buffered MP3 per `docs/audio-buffer.md`, replacing earlier AAC wording. `qa:visual` covers 19 scenes including boss warning/drop/landing. Follow current user instructions over historical examples.
## Current visual identity (latest user revision)

The user rejected the earlier generic neon/tactical look. Read `docs/art-direction.md` as the current art authority. It supersedes the palette and card-shape examples below: use the scrap-workshop identity, warm work-order cards with effect-specific mechanical drawings, an engineer hardhat/selection marker and a single contextual construction HUD. Keep authored `WorkshopArt` sprites and white masks cached; create material gradients and Path2D only during atlas initialization, never per combat frame. Preserve the interior form during the 60ms white hit overlay. Do not revert to flat icon-only cards or uniform lime outlines. The initial portrait camera span is 740 to keep side construction targets visible.

## Core Engineering Constraints (Non-Negotiable)
- **Zero External Assets / CDNs**: Use HTML5 Canvas, inline SVG/Canvas icons, and CSS for visual assets. Preserve the user-supplied local AAC BGM tracks. No remote asset/CDN dependencies; the official SDK in Poki builds is the platform exception. Total production bundle including music must stay under 3MB.
- **60fps Pool Discipline**: Never allocate arrays/objects or call `.filter()` inside the 60Hz update/render loop. Trails, decals, sparks, shockwaves, and floating texts MUST use `ObjectPool`.
- **No `ctx.shadowBlur` in Hot Loops**: Never use `ctx.shadowBlur` on enemies, bullets, or particles (kills Safari/mobile FPS). Achieve neon bloom strictly via pre-rendered offscreen glow stamps or layered shapes with `globalCompositeOperation = 'lighter'`.
- **Always Restore Canvas State**: Any additive blend (`'lighter'`), alpha change, or camera transform must be cleanly reset (`'source-over'`, `alpha = 1`) before drawing HUD or next pass.
- **HiDPI (DPR) Crispness**: Scale backing canvas by `Math.min(window.devicePixelRatio || 1, 2)` while keeping pointer/touch input mapped strictly against `canvas.getBoundingClientRect()`.

---

## 1. Visual Hierarchy & Palette Direction (`directing-game-visuals`)
Maintain strict luminance separation so combat stays readable at 80+ enemies:

| Layer | Luminance / Saturation | Implementation Rule |
| :--- | :--- | :--- |
| **L0: Arena Floor** | Very dark, low saturation (`#0E131B`–`#1A2230`) | Pre-render the 1600x1600 metallic floor tiles, subtle grid, hazard stripes, and power conduits ONCE onto an offscreen canvas. Never redraw floor geometry per frame. |
| **L1: Ground Pads & Decals** | Low-mid contrast | Floor pads use crisp geometric corners, radial/perimeter fill progress, and dashed build-range rings. Pooled scorch decals fade over 4s (`alpha 0.35 -> 0`). |
| **L2: Structures & Units** | Mid-high contrast, bold dark outlines (`#090C10`) | Distinct silhouettes per unit type (Mech, Gatling, Tesla, Cryo, Railgun, Swarmer, Tank, Boss) so players read threats in <0.2s without text. |
| **L3: Emissive Combat & Loot** | Peak brightness (`'lighter'` pass) | Bullets, lightning arcs, cryo pulses, railgun beams, magnetic scrap cores, and explosion sparks pop cleanly off the dark floor. |
| **L4: Danger & Feedback** | High-contrast alert accents | Core damage red edge vignette, boss telegraph lanes, and bright gold/white evolution shockwaves. |

### Turret Evolution Visual Escalation
- **Tier 1 (Lv.1–2)**: Utilitarian industrial steel (`#64748B`), single barrel/coil, small muzzle spark.
- **Tier 2 (Lv.3–5)**: Twin barrels/coils, cyan neon trim (`#22D3EE`), secondary chassis plates, visibly wider/denser projectile FX.
- **Tier 3 (Lv.6+)**: Heavy overdrive frame with rotating base ring, gold/magenta energy core (`#FACC15` / `#F43F5E`), persistent idle energy sparks, and signature impact FX (explosive shells, thick plasma arcs, frost nova ring, lingering burn beam).

---

## 2. Game Feel & Juice (`maximizing-game-feel`)
Every player action and combat milestone must trigger immediate multi-sensory feedback:

1. **Trauma-Based Camera Shake**: Store scalar `trauma` (`0..1`), decay linearly, apply offset proportional to `trauma * trauma` (subtle on shots, punchy directional kick on explosions/boss kills).
2. **Micro Hit-Stop**: Freeze simulation for `35–60ms` (rendering continues with screen shake) ONLY on high-impact moments: Turret Tier evolution (Lv.3/Lv.6) and Boss death. Never hit-stop on regular trash mob hits.
3. **Weapon & Turret Recoil**: Kick barrels backward `4–6px` on fire with spring recovery; emit pooled brass/spark casings perpendicular to aim vector.
4. **Enemy Hit Response**:
   - `60ms` pure white hit-flash silhouette.
   - Directional micro-knockback + brief squash-and-stretch (`scaleX: 1.18, scaleY: 0.84` easing back to `1.0`).
5. **Projectile Trails & Magnet Fever**:
   - Draw 3–4 frame tapered trail lines behind bullets using `'lighter'` blending.
   - Scrap gems bounce on drop, arc smoothly into the mech on magnet pull, and pop with escalating pitch ticks.
6. **Floating Combat Numbers**:
   - Standard hits: compact crisp white text drifting upward.
   - Synergies/Crits (e.g., Tesla vs Slowed): `1.4x` bounce-in scale in warm amber/gold (`#FBBF24`).

---

## 3. Anti-AI-Slop HUD & Roguelite Card UI (`frontend-design`)
Eliminate generic AI-generated web UI patterns:

### Forbidden Patterns
- NO default rounded-rectangle Tailwind/CSS boxes with soft purple/indigo SaaS gradients.
- NO walls of flavor text on cards, pads, or buttons.
- NO unstyled browser buttons, inconsistent border radii, or overlapping HUD elements on narrow mobile viewports.

### Required Tactical Arcade Style
- **Sharp Industrial Geometry**: Chamfered/clipped corners (`clip-path: polygon(...)`), crisp `1–2px` glowing borders, subtle scanline or diagonal hatch accents, dark translucent tactical backing (`rgba(10, 15, 24, 0.88)`).
- **0.5-Second Scannability**: Use bold icon + numeric delta (`⚡ +25% FIRE RATE`, `🔫 +1 PIERCE`, `🧲 +40% MAGNET`) instead of sentences.
- **Card Rarity Differentiation**:
  - `Common`: Cool steel border (`#94A3B8`)
  - `Rare`: Electric cyan border + subtle top light bar (`#38BDF8`)
  - `Epic`: High-energy amber/magenta border + animated shimmer edge (`#F59E0B` / `#E879F9`)
- **Interactive Polish**: Card hover/focus elevates (`translateY(-6px) scale(1.03)`), active press compresses (`scale(0.97)`), keyboard `1 / 2 / 3` badges visible on desktop only.
- **Poki Mobile Ergonomics**: All touch buttons (cards, Mute, Ad boosters) must have minimum `44x44px` hit areas, clear safe-area padding, and zero overlap with the virtual joystick zone. Include mobile card and landscape captures in addition to the five required views.

---

## 4. Playwright Visual Self-Verification Loop (`verify-visual`)
Never judge visual changes by reading code alone. After modifying visuals or UI, execute this verification loop:

### Step 1: Capture Deterministic Screenshots
From the project root run `npm run dev`, then `npm run qa:visual` (equivalent to `node scripts/capture-visuals.mjs`). On first setup run `npm run qa:visual:install`; browser downloads stay in ignored `.qa/browsers/`. The script only visits a loopback QA_URL and waits for an explicit deterministic scene readiness signal to capture at least these 5 views into `.visual-qa/`:
1. `01-title-desktop.png` (1280x720) — Instant-play opening & first-build guide clarity; do not introduce a title menu
2. `02-combat-desktop.png` (1280x720) — Active combat with enemies, bullets, scrap, pads, and HUD
3. `03-evolution-desktop.png` (1280x720) — Evolved Tier 2/3 turrets + active FX density
4. `04-cards-desktop.png` (1280x720) — 3-choice roguelite card modal + Reroll/Take All 3 buttons
5. `05-combat-mobile.png` (390x844) — Portrait mobile HUD, camera zoom, and card/button spacing

*(If the game supports dev query hooks like `?qaScene=combat|evolution|cards`, use them to reach each state deterministically without flaky gameplay timing.)*

### Step 2: Inspect Every Screenshot with Vision
Use permitted browser tooling in the current environment; never bypass tool restrictions. The project capture script is available for explicitly authorized Playwright runs. Open and visually inspect every PNG in `.visual-qa/` against this strict rubric:
- [ ] **Readability**: Do bullets, enemies, and scrap immediately pop against the dark floor?
- [ ] **Crispness**: Are lines, text, and turret details sharp (no blurry DPR scaling)?
- [ ] **Layout & Clipping**: Any overlapping HUD bars, clipped card text, or off-screen buttons on 1280x720 or 390x844?
- [ ] **Visual Craft**: Does the card modal & HUD look like a cohesive arcade game (zero generic SaaS/AI-template look)?
- [ ] **Console Cleanliness**: Zero uncaught runtime errors, zero failed external network requests.

### Step 3: Critique, Fix & Re-Verify
- Write down concrete defects observed in the screenshots (e.g., *"Floor grid lines are too bright and compete with cyan bullets"*, *"Mobile card 3 clips bottom Reroll button"*).
- Fix only the verified defects.
- Re-run capture and confirm the fixes visually before finishing. Clean up temporary `.visual-qa/` artifacts before final production build (or keep `.visual-qa/` in `.gitignore`).


## Project entry points

- Read `AGENTS.md`, `docs/visual-juice.md` and `docs/balance.md` before changing established behavior.
- Main rendering: `src/render.ts`; cached floor/glow atlas: `src/rendering/background.ts`; silhouettes: `src/entities/turret.ts`; HUD/cards: `src/style.css`.
- Preserve warm yellow/orange ordinary and gold scrap; only the 20x core grade is violet. Keep unit-specific weapon accents recognizable through tier changes.
- `src/qa/visualScene.ts` supplies seeded, frozen development-only `?qaScene=entry|combat|evolution|cards` fixtures; never treat these as performance samples or real gameplay. Screenshots include DPR2 and both mobile orientations.
- Fix observed defects and recapture at least once when defects are found; do not make gratuitous edits only to meet an iteration quota. Report actual observations, tests, and remaining device limits.
- Run `npm test`, both builds and verify QA hooks/labels are absent from production. Keep `.visual-qa/`, `.qa/`, browser downloads and Playwright dev dependencies out of distribution archives.
