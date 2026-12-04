import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
process.env.PLAYWRIGHT_BROWSERS_PATH ??= path.resolve('.qa/browsers');
const {chromium}=await import('playwright');
const errors=[],checks=[];
const browser=await chromium.launch({headless:true,channel:'chromium'});
try{
 for(const folder of ['dist','dist-ios']){
  const root=path.resolve(folder);
  const server=createServer(async(req,res)=>{
   try{
    const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const file=path.resolve(root,'.'+(name==='/'?'/index.html':name));
    if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
    const data=await fs.readFile(file);
    const type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.woff2':'font/woff2','.mp3':'audio/mpeg'}[path.extname(file)]||'application/octet-stream';
    res.writeHead(200,{'Content-Type':type});res.end(data);
   }catch{res.writeHead(404).end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try{
   const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
   await context.addInitScript(()=>localStorage.setItem('volt-language','ko'));
   const page=await context.newPage();page.on('pageerror',e=>errors.push(`${folder}: ${e.message}`));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
   await page.goto(`http://127.0.0.1:${server.address().port}/`);
   await page.waitForFunction(()=>document.body.dataset.screen==='home');
   assert.equal(await page.evaluate(()=>typeof window.__campaignQa),'undefined');
   await page.locator('#home-settings').tap();
   await page.locator('#home-sound').tap();assert.equal(await page.locator('#home-sound').getAttribute('aria-pressed'),'false');
   await page.locator('#home-settings-dialog [data-close]').tap();
   await page.locator('#home-start').tap();await page.waitForFunction(()=>document.body.dataset.screen==='playing');
   await page.waitForTimeout(200);
   await page.locator('#pause').tap();await page.locator('#pause-home').waitFor({state:'visible'});
   await page.screenshot({path:`.visual-qa/campaign/pause-${folder}.png`});
   await page.locator('#pause-home').tap();await page.waitForFunction(()=>document.body.dataset.screen==='home');
   await page.reload();await page.waitForFunction(()=>document.body.dataset.screen==='home');
   assert.match(await page.locator('#home-start-label').textContent(),/이어/);
   checks.push(`${folder}: home, sound state, touch start, pause, return, reload, DEV hook absent`);
   await context.close();
   const files=(await fs.readdir(path.join(root,'assets'))).filter(f=>f.endsWith('.js'));
   for(const file of files){const source=await fs.readFile(path.join(root,'assets',file),'utf8');for(const key of ['__campaignQa','qaScene','DEV MOCK'])assert.equal(source.includes(key),false,`${folder}/${file}: ${key}`);}
  }finally{await new Promise(resolve=>server.close(resolve));}
 }
 assert.equal(errors.length,0,errors.join('\n'));console.log(JSON.stringify({checks,errors},null,2));
 await fs.writeFile('.visual-qa/campaign/release-report.json',JSON.stringify({checks,errors},null,2));
}finally{await browser.close();}
