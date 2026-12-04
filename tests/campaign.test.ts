import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game, validCheckpoint } from '../src/systems/game';
import { freshProgress, readProgress, writeProgress, completeStage, CAMPAIGN_STORAGE_KEY, CAMPAIGN_BACKUP_KEY } from '../src/systems/campaign';

test('sector checkpoint restores investment, cards, fractional rewards, drones and loot without stale combat', () => {
  const g = new Game(() => 0.5);
  g.campaignStage = 2; g.wave.number = 4; g.expansionStage = 1;
  g.pads[0].level = 3; g.pads[0].paid = 4; g.pads[0].shots = 17;
  g.wallet = 37; g.coreHp = 91; g.weaponLevel = 2;
  g.modifiers.scrapGain = 1.25; g.draft.stacks[7] = 1;
  g.grantScrap(1); g.drills[0].stored = 12.5;
  g.dropScrap(700, 700, 1);
  Object.assign(g.drones.acquire()!, { active: true, x: 800, y: 800, repair: false, target: -1, targetGeneration: 0, cargo: 5, pieces: 2, phase: 0 });
  const checkpoint = JSON.parse(JSON.stringify(g.checkpoint()));
  assert.equal(validCheckpoint(checkpoint), true);
  g.spawn('boss'); g.wallet = 0; g.pads[0].level = 7; g.gameOver = true;
  g.restoreCheckpoint(checkpoint);
  assert.equal(g.gameOver, false); assert.equal(g.wave.number, 4); assert.equal(g.wave.phase, 'countdown');
  assert.equal(g.pads[0].level, 3); assert.equal(g.pads[0].paid, 4); assert.equal(g.pads[0].shots, 17);
  assert.equal(g.coreHp, 91); assert.equal(g.wallet, 38); assert.equal(g.weaponLevel, 2);
  assert.equal(g.draft.stacks[7], 1); assert.equal(g.modifiers.scrapGain, 1.25);
  assert.equal(g.drills[0].stored, 12.5); assert.equal(g.drones.items[0].cargo, 5);
  assert.equal(g.enemies.items.some(e => e.active), false);
  assert.equal(g.scraps.items.filter(s => s.active).length, 1);
  for (let i = 0; i < 3; i++) g.grantScrap(1);
  assert.equal(g.wallet, 42, 'fractional reward remainder survives checkpoint');
  g.restoreCheckpoint(checkpoint); assert.equal(g.wallet, 38, 'retry does not compound rewards');
});

test('invalid saves fall back safely; over-capacity pools and incompatible checkpoints are rejected', () => {
  const cp = new Game().checkpoint(); assert.equal(validCheckpoint(cp), true);
  const bad = structuredClone(cp); bad.pads[0].level = 1000; assert.equal(validCheckpoint(bad), false);
  const oversized = structuredClone(cp); oversized.drones = Array(999).fill({ active: true }); assert.equal(validCheckpoint(oversized), false);
  assert.equal(validCheckpoint({}), false);
  assert.deepEqual(readProgress({ getItem: () => '{broken' }), freshProgress());
  assert.deepEqual(readProgress({ getItem: () => JSON.stringify({ version: 1, unlocked: 999 }) }), freshProgress());
});

test('stage completion unlocks only the next operation, preserves best result, and clears checkpoint', () => {
  const p = freshProgress(); p.checkpoint = { stage: 0, state: new Game().checkpoint() };
  assert.equal(completeStage(p, 4, 90), false);
  assert.equal(completeStage(p, 0, 42.1), true);
  assert.equal(p.unlocked, 1); assert.equal(p.best[0], 43); assert.equal(p.checkpoint, null);
  completeStage(p, 0, 20); assert.equal(p.best[0], 43); assert.equal(p.unlocked, 1);
});

test('checked primary and backup records roundtrip a sector and storage denial does not throw', () => {
  const p = freshProgress(); p.checkpoint = { stage: 0, state: new Game().checkpoint() };
  const records = new Map<string,string>();
  const storage = { setItem: (key: string, value: string) => records.set(key,value), getItem: (key: string) => records.get(key) ?? null };
  assert.equal(writeProgress(storage, p), true);
  assert.ok(records.has(CAMPAIGN_STORAGE_KEY)); assert.ok(records.has(CAMPAIGN_BACKUP_KEY));
  assert.deepEqual(readProgress(storage), p);
  assert.equal(writeProgress({ setItem: () => { throw Error('denied'); } }, p), false);
  assert.deepEqual(readProgress({ getItem: () => { throw Error('denied'); } }), freshProgress());
});

test('a truncated or checksum-damaged primary recovers the intact checkpoint from backup', () => {
  const records = new Map<string,string>();
  const storage = { setItem: (key: string, value: string) => records.set(key,value), getItem: (key: string) => records.get(key) ?? null };
  const p=freshProgress();completeStage(p,0,82);p.selected=1;
  const g=new Game();g.wave.number=4;p.checkpoint={stage:1,state:g.checkpoint()};
  writeProgress(storage,p);const primary=records.get(CAMPAIGN_STORAGE_KEY)!;
  records.set(CAMPAIGN_STORAGE_KEY,primary.slice(0,-10));assert.deepEqual(readProgress(storage),p);
  const damaged=JSON.parse(primary);damaged.data=damaged.data.replace('"selected":1','"selected":0');
  records.set(CAMPAIGN_STORAGE_KEY,JSON.stringify(damaged));assert.deepEqual(readProgress(storage),p);
});

test('newer backup wins after primary write failure and older v1 progress migrates without losing unlocks', () => {
  const records = new Map<string,string>();
  const storage = { setItem: (key: string, value: string) => records.set(key,value), getItem: (key: string) => records.get(key) ?? null };
  const p=freshProgress();records.set(CAMPAIGN_STORAGE_KEY,JSON.stringify(p));
  assert.deepEqual(readProgress(storage),p);
  completeStage(p,0,76);p.selected=1;
  assert.equal(writeProgress({...storage,setItem(key,value){if(key===CAMPAIGN_STORAGE_KEY)throw Error('quota');records.set(key,value);}},p),true);
  assert.deepEqual(readProgress(storage),p);
  assert.equal(writeProgress(storage,p),true);
  assert.equal(JSON.parse(records.get(CAMPAIGN_STORAGE_KEY)!).format,2);
  assert.deepEqual(readProgress(storage),p);
});
