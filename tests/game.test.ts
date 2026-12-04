import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game, CENTER } from '../src/systems/game';
import { BALANCE as B, evolutionTier, enemyHp, turretPower, bossHp, scrapGrade, SCRAP_GRADES, SCRAP_DROPS, WAVE_PACING, padCost, PAD_DEFINITIONS, type PadKind } from '../src/config/balance';
import { ObjectPool } from '../src/core/pool';
import { CARDS } from '../src/config/cards';
import { CardDraft } from '../src/systems/cardDraft';
import { WaveDirector } from '../src/systems/waveDirector';
import fs from 'node:fs';
import { PokiClient, type PokiSDK } from '../src/sdk/poki';
import { Sfx } from '../src/audio/sfx';
import { BackgroundCache } from '../src/rendering/background';
import { FrameMetrics } from '../src/core/frameMetrics';
import { Bgm } from '../src/audio/bgm';
import { AudioEngine, MUTE_STORAGE_KEY } from '../src/audio/audioEngine';
import { jumpWave, forceDraft, estimatedDps } from '../src/qa/balanceTools';
import { prepareVisualScene, visualRandom, visualSceneName } from '../src/qa/visualScene';
import { CameraSpring, buildPopScale } from '../src/core/microJuice';
import { barrelKick } from '../src/entities/turret';
import { CombatSound } from '../src/systems/craft';
import { BattleScars, lightningPoints, drawCraftGround } from '../src/rendering/craft';
import './pushPull.test.js';
import './nativeLifecycle.test.js';

function seeded(seed = 7) { return () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 0) / 4294967296; }; }
function setup(): Game { const g = new Game(seeded(), false); g.player.cooldown = Infinity; return g; }
test('visual fixtures reproduce real combat and valid rarity drafts with bounded pools', () => {
  assert.equal(visualSceneName('?qaScene=not-a-scene'), null);
  for (const name of ['entry', 'combat', 'evolution', 'cards'] as const) {
    assert.equal(visualSceneName(`?qaScene=${name}`), name);
    const first = new Game(visualRandom(), false), second = new Game(visualRandom(), false);
    prepareVisualScene(first, name); prepareVisualScene(second, name);
    assert.deepEqual(first.enemies.items, second.enemies.items);
    assert.deepEqual(first.bullets.items, second.bullets.items);
    assert.deepEqual(first.particles.items, second.particles.items);
    assert.equal(first.enemies.items.length, B.enemy.capacity);
    assert.equal(first.trails.items.length, B.polish.trailCapacity);
    if (name === 'cards') {
      assert.equal(first.draft.active, true);
      assert.equal(new Set(first.draft.choices).size, 3);
      assert.deepEqual(Array.from(first.draft.choices, i => CARDS[i].rarity), ['common', 'rare', 'epic']);
      const before = first.elapsed; tick(first, 1); assert.equal(first.elapsed, before);
      assert.equal(first.chooseCard(1), true); assert.equal(first.modifiers.turretRate, 1.2);
    } else assert.ok(first.enemies.items.some(enemy => enemy.active));
    if (name === 'evolution') assert.ok(first.pads.some(pad => pad.level === 6));
  }
});
function tick(g: Game, seconds: number): void { for (let i = 0; i < Math.ceil(seconds / B.fixedDt); i++) g.update(B.fixedDt, 0, 0); }
function buy(g: Game, kind: PadKind): void {
  const pad = g.pads.find(p => p.kind === kind)!;
  g.player.x = pad.x; g.player.y = pad.y;
  tick(g, pad.cost * B.economy.depositInterval + 0.05);
  g.player.x = CENTER + 85; g.player.y = CENTER + 180; tick(g, B.fixedDt);
}
function enemy(g: Game, x: number, y: number, hp: number = B.enemy.hp) {
  const e = g.enemies.acquire()!;
  e.x = x; e.y = y; e.hp = e.maxHp = hp; e.attack = 1000; e.slow = e.flash = e.freeze = 0; e.slowFactor = 1; e.speed = 0;
  return e;
}

test('pool is bounded, reuses the same objects, and clears without reallocating', () => {
  let allocations = 0;
  const p = new ObjectPool(2, () => { allocations++; return { active: false }; });
  const a = p.acquire()!, b = p.acquire()!;
  assert.equal(p.acquire(), undefined); a.active = false; assert.equal(p.acquire(), a);
  p.clear(); assert.equal(a.active, false); assert.equal(b.active, false); assert.equal(allocations, 2);
});

test('first build consumes exactly its cost, with no repeat purchase until exit', () => {
  const g = setup(), p = g.pads[0]; g.grantScrap(5);
  g.player.x = p.x; g.player.y = p.y; tick(g, 2);
  assert.equal(p.level, 1); assert.equal(g.wallet, B.economy.startingScrap + 5 - p.baseCost);
  assert.equal(g.spent, p.baseCost); assert.equal(p.paid, 0); assert.equal(g.builtCount, 1);
  g.wallet += 100; tick(g, 3); assert.equal(p.level, 1);
  g.player.x = p.x - 70; tick(g, B.fixedDt); g.player.x = p.x; tick(g, p.cost * B.economy.depositInterval + 0.1);
  assert.equal(p.level, 2);
});

test('partial deposits survive leaving; no money creates no debt or free levels', () => {
  const g = setup(), p = g.pads[2]; g.wallet = 3;
  g.player.x = p.x; g.player.y = p.y; tick(g, 1);
  assert.equal(g.wallet, 0); assert.equal(p.paid, 3); assert.equal(p.level, 0);
  g.player.x += 90; tick(g, 1); assert.equal(p.paid, 3);
  g.wallet = p.cost - 3; g.player.x = p.x; tick(g, 3);
  assert.equal(p.level, 1); assert.equal(g.wallet, 0); assert.equal(p.paid, 0);
});

test('enemy death drops currency exactly once and player magnet deposits actual value', () => {
  const g = setup(), e = enemy(g, g.player.x, g.player.y);
  g.damageEnemy(e, 999); g.damageEnemy(e, 999);
  assert.equal(g.kills, 1); assert.equal(g.scraps.items.filter(s => s.active).length, B.scrap.piecesPerEnemy);
  tick(g, 0.65);
  assert.equal(g.wallet, B.economy.startingScrap + B.scrap.piecesPerEnemy * B.scrap.value);
  assert.equal(g.combo, B.scrap.piecesPerEnemy);
});

test('20 fast manual pickups activate map-wide fever; fever cannot self-renew', () => {
  const g = setup();
  for (let i = 0; i < 19; i++) g.recordPickup();
  assert.equal(g.fever, 0); g.recordPickup(); assert.equal(g.fever, B.fever.duration);
  g.dropScrap(50, 50); tick(g, 2);
  assert.equal(g.scraps.items.filter(s => s.active).length, 0);
  assert.equal(g.feverActivations, 1); assert.ok(g.fever < B.fever.duration); assert.equal(g.combo, 0);
  tick(g, 1.1); assert.equal(g.fever, 0);
});

test('slow manual pickups reset the combo window', () => {
  const g = setup(); g.recordPickup(); tick(g, B.fever.comboWindow + 0.1); g.recordPickup();
  assert.equal(g.combo, 1); assert.equal(g.fever, 0);
});

test('collector returns cargo to the core and does not earn player combo', () => {
  const g = setup(); g.wallet = 1000; buy(g, 'collector');
  g.player.x = 1450; g.player.y = 1450; const initial = g.wallet;
  g.dropScrap(CENTER - 190, CENTER); tick(g, 12);
  assert.equal(g.wallet - initial, B.scrap.piecesPerEnemy * B.scrap.value);
  assert.equal(g.combo, 0); assert.equal(g.feverActivations, 0);
  assert.equal(g.drones.items.reduce((n, d) => n + d.cargo, 0), 0);
});

test('multiple collectors cannot double-claim or double-credit currency', () => {
  const g = setup(); g.wallet = 10000;
  for (let i = 0; i < 5; i++) buy(g, 'collector');
  g.player.x = 1450; g.player.y = 1450; const before = g.wallet;
  for (let i = 0; i < 10; i++) g.dropScrap(CENTER - 240 + i * 10, CENTER - 200);
  tick(g, 30);
  assert.equal(g.wallet - before, 10 * B.scrap.piecesPerEnemy * B.scrap.value);
  assert.equal(g.drones.items.filter(d => d.active).length, B.drone.capacityPerKind);
});

test('repair drones cap at maximum HP and lethal core hits cannot be resurrected', () => {
  const g = setup(); g.wallet = 1000; buy(g, 'repair'); g.coreHp = g.coreMax - 3;
  tick(g, 5); assert.equal(g.coreHp, g.coreMax);
  g.coreHp = 1; const e = enemy(g, CENTER + 40, CENTER); e.attack = 0;
  tick(g, B.fixedDt); assert.equal(g.gameOver, true); assert.equal(g.coreHp, 0);
});

test('maximum repair fleet heals 4.8 HP/s but cannot cancel boss contact damage', () => {
  const g = setup(); g.wallet = 10000;
  for (let i = 0; i < B.drone.capacityPerKind + 1; i++) buy(g, 'repair');
  assert.equal(g.pads.find(p => p.kind === 'repair')!.level, 3);
  assert.equal(g.drones.items.filter(d => d.active).length, 3);
  g.player.x = CENTER + 250; g.player.y = CENTER + 250;
  g.coreHp = 200; tick(g, 1);
  assert.ok(Math.abs(g.coreHp - 204.8) < 1e-8);
  g.wave.number = 5; g.spawn('boss');
  const boss = g.enemies.items.find(e => e.active)!;
  boss.arrival = 0; boss.x = CENTER; boss.y = CENTER - 78; boss.speed = 0; boss.attack = 0;
  const before = g.coreHp; tick(g, 3);
  assert.ok(g.coreHp < before, `boss must outdamage repairs: ${before} -> ${g.coreHp}`);
});

test('post-evolution upgrades reach Lv8 with normal power growth and then stop charging', () => {
  const g = setup(); g.wallet = 10000;
  for (let i = 0; i < 8; i++) buy(g, 'gatling');
  const p = g.pads[0]; assert.equal(p.level, 8); assert.equal(evolutionTier(p.level), 2);
  assert.ok(Math.abs(turretPower(8) / turretPower(6) - 1.22 ** 2) < 1e-9);
  const wallet = g.wallet; buy(g, 'gatling');
  assert.equal(p.level, 8); assert.equal(g.wallet, wallet);
  p.kind = 'core'; p.level = p.limit;
  assert.equal(p.cost, B.core.repairCost);
  g.coreHp -= 100; buy(g, 'core');
  assert.equal(g.wallet, wallet - B.core.repairCost); assert.equal(g.coreHp, g.coreMax);
});

