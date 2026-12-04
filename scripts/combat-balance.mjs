// Uses the real fixed-step engine, not a second combat implementation.
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const arg=(key,fallback)=>process.argv.find(x=>x.startsWith(`--${key}=`))?.slice(key.length+3)??fallback;
const tree=arg('tree','.qa/tests/src'),label=arg('label','current'),ablate=arg('ablate','none');
const rewarded=arg('rewarded','false')==='true';
const {Game,CENTER}=await import(pathToFileURL(path.resolve(tree,'systems/game.js')));
const {BALANCE:B}=await import(pathToFileURL(path.resolve(tree,'config/balance.js')));
const {CARDS}=await import(pathToFileURL(path.resolve(tree,'config/cards.js')));
const seeds=arg('seeds','22,33').split(',').map(Number),stages=arg('stages','0').split(',').map(Number);
const policies=arg('policies','idle,hold,human-fixed,human-adaptive,precise-adaptive').split(',');
function random(seed){return()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return(seed>>>0)/4294967296;};}
const roadmap=[[1,0,1],[2,1,1],[2,2,1],[2,0,2],[3,0,3],[4,3,1],[4,6,1],[4,5,1],[5,1,2],[5,1,3],[6,0,4],[6,0,5],[6,0,6],[6,2,2],[6,2,3],[7,3,2],[7,3,3],[7,4,1],[8,2,4],[8,2,5],[8,2,6],[9,3,4],[9,3,5],[9,3,6],[10,4,2],[10,4,3]];
const cardOrder=['haste','multi','shatter','storm','core','crit','scrap','range','chain','magnet','speed','pierce'];
function run(seed,stage,policy){
 const rng=random(seed),motor=random(seed+9001),g=new Game(rng);g.campaignStage=stage;g.wave.powerMultiplier=1+stage*B.campaign.stagePowerStep;
 if(rewarded)g.scrapBoost=B.ads.scrapBoostSeconds;
 if(ablate==='drills')g.updateDrills=()=>{};
 if(ablate==='turrets')g.updateTurrets=()=>{};
 if(ablate==='construction')g.updatePads=()=>{};
 if(ablate==='pickups')g.updateScrap=()=>{};
 if(ablate==='drones')g.updateDrones=()=>{};
 if(ablate==='fields')g.updateFields=()=>{};
 if(ablate==='intercept'){const weapon=g.updateWeapon.bind(g),bullets=g.updateBullets.bind(g);g.updateWeapon=(...args)=>{const stage=g._campaignStage;g._campaignStage=-1;weapon(...args);g._campaignStage=stage;};g.updateBullets=(...args)=>{for(const b of g.bullets.items)b.engineer=false;bullets(...args);};}
 const human=policy.startsWith('human'),adaptive=policy.includes('adaptive'),precise=policy.startsWith('precise');
 const decisionTicks=human?15:6,attentionTicks=human?45:6;
 let target={x:g.player.x,y:g.player.y,kind:'idle'},padIndex=-1,cardDelay=0,lastPurchase=0,cleared=0,lastWave=1;
 let damage=0,minCore=1,empty=0,longestEmpty=0,outer=0,moving=0,building=0,decisions=0,lapses=0,lastInput=-1,minDecision=Infinity,empFired=0;
 const waves=[],spawnKinds={},hitKinds={},deaths=[],milestones={}; let pendingTarget=null;
 const baseSpawn=g.spawn.bind(g);g.spawn=(...args)=>{const ok=baseSpawn(...args);if(ok)spawnKinds[args[0]??'normal']=(spawnKinds[args[0]??'normal']??0)+1;return ok;};
 const baseHit=g.hitCore.bind(g);g.hitCore=e=>{hitKinds[e.kind]=(hitKinds[e.kind]??0)+1;baseHit(e);};
 let elapsedTicks=0;
 for(let tick=0;tick<60*720&&!g.gameOver&&cleared<10;tick++){
  elapsedTicks++;
  if(g.draft.active){
   if(cardDelay++< (human?60:6))continue;
   cardDelay=0;cleared=g.wave.number;
   waves.push({wave:cleared,time:+g.elapsed.toFixed(2),core:+(g.coreHp/g.coreMax).toFixed(3),wallet:g.wallet,purchases:g.purchases});
   if(cleared===10)break;
   let slot=0,best=Infinity;
   for(let i=0;i<3;i++){const rank=cardOrder.indexOf(CARDS[g.draft.choices[i]].id);if(rank<best){slot=i;best=rank;}}
   if(ablate==='cards'){g.draft.active=false;g.wave.next();}else g.chooseCard(slot);padIndex=-1;
   if(rewarded&&(cleared===3||cleared===6))g.scrapBoost=B.ads.scrapBoostSeconds;
  }
  if(tick%decisionTicks===0){
   minDecision=Math.min(minDecision,tick-lastInput);lastInput=tick;decisions++;
   const previousTarget=target;
   const seen=g.enemies.items.filter(e=>e.active&&Math.abs(e.x-g.player.x)<370&&Math.abs(e.y-g.player.y)<650);
   if(policy==='idle')target={x:CENTER,y:CENTER+140,kind:'idle'};
   else if(policy==='hold')target={x:g.pads[0].x+(g.pads[0].lockedUntilExit?65:0),y:g.pads[0].y,kind:'build'};
   else {
    let chosen=padIndex>=0?g.pads[padIndex]:null;
    if(chosen&&(g.purchases!==lastPurchase||chosen.level>=chosen.limit))chosen=null;
    lastPurchase=g.purchases;
    if(!chosen){
     if(!adaptive){for(const [wave,index,level] of roadmap)if(g.wave.number>=wave&&g.pads[index].level<level){chosen=g.pads[index];break;}}
     else {
      // Visible-state utility: no future spawn plans, exact hit masks or internal enemy timers.
      let best=-Infinity;
      for(const p of g.pads){
       if(p.unlockStage>g.expansionStage||p.level>=p.limit||!p.isTurret&&p.kind!=='weapon'&&p.kind!=='repair')continue;
       if(p.kind==='repair'&&g.coreHp/g.coreMax>.7)continue;
       const cost=p.cost-p.paid;
       let score=p.isTurret?3: p.kind==='weapon'?.9:.45;
       if(p.isTurret){
        let pressure=0;for(const e of seen){const d=Math.hypot(e.x-p.x,e.y-p.y);if(d< B.turret[p.turretKind].range+80)pressure+=e.kind==='boss'?4:e.kind==='disruptor'?2:1;}
        score+=(Math.min(8,pressure)*.5);
        if(p.kind==='cryo')score*=g.pads.some(q=>q.kind==='cryo'&&q.level>0)?.35:1.3;
        if(p.kind==='tesla')score*=1+g.modifiers.teslaChains*.25;
        if(p.level===2||p.level===5)score*=1.8;
        if(p.level===0)score*=1.4;
        if(p.disabled>0)score*=.4;
       }
       score/=Math.max(10,cost)*(.8+Math.hypot(p.x-g.player.x,p.y-g.player.y)/1000);
       if(score>best){best=score;chosen=p;}
      }
     }
    }
    padIndex=chosen?g.pads.indexOf(chosen):-1;
    const canBuy=chosen&&(g.wallet>=chosen.cost-chosen.paid||chosen.paid>0&&g.wallet>0);
    let urgent=null;
    if(adaptive&&tick%attentionTicks===0&&(!human||motor()>.2)){
     for(const e of seen)if(e.kind==='disruptor'&&e.charging&&Math.hypot(e.x-g.player.x,e.y-g.player.y)<340)urgent=e;
    }else if(adaptive&&human&&tick%attentionTicks===0)lapses++;
    if(urgent)target={x:urgent.x,y:urgent.y,kind:'intercept'};
    else if(canBuy)target={x:chosen.x+(chosen.lockedUntilExit?65:0),y:chosen.y,kind:'build'};
    else {
     let x=CENTER,y=CENTER+140,best=Infinity;
     for(const s of g.scraps.items)if(s.active&&Math.hypot(s.x-g.player.x,s.y-g.player.y)<650){
      const sx=Math.max(g.leftBound+16,Math.min(g.rightBound-16,s.x)),sy=Math.max(CENTER-364,Math.min(CENTER+364,s.y));
      if(Math.hypot(s.x-sx,s.y-sy)>g.magnetRadius-4)continue;
      const d=Math.hypot(sx-g.player.x,sy-g.player.y)/Math.sqrt(Math.max(1,s.value));
      if(d<best){best=d;x=sx;y=sy;}
     }
     if(adaptive)for(const d of g.drills)if(d.stage<=g.expansionStage&&d.stored>=18){
      const distance=Math.hypot(d.x-g.player.x,d.y-g.player.y)/Math.sqrt(d.stored);
      if(distance<best){best=distance;x=d.x;y=d.y;}
     }
     if(best===Infinity){
      for(const e of seen){const d=Math.hypot(e.x-CENTER,e.y-CENTER);if(d<best){best=d;x=e.x;y=e.y;}}
     }
     target={x:Math.max(g.leftBound+18,Math.min(g.rightBound-18,x)),y:Math.max(CENTER-360,Math.min(CENTER+360,y)),kind:'collect'};
    }
   }
   if(human){const nextTarget=target;target=pendingTarget??previousTarget;pendingTarget=nextTarget;}
  }
  const dx=target.x-g.player.x,dy=target.y-g.player.y,distance=Math.hypot(dx,dy);
  const stop=target.kind==='build'?12:target.kind==='intercept'?105:8;
  const active=distance>stop;
  const noise=human?(motor()-.5)*.1:0;
  let ix=0,iy=0;
  if(active){const a=Math.atan2(dy,dx)+noise;ix=Math.cos(a);iy=Math.sin(a);moving++;}else if(target.kind==='build')building++;
  const before=g.coreHp,disabled=g.pads.reduce((n,p)=>n+(p.disabled>0?1:0),0);
  g.update(B.fixedDt,ix,iy);
  if(!milestones.firstBuild&&g.builtCount>0)milestones.firstBuild=+g.elapsed.toFixed(2);
  if(!milestones.firstEvolution&&g.pads.some(p=>p.isTurret&&p.level>=3))milestones.firstEvolution=+g.elapsed.toFixed(2);
  if(!milestones.finalEvolution&&g.pads.some(p=>p.isTurret&&p.level>=6))milestones.finalEvolution=+g.elapsed.toFixed(2);
  damage+=Math.max(0,before-g.coreHp);minCore=Math.min(minCore,g.coreHp/g.coreMax);
  if(g.pads.reduce((n,p)=>n+(p.disabled>0?1:0),0)>disabled)empFired++;
  if(Math.abs(g.player.x-CENTER)>360)outer++;
  let alive=0;for(const e of g.enemies.items)if(e.active)alive++;
  if(g.wave.phase==='combat'&&!alive){empty+=B.fixedDt;longestEmpty=Math.max(longestEmpty,empty);}else empty=0;
  if(g.gameOver)deaths.push({wave:g.wave.number,input:target.kind,seconds:+g.elapsed.toFixed(2)});
  if(g.wave.number!==lastWave)lastWave=g.wave.number;
 }
 return {seed,stage,policy,milestones,profile:human?'human-limited':precise?'precise':'baseline',cleared,reached:g.wave.number,win:cleared===10,seconds:+g.elapsed.toFixed(2),core:+(g.coreHp/g.coreMax).toFixed(3),minCore:+minCore.toFixed(3),damage:+damage.toFixed(1),kills:g.kills,purchases:g.purchases,expired:g.expiredScrap,earned:g.earned,score:cleared+Math.max(0,g.coreHp/g.coreMax)*.1,spawnKinds,hitKinds,empFired,longestEmpty:+longestEmpty.toFixed(2),usage:{moving:moving/elapsedTicks,building:building/elapsedTicks,outer:outer/elapsedTicks},input:{decisions,lapses,minDecisionSeconds:minDecision/60},deaths,waves};
}
const runs=[];
for(const stage of stages)for(const policy of policies)for(const seed of seeds){const r=run(seed,stage,policy);runs.push(r);console.log(`${label} S${stage+1} ${policy} seed${seed}: W${r.reached} clears${r.cleared} hp${r.core} ${r.seconds}s dmg${r.damage}`);}
const report={version:'1.0',label,run_config:{ablate,rewarded,seeds,stages,policies,fixed_dt:B.fixedDt,max_ticks:60*720,policy_budget:'one fixed heuristic per policy; no search',input_schema:{move_x:'-1..1',move_y:'-1..1',card:'0..2'},visible_state_schema:['player position','pad levels/costs','wallet','enemy positions/kinds/charging within370x650worldpx','scrap within650worldpx','known drill stock','offered cards'],policy_profiles:{human:{reaction_ms:250,decision_delay_steps:1,attention_ms:750,attention_lapse:.2,steering_error_rad:.05,input_hold_ms:250},precise:{decision_ms:100}},calibration:'uncalibrated; full-state geometry approximates visible arena, not actual phone camera'},runs};
await fs.mkdir('.qa/combat-polish',{recursive:true});await fs.writeFile(`.qa/combat-polish/${label}.json`,JSON.stringify(report,null,2));
