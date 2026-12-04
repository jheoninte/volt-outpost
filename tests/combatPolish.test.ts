import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game, CENTER } from '../src/systems/game';
import { WaveDirector } from '../src/systems/waveDirector';
import { BALANCE as B } from '../src/config/balance';

function plan(stage: number, wave: number) {
  const d = new WaveDirector(() => { throw Error('campaign plan must not consume combat/effect RNG'); });
  d.campaignStage = stage; d.number = wave; d.countdown = 0;
  const seen: { kind: string; side: number; offset: number | undefined; time: number }[] = [];
  for (let tick = 0; tick < 6000; tick++) {
    if (d.update(B.fixedDt, 0, (kind, side, offset) => { seen.push({kind,side,offset,time:d.combatTime}); return true; })) break;
  }
  return { d, seen };
}

test('campaign packet plans preserve the enemy budget and have ordered, bounded, reproducible spawn geometry', () => {
  for (let stage = 0; stage < 6; stage++) for (let wave = 1; wave <= 10; wave++) {
    const { d, seen } = plan(stage, wave);
    assert.equal(seen.length, d.count);
    assert.deepEqual(seen, plan(stage, wave).seen);
    for (let i = 0; i < seen.length; i++) {
      assert.ok(seen[i].side >= 0 && seen[i].side < 4);
      assert.ok(seen[i].offset! >= .25 && seen[i].offset! <= .75);
      if (i) assert.ok(seen[i].time >= seen[i-1].time);
    }
    if (wave > 1) assert.ok(seen.at(-1)!.time < 33, 'packets may not leave a late empty spawn tail');
  }
});

test('each new campaign threat appears before its mixed packet and operation profiles change actual enemies/lanes', () => {
  for (const [wave, kind] of [[2,'runner'],[3,'shielded'],[4,'disruptor'],[6,'splitter']] as const) {
    const { seen } = plan(0,wave);
    assert.equal(seen[0].kind, kind); assert.ok(seen[1].time - seen[0].time >= 2.4);
  }
  const normal=plan(0,8).seen,flank=plan(1,8).seen;
  assert.notDeepEqual(normal.map(e=>e.side),flank.map(e=>e.side));
  let normalEmps=0,empEmps=0;
  for(let wave=4;wave<=10;wave++) {
    normalEmps+=plan(0,wave).seen.filter(e=>e.kind==='disruptor').length;
    empEmps+=plan(2,wave).seen.filter(e=>e.kind==='disruptor').length;
  }
  assert.ok(empEmps>normalEmps, 'EMP operation changes aggregate pressure, not every random packet');
  assert.equal(plan(0,5).seen[0].kind,'boss');
});

test('campaign shows first-packet warning during countdown and freezes the plan under pool backpressure', () => {
  const d=new WaveDirector();d.campaignStage=0;d.number=4;d.countdown=1;
  d.update(0,0,()=>true);assert.ok(d.warnings.some(n=>n>0));
  d.countdown=0;d.update(1,0,()=>false);
  assert.equal(d.spawned,0);assert.equal(d.combatTime,d.spawnTimes[0]);
  d.update(B.fixedDt,0,()=>true);assert.equal(d.spawned,1);
});

function mixedEmp(campaign = true) {
  const g=new Game(()=>.5,false);if(campaign)g.campaignStage=0;
  g.player.x=CENTER;g.player.y=CENTER-100;
  g.pads[0].level=1;g.pads[0].cooldown=999;
  g.spawn('disruptor',-1,CENTER,CENTER+50);const emp=g.enemies.items.find(e=>e.active)!;
  emp.hp=emp.maxHp=1000;emp.speed=0;emp.charging=true;emp.charge=1;emp.empTarget=0;
  g.spawn('normal',-1,CENTER+50,CENTER-80);const blocker=g.enemies.items.find(e=>e.active&&e.kind==='normal')!;
  blocker.hp=blocker.maxHp=1000;blocker.speed=0;
  return {g,emp};
}

test('moving near a charging EMP prioritizes it through a closer off-axis mob and real mech bullets interrupt', () => {
  const {g,emp}=mixedEmp();
  for(let tick=0;tick<75;tick++)g.update(B.fixedDt,0,0);
  assert.equal(g.pads[0].disabled,0);
  assert.ok(emp.hp<emp.maxHp);assert.ok(emp.empCooldown>0);
  assert.equal(emp.charging,false);
});

test('without the campaign intercept rule the same mixed EMP scene actually disables the turret', () => {
  const {g}=mixedEmp(false);
  for(let tick=0;tick<75;tick++)g.update(B.fixedDt,0,0);
  assert.ok(g.pads[0].disabled>0);
});

test('EMP priority requires proximity and an actual hit; turret rounds cannot interrupt the charge', () => {
  const {g,emp}=mixedEmp();g.player.y=CENTER-300;g.player.cooldown=999;
  g.update(B.fixedDt,0,0);assert.equal(g.player.interceptTarget,-1);
  const b=g.bullets.acquire()!;b.active=true;b.x=CENTER;b.y=CENTER+15;b.vx=0;b.vy=820;b.life=1;b.damage=1;b.engineer=false;b.pierce=0;b.splash=false;b.critical=false;b.hitMask.fill(0);
  g.update(B.fixedDt,0,0);g.update(B.fixedDt,0,0);
  assert.ok(emp.hp<1000);assert.equal(emp.charging,true);
});

test('campaign stage profile survives checkpoint restore and replay reset has no stale target', () => {
  const {g}=mixedEmp();g.campaignStage=3;g.wave.number=4;
  const cp=g.checkpoint();g.player.interceptTarget=0;
  g.restoreCheckpoint(cp);
  assert.equal(g.wave.campaignStage,3);assert.equal(g.player.interceptTarget,-1);
  assert.equal(g.enemies.items.some(e=>e.active),false);
});

test('a recycled turret projectile cannot retain the engineer-only EMP interruption capability', () => {
  const g=new Game(()=>.5,false);g.campaignStage=0;g.player.cooldown=999;
  const recycled=g.bullets.acquire()!;recycled.engineer=true;recycled.active=false;
  g.bullets.clear();
  g.pads[0].level=1;g.spawn('normal',-1,g.pads[0].x+100,g.pads[0].y);
  g.update(B.fixedDt,0,0);
  assert.equal(recycled.active,true);assert.equal(recycled.engineer,false);
});

test('defeat feedback records the real last core hit and clears it on reset', () => {
  const g=new Game(()=>.5,false);g.player.cooldown=999;
  g.spawn('runner',-1,CENTER+45,CENTER);
  g.update(B.fixedDt,0,0);assert.equal(g.lastCoreThreat,'runner');
  g.shield=1;g.spawn('tank',-1,CENTER+45,CENTER);
  g.update(B.fixedDt,0,0);assert.equal(g.lastCoreThreat,'runner');
  g.reset();assert.equal(g.lastCoreThreat,null);
});
