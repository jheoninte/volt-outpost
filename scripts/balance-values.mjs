// Run npm test first to compile the same configuration used by the game.
import { BALANCE as B, PAD_DEFINITIONS, WAVE_PACING, enemyHp, bossHp, padCost } from '../.qa/tests/src/config/balance.js';

console.table(Array.from({ length: WAVE_PACING.length }, (_, index) => {
  const wave = index + 1, hp = enemyHp(wave);
  return { wave, normalHP: hp,
    runnerHP: wave >= B.wave.runnerStarts ? Number((hp * B.enemyTypes.runner.hp).toFixed(2)) : '-',
    tankHP: wave >= B.wave.tankStarts ? hp * B.enemyTypes.tank.hp : '-',
    bossHP: wave % B.wave.bossEvery === 0 ? bossHp(wave) : '-',
    targetSeconds: WAVE_PACING[index].targetSeconds, spawnSeconds: WAVE_PACING[index].spawnSeconds };
}));
let cumulative = 0;
const gatlingBaseCost = PAD_DEFINITIONS.find(pad => pad.kind === 'gatling').baseCost;
console.table(Array.from({ length: B.economy.maxLevel + 1 }, (_, level) => {
  const cost = level ? padCost(gatlingBaseCost, level - 1) : 0;
  cumulative += cost;
  return { gatlingLevel: level, upgradeCost: cost, cumulative };
}));