test('opening requires earned scrap; spawn cleanup gaps, global labels and boss rewards follow the rebalance', () => {
  const g = setup(); assert.ok(g.wallet < g.pads[0].cost);
  let total = 0;
  const cumulative = Array.from({ length: 6 }, (_, level) => total += padCost(15, level));
  assert.deepEqual(cumulative, [15, 36, 67, 111, 175, 267]);
  for (const pace of WAVE_PACING) assert.ok(pace.targetSeconds - pace.spawnSeconds >= 5 && pace.targetSeconds - pace.spawnSeconds <= 8);
  assert.ok(PAD_DEFINITIONS.every(p => /^[A-Z /]+$/.test(p.label)));
  g.wave.number = 5; g.spawn('boss'); const boss = g.enemies.items.find(e => e.active)!;
  assert.equal(boss.hp, bossHp(5)); boss.arrival = 0; g.damageEnemy(boss, Infinity);
  const drops = g.scraps.items.filter(s => s.active);
  assert.equal(drops.length, SCRAP_DROPS.bossPieces);
  assert.equal(drops.reduce((sum, s) => sum + s.value, 0), 180);
});

test('gatling evolves to twin/quad barrels and only every fifth round explodes', () => {
  assert.deepEqual([1, 2, 3, 5, 6].map(evolutionTier), [0, 0, 1, 1, 2]);
  for (const level of [1, 3, 6]) {
    const g = setup(), p = g.pads[0]; p.level = level;
    g.player.x = 1400; g.player.y = 1400; enemy(g, p.x - 280, p.y, 10000);
    tick(g, .14);
    const active = g.bullets.items.filter(b => b.active);
    assert.equal(active.length, level === 6 ? 4 : level === 3 ? 2 : 1);
    assert.equal(active.some(b => b.splash), false);
    if (level === 6) {
      g.bullets.clear(); p.cooldown = 0; tick(g, B.fixedDt);
      assert.equal(g.bullets.items.filter(b => b.active && b.splash).length, 1);
    }
  }
});

test('cryo slows; Tesla chain hits each target once and doubles damage on slowed enemies', () => {
  const g = setup(), p = g.pads.find(p => p.kind === 'tesla')!; p.level = 1;
  g.player.x = 1450; g.player.y = 1450;
  const a = enemy(g, p.x - 90, p.y, 200), b = enemy(g, p.x - 140, p.y, 200), c = enemy(g, p.x - 190, p.y, 200);
  a.slow = 10; tick(g, B.fixedDt);
  assert.equal(a.hp, 200 - B.turret.tesla.damage * 2);
  assert.equal(b.hp, 200 - B.turret.tesla.damage); assert.equal(c.hp, 200);
  const cryo = g.pads.find(p => p.kind === 'cryo')!; cryo.level = 1;
  const chilled = enemy(g, cryo.x + 90, cryo.y, 200); tick(g, B.fixedDt);
  assert.ok(chilled.slow > 0); assert.equal(chilled.hp, 200 - B.turret.cryo.damage);
});

test('railgun pierces collinear enemies and leaves off-axis enemies alone', () => {
  const g = setup(), p = g.pads.find(p => p.kind === 'railgun')!; p.level = 1;
  g.player.x = 1450; g.player.y = 1450;
  const a = enemy(g, p.x, p.y - 100, 200), b = enemy(g, p.x, p.y - 200, 200), c = enemy(g, p.x + 100, p.y - 200, 200);
  tick(g, B.fixedDt);
  assert.equal(p.charging, true); assert.equal(a.hp, 200);
  tick(g, B.micro.chargeSeconds - B.fixedDt); assert.equal(a.hp, 200);
  tick(g, B.fixedDt);
  assert.equal(a.hp, 200 - B.turret.railgun.damage); assert.equal(b.hp, 200 - B.turret.railgun.damage); assert.equal(c.hp, 200);
});

test('scrap pool saturation preserves all earned currency', () => {
  const g = setup();
  for (let i = 0; i < Math.ceil(B.scrap.capacity / B.scrap.piecesPerEnemy) + 5; i++) g.dropScrap(0, 0);
  const expected = (Math.ceil(B.scrap.capacity / B.scrap.piecesPerEnemy) + 5) * B.scrap.piecesPerEnemy * B.scrap.value;
  const onGround = g.scraps.items.reduce((n, s) => n + (s.active ? s.value : 0), 0);
  assert.equal(onGround + g.overflowScrap, expected); assert.equal(g.wallet - B.economy.startingScrap, g.overflowScrap);
});

test('reset clears construction, cargo, claims, effects and temporary fever', () => {
  const g = setup(); g.wallet = 1000; buy(g, 'collector'); buy(g, 'gatling');
  g.dropScrap(1, 1); for (let i = 0; i < 20; i++) g.recordPickup();
  g.reset(); assert.equal(g.wallet, B.economy.startingScrap); assert.equal(g.coreHp, B.core.hp);
  assert.equal(g.fever, 0); assert.equal(g.builtCount, 0); assert.equal(g.spent, 0);
  assert.ok(g.pads.every(p => p.level === 0 && p.paid === 0 && !p.lockedUntilExit));
  assert.ok([g.enemies, g.bullets, g.scraps, g.particles, g.numbers, g.beams, g.drones].every(pool => pool.items.every(item => !item.active)));
});

test('seeded 5-minute combat run preserves wallet accounting and all pool bounds', () => {
  const g = new Game(seeded(42));
  // Overprovision durability to stress the simulation for a full five minutes,
  // independently of whether the wandering input is a competent defense strategy.
  g.coreHp = g.coreMax = 10000000;
  for (let i = 0; i < 60 * 300 && !g.gameOver; i++) {
    if (g.draft.active) g.chooseCard(0);
    const a = i / 500;
    g.update(B.fixedDt, Math.cos(a), Math.sin(a));
    assert.ok(Number.isFinite(g.player.x) && Number.isFinite(g.coreHp));
    assert.ok(g.wallet >= 0); assert.equal(g.wallet + g.spent, B.economy.startingScrap + g.earned);
  }
  assert.ok(g.kills > 0); assert.ok(g.elapsed >= 299.9);
  assert.equal(g.scraps.items.length, B.scrap.capacity); assert.equal(g.enemies.items.length, B.enemy.capacity);
});

test('wave countdown, exact formula counts, spawn backpressure, and boss cadence', () => {
  const w = new WaveDirector(); let spawned = 0, bosses = 0;
  const spawn = (kind: string) => { spawned++; if (kind === 'boss') bosses++; return true; };
  assert.equal(w.countdown, 0);
  w.update(B.fixedDt, 0, () => false); assert.equal(w.spawned, 0);
  for (let wave = 1; wave <= 6; wave++) {
    const before = spawned;
    for (let i = 0; i < 10000 && w.phase !== 'draft'; i++) w.update(B.fixedDt, 0, spawn);
    assert.equal(w.phase, 'draft');
    assert.equal(spawned - before, Math.floor(8 + wave * 3.5) + Number(wave % 5 === 0));
    assert.equal(w.hp, enemyHp(wave)); w.next();
  }
  assert.equal(bosses, 1); assert.equal(w.number, 7);
});

test('wave clear opens unique cards, freezes simulation, and selection resumes once', () => {
  const g = new Game(seeded(12));
  g.wave.phase = 'combat'; g.wave.spawned = g.wave.count; g.wave.spawnClock = 10;
  tick(g, B.wave.pacing.postClearLootSeconds + 2 * B.fixedDt); assert.equal(g.draft.active, true);
  assert.equal(new Set(g.draft.choices).size, 3);
  const elapsed = g.elapsed, hp = g.coreHp, wallet = g.wallet, x = g.player.x;
  g.fever = 2; tick(g, 10);
  assert.equal(g.elapsed, elapsed); assert.equal(g.coreHp, hp); assert.equal(g.wallet, wallet); assert.equal(g.fever, 2); assert.equal(g.player.x, x);
  assert.equal(g.chooseCard(-1), false); assert.equal(g.chooseCard(3), false);
  assert.equal(g.chooseCard(1), true); assert.equal(g.chooseCard(1), false);
  assert.equal(g.wave.number, 2); assert.equal(g.wave.phase, 'countdown'); assert.equal(g.wave.countdown, 3);
});

test('draft filtering excludes unavailable synergies and capped cards without duplicate choices', () => {
  const draft = new CardDraft(seeded(11));
  for (let i = 0; i < CARDS.length; i++) if (Number.isFinite(CARDS[i].maxStacks)) draft.stacks[i] = CARDS[i].maxStacks;
  for (let n = 0; n < 100; n++) {
    draft.open(condition => condition === 'any');
    assert.equal(new Set(draft.choices).size, 3);
    for (const index of draft.choices) assert.ok(['scrap', 'magnet', 'core'].includes(CARDS[index].id));
    draft.choose(n % 3);
  }
});

test('every card changes its declared run modifier and core repair applies immediately', () => {
  for (let i = 0; i < CARDS.length; i++) {
    const g = setup(), card = CARDS[i], before = g.modifiers[card.modifier];
    g.draft.active = true; g.draft.choices[0] = i; g.coreHp = 10;
    assert.equal(g.chooseCard(0), true); assert.notEqual(g.modifiers[card.modifier], before); assert.equal(g.draft.stacks[i], 1);
    if (card.id === 'core') { assert.equal(g.coreMax, 360); assert.equal(g.coreHp, 154); }
  }
});

test('fractional scrap bonus is preserved across small pickups and drone-sized deposits', () => {
  const a = setup(), b = setup(); a.modifiers.scrapGain = b.modifiers.scrapGain = 1.25;
  for (let i = 0; i < 10; i++) a.grantScrap(2);
  b.grantScrap(20); assert.equal(a.earned, 25); assert.equal(a.earned, b.earned);
  assert.equal(a.wallet + a.spent, B.economy.startingScrap + a.earned);
});

