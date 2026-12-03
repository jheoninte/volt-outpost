import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { Game, CENTER } from '../.qa/tests/src/systems/game.js';
import { BALANCE as B } from '../.qa/tests/src/config/balance.js';

let seed = 624;
const game = new Game(() => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 0) / 4294967296; });
// Synthetic durability/loadout: this is a stability soak, not a balance or retention test.
game.coreHp = game.coreMax = 1e8;
game.expansionStage = 2;
for (const pad of game.pads) pad.level = pad.isTurret ? 6 : pad.limit;
for (let i = 0; i < game.drones.items.length; i++) {
  const drone = game.drones.acquire(); drone.repair = i % 2 === 1;
  drone.phase = i; drone.x = CENTER; drone.y = CENTER;
}
const pools = [game.enemies, game.bullets, game.scraps, game.particles, game.numbers, game.fields, game.decals, game.beams, game.drones, game.trails, game.casings, game.microFx, game.craft.scars, game.craft.bits, game.craft.heat, game.craft.stamps, game.craft.sounds];
const arrays = pools.map(pool => pool.items);
const capacities = arrays.map(array => array.length);
const samples = new Float64Array(60 * 1800);
global.gc?.();
const heapBefore = process.memoryUsage().heapUsed;
let steps = 0, cleared = 0, peakEnemies = 0, peakBullets = 0;
const start = performance.now();
for (; steps < samples.length && cleared < 15 && !game.gameOver; steps++) {
  if (game.draft.active) { cleared++; game.chooseCard(cleared % 3); }
  const before = performance.now();
  game.update(B.fixedDt, Math.cos(steps / 120), Math.sin(steps / 120));
  samples[steps] = performance.now() - before;
  let enemies = 0, bullets = 0;
  for (const e of game.enemies.items) if (e.active) enemies++;
  for (const b of game.bullets.items) if (b.active) bullets++;
  peakEnemies = Math.max(peakEnemies, enemies); peakBullets = Math.max(peakBullets, bullets);
  assert.equal(game.wallet + game.spent, B.economy.startingScrap + game.earned);
}
const elapsedWall = performance.now() - start;
assert.equal(cleared, 15, `Stopped at wave ${game.wave.number}, gameOver=${game.gameOver}`);
for (let i = 0; i < pools.length; i++) { assert.equal(pools[i].items, arrays[i]); assert.equal(arrays[i].length, capacities[i]); }
global.gc?.();
const heapAfter = process.memoryUsage().heapUsed;
const sorted = samples.slice(0, steps).sort();
const report = {
  kind: 'Node simulation only, excludes renderer, Web Audio and browser GC traces',
  syntheticLoadout: `All turrets Tier 3, ${game.drones.items.length} drones, full expansion, 100M core HP`,
  clearedWaves: cleared, simulationSeconds: game.elapsed, steps, wallMilliseconds: elapsedWall,
  updateP95Milliseconds: sorted[Math.floor(steps * .95)], updateMaxMilliseconds: sorted[steps - 1],
  peakEnemies, peakBullets, heapBeforeBytes: heapBefore, heapAfterGcBytes: heapAfter,
  retainedHeapDeltaBytes: heapAfter - heapBefore, poolCapacities: capacities,
  result: 'PASS: 15 clears, stable pool identities/capacities, exact currency accounting',
};
assert.ok(report.retainedHeapDeltaBytes < 32 * 1024 * 1024);
await fs.mkdir('.qa', { recursive: true });
await fs.writeFile('.qa/soak-report.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
