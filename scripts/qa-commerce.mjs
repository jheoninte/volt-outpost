import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
process.env.PLAYWRIGHT_BROWSERS_PATH??=path.resolve('.qa/browsers');
const {chromium}=await import('playwright');
const browser=await chromium.launch({channel:'chromium'}),errors=[],checks=[];
await fs.mkdir('.qa/commercial',{recursive:true});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2});
 await context.addInitScript(()=>localStorage.setItem('volt-language','ko'));
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.goto(process.env.QA_URL||'http://127.0.0.1:5182/');await page.waitForFunction(()=>document.body.dataset.screen==='home');
 await page.evaluate(async()=>{
  const state=window.__testStore={owned:false,adCount:0,purchases:0,reward:false};
  await window.__campaignQa.commerce({entitlements:async()=>state.owned?[{productIdentifier:'com.interest.voltoutpost.remove_ads',transactionId:'sandbox-stub'}]:[],price:async()=>'$2.99',purchase:async()=>{state.purchases++;state.owned=true;},restore:async()=>{},initializeAds:async()=>{},prepareAds:async()=>{},privacy:async()=>{},interstitial:async()=>{state.adCount++;return true;},rewarded:async()=>state.reward});
 });
 await page.locator('#home-shop').click();
 await page.screenshot({path:'.qa/commercial/shop-portrait.png'});
 await page.setViewportSize({width:320,height:568});
 await page.screenshot({path:'.qa/commercial/shop-small.png'});
 const bounds=await page.locator('#shop-dialog').boundingBox();assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=320&&bounds.y+bounds.height<=568);
 await page.locator('#shop-buy').click();await page.waitForFunction(()=>document.querySelector('#shop-buy').disabled&&document.querySelector('#shop-status').textContent.includes('적용되었습니다'));
 assert.equal(await page.evaluate(()=>window.__testStore.purchases),1);
 await page.locator('#shop-restore').click();await page.locator('#shop-close').click();
 checks.push('Shop metadata price, purchase application, restore, 320px scrollable dialog (stub port only)');
 await page.locator('#home-start').click();
 async function finish(wave){await page.evaluate(w=>{const q=window.__campaignQa,g=q.game;g.enemies.clear();g.wave.number=w;g.wave.phase='draft';g.draft.open(()=>true);q.refresh();},wave);if(wave!==10){await page.locator('.perk-card').first().click();}await page.waitForFunction(()=>['segment','victory'].includes(document.body.dataset.screen));}
 await finish(3);
 await page.locator('#campaign-reward').click();
 assert.equal(await page.evaluate(()=>window.__campaignQa.progress.checkpoint.state.values.scrapBoost),0,'cancelled ad cannot grant');
 await page.evaluate(()=>{window.__testStore.reward=true;});
 await page.locator('#campaign-reward').click();
 await page.waitForFunction(()=>window.__campaignQa.progress.checkpoint.state.values.scrapBoost===180);
 assert.equal(await page.locator('#campaign-reward').isDisabled(),true);
 await page.screenshot({path:'.qa/commercial/sector-reward.png'});
 await page.setViewportSize({width:844,height:390});
 const buttons=await page.locator('#campaign-continue,#campaign-reward,#campaign-home').evaluateAll(es=>es.map(e=>e.getBoundingClientRect().toJSON()));
 for(let i=0;i<buttons.length;i++)for(let j=i+1;j<buttons.length;j++){const a=buttons[i],b=buttons[j];assert.equal(a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom,false,'Landscape result actions must not overlap');}
 await page.screenshot({path:'.qa/commercial/sector-reward-landscape.png'});
 await page.setViewportSize({width:320,height:568});
 await page.locator('#campaign-result').evaluate(e=>{e.scrollTop=0;});
 assert.ok((await page.locator('#campaign-result-label').boundingBox()).y>=0,'Small result must start within the screen');
 await page.locator('#campaign-continue').click();assert.equal(await page.evaluate(()=>window.__campaignQa.game.scrapBoost>179),true);
 await page.waitForFunction(()=>document.querySelector('#stage-progress').textContent.includes('×2'));
 await page.screenshot({path:'.qa/commercial/boost-active.png'});
 const hud=await page.locator('#stage-progress,#core-health').evaluateAll(es=>es.map(e=>e.getBoundingClientRect().toJSON()));
 assert.equal(hud[0].left<hud[1].right&&hud[1].left<hud[0].right&&hud[0].top<hud[1].bottom&&hud[1].top<hud[0].bottom,false,'Active boost badge must not cover core health');
 await finish(10);
 assert.equal(await page.evaluate(()=>window.__campaignQa.progress.pendingCommercial),true);
 await page.locator('#campaign-home').click();
 // A restore query is used to refresh ownership before testing the next departure.
 await page.locator('#home-shop').click();await page.evaluate(()=>{window.__testStore.owned=false;});await page.locator('#shop-restore').click();await page.locator('#shop-close').click();
 // The just-earned reward must suppress a back-to-back forced break.
 await page.locator('#home-start').click();await page.waitForFunction(()=>document.body.dataset.screen==='playing');
 assert.equal(await page.evaluate(()=>window.__testStore.adCount),0);
 assert.equal(await page.evaluate(()=>window.__campaignQa.progress.pendingCommercial),false);
 checks.push('Segment reward: cancel grants nothing, success persists checkpoint bonus once; recent reward suppresses forced commercial');
 // Reconnect a fresh port with no recent reward and verify the home route does not bypass a pending break.
 await finish(10);await page.locator('#campaign-home').click();
 await page.evaluate(async()=>{const s=window.__testStore;await window.__campaignQa.commerce({entitlements:async()=>[],price:async()=>'$2.99',purchase:async()=>{},restore:async()=>{},initializeAds:async()=>{},prepareAds:async()=>{},privacy:async()=>{},interstitial:async()=>{s.adCount++;return true;},rewarded:async()=>false});});
 await page.locator('#home-start').click();await page.waitForFunction(()=>document.body.dataset.screen==='playing');
 assert.equal(await page.evaluate(()=>window.__testStore.adCount),1);
 assert.equal(await page.evaluate(()=>window.__campaignQa.progress.pendingCommercial),false);
 await page.locator('#pause').click();await page.locator('#pause-home').click();await page.locator('#home-start').click();
 assert.equal(await page.evaluate(()=>window.__testStore.adCount),1,'sector resume must not show another interstitial');
 checks.push('Clear -> home -> deployment shows one pending break; sector resume does not repeat it');
 assert.deepEqual(errors,[]);await fs.writeFile('.qa/commercial/commerce-browser.json',JSON.stringify({checks,errors,scope:'Injected billing/ad port: actual game UI and reward persistence. No native ad impression or Apple purchase.'},null,2));console.log(JSON.stringify({checks,errors},null,2));
 await context.close();
}finally{await browser.close();}