test('Tesla evolves from 2 to 4 to 6 chains with 2.5x slowed damage in final tier', () => {
  for (const level of [1, 3, 6]) {
    const g = setup(), p = g.pads.find(p => p.kind === 'tesla')!; p.level = level;
    const targets = Array.from({ length: 7 }, (_, i) => enemy(g, p.x - 60 - i * 20, p.y, 1000));
    for (const e of targets) e.slow = 10;
    tick(g, B.fixedDt);
    assert.equal(targets.filter(e => e.hp < 1000).length, level === 1 ? 2 : level === 3 ? 4 : 6);
    const expected = B.turret.tesla.damage * turretPower(level) * (level === 6 ? 2.5 : 2);
    assert.ok(Math.abs(targets[0].hp - (1000 - expected)) < 1e-9);
  }
});

test('Cryo slow tiers and final freeze stop movement and sustain a frost field', () => {
  for (const level of [1, 3, 6]) {
    const g = setup(), p = g.pads.find(p => p.kind === 'cryo')!; p.level = level;
    const e = enemy(g, p.x + 90, p.y, 1000); e.speed = 50;
    tick(g, B.fixedDt); assert.equal(e.slowFactor, level === 1 ? 0.65 : 0.5);
    if (level === 6) {
      const x = e.x, y = e.y; tick(g, 0.2); assert.equal(e.x, x); assert.equal(e.y, y);
      assert.ok(g.fields.items.some(f => f.active && f.cryo));
    }
  }
});

test('rail evolution knocks back and leaves damaging plasma after the shot', () => {
  const g = setup(), p = g.pads.find(p => p.kind === 'railgun')!; p.level = 6;
  const e = enemy(g, p.x, p.y - 110, 1000), y = e.y;
  tick(g, B.fixedDt + B.micro.chargeSeconds); assert.ok(e.y < y); assert.ok(g.fields.items.some(f => f.active && !f.cryo));
  p.cooldown = Infinity; const hp = e.hp; tick(g, 0.6); assert.ok(e.hp < hp);
});

test('piercing bullets damage each target once while multishot creates extra player bullets', () => {
  const g = setup(); g.player.cooldown = 0; g.modifiers.pierce = 1;
  const a = enemy(g, g.player.x + 65, g.player.y, 100), b = enemy(g, g.player.x + 105, g.player.y, 100);
  tick(g, B.fixedDt); g.player.cooldown = Infinity; tick(g, 0.2);
  assert.equal(a.hp, 100 - B.player.damage); assert.equal(b.hp, 100 - B.player.damage);
  g.bullets.clear(); g.modifiers.multishot = 2; g.player.cooldown = 0; tick(g, B.fixedDt);
  assert.equal(g.bullets.items.filter(b => b.active).length, 3);
});

test('death synergies use a bounded queue and never double-count kills', () => {
  const g = setup(); g.modifiers.iceExplosion = true; g.modifiers.stormChance = 1;
  const targets = Array.from({ length: 20 }, (_, i) => enemy(g, CENTER - 150 + i * 2, CENTER - 180, 5));
  for (const e of targets) e.slow = 10;
  g.damageEnemy(targets[0], 999); tick(g, B.fixedDt);
  assert.equal(g.kills, 20); assert.equal(g.scraps.items.filter(s => s.active).length, 20 * B.scrap.piecesPerEnemy);
  tick(g, B.fixedDt); assert.equal(g.kills, 20);
});

test('evolution thresholds trigger gold ring, EVOLVED text and slow-motion request once', () => {
  const g = setup(); g.wallet = 10000;
  buy(g, 'gatling'); buy(g, 'gatling'); assert.equal(g.evolutionSerial, 0);
  buy(g, 'gatling'); assert.equal(g.evolutionSerial, 1); assert.equal(g.evolutionSlow, 0.15);
  assert.ok(g.numbers.items.some(n => n.active && n.text === 'EVOLVED!'));
  buy(g, 'gatling'); buy(g, 'gatling'); buy(g, 'gatling'); assert.equal(g.evolutionSerial, 2);
});

test('waves 3/6 unlock their own side, pad slots and drills; draft time produces no scrap', () => {
  const g = new Game(seeded(5));
  for (const wave of [3, 6]) {
    g.wave.number = wave; g.wave.phase = 'combat'; g.wave.spawned = g.wave.count;
    tick(g, B.wave.pacing.postClearLootSeconds + 2 * B.fixedDt); assert.equal(g.expansionStage, wave === 3 ? 1 : 2);
    const before = g.drills.map(d => d.stored); tick(g, 5); assert.deepEqual(g.drills.map(d => d.stored), before);
    assert.equal(g.chooseCard(0), true);
  }
  g.player.x = g.drills[1].x; g.player.y = g.drills[1].y; g.drills[1].stored = 20;
  const before = g.wallet; tick(g, B.fixedDt); assert.equal(g.wallet - before, 20);
  assert.ok(g.rightBound > CENTER + B.expansion.initialHalfWidth);
  g.reset(); assert.equal(g.expansionStage, 0); assert.equal(g.draft.stacks.reduce((a, b) => a + b), 0);
  assert.equal(g.modifiers.scrapGain, 1); assert.ok(g.drills.every(d => d.stored === 0));
});

test('new first-wave pacing allows a first tower and a 25-30s card', t => {
  const g = new Game(seeded(22)); const p = g.pads[0];
  let builtAt = 0;
  for (let frame = 0; frame < 60 * 40 && !g.gameOver; frame++) {
    let x=p.x,y=p.y;
    if(g.wallet < p.cost-p.paid && p.level===0){
      let nearest=Infinity;
      for(const scrap of g.scraps.items)if(scrap.active){const d=Math.hypot(scrap.x-g.player.x,scrap.y-g.player.y);if(d<nearest){nearest=d;x=scrap.x;y=scrap.y;}}
    }
    const dx = x - g.player.x, dy = y - g.player.y, distance = Math.hypot(dx, dy);
    const speed = Math.min(1, distance / (B.player.speed * B.fixedDt));
    g.update(B.fixedDt, distance ? dx / distance * speed : 0, distance ? dy / distance * speed : 0);
    if (p.level > 0 && !builtAt) builtAt = g.elapsed;
    if (g.draft.active) break;
  }
  assert.ok(builtAt > 0 && builtAt <= 15); assert.equal(g.draft.active, true);
  assert.ok(g.elapsed >= 25 - 1e-6 && g.elapsed <= 30 + 1e-6, `clear ${g.elapsed}s`);
  t.diagnostic(`New baseline: first build ${builtAt.toFixed(1)}s; first card ${g.elapsed.toFixed(1)}s. Automated route, not human retention data.`);
});

function fakeSDK() {
  const events: string[] = [];
  const api: PokiSDK = {
    async init() { events.push('init'); }, gameLoadingFinished() { events.push('loaded'); },
    gameplayStart() { events.push('start'); }, gameplayStop() { events.push('stop'); },
    async rewardedBreak() { events.push('reward'); return true; },
    async commercialBreak() { events.push('commercial'); },
  };
  return { api, events };
}

test('SDK init/loading/start/stop are ordered; pause is idempotent and ads block before calls', async () => {
  const { api, events } = fakeSDK(); let blocked = false;
  api.rewardedBreak = async () => { assert.equal(blocked, true); assert.equal(events.at(-1), 'stop'); return true; };
  const sdk = new PokiClient('poki', api, busy => { blocked = busy; });
  sdk.setPlaying(true); assert.deepEqual(events, []);
  await sdk.init(); assert.deepEqual(events, ['init', 'loaded', 'start']);
  sdk.setPlaying(false); sdk.setPlaying(false); sdk.setPlaying(true);
  assert.deepEqual(events.slice(-2), ['stop', 'start']);
  assert.equal(await sdk.rewarded(), 'rewarded'); assert.equal(blocked, false);
  assert.equal(events.at(-1), 'start');
});

test('cancelled/rejected ads give no success, unlock controls, and respect focus loss', async () => {
  const { api, events } = fakeSDK(); let settle!: (value: boolean) => void; let blocked = false;
  api.rewardedBreak = () => new Promise(resolve => { settle = resolve; });
  const sdk = new PokiClient('poki', api, busy => { blocked = busy; });
  await sdk.init(); sdk.setPlaying(true); const promise = sdk.rewarded();
  assert.equal(await sdk.rewarded(), 'busy'); assert.equal(sdk.busy, true);
  sdk.setPlaying(false); settle(false); assert.equal(await promise, 'cancelled');
  assert.equal(blocked, false); assert.equal(events.at(-1), 'stop');
  api.rewardedBreak = async () => { throw new Error('no fill'); };
  assert.equal(await sdk.rewarded(), 'unavailable'); assert.equal(sdk.busy, false);
});

test('commercial cooldown is 120 seconds and rewarded ads prevent back-to-back commercials', async () => {
  const { api, events } = fakeSDK(); let now = 0;
  const sdk = new PokiClient('poki', api, () => {}, () => now);
  await sdk.init(); assert.equal(await sdk.commercial(), true);
  now = 119.9; assert.equal(await sdk.commercial(), false);
  now = 120; assert.equal(await sdk.commercial(), true);
  now = 241; await sdk.rewarded(); assert.equal(await sdk.commercial(), false);
  now = 361; assert.equal(await sdk.commercial(), true);
  assert.equal(events.filter(e => e === 'commercial').length, 3);
});

test('offline/failed SDK never silently grants a reward; development mock is explicit', async () => {
  const offline = new PokiClient('offline', undefined, () => {}); await offline.init();
  assert.equal(await offline.rewarded(), 'unavailable');
  const { api } = fakeSDK(); api.init = async () => { throw new Error('blocked'); };
  const failed = new PokiClient('poki', api, () => {}); assert.equal(await failed.init(), false);
  assert.equal(await failed.rewarded(), 'unavailable');
  const mock = new PokiClient('mock', undefined, () => {}, () => 0, async () => true);
  await mock.init(); assert.equal(mock.mode, 'mock'); assert.equal(await mock.rewarded(), 'rewarded');
});

test('boss take-all applies three different cards exactly once and advances only one wave', () => {
  const g = setup(); g.wave.number = 5; g.wave.phase = 'draft'; g.draft.active = true;
  g.draft.choices[0] = 7; g.draft.choices[1] = 9; g.draft.choices[2] = 11;
  assert.equal(g.takeAllCards(), true); assert.equal(g.takeAllCards(), false);
  assert.equal(g.wave.number, 6); assert.equal(g.modifiers.scrapGain, 1.25); assert.equal(g.modifiers.moveSpeed, 1.15); assert.equal(g.coreMax, 360);
  assert.equal(g.draft.stacks.reduce((a, b) => a + b), 3);
});

