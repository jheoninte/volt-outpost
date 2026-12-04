import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import ts from 'typescript';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..',import.meta.url));
const out = path.join(root,'.visual-qa/localization'); await fs.mkdir(out,{recursive:true});
const js = ts.transpileModule(await fs.readFile(path.join(root,'src/i18n/catalog.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
await fs.writeFile(path.join(root,'.qa/catalog-localization.mjs'),js);
const {LANGUAGES,CATALOG} = await import(pathToFileURL(path.join(root,'.qa/catalog-localization.mjs')).href+'?'+Date.now());
const manifest = JSON.parse(await fs.readFile(path.join(root,'licenses/fonts/manifest.json'),'utf8'));
const fonts = {latin:'Inter',ko:'Noto Sans KR',ja:'Noto Sans JP',sc:'Noto Sans SC',tc:'Noto Sans TC',thai:'Noto Sans Thai',deva:'Noto Sans Devanagari'};
for (const [locale,native,script] of LANGUAGES) {
  const coverage = new Set([...manifest.find(f=>f.role==='latin').codepoints,...manifest.find(f=>f.role===script).codepoints]);
  for (const char of native+Object.values(CATALOG[locale]).join('')) assert(coverage.has(char.codePointAt(0)) || /\s/u.test(char),`${locale}: uncovered ${char}`);
}
process.env.PLAYWRIGHT_BROWSERS_PATH ??= path.join(root,'.qa/browsers');
const {chromium} = await import('playwright');
const server = await createServer({root,mode:'ios',server:{host:'127.0.0.1',port:0,watch:null}}); await server.listen();
const base = server.resolvedUrls.local[0], errors=[], results=[];
let browser;
try {
  browser=await chromium.launch();
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'en-US'});
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('requestfailed',r=>errors.push(r.url()));
  await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.origin!==new URL(base).origin&&!['data:','blob:'].includes(u.protocol)){errors.push(`External ${u}`);return route.abort();}
    return route.continue();
  });
  await page.goto(`${base}?qaScene=cards`); await page.waitForFunction(()=>document.querySelector('#game').dataset.qaReady==='cards');
  for (const [locale,native,script] of LANGUAGES) {
    await page.locator('#language').tap(); assert(await page.locator('#language-dialog').isVisible());
    assert.equal(await page.locator('#language-options button').count(),19);
    await page.locator(`[data-locale="${locale}"]`).tap();
    await page.evaluate(()=>document.fonts.ready);
    assert.equal(await page.locator('html').getAttribute('lang'),locale);
    assert.equal(await page.locator('#language-title').textContent(),CATALOG[locale].languageTitle);
    assert.equal(await page.locator('#draft-title').textContent(),CATALOG[locale].draftTitle);
    assert.equal(await page.locator('.perk-card>strong').first().textContent(),CATALOG[locale]['card.scrap']);
    assert.equal(await page.evaluate(()=>localStorage.getItem('volt-language')),locale);
    if(locale==='ko')await page.screenshot({path:path.join(out,'language-menu.png')});
    await page.locator('#language-close').tap();
    assert.equal(await page.locator('#overlay').isVisible(),false,'Closing picker resumes its original unpaused state');
    const loaded=await page.evaluate(async({face,native})=>(await document.fonts.load(`600 16px "${face}"`,native)).length,{face:fonts[script],native});
    assert(loaded>0,`${locale}: font not loaded`);
    const bounds=await page.evaluate(()=>{
      const text=[...document.querySelectorAll('.card-description,.perk-card>strong,.card-metric,#draft-title,.draft-subtitle')];
      return {overflow:document.documentElement.scrollWidth>innerWidth,
        clipped:text.filter(e=>e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+2).map(e=>e.className||e.id)};
    });
    assert(!bounds.overflow,`${locale}: horizontal overflow`); assert.deepEqual(bounds.clipped,[],`${locale}: text clipped`);
    await page.screenshot({path:path.join(out,`${locale}-cards.png`)});
    await page.locator('.perk-card').last().scrollIntoViewIfNeeded();
    await page.reload(); await page.waitForFunction(()=>document.querySelector('#game').dataset.qaReady==='cards');
    assert.equal(await page.locator('html').getAttribute('lang'),locale,`${locale}: reload lost selection`);
    results.push({locale,script,loaded:true,persisted:true,...bounds});
    console.log(`Localized UI: ${locale}`);
  }
  // Smallest phone: picker remains scrollable and its selected native label accessible.
  await page.setViewportSize({width:320,height:568}); await page.locator('#language').tap();
  await page.locator('[data-locale="hi"]').tap(); await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:path.join(out,'small-picker.png')});
  await page.locator('#language-close').tap(); await page.locator('.perk-card').last().scrollIntoViewIfNeeded();
  await page.screenshot({path:path.join(out,'small-hindi-cards.png')});
  await page.locator('.perk-card').last().tap(); await page.waitForFunction(()=>document.querySelector('#draft').hidden);

  // Runtime pause ownership: starting from pause/blur may never auto-unpause.
  await page.goto(base); await page.waitForFunction(()=>document.querySelector('#time').textContent!=='00:00');
  await page.locator('#pause').tap(); await page.locator('#language-settings').tap();
  const frozen=await page.locator('#time').textContent();
  await page.waitForTimeout(500); assert.equal(await page.locator('#time').textContent(),frozen);
  await page.locator('[data-locale="de"]').tap(); await page.keyboard.press('Escape');
  assert(await page.locator('#overlay').isVisible(),'Existing manual pause must be retained');
  await page.locator('#resume').tap(); await page.locator('#language').tap();
  await page.evaluate(()=>{window.dispatchEvent(new Event('blur'));window.dispatchEvent(new Event('focus'));});
  await page.locator('#language-close').tap(); assert(await page.locator('#overlay').isVisible(),'Blur during picker must retain pause');
  await page.locator('#resume').tap();
  await page.waitForFunction(previous=>document.querySelector('#time').textContent!==previous,frozen);
  assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(out,'report.json'),JSON.stringify({results,errors,pauseOwnership:true,smallPhoneTouchSelection:true},null,2));
  console.log('PASS: 19 locales, complete glyphs, persistence, draft selection, pause/focus ownership, offline requests');
} finally {await browser?.close();await server.close();}
