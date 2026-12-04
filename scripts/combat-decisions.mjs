import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const tree=process.argv.find(a=>a.startsWith('--tree='))?.slice(7)||'.qa/tests/src';
const {Game,CENTER:C}=await import(pathToFileURL(path.resolve(tree,'systems/game.js')));
const {BALANCE:B,padCost}=await import(pathToFileURL(path.resolve(tree,'config/balance.js')));
const reports=[];
for(const scene of ['single-heavy','split-flank'])for(const build of ['concentrated','distributed']){
 const g=new Game(()=>.5,false);g.campaignStage=0;g.player.x=C-300;g.player.y=C-300;g.player.cooldown=999;
 const levels=build==='concentrated'?[3,0,0,0,0]:[1,1,0,1,0];
 let spent=0;for(let i=0;i<levels.length;i++){g.pads[i].level=levels[i];for(let l=0;l<levels[i];l++)spent+=padCost(g.pads[i].baseCost,l);}
 g.wallet=67-spent;g.spent=spent;g.coreMax=g.coreHp=300;
 if(scene==='single-heavy'){
  g.spawn('boss',-1,C-210,C+140);const e=g.enemies.items.find(e=>e.active);e.hp=e.maxHp=700;e.speed=0;
 }else{
  for(let i=0;i<12;i++){g.spawn(i%4===0?'runner':'normal',-1,C+330+(i%3)*12,C+(i%2?135:-90));const e=g.enemies.items.findLast(e=>e.active);e.hp=e.maxHp=55;}
 }
 let doneAt=null;
 for(let tick=0;tick<60*14&&!g.gameOver;tick++){g.update(B.fixedDt,0,0);if(!g.enemies.items.some(e=>e.active)){doneAt=g.elapsed;break;}}
 reports.push({scene,build,budget:67,spent,wallet:g.wallet,core:g.coreHp,remaining:g.enemies.items.filter(e=>e.active).reduce((n,e)=>n+e.hp,0),doneAt,seconds:g.elapsed,kills:g.kills});
}
console.log(JSON.stringify(reports,null,2));await fs.writeFile('.qa/combat-polish/decisions.json',JSON.stringify(reports,null,2));