test('reroll is once per draft; shield is once per run; boost/shield timers freeze on draft', () => {
  const g = setup(); g.draft.active = true;
  assert.equal(g.rerollCards(), true); assert.equal(g.rerollCards(), false);
  g.coreHp = 80; assert.equal(g.rewardShield(), true); assert.equal(g.coreHp, g.coreMax);
  g.coreHp = 80; assert.equal(g.rewardShield(), false);
  g.scrapBoost = 180; const shield = g.shield; tick(g, 5);
  assert.equal(g.scrapBoost, 180); assert.equal(g.shield, shield);
  const before = g.wallet; g.grantScrap(10); assert.equal(g.wallet - before, 20);
  g.reset(); assert.equal(g.scrapBoost, 0); assert.equal(g.shieldUsed, false); assert.equal(g.draft.rerolls, 0);
});

test('temporary decals expire while battle scar events survive; boss death reserves shake contrast', () => {
  const g = setup(); const boss = enemy(g, CENTER, CENTER - 220, 100); boss.kind = 'boss';
  g.damageEnemy(boss, 1000); assert.equal(g.hitStop, 0); assert.equal(g.shake, 0); assert.equal(g.bossSerial, 1);
  assert.ok(g.decals.items.some(d => d.active)); tick(g, B.polish.decalSeconds + 0.1);
  assert.ok(g.decals.items.every(d => !d.active));
  assert.ok(g.craft.scars.items.some(mark=>mark.active));
  g.reset(); assert.equal(g.hitStop, 0); assert.ok(g.decals.items.every(d => !d.active));
});

test('15-wave late-game stress preserves bounded pools with 100 enemies and 384 bullets', t => {
  const g = setup(); g.expansionStage = 2; g.wave.number = 15; g.coreHp = g.coreMax = 1e8;
  for (const p of g.pads) if (p.isTurret) p.level = 6;
  for (let i = 0; i < 100; i++) {
    const e = enemy(g, CENTER + Math.cos(i) * 270, CENTER + Math.sin(i) * 270, 10000); e.speed = 40;
  }
  for (let i = 0; i < B.bullet.capacity; i++) {
    const b = g.bullets.acquire()!; b.x = b.previousX = CENTER; b.y = b.previousY = CENTER;
    b.vx = Math.cos(i) * B.bullet.speed; b.vy = Math.sin(i) * B.bullet.speed; b.life = B.bullet.life; b.damage = 2;
    b.hitMask.fill(0); b.pierce = 1; b.color = '#fff';
  }
  const samples: number[] = [];
  for (let i = 0; i < 3600; i++) {
    const before = performance.now(); g.update(B.fixedDt, 0, 0); samples.push(performance.now() - before);
    assert.ok(Number.isFinite(g.coreHp)); assert.equal(g.enemies.items.length, 160); assert.equal(g.bullets.items.length, 384);
  }
  samples.sort((a, b) => a - b);
  t.diagnostic(`Node simulation only: p95 ${samples[Math.floor(samples.length * .95)].toFixed(3)}ms; max ${samples.at(-1)!.toFixed(3)}ms. Excludes rendering/audio/Chrome GC and does not establish mobile 60fps.`);
});

