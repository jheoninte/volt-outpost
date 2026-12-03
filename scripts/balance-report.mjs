import fs from 'node:fs/promises';
import { Game, CENTER } from '../.qa/tests/src/systems/game.js';
import { BALANCE as B, WAVE_PACING } from '../.qa/tests/src/config/balance.js';

let seed = 22;
const game = new Game(() => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 0) / 4294967296; });
const requestedWaves = Number(process.argv.find(arg=>arg.startsWith('--waves='))?.split('=')[1] || 10);
const noCards = process.argv.includes('--no-cards');
// A repeatable free-card collector/builder strategy, not a model of human retention.
const roadmap = [
  [1, 0, 1], [2, 1, 1], [2, 2, 1], [2, 0, 2], [3, 0, 3],
  [4, 3, 1], [4, 6, 1], [4, 5, 1], [5, 1, 2], [5, 1, 3],
  [6, 0, 4], [6, 0, 5], [6, 0, 6], [6, 2, 2], [6, 2, 3],
  [7, 3, 2], [7, 3, 3], [7, 4, 1], [8, 2, 4], [8, 2, 5], [8, 2, 6],
  [9, 3, 4], [9, 3, 5], [9, 3, 6], [10, 4, 2], [10, 4, 3],
];
const cardPreference = ['haste', 'crit', 'core', 'multi', 'shatter', 'storm', 'scrap', 'range', 'magnet', 'speed', 'chain', 'pierce'];
const { CARDS } = await import('../.qa/tests/src/config/cards.js');
const waves = [], purchases = [], milestones = {};
const gradeCounts = [0, 0, 0], generations = new Uint32Array(game.scraps.items.length);
let waveStart = 0, trackedWave = 0, lastPurchases = 0;
for (let frame = 0; frame < 60 * 1200 && waves.length < requestedWaves && !game.gameOver; frame++) {
  if (game.draft.active) {
    waves.push({ earned: game.earned, scrapGain: game.modifiers.scrapGain, kills: game.kills, wave: game.wave.number, seconds: Number((game.elapsed - waveStart).toFixed(2)), target: WAVE_PACING[Math.min(WAVE_PACING.length-1, game.wave.number - 1)].targetSeconds, coreHp: Number(game.coreHp.toFixed(1)), wallet: game.wallet });
    let slot = 0, best = Infinity;
    for (let i = 0; i < 3; i++) { const rank = cardPreference.indexOf(CARDS[game.draft.choices[i]].id); if (rank < best) { best = rank; slot = i; } }
    if (noCards) { game.draft.active = false; game.wave.next(); } else game.chooseCard(slot);
  }
  let desired;
  for (const [wave, index, level] of roadmap) if (game.wave.number >= wave && game.pads[index].level < level) { desired = game.pads[index]; break; }
  if (!desired && game.elapsed - game.lastPurchaseAt >= 24) {
    for (const pad of game.pads) if (pad.unlockStage <= game.expansionStage && pad.level < pad.limit && game.wallet >= pad.cost && (!desired || pad.cost < desired.cost)) desired = pad;
  }
  let x = CENTER, y = CENTER + 140, best = Infinity;
  const purchasing = desired && (game.wallet >= desired.cost - desired.paid || (desired.paid > 0 && game.wallet > 0));
  if (purchasing) {
    x = desired.x + (desired.lockedUntilExit ? 70 : 0); y = desired.y;
  } else {
    for (const scrap of game.scraps.items) if (scrap.active) {
      const sx = Math.max(game.leftBound + 16, Math.min(game.rightBound - 16, scrap.x));
      const sy = Math.max(CENTER - B.expansion.halfHeight + 16, Math.min(CENTER + B.expansion.halfHeight - 16, scrap.y));
      if (Math.hypot(sx - scrap.x, sy - scrap.y) > game.magnetRadius - 4) continue;
      const d = Math.hypot(sx - game.player.x, sy - game.player.y);
      if (d < best) { best = d; x = sx; y = sy; }
    }
    if (best === Infinity) for (const enemy of game.enemies.items) if (enemy.active) {
      const d = Math.hypot(enemy.x - CENTER, enemy.y - CENTER);
      if (d < best) { best = d; x = Math.max(game.leftBound + 30, Math.min(game.rightBound - 30, enemy.x)); y = Math.max(CENTER - 340, Math.min(CENTER + 340, enemy.y)); }
    }
  }
  const dx = x - game.player.x, dy = y - game.player.y, distance = Math.hypot(dx, dy), amount = Math.min(1, distance / (B.player.speed * B.fixedDt));
  game.update(B.fixedDt, distance ? dx / distance * amount : 0, distance ? dy / distance * amount : 0);
  for (let i = 0; i < game.scraps.items.length; i++) if (game.scraps.items[i].generation !== generations[i]) {
    generations[i] = game.scraps.items[i].generation; gradeCounts[game.scraps.items[i].grade]++;
  }
  if (game.wave.phase === 'combat' && trackedWave !== game.wave.number) { trackedWave = game.wave.number; waveStart = game.elapsed; }
  if (game.purchases !== lastPurchases) { purchases.push(Number(game.elapsed.toFixed(2))); lastPurchases = game.purchases; }
  if (!milestones.firstBuild && game.pads[0].level >= 1) milestones.firstBuild = game.elapsed;
  if (!milestones.twoGatlingTesla && game.pads[0].level && game.pads[1].level && game.pads[2].level) milestones.twoGatlingTesla = game.elapsed;
  if (!milestones.tier2 && game.pads[0].level >= 3) milestones.tier2 = game.elapsed;
  if (!milestones.cryoWeapon && game.pads[3].level && game.weaponLevel) milestones.cryoWeapon = game.elapsed;
  if (!milestones.tier3 && game.pads.some(p => p.isTurret && p.level >= 6)) milestones.tier3 = game.elapsed;
}
for (const key of Object.keys(milestones)) milestones[key] = Number(milestones[key].toFixed(2));
let maxGap = 0; for (let i = 1; i < purchases.length; i++) maxGap = Math.max(maxGap, purchases[i] - purchases[i - 1]);
const report = { expiredScrap: game.expiredScrap, kind: `Deterministic scripted build route, seed 22, ${noCards ? 'NO CARDS control' : 'free cards'}, no ads/cheats; not human playtest data`, gradeCounts, gameOver: game.gameOver, reachedWave: game.wave.number, elapsed: game.elapsed, waves, milestones, purchaseCount: game.purchases, maxPurchaseGapSeconds: Number(maxGap.toFixed(2)), purchaseTimes: purchases };
await fs.mkdir('.qa', { recursive: true }); await fs.writeFile(noCards ? '.qa/balance-no-cards-report.json' : '.qa/balance-report.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
