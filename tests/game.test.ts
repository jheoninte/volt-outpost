import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game, CENTER } from '../src/systems/game';
import { BALANCE as B, evolutionTier, type PadKind } from '../src/config/balance';
import { ObjectPool } from '../src/core/pool';
import { CARDS } from '../src/config/cards';
import { CardDraft } from '../src/systems/cardDraft';
import { WaveDirector } from '../src/systems/waveDirector';
import fs from 'node:fs';
import { PokiClient, type PokiSDK } from '../src/sdk/poki';
import { Sfx } from '../src/audio/sfx';
import { BackgroundCache } from '../src/rendering/background';
import { FrameMetrics } from '../src/core/frameMetrics';
import { Music } from '../src/audio/music';

function seeded(seed = 7) { return () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 0) / 4294967296; }; }
function setup(): Game { const g = new Game(seeded(), false); g.player.cooldown = Infinity; return g; }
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
  const g = setup(), p = g.pads[0];
  g.player.x = p.x; g.player.y = p.y; tick(g, 2);
  assert.equal(p.level, 1); assert.equal(g.wallet, B.economy.startingScrap - p.baseCost);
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
  assert.equal(g.drones.items.filter(d => d.active).length, 5);
});

test('repair drones cap at maximum HP and lethal core hits cannot be resurrected', () => {
  const g = setup(); g.wallet = 1000; buy(g, 'repair'); g.coreHp = g.coreMax - 3;
  tick(g, 5); assert.equal(g.coreHp, g.coreMax);
  g.coreHp = 1; const e = enemy(g, CENTER + 40, CENTER); e.attack = 0;
  tick(g, B.fixedDt); assert.equal(g.gameOver, true); assert.equal(g.coreHp, 0);
});

test('gatling evolves to twin/quad barrels and only every fifth round explodes', () => {
  assert.deepEqual([1, 2, 3, 5, 6].map(evolutionTier), [0, 0, 1, 1, 2]);
  for (const level of [1, 3, 6]) {
    const g = setup(), p = g.pads[0]; p.level = level;
    g.player.x = 1400; g.player.y = 1400; enemy(g, p.x - 140, p.y, 10000);
    tick(g, B.fixedDt);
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
    assert.equal(w.hp, Math.floor(20 * 1.16 ** (wave - 1))); w.next();
  }
  assert.equal(bosses, 1); assert.equal(w.number, 7);
});

test('wave clear opens unique cards, freezes simulation, and selection resumes once', () => {
  const g = new Game(seeded(12));
  g.wave.phase = 'combat'; g.wave.spawned = g.wave.count; g.wave.spawnClock = 10;
  tick(g, B.fixedDt); assert.equal(g.draft.active, true);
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
    const expected = B.turret.tesla.damage * (1 + (level - 1) * B.combat.turretDamagePerLevel) * (level === 6 ? 2.5 : 2);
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
  tick(g, B.fixedDt); assert.ok(e.y < y); assert.ok(g.fields.items.some(f => f.active && !f.cryo));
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
    tick(g, B.fixedDt); assert.equal(g.expansionStage, wave === 3 ? 1 : 2);
    const before = g.drills.map(d => d.stored); tick(g, 5); assert.deepEqual(g.drills.map(d => d.stored), before);
    assert.equal(g.chooseCard(0), true);
  }
  g.player.x = g.drills[1].x; g.player.y = g.drills[1].y; g.drills[1].stored = 20;
  const before = g.wallet; tick(g, B.fixedDt); assert.equal(g.wallet - before, 20);
  assert.ok(g.rightBound > CENTER + B.expansion.initialHalfWidth);
  g.reset(); assert.equal(g.expansionStage, 0); assert.equal(g.draft.stacks.reduce((a, b) => a + b), 0);
  assert.equal(g.modifiers.scrapGain, 1); assert.ok(g.drills.every(d => d.stored === 0));
});

