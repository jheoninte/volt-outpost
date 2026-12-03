import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
process.env.PLAYWRIGHT_BROWSERS_PATH??=path.resolve('.qa/browsers');
const {chromium}=await import('playwright');
const base=new URL(process.env.QA_URL||'http://127.0.0.1:5176/');
if(!['127.0.0.1','localhost'].includes(base.hostname))throw Error('Loopback QA only');
const browser=await chromium.launch({headless:true,channel:'chromium'});
const errors=[],checks=[];
try{
 const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:2});
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base.href);await page.waitForSelector('#balance-debug',{state:'attached'});
 await page.keyboard.press('Backquote');await page.locator('#balance-debug').waitFor({state:'visible'});
 for(const wave of [1,3,5,10]){
  await page.getByRole('button',{name:wave===5?'Wave 5 Boss · T2×2':`Wave ${wave}`,exact:true}).click();
  await page.waitForFunction(wave=>document.querySelector('#balance-debug pre').textContent.startsWith(`WAVE ${wave} `),wave);
  const report=await page.locator('#balance-debug pre').textContent();assert.match(report,/P[1-4]/);
  checks.push({wave,report});
 }
 await page.keyboard.press('Backquote');await page.goto(new URL('?qa=juice',base).href);
 await page.waitForSelector('canvas');
 // Sample actual animation frames; frozen fixture screenshots are not performance evidence.
 await page.waitForTimeout(1000);
 const samples=[];
 for(let i=0;i<2;i++){
   samples.push(await page.evaluate(()=>new Promise(resolve=>{
     const intervals=[];let previous=performance.now(),started=previous;
     function frame(now){intervals.push(now-previous);previous=now;
       if(now-started<4000){requestAnimationFrame(frame);return;}
       const elapsed=now-started;intervals.sort((a,b)=>a-b);
       resolve({rafFps:1000*intervals.length/elapsed,rafP95:intervals[Math.floor(intervals.length*.95)],...document.querySelector('canvas').dataset});
     }requestAnimationFrame(frame);
   })));
 }
 await fs.mkdir('.visual-qa/push-pull-runtime',{recursive:true});
 await fs.writeFile('.visual-qa/push-pull-runtime/report.json',JSON.stringify({checks,samples,errors,limits:'Local desktop headless Chromium only; no real-phone or browser GC certification'},null,2));
 console.log(JSON.stringify({waves:checks.map(x=>x.wave),samples,errors},null,2));
 assert.equal(errors.length,0);assert.ok(samples.every(s=>Number.isFinite(s.rafFps)&&s.rafFps>0));
}finally{await browser.close();}