test('audio uses a compressor, per-sound cooldown and bounded polyphony; mute is immediate', async () => {
  const original = globalThis.AudioContext; let oscillators = 0, compressors = 0, noises = 0;
  const frequencies: number[] = [];
  let now = 1; const gains: { value: number }[] = [];
  const param = () => ({ value: 0, setValueAtTime(value: number) { this.value = value; }, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
  class AudioStub {
    state = 'running'; sampleRate = 48000; destination = {};
    get currentTime() { return now; }
    async resume() {}
    createGain() { const gain = param(); gains.push(gain); return { gain, connect() {}, disconnect() {} }; }
    createDynamicsCompressor() { compressors++; return { threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), connect() {} }; }
    createBiquadFilter() { return { frequency: param(), Q: param(), type: '', connect() {} }; }
    createMediaElementSource() { return { connect() {} }; }
    createBuffer(_: number, frames: number) { return { getChannelData() { return new Float32Array(frames); } }; }
    createOscillator() { oscillators++; return { frequency: { ...param(), setValueAtTime(value: number) { frequencies.push(value); } }, connect() {}, disconnect() {}, start() {}, stop() {}, onended: null, type: 'sine' }; }
    createBufferSource() {noises++;return {buffer:null,playbackRate:param(),connect(){},disconnect(){},start(){},stop(){},onended:null};}
  }
  globalThis.AudioContext = AudioStub as unknown as typeof AudioContext;
  try {
    const sfx = new Sfx(undefined, async () => ({ duration: 200 }) as AudioBuffer); await sfx.unlock(); assert.equal(compressors, 1);
    for (let i = 0; i < 100; i++) sfx.shot(); assert.equal(oscillators, 1);
    for (let i = 0; i < 100; i++) { now += .1; sfx.shot(); }
    assert.equal(oscillators+noises, B.audio.voiceLimit-B.audio.bossVoiceReserve);
    sfx.impact(CombatSound.bossExplosion);assert.equal(oscillators+noises,B.audio.voiceLimit);
    now+=1;sfx.impact(CombatSound.bossExplosion);assert.equal(oscillators+noises,B.audio.voiceLimit);
    sfx.setBlocked(true); assert.equal(gains[0].value, 0);
    sfx.setBlocked(false); sfx.setMuted(true); assert.equal(gains[0].value, 0);
    const build = new Sfx(undefined, async () => ({ duration: 200 }) as AudioBuffer); await build.unlock();
    frequencies.length = 0;
    build.buildTick(0); build.buildTick(1); assert.equal(frequencies.length, 1);
    now += .1; build.buildTick(.5); now += .1; build.buildTick(1);
    assert.equal(frequencies.length, 3);
    assert.ok(frequencies[0] < frequencies[1] && frequencies[1] < frequencies[2]);
    build.buildComplete(); build.buildComplete(); assert.equal(frequencies.length, 6);
    assert.deepEqual(frequencies.slice(-3), [523.25, 659.25, 783.99]);
    build.setBlocked(true); now += .2; build.buildTick(.5); build.buildComplete();
    assert.equal(frequencies.length, 6);
  } finally { globalThis.AudioContext = original; }
});

test('background paints once and repeated draws only blit the cache', () => {
  let paintCalls = 0, blits = 0;
  const paint = new Proxy({}, { get: () => () => { paintCalls++; }, set: () => true });
  const image = { width: 1600, height: 1600, getContext: () => paint } as unknown as OffscreenCanvas;
  const cache = new BackgroundCache(image); const initial = paintCalls;
  assert.ok(initial > 0);
  const target = { drawImage: (source: unknown) => { assert.equal(source, image); blits++; } } as unknown as CanvasRenderingContext2D;
  for (let frame = 0; frame < 600; frame++) cache.draw(target);
  assert.equal(paintCalls, initial); assert.equal(blits, 600); assert.equal(cache.paintCount, 1);
});

test('normal and critical damage labels differ; white hit flash lasts 60ms', () => {
  const g = setup(), e = enemy(g, CENTER - 200, CENTER - 100, 1000);
  g.damageEnemy(e, 12, false, e.x - 10, e.y);
  assert.equal(e.flash, .06); assert.equal(e.hitAngle, 0);
  let label = g.numbers.items.find(n => n.active && n.damage)!;
  assert.equal(label.text, '12'); assert.equal(label.color, '#ffffff'); assert.equal(label.pop, 1);
  tick(g, .05); assert.ok(e.flash > 0); tick(g, .02); assert.equal(e.flash, 0);
  g.damageEnemy(e, 30, true, e.x, e.y + 10);
  label = g.numbers.items.find(n => n.active && n.damage && n.pop > 1)!;
  assert.equal(label.text, '30'); assert.equal(label.pop, 1.4); assert.equal(label.color, '#ffc369');
});

test('slowed Tesla targets receive critical numeric popups', () => {
  const g = setup(), p = g.pads.find(p => p.kind === 'tesla')!; p.level = 1;
  const e = enemy(g, p.x - 100, p.y, 1000); e.slow = 2;
  tick(g, B.fixedDt);
  assert.ok(g.numbers.items.some(n => n.active && n.damage && n.text === '40' && n.pop === 1.4));
});

test('bullet trails and casing pools remain bounded and expire after shooting stops', () => {
  const g = setup(); enemy(g, g.player.x + 250, g.player.y, 1000); g.player.cooldown = 0;
  tick(g, B.fixedDt); g.player.cooldown = Infinity;
  assert.ok(g.casings.items.some(c => c.active)); assert.ok(g.trails.items.some(t => t.active));
  g.bullets.clear(); tick(g, B.fixedDt * 3); assert.ok(g.trails.items.some(t => t.active));
  tick(g, B.fixedDt); assert.ok(g.trails.items.every(t => !t.active));
  tick(g, B.polish.casingSeconds); assert.ok(g.casings.items.every(c => !c.active));
  assert.equal(g.trails.items.length, B.polish.trailCapacity); assert.equal(g.casings.items.length, B.polish.casingCapacity);
});

test('core damage danger cue lasts 250ms, ignores shielded hits, and resets', () => {
  const g = setup(), e = enemy(g, CENTER + 40, CENTER); e.attack = 0;
  tick(g, B.fixedDt); assert.equal(g.coreDanger, .25);
  tick(g, .2); assert.ok(g.coreDanger > 0); tick(g, .06); assert.equal(g.coreDanger, 0);
  g.shield = 5; e.attack = 0; tick(g, B.fixedDt); assert.equal(g.coreDanger, 0);
  g.reset(); assert.equal(g.shakeAngle, 0); assert.equal(g.coreDanger, 0);
  assert.ok(g.trails.items.every(t => !t.active)); assert.ok(g.casings.items.every(c => !c.active));
});

test('frame metrics reuse their buffers and report a synthetic 60Hz sample', () => {
  const metrics = new FrameMetrics();
  for (let i = 0; i < 179; i++) assert.equal(metrics.record(2, 1000 / 60), false);
  assert.equal(metrics.record(2, 1000 / 60), true);
  assert.ok(Math.abs(metrics.fps - 60) < .001); assert.equal(metrics.cpuP95, 2);
  metrics.discardPartial(); assert.equal(metrics.record(3, 1000 / 60), false);
});

test('critical labels replace normal damage when the fixed popup pool is full', () => {
  const g = setup();
  for (let i = 0; i < B.fx.numberCapacity; i++) g.text(i, 0, '1', '#ffffff', false, true);
  assert.equal(g.numbers.acquire(), undefined);
  g.text(0, 0, '100', '#ffc369', true, true);
  assert.ok(g.numbers.items.some(n => n.active && n.text === '100' && n.pop === 1.4));
  assert.equal(g.numbers.items.length, B.fx.numberCapacity);
});

function musicHarness() {
  const ramps: { type: string; value: number; time: number }[] = [];
  const gains: ReturnType<typeof param>[] = [], filters: { frequency: ReturnType<typeof param>; type: string }[] = [];
  const sources: { loop: boolean; stopped: boolean; offset: number }[] = [], urls: string[] = [];
  const links: [unknown, unknown][] = [];
  const reports: { state: string; track: string; cutoff: number }[] = [];
  const param = () => ({ value: 0, setValueAtTime(value: number) { this.value = value; }, linearRampToValueAtTime(value: number, time: number) { ramps.push({ type: 'linear', value, time }); this.value = value; }, exponentialRampToValueAtTime(value: number, time: number) { ramps.push({ type: 'exponential', value, time }); this.value = value; }, cancelScheduledValues() {} });
  function node<T extends object>(properties: T) { return Object.assign(properties, { connect(destination: unknown) { links.push([this, destination]); }, disconnect() {} }); }
  const context = {
    currentTime: 0, state: 'running', destination: {}, resumes: 0,
    async resume() { this.resumes++; this.state = 'running'; },
    createGain() { const gain = param(); gains.push(gain); return node({ gain }); },
    createBiquadFilter() { const filter = node({ type: '', frequency: param(), Q: param() }); filters.push(filter); return filter; },
    createDynamicsCompressor() { return node({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }); },
    createBufferSource() {
      const source = node({ buffer: null, loop: false, stopped: false, offset: -1,
        start(_: number, offset: number) { this.offset = offset; }, stop() { this.stopped = true; } });
      sources.push(source); return source;
    },
  };
  const audioContext = context as unknown as AudioContext;
  const music = new Bgm((state, track, cutoff) => reports.push({ state, track, cutoff }), async (received, url) => {
    assert.equal(received, audioContext); urls.push(url); return { duration: 200 } as AudioBuffer;
  });
  return { music, context, audioContext, sources, urls, gains, filters, reports, ramps, links };
}

test('buffer BGM uses relative MP3s, loops and crossfades for 1.5 seconds without redecoding', async () => {
  const h = musicHarness(); h.music.setState(true, false, false); h.music.attach(h.audioContext, {} as AudioNode);
  await h.music.ready;
  assert.deepEqual(h.urls, ['./audio/bgm-main.mp3', './audio/bgm-boss.mp3']);
  assert.equal(h.sources.length, 2); assert.ok(h.sources.every(source => source.loop));
  h.context.currentTime = 37; h.music.setState(true, true, false);
  assert.deepEqual(h.ramps.slice(-2), [{ type: 'linear', value: 0, time: 38.5 }, { type: 'linear', value: 1, time: 38.5 }]);
  assert.equal(h.reports.at(-1)!.track, 'boss');
  h.music.setState(true, false, false);
  assert.equal(h.sources.length, 2); assert.equal(h.reports.at(-1)!.track, 'main');
  h.music.setBlocked(true);
  assert.ok(h.sources.every(source => source.stopped));
  h.context.currentTime = 80; h.music.setBlocked(false);
  assert.equal(h.sources[2].offset, 37); assert.equal(h.sources[3].offset, 37);
});

test('one engine routes filtered BGM and unfiltered SFX through compressor then master; mute persists', async () => {
  const h = musicHarness(), original = globalThis.AudioContext;
  globalThis.AudioContext = class { constructor() { return h.context; } } as unknown as typeof AudioContext;
  const stored = new Map<string, string>([[MUTE_STORAGE_KEY, 'true']]);
  const storage = { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => { stored.set(key, value); } };
  try {
    h.context.state = 'suspended';
    const engine = new AudioEngine(storage); await engine.unlock(); await engine.unlock();
    assert.equal(h.context.resumes, 1); assert.equal(engine.master!.gain.value, 0);
    assert.equal(engine.bgmBus!.gain.value, .35); assert.equal(engine.sfxBus!.gain.value, .8);
    assert.ok(h.links.some(([from, to]) => from === engine.bgmBus && to === engine.filter));
    const compressor = h.links.find(([from]) => from === engine.filter)![1];
    assert.ok(h.links.some(([from, to]) => from === engine.sfxBus && to === compressor));
    assert.ok(h.links.some(([from, to]) => from === compressor && to === engine.master));
    assert.ok(h.links.some(([from, to]) => from === engine.master && to === h.context.destination));
    engine.setMuffled(true); assert.deepEqual(h.ramps.at(-1), { type: 'exponential', value: 600, time: .25 });
    engine.setMuffled(false); assert.deepEqual(h.ramps.at(-1), { type: 'exponential', value: 20000, time: .2 });
    engine.setSystemMuted(true); engine.setSystemMuted(false); assert.equal(engine.master!.gain.value, 0);
    engine.setUserMuted(false); assert.equal(engine.master!.gain.value, B.audio.masterGain);
    engine.setSystemMuted(true); engine.setUserMuted(false); assert.equal(engine.master!.gain.value, 0);
    engine.setUserMuted(true); engine.setSystemMuted(false); assert.equal(engine.master!.gain.value, 0);
    assert.equal(new AudioEngine(storage).userMuted, true);
    const denied = new AudioEngine({ getItem() { throw Error('denied'); }, setItem() { throw Error('denied'); } });
    denied.setUserMuted(true); assert.equal(denied.userMuted, true);
  } finally { globalThis.AudioContext = original; }
});

test('missing or undecodable BGM warns once per track and never rejects readiness', async () => {
  const h = musicHarness(), original = console.warn, warnings: unknown[][] = [];
  console.warn = (...args) => { warnings.push(args); };
  try {
    const music = new Bgm((state, track, cutoff) => h.reports.push({ state, track, cutoff }), async () => { throw new Error('decode/404'); });
    music.setState(true, false, false); music.attach(h.audioContext, {} as AudioNode); await music.ready;
    music.retry(); music.setState(true, true, true);
    assert.equal(warnings.length, 2); assert.equal(h.sources.length, 0);
    assert.equal(h.reports.at(-1)!.state, 'unavailable');
  } finally { console.warn = original; }
});

test('BGM loading during system mute stays silent; one missing track falls back without churn', async () => {
  const h = musicHarness(), original = console.warn; console.warn = () => {};
  let finish!: (buffer: AudioBuffer) => void;
  try {
    const music = new Bgm(undefined, async (_, url) => {
      if (url.includes('boss')) throw Error('missing');
      return new Promise<AudioBuffer>(resolve => { finish = resolve; });
    });
    music.setState(true, true, false); music.attach(h.audioContext, {} as AudioNode); music.setBlocked(true);
    finish({ duration: 10 } as AudioBuffer); await music.ready;
    assert.equal(h.sources.length, 0); music.setBlocked(false);
    assert.equal(h.sources.length, 1); assert.equal(h.gains[0].value, 1);
    for (let i = 0; i < 100; i++) music.setState(true, true, false);
    assert.equal(h.sources.length, 1);
  } finally { console.warn = original; }
});

test('every UI selector exists and reward actions are disabled until SDK initialization', () => {
  const main = fs.readFileSync('src/main.ts', 'utf8'), html = fs.readFileSync('index.html', 'utf8') + fs.readFileSync('src/ui/campaignShell.ts', 'utf8');
  for (const match of main.matchAll(/querySelector[^\n]*?\('#([^']+)'\)/g)) assert.ok(html.includes(`id="${match[1].split(/[^\w-]/)[0]}"`), match[1]);
  assert.match(html, /id="take-all" disabled/); assert.match(html, /id="reroll" disabled/);
});


test('HP curve changes from 1.18 to 1.22 after W5; costs and evolution jumps follow the new budget', () => {
  for (let wave = 1; wave <= 15; wave++) {
    const expected = Math.floor(20 * 1.18 ** Math.min(wave - 1, 4) * 1.22 ** Math.max(0, wave - 5));
    assert.equal(enemyHp(wave), expected);
  }
  const g = setup();
  assert.deepEqual(g.pads.slice(0, 5).map(p => p.cost), [15, 15, 25, 25, 40]);
  g.pads[0].level = 1; assert.equal(g.pads[0].cost, Math.floor(15 * B.economy.costGrowth));
  assert.ok(Math.abs(turretPower(2) / turretPower(1) - 1.22) < 1e-9);
  assert.ok(Math.abs(turretPower(3) / turretPower(2) - 1.6) < 1e-9);
  assert.ok(Math.abs(turretPower(6) / turretPower(5) - 1.6) < 1e-9);
});

test('W5 reference loadout kills a boss in 20-25s of focused single-target fire', t => {
  const g = setup(); jumpWave(g, 5, true); g.player.cooldown = 0;
  assert.ok(g.spawn('boss'));
  const boss = g.enemies.items.find(e => e.active)!;
  boss.x = CENTER; boss.y = CENTER - 90; boss.attack = Infinity;
  let firstDamage = -1;
  for (let frame = 0; frame < 60 * 30 && boss.active; frame++) {
    g.update(B.fixedDt, 0, 0);
    if (boss.hp < boss.maxHp && firstDamage < 0) firstDamage = g.elapsed;
  }
  const ttk = g.elapsed - firstDamage;
  assert.equal(boss.active, false); assert.ok(ttk >= 20 && ttk <= 25, `TTK ${ttk}`);
  assert.equal(boss.maxHp, bossHp(5));
  t.diagnostic(`W5 boss HP ${boss.maxHp}; 2x Tier2 Gatling + basic player ideal DPS ${estimatedDps(g).toFixed(1)}; measured first-hit TTK ${ttk.toFixed(2)}s.`);
});

test('weighted runner/tank cannot appear before waves 2/4 and W10 targets at least a minute', () => {
  for (let wave = 1; wave <= 4; wave++) {
    const w = new WaveDirector(seeded(5)); w.number = wave; w.countdown = 0;
    const kinds: string[] = [];
    for (let i = 0; i < 10000 && w.phase !== 'draft'; i++) w.update(B.fixedDt, 0, kind => { kinds.push(kind); return true; });
    if(wave<2)assert.equal(kinds.includes('runner'),false);if(wave<4)assert.equal(kinds.includes('tank'),false);
  }
  const w = new WaveDirector(); w.number = 10; assert.ok(w.targetSeconds >= 60);
});

test('valuable scrap preserves three objects and grants 5x/20x actual value including overflow', () => {
  assert.equal(scrapGrade(1, 0), 0); assert.equal(scrapGrade(3, 0), 1); assert.equal(scrapGrade(6, 0), 2);
  assert.equal(scrapGrade(5, 1, true), 1); assert.equal(scrapGrade(10, 1, true), 2);
  for (const wave of [5, 10]) {
    const g = setup(); g.wave.number = wave; g.dropScrap(10, 10, 3, true);
    const drops = g.scraps.items.filter(s => s.active); assert.equal(drops.length, 3);
    assert.equal(drops[0].value, B.scrap.value * (wave === 5 ? 5 : 20));
    const expected = drops.reduce((total, drop) => total + drop.value, 0);
    for (const drop of drops) g.collect(drop, false);
    assert.equal(g.earned, expected);
    for (const item of g.scraps.items) item.active = true;
    const before = g.earned; g.dropScrap(10, 10, 3, true); assert.equal(g.earned - before, expected);
  }
  assert.deepEqual(SCRAP_GRADES.map(grade => grade.multiplier), [1, 5, 20]);
});

test('debug skips do not grant clear rewards; reference jump resets cards; forced draft remains valid', () => {
  const g = setup(), before = g.wallet;
  jumpWave(g, 5, true); assert.equal(g.wallet, before); assert.equal(g.wave.number, 5);
  assert.equal(g.pads.filter(p => p.level === 3 && p.kind === 'gatling').length, 2);
  assert.ok(g.draft.stacks.every(n => n === 0)); assert.ok(estimatedDps(g) > 0);
  forceDraft(g); assert.equal(g.wave.phase, 'draft'); assert.equal(g.draft.active, true);
  assert.equal(new Set(g.draft.choices).size, 3); g.chooseCard(0); assert.equal(g.wave.number, 6);
  jumpWave(g, 7); assert.equal(g.expansionStage, 2); assert.equal(g.draft.active, false);
});

test('running across a pad cannot accidentally drain the upgrade budget', () => {
  const g = setup(), p = g.pads[0]; const before = g.wallet;
  g.player.x = p.x; g.player.y = p.y;
  for (let i = 0; i < 6; i++) g.update(B.fixedDt, .2, 0);
  assert.equal(g.wallet, before); assert.equal(p.paid, 0);
  tick(g, .15); assert.ok(p.paid > 0);
});


test('boss hull takes bounded rigid impulses, settles, and never requests squash', () => {
  const g = setup(); g.wave.number = 5; g.spawn('boss');
  const e = g.enemies.items.find(e => e.active)!; e.arrival=0; e.x = CENTER; e.y = CENTER-180; e.speed=0; e.attack=Infinity;
  const x=e.x,y=e.y;
  for(let i=0;i<30;i++)g.damageEnemy(e,1,false,e.x-50,e.y);
  tick(g,.1);assert.ok(e.joltX>0);assert.ok(Math.abs(e.joltX)<=2.2);assert.equal(e.squash,0);
  assert.equal(e.x,x);assert.equal(e.y,y);
  tick(g,2);assert.ok(Math.abs(e.joltX)<.001);assert.ok(Math.abs(e.joltVX)<.001);
});

test('boss slam waits 250ms, freezes in drafts, then deals one committed impact', () => {
  const g=setup();g.wave.number=5;g.spawn('boss');
  const e=g.enemies.items.find(e=>e.active)!;e.arrival=0;e.x=CENTER;e.y=CENTER-78;e.speed=0;e.attack=0;
  tick(g,B.fixedDt);assert.equal(e.charging,true);assert.equal(g.coreHp,B.core.hp);
  const charge=e.charge;g.draft.active=true;tick(g,1);assert.equal(e.charge,charge);g.draft.active=false;
  tick(g,B.micro.chargeSeconds-B.fixedDt);assert.equal(g.coreHp,B.core.hp);
  tick(g,B.fixedDt);assert.equal(e.charging,false);assert.equal(g.coreHp,B.core.hp-e.contactDamage);
  tick(g,.4);assert.equal(g.coreHp,B.core.hp-e.contactDamage);
});

test('magnet anticipates outward for 80ms and then collects the same valuable scrap once', () => {
  const g=setup();g.dropScrap(g.player.x+80,g.player.y,1);
  const s=g.scraps.items.find(s=>s.active)!;s.age=1;s.vx=s.vy=0;
  const before=Math.hypot(s.x-g.player.x,s.y-g.player.y),value=s.value;
  tick(g,4*B.fixedDt);assert.ok(Math.hypot(s.x-g.player.x,s.y-g.player.y)>before);
  tick(g,1);assert.equal(s.active,false);assert.equal(g.earned,value);assert.ok(g.pickupSerial===1);
  g.collect(s,true);assert.equal(g.earned,value);
});

test('moving feet follow movement independently of the weapon aim; intake and movement FX reset', () => {
  const g=setup();g.player.cooldown=0;enemy(g,g.player.x,g.player.y-160,1000);
  for(let i=0;i<15;i++)g.update(B.fixedDt,1,0);
  assert.ok(Math.abs(g.player.lowerAngle)<.05);assert.ok(g.player.angle<-.8);assert.ok(g.player.leanX>1);
  assert.ok(g.particles.items.some(p=>p.active));
  g.dropScrap(g.player.x,g.player.y,1);const s=g.scraps.items.find(s=>s.active)!;g.collect(s,true);
  assert.equal(g.player.intake,B.micro.intakeSeconds);
  g.reset();assert.equal(g.player.intake,0);assert.equal(g.player.vx,0);assert.equal(g.player.leanX,0);
});

test('paid scrap follows a pooled raised arc without changing purchase accounting', () => {
  const g=setup(),pad=g.pads[0];g.player.x=pad.x;g.player.y=pad.y;
  tick(g,3*B.fixedDt);
  const fx=g.microFx.items.find(f=>f.active&&f.kind===1)!;assert.ok(fx);
  assert.equal(g.depositSerial,1);assert.equal(g.wallet+g.spent,B.economy.startingScrap+g.earned);
  g.player.x=CENTER+120;g.player.y=CENTER+200;tick(g,.08);
  const t=1-fx.life/fx.maxLife;
  assert.ok(fx.y<fx.startY+(fx.endY-fx.startY)*t-5);
  tick(g,.4);assert.equal(fx.active,false);
});

test('impact marks use the actual bullet/armor intersection and expire after two ticks', () => {
  const g=setup(),e=enemy(g,CENTER-150,CENTER-150,100);
  const b=g.bullets.acquire()!;b.x=b.previousX=e.x-50;b.y=b.previousY=e.y;b.vx=820;b.vy=0;b.life=1;b.damage=1;b.color='#fff';b.hitMask.fill(0);
  g.update(.1,0,0);
  const hit=g.microFx.items.find(f=>f.active&&f.kind===0)!;assert.ok(hit);
  assert.ok(Math.abs(hit.x-(e.x-e.radius))<.01);assert.ok(Math.abs(hit.y-e.y)<.01);
  tick(g,B.fixedDt);assert.equal(hit.active,true);tick(g,B.fixedDt);assert.equal(hit.active,false);
});

test('five kills within 400ms trigger one multi popup and debris travels behind the hit direction', () => {
  const g=setup();
  for(let i=0;i<5;i++){const e=enemy(g,CENTER-160+i*25,CENTER-180,1);g.damageEnemy(e,2,false,e.x-100,e.y);}
  assert.equal(g.numbers.items.filter(n=>n.active&&n.text==='MULTI x5!').length,1);
  assert.ok(g.particles.items.filter(p=>p.active).every(p=>p.vx>0));
  const sixth=enemy(g,CENTER-100,CENTER-180,1);g.damageEnemy(sixth,2,false,sixth.x-100,sixth.y);
  assert.equal(g.numbers.items.filter(n=>n.active&&n.text==='MULTI x5!').length,1);
});

test('micro FX saturation cannot drop payments or kills, and reset clears all retained state', () => {
  const g=setup(),identity=g.microFx.items;
  for(let i=0;i<B.micro.capacity;i++){const f=g.microFx.acquire()!;f.life=f.maxLife=1;f.kind=0;}
  const pad=g.pads[0];g.player.x=pad.x;g.player.y=pad.y;tick(g,.06);
  assert.equal(g.spent,1);assert.equal(g.depositSerial,1);
  const e=enemy(g,CENTER-160,CENTER-160,1);g.damageEnemy(e,2);assert.equal(g.kills,1);
  assert.equal(g.wallet+g.spent,B.economy.startingScrap+g.earned);
  g.reset();assert.equal(g.microFx.items,identity);assert.equal(identity.length,B.micro.capacity);
  assert.ok(identity.every(f=>!f.active));assert.equal(g.depositSerial,0);
});

test('camera spring agrees at 30/60/120Hz and build overshoot follows all four landmarks', () => {
  const results=[];
  for(const hz of [30,60,120]){const camera=new CameraSpring(0,0);for(let i=0;i<hz;i++)camera.update(1/hz,40,-20);results.push(camera);}
  assert.ok(Math.abs(results[0].x-results[2].x)<1e-9);assert.ok(results[0].x>39&&results[0].x<40);
  assert.equal(buildPopScale(0),.2);assert.equal(buildPopScale(.45),1.38);assert.equal(buildPopScale(.72),.92);assert.equal(buildPopScale(1),1);
});

test('boss arrival warns for one second, ignores hits before landing and freezes during drafts', () => {
  const g=setup();g.wave.number=5;g.spawn('boss');const boss=g.enemies.items.find(e=>e.active)!;
  boss.x=CENTER+190;boss.y=CENTER-160;boss.speed=0;boss.attack=Infinity;
  const hp=boss.hp;g.damageEnemy(boss,999);assert.equal(boss.hp,hp);
  tick(g,.5);const remaining=boss.arrival;g.draft.active=true;tick(g,2);assert.equal(boss.arrival,remaining);
  g.draft.active=false;tick(g,.5+B.boss.dropSeconds);assert.equal(boss.arrival,0);assert.equal(g.shake,9);assert.equal(g.hitStop,.05);
  assert.ok(g.microFx.items.some(f=>f.active&&f.kind===2));assert.ok(g.craft.serial>0);
  g.damageEnemy(boss,10);assert.equal(boss.hp,hp-10);
});

test('gatling uses independent two-tick flashes, bounded spread and a 120-slot settled casing ring', () => {
  const g=setup(),pad=g.pads[0];pad.level=6;g.modifiers.turretRate=100;
  const target=enemy(g,pad.x+150,pad.y,1e8);target.kind='boss';const identities=g.casings.items.slice();
  tick(g,B.fixedDt);assert.ok(Math.abs(pad.barrelFlash[0]-2/60)<1e-8);pad.cooldown=100;
  tick(g,B.fixedDt);assert.ok(pad.barrelFlash[0]>0);tick(g,B.fixedDt);assert.equal(pad.barrelFlash[0],0);pad.cooldown=0;
  tick(g,3);assert.equal(g.casings.items.filter(c=>c.active).length,120);
  assert.ok(pad.muzzleSize>=.8&&pad.muzzleSize<=1.25);
  for(const bullet of g.bullets.items)if(bullet.active)assert.ok(Math.abs(Math.atan2(bullet.vy,bullet.vx))<=Math.PI/90+1e-9);
  assert.equal(g.shake,0);assert.equal(g.hitStop,0);
  pad.level=0;tick(g,.9);assert.ok(g.casings.items.every(c=>!c.active||c.bounces===2));
  const casing=g.casings.items.find(c=>c.active)!;const x=casing.x,y=casing.y;tick(g,1);
  assert.equal(casing.x,x);assert.equal(casing.y,y);assert.ok(casing.active);
  tick(g,15);assert.ok(g.casings.items.every(c=>!c.active));assert.deepEqual(g.casings.items,identities);
});

test('ice deaths use a separate bounded shatter pool; low-health tanks and core emit dark smoke', () => {
  const g=setup(),ice=enemy(g,CENTER+180,CENTER,10);ice.slow=1;g.damageEnemy(ice,20);
  assert.equal(g.craft.bits.items.filter(b=>b.active&&b.kind===1).length,10);
  assert.equal(g.particles.items.filter(p=>p.active).length,0);
  const tank=enemy(g,CENTER-180,CENTER,100);tank.kind='tank';tank.hp=40;g.coreHp=g.coreMax*.4;
  tick(g,.4);assert.ok(g.craft.bits.items.some(b=>b.active&&b.kind===0));assert.ok(g.craft.bits.items.some(b=>b.active&&b.kind===2));
  g.reset();assert.ok(g.craft.bits.items.every(b=>!b.active));
});

test('Tesla residue, rail heat and camera kick have distinct timed lifetimes', () => {
  const g=setup(),tesla=g.pads.find(p=>p.kind==='tesla')!;tesla.level=1;
  const e=enemy(g,tesla.x-80,tesla.y,10000);tick(g,B.fixedDt);assert.equal(e.shock,B.caliber.teslaSparkSeconds);
  tesla.level=0;tick(g,.15);assert.equal(e.shock,0);
  const rail=g.pads.find(p=>p.kind==='railgun')!;rail.level=1;e.x=rail.x;e.y=rail.y+120;
  tick(g,B.fixedDt);assert.equal(rail.charging,true);tick(g,.25);
  assert.equal(g.craft.railSerial,1);assert.equal(g.hitStop,0);assert.ok(g.craft.heat.items.some(h=>h.active));
  assert.ok(Math.abs(g.craft.kickY)>0);rail.level=0;tick(g,2.6);
  assert.ok(g.craft.heat.items.every(h=>!h.active));assert.ok(g.craft.scars.items.some(s=>s.active&&s.kind===2));
  tick(g,1.5);assert.ok(g.craft.scars.items.every(s=>!s.active||s.kind!==2));
});

test('rail cuts fade independently, never enter the permanent cache, and expire while other marks remain', () => {
  const g=setup();let strokes=0,alpha=0;
  const paint=new Proxy({globalAlpha:1}, {get:(target,key)=>key==='globalAlpha'?target.globalAlpha:()=>{if(key==='stroke'){strokes++;alpha=target.globalAlpha;}},set:(target,key,value)=>{if(key==='globalAlpha')target.globalAlpha=value;return true;}});
  const image={width:1600,height:1600,getContext:()=>paint} as unknown as OffscreenCanvas;
  const cache=new BattleScars(image);
  g.craft.rail(100,100,400,100,0);g.craft.heat.clear();
  cache.sync(g);assert.equal(cache.stamps,0);assert.equal(strokes,0);
  const draw=()=>drawCraftGround(paint as unknown as CanvasRenderingContext2D,g,1);
  draw();assert.equal(strokes,1);assert.equal(alpha,.21);
  g.craft.update(2);draw();assert.equal(alpha,.105);
  g.craft.scar(100,150,3,2,400,150);draw();assert.equal(alpha,.21);
  g.draft.active=true;tick(g,5);draw();assert.equal(alpha,.21);g.draft.active=false;
  g.craft.update(2.01);strokes=0;draw();assert.equal(strokes,1);
  g.craft.update(2);strokes=0;draw();assert.equal(strokes,0);
  g.craft.scar(200,200,20);cache.sync(g);assert.equal(cache.stamps,1);
  g.reset();assert.ok(g.craft.scars.items.every(s=>!s.active));
});

test('persistent scar cache paints only new marks, fades at wave boundaries and clears only on run reset', () => {
  const g=setup();let writes=0,blits=0;
  const paint=new Proxy({}, {get:()=>()=>{writes++;},set:()=>true});
  const image={width:1600,height:1600,getContext:()=>paint} as unknown as OffscreenCanvas;
  const cache=new BattleScars(image);g.scorch(CENTER,CENTER,30);cache.sync(g);const initial=writes;
  const target={drawImage(){blits++;}} as unknown as CanvasRenderingContext2D;
  for(let i=0;i<600;i++){cache.sync(g);cache.draw(target);}assert.equal(writes,initial);assert.equal(blits,600);
  tick(g,5);cache.sync(g);assert.equal(cache.stamps,1);
  g.wave.number++;cache.sync(g);assert.ok(writes>initial);assert.equal(cache.stamps,1);
  for(let i=0;i<300;i++)g.craft.scar(i,i,10);cache.sync(g);assert.equal(cache.stamps,129);
  g.reset();cache.sync(g);assert.equal(cache.stamps,0);
});

test('six-segment midpoint lightning reuses seven points and changes only every two frames', () => {
  const x=new Float32Array(7),y=new Float32Array(7);lightningPoints(x,y,10,20,190,110,1.001,3);
  assert.equal(x[0],10);assert.equal(y[0],20);assert.equal(x[6],190);assert.equal(y[6],110);
  const middle=y[3];lightningPoints(x,y,10,20,190,110,1.017,3);assert.equal(y[3],middle);
  lightningPoints(x,y,10,20,190,110,1.035,3);assert.notEqual(y[3],middle);
  assert.ok(x.every(Number.isFinite)&&y.every(Number.isFinite));
});

test('craft saturation cannot lose kill rewards; stencils and wave plate clocks reset', () => {
  const g=setup();for(let i=0;i<300;i++)g.craft.shatter(CENTER,CENTER);
  for(let i=0;i<5;i++)g.damageEnemy(enemy(g,CENTER+i*20,CENTER-180,1),5);
  assert.equal(g.kills,5);assert.ok(g.craft.stamps.items.some(s=>s.active&&s.kind===1));
  g.craft.announce(5,true);tick(g,1.3);assert.equal(g.craft.bannerTime,0);
  const before=g.craft.revision;g.reset();assert.equal(g.craft.revision,before+1);assert.equal(g.craft.serial,0);
});

test('quad barrels fire left/right in order with independent 3px kicks and conserved volley damage', () => {
  const g=setup(),p=g.pads[0];p.level=6;enemy(g,p.x+280,p.y,1e6);
  tick(g,B.fixedDt);assert.equal(p.volleyRemaining,3);assert.equal(p.shots,1);
  assert.ok(Math.abs(barrelKick(p.barrelRecoil[0])-3)<1e-6);assert.equal(p.barrelRecoil[3],0);
  tick(g,.05);assert.equal(p.shots,2);assert.ok(p.barrelRecoil[3]>p.barrelRecoil[0]);
  tick(g,.035);assert.equal(p.shots,3);assert.ok(p.barrelRecoil[1]>p.barrelRecoil[3]);
  tick(g,.035);assert.equal(p.shots,4);assert.ok(p.barrelRecoil[2]>p.barrelRecoil[1]);
  const bullets=g.bullets.items.filter(b=>b.active);
  assert.ok(Math.abs(bullets.reduce((sum,b)=>sum+b.damage,0)-B.turret.gatling.damage*turretPower(6))<1e-9);
  for(const b of bullets)assert.ok(Math.abs(Math.atan2(b.vy,b.vx))<=B.caliber.gatlingSpread+1e-9);
  g.reset();assert.equal(p.volleyRemaining,0);assert.ok(p.barrelRecoil.every(v=>v===0));
});

test('only explosive Gatling impacts add trauma, without camera shake or hit-stop', () => {
  for(const explosive of [false,true]){
    const g=setup(),e=enemy(g,CENTER+200,CENTER,1000),b=g.bullets.acquire()!;
    b.x=e.x-20;b.y=e.y;b.vx=1200;b.vy=0;b.life=1;b.damage=2;b.splash=explosive;b.hitMask.fill(0);
    tick(g,B.fixedDt);assert.equal(g.shake,0);assert.equal(g.hitStop,0);
    assert.equal(g.craft.trauma,explosive?.12:0);
    if(explosive)assert.ok(g.beams.items.some(f=>f.active&&f.pulse&&f.radius===32));
  }
});

test('Tesla gold synergy lasts 120ms, flashes three ticks and sends actual chain count to audio', () => {
  const g=setup(),p=g.pads.find(p=>p.kind==='tesla')!;p.level=3;
  const a=enemy(g,p.x-70,p.y,1000),b=enemy(g,p.x-130,p.y,1000);a.slow=2;
  tick(g,B.fixedDt);
  assert.ok(g.beams.items.some(f=>f.active&&f.kind===1&&f.color==='#FBBF24'&&f.maxLife===.12));
  assert.equal(a.shock,0);assert.equal(b.shock,.1);assert.equal(g.craft.trauma,.08);
  assert.ok(g.microFx.items.some(f=>f.active&&f.kind===3&&f.maxLife===3/60));
  assert.ok(g.craft.sounds.items.some(s=>s.active&&s.kind===1&&s.value===2));
});

test('rail always kicks 10px, but only heavies or three pierces request 40ms stop', () => {
  for(const count of [1,2,3])for(const heavy of [false,true]){
    const g=setup(),p=g.pads.find(p=>p.kind==='railgun')!;p.level=1;
    for(let i=0;i<count;i++){const e=enemy(g,p.x,p.y+100+i*60,1000);if(heavy&&i===0)e.kind='tank';}
    tick(g,B.fixedDt+.25);
    assert.equal(g.hitStop,heavy||count>=3?.04:0);assert.equal(g.shake,0);
    assert.ok(Math.abs(Math.hypot(g.craft.kickX,g.craft.kickY)-10)<1e-9);
    assert.ok(g.beams.items.some(b=>b.kind===3&&b.maxLife===.28));
    assert.equal(g.craft.bits.items.filter(b=>b.active&&b.kind===3).length,count*3);
    assert.ok(g.craft.sounds.items.some(e=>e.kind===4&&e.active));assert.ok(g.craft.sounds.items.some(e=>e.kind===5&&e.active));
  }
});

test('casings eject to the right cone and fade only after twelve settled seconds', () => {
  const g=setup();g.player.cooldown=0;enemy(g,g.player.x+250,g.player.y,1e6);tick(g,B.fixedDt);
  const casing=g.casings.items.find(c=>c.active)!;const angle=Math.atan2(casing.vy,casing.vx);
  assert.ok(angle>=70*Math.PI/180&&angle<=110*Math.PI/180);g.player.cooldown=Infinity;
  tick(g,1);assert.equal(casing.bounces,2);tick(g,11.5);assert.ok(casing.active&&casing.settledAge<13.5);
  tick(g,2);assert.equal(casing.active,false);
});

test('weapon sound ring overwrites safely at capacity and reset prevents stale replay', () => {
  const g=setup(),items=g.craft.sounds.items;
  for(let i=0;i<200;i++)g.craft.sound(1,i);
  assert.equal(items.length,64);assert.equal(items[199%64].value,199);
  g.reset();assert.equal(g.craft.soundSerial,0);assert.equal(g.craft.sounds.items,items);assert.ok(items.every(e=>!e.active));
});

test('a lethal Tesla endpoint leaves a pooled 100ms arc after its enemy slot becomes inactive', () => {
  const g=setup(),p=g.pads.find(p=>p.kind==='tesla')!;p.level=1;
  const e=enemy(g,p.x-70,p.y,1);e.slow=2;tick(g,B.fixedDt);
  assert.equal(e.active,false);const arc=g.microFx.items.find(f=>f.active&&f.kind===4)!;
  assert.equal(arc.maxLife,.1);assert.equal(arc.angle,1);p.level=0;tick(g,.12);assert.equal(arc.active,false);
});

test('weapon synthesis differentiates noise, chain pitch, glass triplet and charge/bass with pause cancellation', async () => {
  const original=globalThis.AudioContext,originalRandom=Math.random;
  let now=10;const oscillators: any[]=[],noises: any[]=[],filters: any[]=[];
  const param=()=>({value:0,start:0,end:0,setValueAtTime(value:number){this.value=this.start=value;},linearRampToValueAtTime(){},exponentialRampToValueAtTime(value:number){this.end=value;},cancelScheduledValues(){}});
  const node=(extra:object={})=>Object.assign({connect(){},disconnect(){},start(time=0){(this as any).started=time;},stop(){(this as any).stops=((this as any).stops??0)+1;},onended:null},extra);
  class AudioStub{
    state='running';sampleRate=44100;destination={};get currentTime(){return now;}async resume(){}
    createGain(){return node({gain:param()});}
    createDynamicsCompressor(){return node({threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()});}
    createBiquadFilter(){const filter=node({type:'',frequency:param(),Q:param()});filters.push(filter);return filter;}
    createBuffer(_:number,frames:number){return {getChannelData:()=>new Float32Array(frames)};}
    createOscillator(){const o=node({frequency:param(),type:''});oscillators.push(o);return o;}
    createBufferSource(){const o=node({playbackRate:param(),buffer:null});noises.push(o);return o;}
  }
  const finish=()=>{for(const voice of [...oscillators,...noises])if(voice.onended){voice.onended();voice.onended=null;}};
  globalThis.AudioContext=AudioStub as unknown as typeof AudioContext;
  try{
    const sfx=new Sfx(undefined,async()=>({duration:200}) as AudioBuffer);await sfx.unlock();
    Math.random=()=>0;sfx.shot();assert.equal(noises.at(-1).playbackRate.value,.92);
    for(let i=0;i<100;i++)sfx.shot();assert.equal(noises.length,1);finish();
    now+=.06;Math.random=()=>1;sfx.shot();assert.equal(noises.at(-1).playbackRate.value,1.08);finish();
    Math.random=()=>.5;now+=1;sfx.tesla(1);const low=oscillators.at(-1).frequency.start;finish();
    now+=.1;sfx.tesla(6);assert.ok(Math.abs(oscillators.at(-1).frequency.start/low-1.35)<1e-9);finish();
    now+=1;sfx.cryo();assert.equal(filters.at(-1).type,'bandpass');assert.equal(filters.at(-1).frequency.value,950);finish();
    now+=1;const before=oscillators.length;sfx.shatter();const glass=oscillators.slice(before);
    assert.equal(glass.length,3);assert.ok(glass.every(o=>o.type==='triangle'));assert.ok(glass[2].started-glass[0].started<.08);finish();
    now+=1;sfx.railCharge();const charge=oscillators.at(-1);assert.equal(charge.frequency.start,220);assert.equal(charge.frequency.end,880);
    sfx.setCombatPaused(true);assert.equal(charge.stops,2);finish();
    now+=.2;sfx.setCombatPaused(false,.125);assert.equal(oscillators.at(-1).frequency.start,440);
    now+=.2;sfx.railFire();const bass=oscillators.at(-3);assert.equal(bass.frequency.start,95);assert.equal(bass.frequency.end,32);assert.equal(bass.type,'sine');
    finish();
    for(const kind of Object.values(CombatSound)){
      now+=1;const beforeTones=oscillators.length,beforeNoise=noises.length;
      sfx.impact(kind);const tones=oscillators.length-beforeTones,noise=noises.length-beforeNoise;
      assert.equal(tones,kind===CombatSound.bossExplosion?2:1);assert.equal(noise,kind===CombatSound.bossExplosion?2:1);
      const count=oscillators.length+noises.length;sfx.impact(kind);assert.equal(oscillators.length+noises.length,count);
      if(kind===CombatSound.bossExplosion){assert.equal(oscillators[beforeTones].frequency.start,85);assert.equal(oscillators[beforeTones].frequency.end,27);}
      finish();
    }
    now+=1;sfx.setCombatPaused(true);let silence=oscillators.length+noises.length;
    for(const kind of Object.values(CombatSound))sfx.impact(kind);assert.equal(oscillators.length+noises.length,silence);
    sfx.setCombatPaused(false);sfx.setBlocked(true);now+=1;
    for(const kind of Object.values(CombatSound))sfx.impact(kind);assert.equal(oscillators.length+noises.length,silence);
    sfx.setBlocked(false);sfx.setMuted(true);now+=1;
    for(const kind of Object.values(CombatSound))sfx.impact(kind);assert.equal(oscillators.length+noises.length,silence);
    const mutedCount=oscillators.length;sfx.railFire();assert.equal(oscillators.length,mutedCount);
  }finally{Math.random=originalRandom;globalThis.AudioContext=original;}
});


test('actual Gatling and rail impacts distinguish enemy and boss armor sound events',()=>{
  for(const boss of [false,true])for(const rail of [false,true]){
    const g=setup(),pad=g.pads.find(p=>p.kind===(rail?'railgun':'gatling'))!;pad.level=1;
    const e=enemy(g,pad.x,pad.y+100,10000);if(boss)e.kind='boss';
    tick(g,.4);
    const expected=boss?(rail?CombatSound.bossEnergyHit:CombatSound.bossBulletHit):(rail?CombatSound.energyHit:CombatSound.bulletHit);
    assert.ok(g.craft.sounds.items.some(s=>s.active&&s.kind===expected));
  }
});

test('rapid hits coalesce before the sound ring and lethal damage emits one size-specific explosion',()=>{
  for(const boss of [false,true]){
    const g=setup(),e=enemy(g,CENTER+180,CENTER,10000);if(boss)e.kind='boss';
    for(let i=0;i<100;i++)g.damageEnemy(e,1,false,CENTER,CENTER,NaN,NaN,true);
    const hit=boss?CombatSound.bossBulletHit:CombatSound.bulletHit;
    assert.equal(g.craft.sounds.items.filter(s=>s.active&&s.kind===hit).length,1);
    g.craft.update(.1);g.damageEnemy(e,1,false,CENTER,CENTER,NaN,NaN,true);
    assert.equal(g.craft.sounds.items.filter(s=>s.active&&s.kind===hit).length,2);
    g.damageEnemy(e,Infinity);g.damageEnemy(e,Infinity);
    const death=boss?CombatSound.bossExplosion:CombatSound.explosion;
    assert.equal(g.craft.sounds.items.filter(s=>s.active&&s.kind===death).length,1);
    g.reset();g.craft.impact(hit);assert.equal(g.craft.soundSerial,1);
  }
});

test('arrival immunity and zero damage do not emit impact or destruction sounds',()=>{
  const g=setup(),e=enemy(g,CENTER+180,CENTER,100);
  e.arrival=1;g.damageEnemy(e,1000);assert.equal(g.craft.soundSerial,0);
  e.arrival=0;g.damageEnemy(e,0);assert.equal(g.craft.soundSerial,0);
});
