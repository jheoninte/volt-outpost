import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
process.env.PLAYWRIGHT_BROWSERS_PATH ??= path.resolve('.qa/browsers');
const {chromium}=await import('playwright');
const base=process.env.QA_URL||'http://127.0.0.1:5182/';
assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname));
await fs.mkdir('.qa/commercial',{recursive:true});
const browser=await chromium.launch({channel:'chromium'}),checks=[],errors=[];
try {
 for(const [name,width,height,top,bottom] of [['small',320,568,0,0],['notch',390,844,59,34]]){
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await context.addInitScript(()=>localStorage.setItem('volt-language','ko'));
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base);await page.waitForFunction(()=>document.body.dataset.screen==='home');
  await page.evaluate(({top,bottom})=>{document.body.style.setProperty('--device-top',top+'px');document.body.style.setProperty('--device-bottom',bottom+'px');},{top,bottom});
  for(const [state,action,selector] of [
   ['home',null,'#home-settings,#home-start,#home-guide'],
   ['settings',()=>page.locator('#home-settings').tap(),'#home-settings-dialog'],
   ['stages',async()=>{await page.locator('#home-settings-dialog [data-close]').tap();await page.locator('#home-stage-select').tap();},'#stage-dialog']
  ]){
   if(action)await action();
   const boxes=await page.locator(selector).evaluateAll(es=>es.map(e=>({id:e.id,rect:e.getBoundingClientRect().toJSON()})));
   for(const {id,rect:r} of boxes){assert.ok(r.top>=top&&r.bottom<=height-bottom,`${name}/${id} outside safe vertical area`);assert.ok(r.left>=0&&r.right<=width,`${name}/${id} horizontal overflow`);assert.ok(r.height>=44,`${name}/${id} touch height`);}
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await page.screenshot({path:`.qa/commercial/${name}-${state}.png`});checks.push({name,state,boxes});
  }
  await context.close();
 }
 assert.deepEqual(errors,[]);
 await fs.writeFile('.qa/commercial/screens.json',JSON.stringify({checks,errors,scope:'Chromium inset-token emulation; not physical iPhone safe-area certification.'},null,2));
 console.log('Small-screen and emulated notch bounds passed: home, settings, stage selection.');
} finally {await browser.close();}
