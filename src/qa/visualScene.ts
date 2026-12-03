import { BALANCE as B, type EnemyKind } from '../config/balance';
import { Game, CENTER as C } from '../systems/game';
import { forceDraft } from './balanceTools';
import { CARDS } from '../config/cards';

const STRATEGIC_SCENES = ['strategy','emp-start','emp-mid','emp-hit','split','push'] as const;
export type VisualScene = typeof STRATEGIC_SCENES[number] | 'entry' | 'combat' | 'evolution' | 'cards' | 'micro' | 'edges' | 'warning' | 'drop' | 'landing';
export function visualSceneName(search: string): VisualScene | null {
  const name = new URLSearchParams(search).get('qaScene');
  if(STRATEGIC_SCENES.includes(name as typeof STRATEGIC_SCENES[number]))return name as VisualScene;
  return name === 'entry' || name === 'combat' || name === 'evolution' || name === 'cards' || name === 'micro' || name === 'edges' || name==='warning' || name==='drop' || name==='landing' ? name : null;
}
export function visualRandom(): () => number {
  let seed = 1297;
  return () => { seed = Math.imul(seed, 1664525) + 1013904223 | 0; return (seed >>> 0) / 4294967296; };
}

/** Seeded simulation snapshot, frozen by main.ts; never changes ordinary runs. */
export function prepareVisualScene(game: Game, scene: VisualScene): void {
  if(STRATEGIC_SCENES.includes(scene as typeof STRATEGIC_SCENES[number])){prepareStrategicScene(game,scene);return;}
  if (scene === 'entry') {
    for (let i = 0; i < 3; i++) { game.spawn(); game.enemies.items[i].x = C - 160 + i * 160; game.enemies.items[i].y = C + 300; }
    game.wave.phase = 'combat'; game.wave.spawned = 3;
    return;
  }
  const evolved = scene !== 'combat';
  game.wave.number = evolved ? 5 : 3; game.wave.phase = 'combat';
  game.player.x = C + 20; game.player.y = C + 170;
  for (let i = 0; i < 5; i++) {
    const pad = game.pads[i]; pad.level = evolved ? (i % 2 ? 3 : 6) : 1;
  }
  game.builtCount = 5;
  const kinds: EnemyKind[] = ['normal', 'runner', 'tank'];
  for (let i = 0; i < 22; i++) {
    game.spawn(kinds[i % 3]);
    const enemy = game.enemies.items[i], angle = i * 2.39996;
    enemy.x = C + Math.cos(angle) * (210 + i % 4 * 33);
    enemy.y = C + Math.sin(angle) * (180 + i % 5 * 28);
    enemy.hp = enemy.maxHp = 800; enemy.attack = 999;
  }
  if (evolved) {
    game.spawn('boss');
    const boss = game.enemies.items[22]; boss.x = C + 84; boss.y = C - 175; boss.attack = 999;
  }
  game.wave.spawned = game.wave.count;
  // Warm up through the real combat pipeline to capture genuine trails/recoil/beams.
  for (let i = 0; i < 60; i++) game.update(B.fixedDt, 0, 0);
  if(scene==='evolution'){
    // Align actual cooldowns, then advance the real combat pipeline: all four signatures coexist.
    for(const pad of game.pads)if(pad.isTurret){pad.cooldown=.25;pad.volleyRemaining=0;pad.charging=false;}
    game.pads.find(pad=>pad.kind==='railgun')!.cooldown=0;
    game.enemies.items[22].arrival=0;
    const tesla=game.pads.find(pad=>pad.kind==='tesla')!;let closest: (typeof game.enemies.items)[number]|undefined,best=Infinity;
    for(const enemy of game.enemies.items)if(enemy.active){const d=(enemy.x-tesla.x)**2+(enemy.y-tesla.y)**2;if(d<best){closest=enemy;best=d;}}
    if(closest){closest.slow=2;closest.slowFactor=.5;}
    for(let i=0;i<18;i++)game.update(B.fixedDt,0,0);
  }
  for (let i = 0; i < 32; i++) {
    const scrap = game.scraps.acquire()!, angle = i * 2.39996;
    scrap.x = C + Math.cos(angle) * (100 + i % 5 * 39);
    scrap.y = C + 80 + Math.sin(angle) * (120 + i % 4 * 35);
    scrap.age = .6; scrap.grade = evolved && i % 11 === 0 ? 2 : i % 4 === 0 ? 1 : 0;
    scrap.value = scrap.grade === 2 ? 40 : scrap.grade === 1 ? 10 : 2;
  }
  game.wallet = 148; game.kills = 37; game.elapsed = evolved ? 142.5 : 62.5;
  game.text(C + 156, C - 52, '64', '#fbbf24', true, true);
  game.text(C - 160, C + 54, '24', '#ffffff', false, true);
  game.bannerTime = 0; game.shake = game.hitStop = game.evolutionSlow = 0;
  if(scene!=='cards'){
    // Accumulated state is explicitly a QA fixture, not evidence of an ordinary run's timing.
    for(let i=0;i<60;i++)game.craft.scar(C-260+(i*97)%520,C-260+(i*149)%520,10+i%16,i%3===0?1:0);
    const tank=game.enemies.items[2];tank.hp=tank.maxHp*.35;game.craft.leak(tank.x,tank.y);
    game.enemies.items[4].slow=1;game.enemies.items[7].shock=.12;
  }
  if (scene === 'micro') {
    game.coreHp = game.coreMax * .3;
    const boss = game.enemies.items[22];
    boss.x = C + 60; boss.y = C - 90; boss.charging = true; boss.charge = .125;
    boss.aimX = boss.aimY = C; boss.joltX = 2; boss.joltY = -1; boss.flash = .04;
    const rail = game.pads.find(pad => pad.kind === 'railgun')!;
    rail.level = 3; rail.charging = true; rail.charge = .12; rail.angle = -Math.PI / 2;
    game.pads[0].popTime = .25;
    game.player.intake = .1; game.player.lowerAngle = .2; game.player.leanX = 3;
    const fx = game.microFx.acquire()!;
    fx.kind = 1; fx.x = C + 55; fx.y = C + 82; fx.life = fx.maxLife = .12; fx.size = 3;
    game.microRing(C - 160, C + 60, 65);
  }
  if (scene === 'edges') {
    game.expansionStage = 2;
    for (const drill of game.drills) drill.stored = B.expansion.drillCapacity;
    const boss = game.enemies.items[22]; boss.x = C + 600; boss.y = C - 640;
    for (let i = 0; i < 4; i++) {
      const enemy = game.enemies.items[i]; enemy.kind = 'tank';
      enemy.x = C + (i % 2 ? 650 : -650); enemy.y = C + (i < 2 ? -650 : 650);
    }
  }
  if(scene==='warning'||scene==='drop'||scene==='landing'){
    const boss=game.enemies.items[22];boss.x=C+110;boss.y=C-130;boss.flash=0;boss.hp=boss.maxHp*.4;
    boss.arrival=scene==='warning'?.55:scene==='drop'?.07:0;
    game.coreHp=game.coreMax*.45;game.craft.leak(C+20,C-20);
    if(scene==='landing'){game.microRing(boss.x,boss.y,150);const fx=game.microFx.items.find(f=>f.active&&f.kind===2)!;fx.life=.2;game.craft.scar(boss.x,boss.y,65);game.craft.leak(boss.x,boss.y);}
  }
  if (scene === 'cards') {
    forceDraft(game);
    // One valid card per rarity makes the visual comparison cover all treatments.
    game.draft.choices[0] = CARDS.findIndex(card => card.id === 'scrap');
    game.draft.choices[1] = CARDS.findIndex(card => card.id === 'haste');
    game.draft.choices[2] = CARDS.findIndex(card => card.id === 'storm');
  }
}

