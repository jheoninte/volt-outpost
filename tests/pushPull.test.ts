import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game, CENTER as C } from '../src/systems/game';
import { BALANCE as B, WAVE_PACING, waveCompositionWeights, type EnemyKind } from '../src/config/balance';
import { WaveDirector } from '../src/systems/waveDirector';
import { jumpWave } from '../src/qa/balanceTools';
function seeded(seed=72){return ()=>{seed=Math.imul(seed,1664525)+1013904223|0;return (seed>>>0)/4294967296;};}
function setup(){const g=new Game(seeded(),false);g.player.cooldown=Infinity;return g;}
function tick(g:Game,seconds:number){for(let i=0;i<Math.round(seconds/B.fixedDt);i++)g.update(B.fixedDt,0,0);}
function unit(g:Game,kind:EnemyKind,x=C+180,y=C){assert.equal(g.spawn(kind,-1,x,y),true);const e=g.enemies.items.find(e=>e.active&&e.x===x&&e.y===y)!;e.hp=e.maxHp=10000;e.speed=0;e.attack=Infinity;e.arrival=0;return e;}

test('shield reduces only frontal ballistic damage; sides and energy ignore the arc',()=>{
  const g=setup(),e=unit(g,'shielded');e.facing=Math.PI;
  g.damageEnemy(e,100,false,e.x-50,e.y,NaN,NaN,true);assert.equal(e.hp,9960);
  g.damageEnemy(e,100,false,e.x,e.y-50,NaN,NaN,true);assert.equal(e.hp,9860);
  g.damageEnemy(e,100,false,e.x+50,e.y,NaN,NaN,true);assert.equal(e.hp,9760);
  g.damageEnemy(e,100,false,e.x-50,e.y);assert.equal(e.hp,9660);
  assert.ok(g.craft.sounds.items.some(s=>s.active&&s.kind===6));
});

test('real bullets hit frontal shields while Tesla, Cryo and rail retain full direct damage',()=>{
  for(const kind of ['gatling','tesla','cryo','railgun'] as const){
    const g=setup(),p=g.pads.find(p=>p.kind===kind)!;p.level=1;
    const distance=Math.hypot(p.x-C,p.y-C);const e=unit(g,'shielded',p.x+(p.x-C)/distance*80,p.y+(p.y-C)/distance*80);
    tick(g,.4);const dealt=e.maxHp-e.hp;
    if(kind==='gatling')assert.ok(dealt>0&&dealt<=8);
    else assert.equal(dealt,B.turret[kind].damage);
  }
});

test('EMP telegraphs for a second, disables shooting and rotation, recovers and respects cooldown',()=>{
  const g=setup(),p=g.pads[0];p.level=1;p.cooldown=Infinity;
  const emp=unit(g,'disruptor',p.x+200,p.y);
  tick(g,B.fixedDt);assert.equal(emp.charging,true);assert.equal(emp.charge,1);assert.equal(p.disabled,0);
  tick(g,.5);assert.equal(p.disabled,0);assert.ok(emp.charge>0);
  tick(g,.5);assert.ok(p.disabled>2.9);assert.equal(emp.charging,false);assert.equal(emp.empCooldown,7);
  p.cooldown=0;const angle=p.angle;tick(g,2);assert.equal(p.angle,angle);assert.equal(p.shots,0);
  tick(g,1.1);assert.equal(p.disabled,0);assert.ok(p.shots>0);assert.equal(emp.charging,false);
});

