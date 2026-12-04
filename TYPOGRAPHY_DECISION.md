# VOLT OUTPOST — 19-language typography

2026-12-03. The latest user request replaces the earlier rounded-font experiment and build-time language packs. In-game text now switches at runtime among 19 complete locale dictionaries.

| Script / language | Adopted font |
| --- | --- |
| English and Latin/Cyrillic UI | Inter 650 |
| Korean | Noto Sans KR 600 |
| Japanese | Noto Sans JP 600 |
| Simplified Chinese | Noto Sans SC 600 |
| Traditional Chinese | Noto Sans TC 600 |
| Thai | Noto Sans Thai 600 |
| Hindi | Noto Sans Devanagari 600 |

The Inter face remains first for Latin/numbers. The active language supplies its script face in both DOM and Canvas. All script faces are bundled locally; there is no CDN, remote font service or separate language-build requirement. Native names in the picker use their own script fonts. Complex-script OpenType features are retained for Hindi and Thai. Weight instances are pinned, with no synthetic bold/italic.

`src/typography.css` centralizes Heading, Info, Numeric and Emphasis roles. HUD counters use tabular numbers; body copy has no outline and phone card descriptions remain 13px with generous line spacing. Combat popups retain round-join dark outlines and pooled motion. Canvas imports live family bindings so already-visible event text follows language changes. The stationary map stencil is decorative world art.

`assets/fonts/` contains only the seven adopted WOFF2 subsets (221,200 bytes total). Official source files stay ignored in `.qa/font-sources/`. `licenses/fonts/manifest.json` records source/output hashes, pinned axes and exact codepoints. Full original licenses are in `licenses/fonts/`, and the combined complete OFL notice ships at `fonts/LICENSES.txt`. See `THIRD_PARTY_LICENSES.md`.

To regenerate: acquire the exact official originals listed in `scripts/subset-fonts.py`, run `node scripts/export-font-corpus.mjs`, then run `python scripts/subset-fonts.py` with fontTools/Brotli installed. The corpus comes from every localized string and native language name in `src/i18n/catalog.ts`. All shaping features and required glyph closures are preserved. These are UI subsets, not full dictionaries for user-generated chat or arbitrary names. Regenerate and verify glyph coverage whenever text changes.

`loadTypography()` explicitly loads the active Canvas/script faces and bounds the startup wait at 2.5 seconds. Rendering falls back safely on a font failure and picks up a late face naturally. Normal builds require no Python or font downloads.

## Scope and package budget

All 19 supported languages, 109 keys each, are actual UI translations. The old font-pack-only environment variable was removed. See `docs/localization.md` for controls and pause/focus behavior. Brand names, keyboard key names and DEV-only diagnostic labels are not translated.

The offline multilingual package is approximately 3.20 MB, exceeding the former 3,000,000-byte single-locale target by about 200 KB. Local MP3 tracks are preserved. The scoped static package check now enforces a 3,300,000-byte ceiling and records/logs both the old target and measured increase; this is an explicit budget tradeoff for the latest 19-language/font request, not a claim that the old target still passes.

Validation: 107 unit/simulation tests, complete locale-key/placeholder/card-value checks, all seven font hashes/licenses, and real browser menu switching, reload persistence, glyph coverage, text bounds, small-phone selection and pause/focus ownership. Screenshots/reports are in ignored `.visual-qa/localization/`. Translation strings have not received independent native-speaker editorial review. Physical iPhone/WKWebView and VoiceOver validation remain pending.