/** Real update/death/purchase paths produce the strategic counters and transitions. */
function prepareStrategicScene(game: Game, scene: VisualScene): void {
  game.wave.number=10;game.wave.phase='combat';game.wave.spawned=game.wave.count;game.expansionStage=2;
  game.player.x=C-25;game.player.y=C+210;game.player.cooldown=Infinity;game.elapsed=148;
  for(const pad of game.pads)if(pad.isTurret&&pad.unlockStage===0){pad.level=3;pad.cooldown=Infinity;}
  game.builtCount=5;game.wallet=146;
  const kinds: EnemyKind[]=['shielded','disruptor','splitter','normal','runner','tank'];
  const positions=[[-180,-40],[315,-190],[230,180],[-250,230],[90,-290],[-75,-300]];
  for(let i=0;i<kinds.length;i++){
    const [x,y]=positions[i];game.spawn(kinds[i],-1,C+x,C+y);
    const e=game.enemies.items.find(e=>e.active&&e.kind===kinds[i])!;e.speed=0;e.hp=e.maxHp=1000;e.attack=Infinity;
  }
  const jammer=game.enemies.items.find(e=>e.kind==='disruptor'&&e.active)!;
  const ticks=scene==='emp-start'?1:scene==='emp-mid'?31:scene==='emp-hit'||scene==='strategy'?62:31;
  for(let i=0;i<ticks;i++)game.update(B.fixedDt,0,0);
  if(scene==='strategy'){
    game.enemies.items.find(e=>e.kind==='shielded'&&e.active)!.flash=.06;
    game.drills[0].stored=B.expansion.drillCapacity;game.drills[1].stored=B.expansion.drillCapacity;
    game.dropScrap(C-200,C+80,12);for(const s of game.scraps.items)if(s.active)s.age=13;
  }
  if(scene==='split'){
    const splitter=game.enemies.items.find(e=>e.active&&e.kind==='splitter')!;
    game.damageEnemy(splitter,2000);for(let i=0;i<7;i++)game.update(B.fixedDt,0,0);
  }
  if(scene==='push'){
    jammer.active=false;
    const pad=game.pads[0];pad.level=2;pad.paid=pad.cost-1;game.wallet=1;game.player.x=pad.x;game.player.y=pad.y;
    let index=0;for(const e of game.enemies.items)if(e.active){const a=index++*Math.PI*.4;e.x=pad.x+Math.cos(a)*100;e.y=pad.y+Math.sin(a)*100;}
    for(let i=0;i<4;i++)game.update(B.fixedDt,0,0);
  }
  game.wave.warnings.fill(.7);
}
