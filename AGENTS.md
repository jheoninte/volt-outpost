# Project: VOLT OUTPOST (Base Defense Tycoon + Roguelite)

2D top-down pixel-style base defense tycoon for Poki. Core loop: move the engineer mech, auto-shoot, magnetically collect scrap, stand on pads to build evolving turrets, draft one of three perks after every wave. Latest visual identity is docs/art-direction.md (scrap workshop), superseding earlier neon/silhouette/card palette rules. Preserve the custom atlas, cream work-order cards with effect diagrams, engineer hardhat/marker and contextual build HUD. Latest balance specification and measurements are docs/balance.md, superseding earlier numerical targets. Latest micro polish/QA status is docs/micro-juice.md (rigid armor response replaces squash); earlier polish/QA status is docs/polish-qa.md, refining docs/final-spec.md; both take precedence over docs/game-design.md and docs/engagement-design.md. Preserve helper drones and magnet fever. Implement and verify one stage at a time.

## Stack and constraints
- Vite + TypeScript + vanilla Canvas. No game engines or external CDN fonts/scripts.
- Target production bundle below 3 MB. User explicitly supplied main/boss music: local MP3 tracks in public/audio are permitted and supersede the old procedural-only music rule. SFX remain procedural Web Audio in src/audio/sfx.ts; no remote audio dependencies. Latest audio behavior/verification: docs/audio-buffer.md (supersedes docs/audio.md).
- Wrap localStorage access in try/catch.
- Support desktop WASD/arrow keys and a dynamic touch joystick; responsive portrait and landscape views. Draft cards support click, tap and 1/2/3 keys.

## Architecture
- Preallocate pools for enemies, projectiles, scrap, floating numbers, and particles in src/core/pool.ts. No per-frame array allocation or filter in the simulation/render loop.
- Fixed 60 Hz simulation, rendering through requestAnimationFrame.
- Put balance values, wave formulas, evolution thresholds, turret stats, pad costs and the RunModifiers interface in src/config/balance.ts. Put all 12 card definitions, rarity weights, stack caps and conditions in src/config/cards.ts.
- Pad cost: floor(baseCost * 1.35 ** level); turret bases 15/25/25/40. Wave count: floor(8 + wave * 3.5). Enemy HP grows 1.18 per wave through W5, then 1.22. Boss every fifth wave; W5 reference HP4517 targets 20-25s with two Lv3 Gatlings and the basic player. Normal level transitions multiply damage by 1.22; Lv3/Lv6 transitions by 1.6. Gatling divides volley damage across visible barrels.
- Clear input and pause when focus is lost. Avoid catch-up bursts after returning.
- Decals and piercing-bullet hit masks are preallocated. Hit-stop is a presentation clock pause; fixed simulation dt remains 1/60. Clamp canvas backing-store DPI with the pixel budget to control GPU memory.
- Visual skill: `.agents/skills/volt-outpost-visuals/SKILL.md`, mirrored at `.claude/skills/volt-outpost-visuals/SKILL.md`. Keep both files identical. `npm run qa:visual` captures seeded DEV-only scenes at DPR2; `npm run qa:visual:install` provisions workspace-local ignored Chromium. Verify all screenshots visually and consult docs/visual-qa.md. QA snapshots freeze intentionally and are not FPS benchmarks.
- Latest visual specification and measurements are in docs/visual-juice.md, superseding older polish notes. Static world art is cached once in rendering/background.ts; only gates/drills stay dynamic. Neon uses an atlas and additive passes, not per-object shadowBlur/gradients. WorkshopArt builds the 1024x640 illustrated unit atlas and white masks only once; Path2D/material gradients stay out of the render loop. Card art is generated once per card, outside combat updates. Trail/casing/number/decal pools remain bounded. Critical numbers may replace normal damage numbers when saturated.
- Hit flash is 60ms with preserved interior form (so clustered bosses remain readable), boss/evolution hit-stop 50ms, core danger cue 250ms. Scorch marks fade from alpha 0.35 to zero over 4s. Respect reduced-motion preferences.
- Scrap uses the yellow/orange palette in balance.ts (gold core, orange halo/trail, warm pickup text/sparkles), distinct from lime combat machinery. Gold 5x starts W3; violet 20x starts W6. Increase grade value rather than object count. Keep resource VFX pooled and avoid per-frame gradients.
- First build targets <15s, first draft 25-30s, first evolution W3. All turret upgrades use the same 1.35 cost curve. Deposit only while standing still on a pad. Early waves have spaced spawn schedules. Do not silently turn timing tests into human retention claims.

