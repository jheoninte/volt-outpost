"""Offline font build. Install fonttools[woff] and supply official originals in .qa/font-sources.
Never run during game/build startup. Sources, hashes and coverage are recorded in manifest.json.
"""
from pathlib import Path
import hashlib
import json
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / '.qa/font-sources'
OUT = ROOT / 'assets/fonts'
OUT.mkdir(parents=True, exist_ok=True)
data = json.loads((SOURCE / 'catalog.json').read_text(encoding='utf-8'))
fonts = [
 ('latin','Inter','inter','Inter%5Bopsz,wght%5D.ttf',650),
 ('ko','NotoSansKR','notosanskr','NotoSansKR%5Bwght%5D.ttf',600),
 ('ja','NotoSansJP','notosansjp','NotoSansJP%5Bwght%5D.ttf',600),
 ('sc','NotoSansSC','notosanssc','NotoSansSC%5Bwght%5D.ttf',600),
 ('tc','NotoSansTC','notosanstc','NotoSansTC%5Bwght%5D.ttf',600),
 ('thai','NotoSansThai','notosansthai','NotoSansThai%5Bwdth,wght%5D.ttf',600),
 ('deva','NotoSansDevanagari','notosansdevanagari','NotoSansDevanagari%5Bwdth,wght%5D.ttf',600),
]
manifest = []
for role, name, folder, remote, weight in fonts:
    url = f'https://raw.githubusercontent.com/google/fonts/main/ofl/{folder}/{remote}'
    source = SOURCE / (name + '.ttf')
    font = TTFont(source, recalcTimestamp=False)
    original_cmap = set(font.getBestCmap())
    text = ''.join(''.join(data['CATALOG'][loc].values()) + native for loc, native, script in data['LANGUAGES'] if script == role)
    # The language picker displays native names before a language has been selected.
    text += ''.join(native for loc,native,script in data['LANGUAGES'] if script == role)
    if role == 'latin':
        text = ''.join(''.join(v.values()) for v in data['CATALOG'].values())
        text += ''.join(native for loc,native,script in data['LANGUAGES'])
    chars = set(map(ord,text))
    if role == 'latin':
        wanted = {c for c in chars if c <= 0x052f or 0x1e00 <= c <= 0x1eff or 0x2000 <= c <= 0x206f} | set(range(32,127))
    else:
        wanted = {c for c in chars if c > 0x024f}
    axes = {'wght':weight}
    options = subset.Options()
    options.flavor = 'woff2'
    options.layout_features = ['*']  # Keep Indic/Thai shaping, positioning and contextual forms.
    options.name_IDs = ['*']
    # Subsets get distinct family/PostScript names, preserving original copyright/license.
    sub = subset.Subsetter(options=options)
    sub.populate(unicodes=wanted)
    sub.subset(font)
    if 'fvar' in font:
        supported = {a.axisTag for a in font['fvar'].axes}
        axes = {k: v for k, v in axes.items() if k in supported}
        # Pin any additional axis at its default, avoiding unused variable tables.
        axes = {a.axisTag: axes.get(a.axisTag, a.defaultValue) for a in font['fvar'].axes}
        instantiateVariableFont(font, axes, inplace=True)
    family = 'Volt ' + name
    for record in font['name'].names:
        if record.nameID in (1, 3, 4, 6, 16, 17):
            value = family.replace(' ', '-') if record.nameID == 6 else family
            record.string = value.encode(record.getEncoding(), errors='replace')
    font.flavor = 'woff2'
    output = OUT / f'{role}.woff2'
    font.save(output)
    coverage = sorted(font.getBestCmap())
    manifest.append(dict(role=role, file=output.name, source=url,
        sourceSha256=hashlib.sha256(source.read_bytes()).hexdigest(),
        sha256=hashlib.sha256(output.read_bytes()).hexdigest(), bytes=output.stat().st_size,
        axes=axes, codepoints=coverage,
        unavailableInOriginal=sorted(wanted-original_cmap)))
(ROOT / 'licenses/fonts/manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
print('Bundled fonts:', sum(f['bytes'] for f in manifest), 'bytes')
for f in manifest:
    print(f['role'], f['bytes'], len(f['codepoints']), 'glyphs')
