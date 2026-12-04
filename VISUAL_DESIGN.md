# VOLT OUTPOST — iOS foundry direction

2026-12-03. The supplied portrait image is the iOS visual reference. Its depicted buttons are reference content, not new feature requirements. This iOS direction overrides the older workshop HUD palette on iOS; the cream work-order cards, engineer hardhat and gameplay silhouettes remain.

Visual phrase: **a working armored outpost, lit by its reactor and its weapons**.

Typography update: the latest 19-language request selects Inter and region-specific Noto Sans (KR/JP/SC/TC, with Thai/Devanagari support). Heading/Info/Numeric/Emphasis roles remain centralized in `src/typography.css` and `src/core/typography.ts`. Keep phone descriptions at 13px, tabular HUD digits and short shadows; reserve strokes for combat numbers. The globe control opens a native modal with persistent runtime language selection. See `TYPOGRAPHY_DECISION.md` and `docs/localization.md`.

Concept-derived tags: machined bulkheads, glass power instruments, incandescent impacts.

## Composition and palette roles

- Engineer: cream armor and amber hardhat, distinct selection marker; remains the player anchor.
- Primary danger: rust/red enemy armor, boss silhouette, warm warning telegraphs.
- Reward: existing yellow/orange scrap palette; grade and value semantics are unchanged.
- Machinery: low-saturation gunmetal `#17232e`–`#465963`; bolts, vent slats and wear stay below combat contrast.
- Power/status: cyan `#62f6ef`/`#b2eef0`; core circuits and instrument borders.
- Value/emphasis: amber `#ffcf73`; scrap counter, wave heading and selected construction details.

The iOS app is locked to upright portrait on iPhone/iPad. Brand and real sound/pause controls sit at top; wallet left, core right, wave below core. Nearby construction illustration and its actual payment state sit above the bottom instruction strip. Top/bottom insets add 16px breathing room inside the notch/home indicator. Sound/pause targets are 52 CSS px. Physical validation remains pending. Cards retain effect diagrams with steel, blue and gold stock for common, rare and epic; compact phones scroll below the fixed header.

## Art and rendering handoff

`src/ios-foundry.css` owns the iOS HUD. `FoundryDeck` bakes the detailed tiled floor, conduits, north/south armored bulkheads, vents, lamps, storage crates and light spill once. Side gates remain visibly traversable and retain their expansion behavior. This is original code-authored art, not the reference flattened into a game background.

The existing `WorkshopArt` is rendered at 2048×1792 on iOS, with added reactor retaining ring/glass cell, emissive rails and fine machining. Source-region copies and hit masks use the same resolution factor. Web keeps its existing 1024×896 atlas. Sprite smoothing is enabled only for the iOS foundry scene.

Real combat state drives the presentation: 16 cached blast frames use existing scorch lifetimes; pooled shockwaves gain broken radial streaks; Tesla adds wide low-alpha bloom and endpoint light; rail adds a broad halo and impact light beneath its existing core. No damage, fire rate, chain count, pooling capacity or hit-stop rules were changed. Reduced motion lowers blast intensity and removes radial streak motion. All new gradients/path construction occur during cache creation, outside combat rendering.

## Engine decision and remaining gap

Retain Canvas + Capacitor for this implementation. Cached material illustrations, additive weapon layers and sprite-sheet explosions fit the current renderer without a gameplay rewrite. These lights are baked spill/additive bloom, not dynamic shadow-casting lights.

Godot would offer native 2D lights, normal maps, shader effects and a particle authoring workflow. Migration would require rebuilding rendering, native lifecycle/audio/haptics integration and revalidating gameplay/ad/platform behavior. It does not itself create the reference's painted mechanical assets. Reconsider after physical-device profiling if dynamic shadows/normal-mapped materials become a requirement, or after a separately scoped rendering prototype establishes a benefit.

The reference's dense painted metal assets remain a higher-detail art target. Current results deliberately retain the authored game silhouettes and cream card diagrams. Device memory, native text scaling, VoiceOver and WKWebView rendering need Apple hardware verification.

## Verification entry points

`npm run qa:foundry` starts a local iOS-mode dev server and checks deterministic desktop/portrait/landscape scenes, 320/375px phones, iPad, boss impact, rail/Tesla evolution, panel bounds and runtime input/pause. Reports and captures are ignored under `.visual-qa/ios-foundry/`. `node scripts/qa-ios.mjs` checks the actual production iOS web bundle. See `docs/ios-foundry.md` for observed results and limits.
