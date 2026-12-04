import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
process.env.PLAYWRIGHT_BROWSERS_PATH??=path.resolve('.qa/browsers');
const {chromium}=await import('playwright');
const base=process.env.QA_URL||'http://127.0.0.1:5182/';
if(!['localhost','127.0.0.1'].includes(new URL(base).hostname))throw Error('Loopback only');
const out='.visual-qa/combat-polish';await fs.mkdir(out,{recursive:true});
const errors=[],checks=[];const browser=await chromium.launch({headless:true,channel:'chromium'});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 await context.addInitScript(()=>localStorage.setItem('volt-language','ko'));
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(base);await page.waitForFunction(()=>document.body.dataset.screen==='home');await page.locator('#home-start').tap();await page.bringToFront();await page.waitForFunction(()=>window.__campaignQa.game.elapsed>.25);
 for(const key of ['ArrowLeft','KeyA']){const x=await page.evaluate(()=>window.__campaignQa.game.player.x);await page.keyboard.down(key);await page.waitForTimeout(140);await page.keyboard.up(key);assert.ok(await page.evaluate(()=>window.__campaignQa.game.player.x)<x-10,key);}
 const x=await page.evaluate(()=>window.__campaignQa.game.player.x);
 const cdp=await context.newCDPSession(page);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:110,y:540}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:175,y:540}]});await page.waitForTimeout(160);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 assert.ok(await page.evaluate(()=>window.__campaignQa.game.player.x)>x+10);checks.push('Real 140ms arrow/WASD and touchscreen drag move the mech');
 async function empScene(){
  await page.evaluate(()=>{
   const q=window.__campaignQa,g=q.game;q.freeze(true);g.reset();g.campaignStage=0;g.wave.number=4;g.expansionStage=1;g.wave.phase='combat';g.wave.spawned=g.wave.count;
   g.coreHp=180;g.player.x=820;g.player.y=820;
   for(let i=0;i<4;i++){g.pads[i].level=i===0?3:1;g.pads[i].cooldown=999;}g.builtCount=4;
   g.spawn('disruptor',-1,900,720);const emp=g.enemies.items.find(e=>e.active);emp.hp=emp.maxHp=1000;emp.speed=0;emp.charging=true;emp.charge=.9;emp.empTarget=1;
   g.spawn('normal',-1,780,820);const normal=g.enemies.items.find(e=>e.active&&e.kind==='normal');normal.speed=0;normal.hp=normal.maxHp=1000;
   g.spawn('shielded',-1,730,690);
   g.update(1/60,0,0);g.wave.warnings[1]=.8;q.refresh();
  });
  await page.waitForTimeout(80);
 }
 await empScene();
 for(const [name,width,height]of[['emp-portrait',390,844],['emp-desktop',1280,720],['emp-landscape',844,390],['emp-small',320,568]]){
  await page.setViewportSize({width,height});await page.waitForTimeout(70);
  const overlaps=await page.evaluate(()=>{const a=document.querySelector('#stage-progress').getBoundingClientRect(),b=document.querySelector('.core-row').getBoundingClientRect();return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;});
  assert.equal(overlaps,false,`${name}: campaign label overlaps core health`);
  await page.screenshot({path:`${out}/${name}.png`});
 }
 await page.setViewportSize({width:390,height:844});
 assert.equal(await page.evaluate(()=>window.__campaignQa.game.player.interceptTarget>=0),true);
 await page.evaluate(()=>window.__campaignQa.freeze(false));
 await page.waitForFunction(()=>window.__campaignQa.game.enemies.items.some(e=>e.active&&e.kind==='disruptor'&&e.empCooldown>0));
 await page.evaluate(()=>window.__campaignQa.freeze(true));
 assert.equal(await page.evaluate(()=>window.__campaignQa.game.pads[1].disabled),0);checks.push('Mixed-mob EMP is targeted and a real simulated bullet interrupts before turret disable');
 await page.screenshot({path:`${out}/emp-interrupted.png`});
 await page.evaluate(()=>{const q=window.__campaignQa,g=q.game;g.enemies.clear();g.numbers.clear();g.wave.reset();g.wave.number=4;g.wave.countdown=1.5;g.wave.update(0,0,()=>true);q.refresh();});
 await page.waitForTimeout(80);await page.screenshot({path:`${out}/packet-warning.png`});
 assert.ok(await page.evaluate(()=>window.__campaignQa.game.wave.warnings.some(x=>x>0)));checks.push('Incoming packet has a countdown warning before any spawn');
 await page.evaluate(()=>{const q=window.__campaignQa,g=q.game;g.wave.number=3;g.wave.phase='draft';g.draft.open(()=>true);g.draft.choices[0]=3;g.draft.choices[1]=7;g.draft.choices[2]=10;g.draft.revision++;q.refresh();});
 await page.locator('#draft').waitFor({state:'visible'});await page.locator('.card-art').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));
 await page.screenshot({path:`${out}/next-threat-card.png`});assert.match(await page.locator('.draft-subtitle').textContent(),/EMP/);checks.push('Draft announces the next EMP threat and its counter');
 await page.evaluate(()=>{const q=window.__campaignQa,g=q.game;g.draft.active=false;g.coreHp=0;g.gameOver=true;g.lastCoreThreat='runner';g.spawn('boss',-1,800,670);const b=g.enemies.items.find(e=>e.active&&e.kind==='boss');b.hp=b.maxHp*.14;q.defeat();});
 await page.screenshot({path:`${out}/defeat-reason.png`});assert.match(await page.locator('#campaign-result-description').textContent(),/러너.*14%/);checks.push('Defeat shows actual last-hit kind and remaining boss health');
 for(let repeat=0;repeat<2;repeat++){
  await page.locator('#campaign-continue').click();await page.evaluate(()=>window.__campaignQa.freeze(false));
  assert.equal(await page.evaluate(()=>window.__campaignQa.game.player.interceptTarget),-1);
  assert.equal(await page.evaluate(()=>window.__campaignQa.game.gameOver),false);
  if(repeat===0)await page.evaluate(()=>{const q=window.__campaignQa;q.game.gameOver=true;q.game.coreHp=0;q.defeat();});
 }
 checks.push('Two retries clear stale EMP target, enemies and defeat state');
 await context.close();assert.equal(errors.length,0,errors.join('\n'));
 await fs.writeFile(`${out}/report.json`,JSON.stringify({checks,errors,scope:'Actual browser input and isolated state-injection probes. Not human difficulty/fun certification.'},null,2));console.log(JSON.stringify({checks,errors},null,2));
}finally{await browser.close();}