test('baseline route meets first-build, card, evolution and first-boss pacing targets', t => {
  const g = new Game(seeded(22));
  const p = g.pads[0]; let cards = 0, firstCardAt = 0, firstEvolutionAt = 0, firstBuildAt = 0, firstScrapAt = 0, firstBossAt = 0;
  // A simple deterministic strategy: circle the core to collect, then return to buy.
  for (let frame = 0; frame < 60 * 240 && !g.gameOver; frame++) {
    if (g.draft.active) { if (!cards) firstCardAt = g.elapsed; cards++; g.chooseCard(0); }
    const angle = frame / 120, targetX = CENTER + Math.cos(angle) * 160, targetY = CENTER + Math.sin(angle) * 160;
    const purchasing = p.level < 3 && (g.wallet >= p.cost - p.paid || (p.paid > 0 && g.wallet > 0));
    let x = purchasing ? p.x : targetX, y = purchasing ? p.y : targetY;
    if (!purchasing) {
      let closest = Infinity;
      for (const scrap of g.scraps.items) if (scrap.active && scrap.x >= g.leftBound + 16 && scrap.x <= g.rightBound - 16 && Math.abs(scrap.y - CENTER) <= B.expansion.halfHeight - 16) {
        const distance = Math.hypot(scrap.x - g.player.x, scrap.y - g.player.y);
        if (distance < closest) { closest = distance; x = scrap.x; y = scrap.y; }
      }
    }
    const dx = x - g.player.x, dy = y - g.player.y, distance = Math.hypot(dx, dy);
    const speed = Math.min(1, distance / (B.player.speed * B.fixedDt));
    g.update(B.fixedDt, distance ? dx / distance * speed : 0, distance ? dy / distance * speed : 0);
    if (p.level >= 3 && !firstEvolutionAt) firstEvolutionAt = g.elapsed;
    if (p.level >= 1 && !firstBuildAt) firstBuildAt = g.elapsed;
    if (g.pickupSerial > 0 && !firstScrapAt) firstScrapAt = g.elapsed;
    if (g.enemies.items.some(e => e.active && e.kind === 'boss')) { firstBossAt = g.elapsed; break; }
  }
  assert.ok(cards > 0, 'first draft reached'); assert.ok(p.level >= 3, `Tier 2 reached; Lv.${p.level}, wallet ${g.wallet}, elapsed ${g.elapsed}`);
  assert.ok(firstBuildAt > 0 && firstBuildAt <= 15); assert.ok(firstScrapAt > 0 && firstScrapAt <= 10);
  assert.ok(firstCardAt >= 45 && firstCardAt <= 60); assert.ok(firstEvolutionAt >= 90 && firstEvolutionAt <= 120);
  assert.ok(firstBossAt >= 180 && firstBossAt <= 240, `boss at ${firstBossAt}s`); assert.equal(g.gameOver, false);
  t.diagnostic(`Seed 22, automated route, gameplay clock: build ${firstBuildAt.toFixed(1)}s; scrap ${firstScrapAt.toFixed(1)}s; card ${firstCardAt.toFixed(1)}s; Lv.3 ${firstEvolutionAt.toFixed(1)}s; boss ${firstBossAt.toFixed(1)}s. Not a human playtest.`);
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

test('death decals expire/recycle and boss/evolution hit-stop requests stay bounded', () => {
  const g = setup(); const boss = enemy(g, CENTER, CENTER - 220, 100); boss.kind = 'boss';
  g.damageEnemy(boss, 1000); assert.equal(g.hitStop, B.polish.bossHitStop); assert.equal(g.bossSerial, 1);
  assert.ok(g.decals.items.some(d => d.active)); tick(g, B.polish.decalSeconds + 0.1);
  assert.ok(g.decals.items.every(d => !d.active));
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
  const original = globalThis.AudioContext; let oscillators = 0, compressors = 0;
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
    createOscillator() { oscillators++; return { frequency: param(), connect() {}, disconnect() {}, start() {}, stop() {}, onended: null, type: 'sine' }; }
  }
  globalThis.AudioContext = AudioStub as unknown as typeof AudioContext;
  try {
    const sfx = new Sfx(undefined, () => new MediaStub() as unknown as HTMLAudioElement); await sfx.unlock(); assert.equal(compressors, 1);
    for (let i = 0; i < 100; i++) sfx.shot(); assert.equal(oscillators, 1);
    for (let i = 0; i < 100; i++) { now += .1; sfx.shot(); }
    assert.equal(oscillators, B.audio.voiceLimit);
    sfx.setBlocked(true); assert.equal(gains[0].value, 0);
    sfx.setBlocked(false); sfx.setMuted(true); assert.equal(gains[0].value, 0);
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
  const g = setup(); enemy(g, g.player.x + 300, g.player.y, 1000); g.player.cooldown = 0;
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

class MediaStub {
  src = ''; preload = ''; loop = false; paused = true; currentTime = 0;
  fail = false;
  attributes = new Map<string, string>();
  setAttribute(name: string, value: string) { this.attributes.set(name, value); }
  addEventListener() {}
  async play() { if (this.fail) throw new Error('autoplay'); this.paused = false; }
  pause() { this.paused = true; }
}

function musicHarness() {
  const media: MediaStub[] = [], gains: { value: number }[] = [], filters: { frequency: { value: number }; type: string }[] = [];
  const reports: { state: string; track: string; cutoff: number }[] = [];
  const param = () => ({ value: 0, setValueAtTime(value: number) { this.value = value; }, linearRampToValueAtTime(value: number) { this.value = value; }, exponentialRampToValueAtTime(value: number) { this.value = value; }, cancelScheduledValues() {} });
  const context = {
    currentTime: 0,
    createGain() { const gain = param(); gains.push(gain); return { gain, connect() {} }; },
    createBiquadFilter() { const filter = { type: '', frequency: param(), Q: param(), connect() {} }; filters.push(filter); return filter; },
    createMediaElementSource() { return { connect() {} }; },
  } as unknown as AudioContext;
  const music = new Music((state, track, cutoff) => reports.push({ state, track, cutoff }), () => { const audio = new MediaStub(); media.push(audio); return audio as unknown as HTMLAudioElement; });
  return { music, context, media, gains, filters, reports };
}

test('user BGM primes two looped media streams, crossfades bosses and preserves main position', async () => {
  const h = musicHarness(); h.music.setState(true, false, false); h.music.attach(h.context, {} as AudioNode);
  await Promise.resolve();
  assert.equal(h.media.length, 2); assert.ok(h.media.every(audio => audio.loop));
  assert.equal(h.media[0].src, 'audio/main.m4a'); assert.equal(h.media[1].src, 'audio/boss.m4a');
  assert.equal(h.media[0].paused, false); assert.equal(h.media[1].paused, true);
  h.media[0].currentTime = 37; h.music.setState(true, true, false); await Promise.resolve();
  assert.equal(h.gains[1].value, 0); assert.equal(h.gains[2].value, 1);
  assert.equal(h.reports.at(-1)!.track, 'boss');
  h.music.setState(true, false, false); await Promise.resolve();
  assert.equal(h.media[0].currentTime, 37); assert.equal(h.reports.at(-1)!.track, 'main');
  h.music.setBlocked(true);
});

test('draft lowpass targets 600Hz without stopping music; selection reopens the filter', async () => {
  const h = musicHarness(); h.music.setState(true, false, false); h.music.attach(h.context, {} as AudioNode); await Promise.resolve();
  h.music.setState(true, false, true);
  assert.equal(h.filters[0].type, 'lowpass'); assert.equal(h.filters[0].frequency.value, 600); assert.equal(h.media[0].paused, false);
  h.music.setState(true, false, false); assert.equal(h.filters[0].frequency.value, 20000);
  h.music.setBlocked(true); assert.ok(h.media.every(audio => audio.paused));
  h.music.setState(true, true, false); assert.ok(h.media.every(audio => audio.paused));
  h.music.setBlocked(false); await Promise.resolve(); assert.equal(h.media[1].paused, false);
  h.music.setState(false, true, false); assert.ok(h.media.every(audio => audio.paused));
});

test('BGM autoplay rejection is handled and can be retried on the next gesture', async () => {
  const h = musicHarness(); h.music.attach(h.context, {} as AudioNode); await Promise.resolve();
  h.media[0].fail = true; h.music.setState(true, false, false); await Promise.resolve(); await Promise.resolve();
  assert.equal(h.reports.at(-1)!.state, 'gesture-required');
  h.media[0].fail = false; h.music.retry(); await Promise.resolve();
  assert.equal(h.reports.at(-1)!.state, 'playing');
  h.music.setBlocked(true);
});

test('every UI selector exists and reward actions are disabled until SDK initialization', () => {
  const main = fs.readFileSync('src/main.ts', 'utf8'), html = fs.readFileSync('index.html', 'utf8');
  for (const match of main.matchAll(/querySelector[^\n]*?\('#([^']+)'\)/g)) assert.ok(html.includes(`id="${match[1]}"`), match[1]);
  assert.match(html, /id="take-all" disabled/); assert.match(html, /id="reroll" disabled/);
});