test('EMP moves to range, advances to the core with no turret, and can be interrupted',()=>{
  const g=setup();const p=g.pads[0];p.level=1;p.cooldown=Infinity;
  const emp=unit(g,'disruptor',p.x+300,p.y);emp.speed=B.enemy.speed;
  tick(g,1);assert.ok(Math.hypot(emp.x-p.x,emp.y-p.y)<=B.archetypes.disruptorRange+.01);
  assert.equal(emp.charging,true);emp.freeze=.3;tick(g,.1);assert.equal(emp.charging,false);assert.equal(p.disabled,0);
  emp.freeze=0;tick(g,B.fixedDt);assert.equal(emp.charging,true);
  g.damageEnemy(emp,Infinity);tick(g,1.2);assert.equal(p.disabled,0);
  const h=setup(),wanderer=unit(h,'disruptor',C+300,C);wanderer.speed=50;tick(h,1);assert.ok(wanderer.x<C+300);
});

test('EMP and scrap lifetime clocks freeze during draft; replay/jump clear disabled turrets',()=>{
  const g=setup(),p=g.pads[0];p.level=1;p.disabled=2;
  const emp=unit(g,'disruptor',p.x+180,p.y);emp.charging=true;emp.charge=.5;emp.empTarget=0;
  g.dropScrap(100,100);const s=g.scraps.items.find(s=>s.active)!;
  g.draft.active=true;tick(g,3);assert.equal(p.disabled,2);assert.equal(emp.charge,.5);assert.equal(s.age,0);
  g.draft.active=false;jumpWave(g,10);assert.equal(p.disabled,0);assert.ok(g.enemies.items.every(e=>!e.active));
  p.disabled=3;g.reset();assert.equal(p.disabled,0);assert.equal(g.wave.combatTime,0);assert.ok(g.wave.warnings.every(x=>x===0));
});

test('splitter death creates three pooled runners with outward pop; rewards cannot duplicate',()=>{
  const g=setup(),parent=unit(g,'splitter',C+220,C+180);parent.hp=1;
  g.damageEnemy(parent,2);g.damageEnemy(parent,2);assert.equal(g.kills,1);
  tick(g,B.fixedDt);const children=g.enemies.items.filter(e=>e.active);
  assert.equal(children.length,3);assert.ok(children.every(e=>e.kind==='runner'));
  assert.ok(children.every(e=>Math.abs(Math.hypot(e.knockX,e.knockY)-135)<1e-8));
  assert.equal(g.scraps.items.filter(s=>s.active).length,B.enemyTypes.splitter.scrap);
  assert.equal(g.enemies.items.length,B.enemy.capacity);
});

test('splitter saturation uses only free slots; reused piercing masks are reset',()=>{
  const g=setup(),parent=unit(g,'splitter');
  while(g.enemies.acquire()){};
  const bullet=g.bullets.acquire()!;bullet.life=10;bullet.damage=0;bullet.x=0;bullet.y=0;bullet.hitMask.fill(1);
  parent.hp=1;g.damageEnemy(parent,2);tick(g,B.fixedDt);
  assert.equal(g.enemies.items.filter(e=>e.active).length,B.enemy.capacity);
  assert.equal(parent.kind,'runner');assert.equal(bullet.hitMask[g.enemies.items.indexOf(parent)],0);
});

test('construction wave pushes at Lv1 and evolution adds bounded stun/damage only in radius',()=>{
  for(const level of [0,2,5]){
    const g=setup(),p=g.pads[0];p.level=level;p.paid=p.cost-1;g.wallet=1;
    g.player.x=p.x;g.player.y=p.y;
    const near=unit(g,'shielded',p.x+100,p.y),far=unit(g,'tank',p.x+350,p.y);
    tick(g,.05);assert.equal(p.level,level+1);assert.ok(near.knockX>0);assert.equal(far.hp,far.maxHp);assert.equal(far.stun,0);
    assert.equal(near.hp,near.maxHp-(level?B.evolution.pushDamage:0));
    assert.equal(near.stun,level?.6:0);assert.equal(g.hitStop,level?.05:0);
  }
});