## Evolution and card rules
- Evolution thresholds are Lv.3 and Lv.6, with distinct turret silhouettes in src/entities/turret.ts. Trigger a gold ring, EVOLVED text, 0.15-second slow-motion request and procedural fanfare at each threshold.
- Gatling: 1/2/4 barrels; only every fifth individual round explodes at final tier.
- Tesla: 2/4/6 chain targets; 2.5x damage against slowed/frozen enemies at final tier.
- Cryo: 35%/50% slow, increasing range, final-tier 0.5s freeze and sustained frost field.
- Railgun: thin piercing beam, wider knockback beam, final lingering plasma damage line.
- Weighted drafts draw three unique eligible cards; capped or currently unusable synergy cards are excluded. Unlimited common scrap/magnet/core cards prevent exhaustion.
- Store run modifiers centrally and apply them to real damage, movement, range, pickup and drone/drill rewards. Preserve fractional scrap bonuses rather than rounding every small pickup down.
- Freeze all simulation timers during drafts and pause. Clear input at entry and selection. Selecting one card is idempotent and resumes a three-second countdown.
- On game reset clear waves, drafts, cards, fields, expansion, drill stock and all temporary modifiers.

## Later stages
- Steps 1-3 implemented: movement/combat, magnetic scrap, construction, four evolving turrets, helper drones, magnet fever, normal/runner/tank/boss waves, 12-card drafts, expansion after waves 3/6, drills, procedural audio and mute. Verify through npm test and npm run build.
- Step 4 code is implemented: PokiClient handles init/loading/gameplay events, rewarded/commercial breaks, input/audio/simulation blocking and 120s commercial cooldown. Development mocks are explicitly labelled DEV MOCK; ordinary production builds disable ads; only build:poki loads the official SDK URL. Real hosted SDK/Inspector validation remains pending. Never grant a reward on failed/cancelled ads.
- Rewards: one reroll per draft, boss-only take-all, 180s double scrap, once-per-run emergency full repair/shield below 30% HP. Respect focus/manual pause when returning from an ad; do not auto-unpause a background tab. Suppress back-to-back commercials after rewarded ads.
- AudioEngine shares one AudioContext and compressor: BGM bus 0.35 -> lowpass -> compressor -> master 0.70; SFX bus 0.80 -> compressor. Relative MP3 fetch/decode buffers loop through AudioBufferSourceNodes, with 1.5s main/boss crossfades. No HTMLAudioElements. Card/manual pause filters BGM to 600Hz in 250ms; reopen 20kHz in 200ms. Blur/hidden/ads stop sources and mute output; manual pause keeps filtered BGM. Persist userMuted separately from systemMuted with guarded localStorage; HUD/M toggles it. Never override user mute on system recovery. Preserve 24 SFX voices/50-60ms throttles. Full stereo buffer PCM uses about 130MiB; do not claim phone certification from Chromium tests. See docs/audio-buffer.md.
- npm test checks 65 cases. npm run qa:balance reports a deterministic free-card purchase route; --no-cards on scripts/balance-report.mjs provides a control. npm run qa:soak performs a synthetic 15-clear simulation with memory/pool/accounting measurements. Local browser samples measured 60fps at 100 enemies/320+ bullets; this is not a real smartphone or Chrome GC certification. Backquote toggles the development-only balance HUD with estimated DPS, rolling scrap/min, pool counts, FPS and four cheat buttons. ?qa=juice, FrameMetrics and balance cheat controls must stay out of production.
- Golden pods/barrels, permanent chips, six loadouts, ad revival and other engagement proposals remain future work after the latest staged spec.
- External network requests are prohibited for game assets. The production Poki SDK is a documented platform exception; a zero-request SDK mock cannot establish production integration compliance.
- Verify actual Poki requirements against official documentation before shipping; supplied retention and revenue claims are hypotheses.
