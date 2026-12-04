# Font notices

Native commerce dependencies: AdMob Capacitor plugin 8.0.1 (MIT, copyright Capacitor Community; local cancellation correction distributed in `scripts/patch-admob.mjs`), Native Purchases 8.11.2 (MPL 2.0, unmodified). Complete notices ship at `licenses/AdMob-plugin-MIT.txt` and `licenses/NativePurchases-MPL-2.0.txt`. Corresponding Native Purchases source is available at https://www.npmjs.com/package/@capgo/native-purchases/v/8.11.2 and https://github.com/Cap-go/capacitor-native-purchases . Google native SDK/UMP licenses and privacy manifests must also be verified in the final Xcode Archive; no SDK binary is redistributed by the web build.

The locally bundled font subsets are licensed under SIL Open Font License 1.1. No font is sold independently. Complete original license files are in `licenses/fonts/`; all copyright notices plus the complete shared license ship offline at `fonts/LICENSES.txt`.

| Typeface | Authoritative source | License |
| --- | --- | --- |
| Inter | https://github.com/google/fonts/tree/main/ofl/inter | `licenses/fonts/Inter-OFL.txt` |
| Noto Sans KR | https://github.com/google/fonts/tree/main/ofl/notosanskr | `licenses/fonts/NotoSansKR-OFL.txt` |
| Noto Sans JP | https://github.com/google/fonts/tree/main/ofl/notosansjp | `licenses/fonts/NotoSansJP-OFL.txt` |
| Noto Sans SC | https://github.com/google/fonts/tree/main/ofl/notosanssc | `licenses/fonts/NotoSansSC-OFL.txt` |
| Noto Sans TC | https://github.com/google/fonts/tree/main/ofl/notosanstc | `licenses/fonts/NotoSansTC-OFL.txt` |
| Noto Sans Thai | https://github.com/google/fonts/tree/main/ofl/notosansthai | `licenses/fonts/NotoSansThai-OFL.txt` |
| Noto Sans Devanagari | https://github.com/google/fonts/tree/main/ofl/notosansdevanagari | `licenses/fonts/NotoSansDevanagari-OFL.txt` |

Fonts and license texts were acquired from the official Google Fonts distribution. `licenses/fonts/manifest.json` pins the exact original/output SHA-256 and retained Unicode repertoire. Modified internal family/PostScript names use a Volt prefix, and original copyright/license records remain intact. CSS aliases identify the actual Inter/Noto typefaces. The previous Fredoka/Nunito/Jua/M PLUS/Resource Han/Huninn experiment is no longer adopted or bundled.