test('scrap expires without credit, but an active magnet defers expiration; drone stale claims are released',()=>{
  const g=setup();g.dropScrap(60,60,1);const s=g.scraps.items.find(s=>s.active)!;s.age=15.99;
  const wallet=g.wallet;tick(g,B.fixedDt);assert.equal(s.active,false);assert.equal(g.wallet,wallet);assert.equal(g.expiredScrap,2);
  g.dropScrap(g.player.x+60,g.player.y,1);const magnet=g.scraps.items.find(s=>s.active)!;magnet.age=17;magnet.magnetAge=.1;
  tick(g,B.fixedDt);assert.equal(magnet.active,true);tick(g,1);assert.equal(magnet.active,false);assert.equal(g.wallet,wallet+2);
});

test('full drill stops production and pays exactly its stock when collected',()=>{
  const g=setup();g.expansionStage=1;const drill=g.drills[0];drill.stored=36;tick(g,10);assert.equal(drill.stored,36);
  const before=g.wallet;g.player.x=drill.x;g.player.y=drill.y;tick(g,B.fixedDt);assert.equal(g.wallet,before+36);assert.equal(drill.stored,0);
});

test('director uses four pacing phases, warning lead time, and 1.5s collection before exactly one draft',()=>{
  const w=new WaveDirector(seeded());w.number=10;const events:{time:number,side:number,kind:string}[]=[];
  let warningSeen=false;
  const spawn=(kind:string,side:number)=>{events.push({time:w.combatTime,side,kind});return true;};
  for(let frame=0;frame<60*70&&w.phase!=='draft';frame++){
    w.update(B.fixedDt,1,spawn);
    if(w.warnings.some(x=>x>0))warningSeen=true;
    if(w.spawned===w.count)break;
  }
  assert.equal(events.length,w.count);assert.equal(events[0].kind,'boss');assert.equal(warningSeen,true);
  assert.ok(events.at(-1)!.time<=w.targetSeconds*.88+B.fixedDt);
  const probe=events.filter(e=>e.time<w.targetSeconds*.22);assert.equal(new Set(probe.map(e=>e.side)).size,1);
  const flank=events.filter(e=>e.time>=w.targetSeconds*.22&&e.time<w.targetSeconds*.55);assert.ok(new Set(flank.map(e=>e.side)).size>=2);
  w.update(B.fixedDt,0,spawn);assert.equal(w.phase,'loot');assert.equal(w.lootClock,1.5);
  for(let i=0;i<89;i++)assert.equal(w.update(B.fixedDt,0,spawn),false);
  assert.equal(w.update(B.fixedDt,0,spawn),true);assert.equal(w.phase,'draft');assert.equal(w.update(B.fixedDt,0,spawn),false);
  assert.equal(events.length,w.count);
});

test('spawn plan preserves identity and counts with pool backpressure; late waves reuse W15 timing and composition',()=>{
  const w=new WaveDirector(seeded());w.number=15;
  const first:string[]=[];for(let i=0;i<3;i++)w.update(B.fixedDt,0,(kind,side)=>{first.push(`${kind}/${side}`);return false;});
  assert.equal(w.spawned,0);assert.equal(new Set(first).size,1);assert.equal(w.targetSeconds,70);
  const times=w.spawnTimes,sides=w.spawnSides;w.reset();w.number=16;w.update(B.fixedDt,0,()=>true);
  assert.equal(w.spawnTimes,times);assert.equal(w.spawnSides,sides);assert.equal(w.targetSeconds,70);
  assert.equal(waveCompositionWeights(16),waveCompositionWeights(15));assert.equal(WAVE_PACING.length,15);
  for(const wave of [1,2,3,4,6,15])assert.ok(Math.abs(Object.values(waveCompositionWeights(wave)).reduce((n,x)=>n+x,0)-1)<1e-9);
});

test('wave clear heals eight percent once and respects core maximum',()=>{
  const g=new Game(seeded());g.wave.spawned=g.wave.count;g.wave.phase='combat';g.coreHp=100;
  tick(g,1.55);assert.equal(g.draft.active,true);assert.equal(g.coreHp,124);tick(g,3);assert.equal(g.coreHp,124);
});
