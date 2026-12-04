import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
process.env.PLAYWRIGHT_BROWSERS_PATH ??= path.resolve('.qa/browsers');
const { chromium } = await import('playwright');
const base = process.env.QA_URL || 'http://127.0.0.1:5173/';
if (!['localhost','127.0.0.1'].includes(new URL(base).hostname)) throw Error('Loopback QA only');
const out = '.visual-qa/campaign'; await fs.mkdir(out,{recursive:true});
const browser = await chromium.launch({headless:true,channel:'chromium'});
const errors=[],checks=[];
try {
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 await context.addInitScript(()=>localStorage.setItem('volt-language','ko'));
 const page=await context.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
 await page.route('**/*.woff2',async route=>{await new Promise(resolve=>setTimeout(resolve,700));await route.continue();});
 await page.goto(base,{waitUntil:'domcontentloaded'});
 await page.locator('#title-screen img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));
 await page.screenshot({path:`${out}/title-portrait.png`});
 await page.waitForFunction(()=>document.body.dataset.screen==='home');
 await page.unroute('**/*.woff2');
 await page.screenshot({path:`${out}/home-portrait.png`});
 const idle=await page.evaluate(()=>window.__campaignQa.game.elapsed);
 await page.waitForTimeout(200);assert.equal(await page.evaluate(()=>window.__campaignQa.game.elapsed),idle);
 checks.push('Home freezes simulation');
 await page.locator('#home-stage-select').click();
 assert.equal(await page.locator('.stage-option:disabled').count(),5);
 await page.screenshot({path:`${out}/stage-select.png`});
 await page.locator('#stage-dialog [data-close]').click();
 await page.locator('#home-guide').click();await page.locator('#home-settings-dialog [data-close]').click();
 await page.locator('#home-start').click();
 await page.waitForFunction(()=>document.body.dataset.screen==='playing');
 await page.screenshot({path:`${out}/combat-portrait.png`});
 const moved=await page.evaluate(()=>new Promise(resolve=>setTimeout(()=>resolve(window.__campaignQa.game.elapsed),150)));
 assert.ok(moved>0);checks.push('Deployment starts actual simulation');
 for (const key of ['ArrowLeft','KeyA','ArrowRight','KeyD']) { await page.keyboard.down(key);await page.waitForTimeout(80);await page.keyboard.up(key); }
 async function clearWave(){
  await page.evaluate(()=>{const g=window.__campaignQa.game;g.enemies.clear();g.bullets.clear();g.wave.spawned=g.wave.count;g.wave.phase='loot';g.wave.lootClock=0;});
  await page.waitForFunction(()=>window.__campaignQa.game.draft.active||document.body.dataset.screen==='victory');
 }
 async function pick(){await page.locator('.perk-card').first().click();await page.waitForFunction(()=>!window.__campaignQa.game.draft.active);}
 for(let i=1;i<=3;i++){await clearWave();await pick();}
 await page.waitForFunction(()=>document.body.dataset.screen==='segment');
 assert.equal(await page.evaluate(()=>window.__campaignQa.progress.checkpoint.state.wave),4);
 await page.screenshot({path:`${out}/segment-portrait.png`});checks.push('W3 card applies once, checkpoint begins W4');
 await page.locator('#campaign-home').click();
 assert.match(await page.locator('#home-start-label').textContent(),/이어/);
 await page.reload();await page.waitForFunction(()=>document.body.dataset.screen==='home');
 await page.locator('#home-start').click();
 assert.equal(await page.evaluate(()=>window.__campaignQa.game.wave.number),4);
 checks.push('Reload resumes persisted sector');
 const cp=await page.evaluate(()=>({wallet:window.__campaignQa.progress.checkpoint.state.values.wallet,level:window.__campaignQa.progress.checkpoint.state.pads[0].level}));
 await page.evaluate(()=>{const g=window.__campaignQa.game;g.wallet=999;g.pads[0].level=6;g.coreHp=0;g.gameOver=true;window.__campaignQa.defeat();});
 await page.screenshot({path:`${out}/defeat-portrait.png`});
 await page.locator('#campaign-continue').click();
 assert.deepEqual(await page.evaluate(()=>({wallet:window.__campaignQa.game.wallet,level:window.__campaignQa.game.pads[0].level})),cp);
 checks.push('Defeat retry restores sector investment');
 for(let i=4;i<=6;i++){await clearWave();await pick();}
 await page.waitForFunction(()=>document.body.dataset.screen==='segment');
 assert.equal(await page.evaluate(()=>window.__campaignQa.progress.checkpoint.state.wave),7);
 await page.locator('#campaign-continue').click();
 for(let i=7;i<=10;i++){await clearWave();if(i<10)await pick();}
 await page.waitForFunction(()=>document.body.dataset.screen==='victory');
 await page.screenshot({path:`${out}/victory-portrait.png`});
 assert.equal(await page.evaluate(()=>window.__campaignQa.progress.unlocked),1);
 assert.equal(await page.evaluate(()=>window.__campaignQa.progress.checkpoint),null);
 checks.push('W10 ends operation, unlocks next stage, clears checkpoint');
 await page.locator('#campaign-continue').click();
 assert.equal(await page.evaluate(()=>window.__campaignQa.game.campaignStage),1);
 assert.equal(await page.evaluate(()=>window.__campaignQa.game.wave.number),1);
 await page.locator('#pause').click();await page.locator('#pause-home').click();
 assert.equal(await page.evaluate(()=>document.body.dataset.screen),'home');checks.push('Next stage and pause-to-home work');
 for(const [name,width,height] of [['home-desktop',1280,720],['home-small',320,568],['home-landscape',844,390],['home-tablet',768,1024]]){
   await page.setViewportSize({width,height});await page.waitForTimeout(100);
   const box=await page.locator('#home-start').boundingBox();assert.ok(box.y>=0&&box.y+box.height<=height&&box.x>=0&&box.x+box.width<=width,name);
   assert.equal(await page.evaluate(()=>document.querySelector('#home-screen').scrollWidth>innerWidth),false,name);
   await page.screenshot({path:`${out}/${name}.png`});
 }
 checks.push('Primary button stays in bounds: 320px, portrait, landscape, desktop, tablet');
 await context.close();
 // Storage denial must allow boot/play without claiming a durable save.
 const denied=await browser.newContext();await denied.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw Error('denied');}}));
 const deniedPage=await denied.newPage();deniedPage.on('pageerror',e=>errors.push(e.message));
 await deniedPage.goto(base);await deniedPage.waitForFunction(()=>document.body.dataset.screen==='home');
 assert.match(await deniedPage.locator('#home-save-note').textContent(),/Storage unavailable|저장 공간/);
 await deniedPage.locator('#home-start').click();await deniedPage.waitForFunction(()=>document.body.dataset.screen==='playing');
 checks.push('Denied storage still allows session gameplay');await denied.close();
 assert.equal(errors.length,0,errors.join('\n'));
 console.log(JSON.stringify({checks,errors,note:'Injected wave clears verify transitions, not organic difficulty or retention.'},null,2));
 await fs.writeFile(`${out}/report.json`,JSON.stringify({checks,errors},null,2));
}finally{await browser.close();}
