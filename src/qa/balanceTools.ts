import { BALANCE as B, turretPower, evolutionTier } from '../config/balance';
import { Game, CENTER } from '../systems/game';

/** Ideal single-target DPS: assumes every shot lands and each weapon is in range. */
export function estimatedDps(game: Game): number {
  const mods = game.modifiers;
  let total = B.player.damage * (1 + game.weaponLevel * B.combat.weaponDamagePerLevel) * (1 + mods.multishot) / B.player.cooldown;
  for (const pad of game.pads) {
    if (!pad.isTurret || pad.level === 0 || pad.disabled > 0 || pad.unlockStage > game.expansionStage) continue;
    const stats = B.turret[pad.turretKind];
    total += stats.damage * turretPower(pad.level) * mods.turretRate / stats.cooldown * (1 + mods.turretCrit * (B.combat.criticalMultiplier - 1));
  }
  return total;
}

export function jumpWave(game: Game, wave: number, referenceLoadout = false): void {
  game.craft.reset();
  for(const pad of game.pads){pad.disabled=0;pad.volleyRemaining=0;pad.charging=false;pad.charge=0;pad.barrelRecoil.fill(0);pad.barrelFlash.fill(0);}
  for (const pool of [game.enemies, game.bullets, game.trails, game.beams, game.fields, game.particles, game.numbers, game.microFx]) pool.clear();
  game.draft.active = false; game.draft.choices.fill(-1); game.draft.revision++; game.draft.rerolls = 0;
  game.wave.reset();
  game.wave.number = Math.max(1, Math.min(B.wave.maxScaleWave, Math.floor(wave)));
  game.wave.phase = 'countdown'; game.wave.countdown = referenceLoadout ? 0 : B.wave.countdown;
  game.wave.spawned = game.wave.spawnClock = 0; game.gameOver = false;
  game.expansionStage = wave > B.expansion.waves[1] ? 2 : wave > B.expansion.waves[0] ? 1 : 0;
  game.hitStop = game.evolutionSlow = game.coreDanger = 0;
  if (referenceLoadout) {
    game.draft.reset(); game.weaponLevel = 0;
    for (const pad of game.pads) pad.reset();
    let built = 0;
    for (const pad of game.pads) if (pad.kind === 'gatling' && pad.unlockStage === 0) { pad.level = B.boss.referenceLevel; built++; }
    game.builtCount = built; game.coreMax = game.coreHp = B.core.hp;
    game.player.x = CENTER; game.player.y = CENTER + 140;
    game.player.cooldown = 0; game.drones.clear();
  } else game.coreHp = Math.max(1, game.coreHp);
  game.notify(`DEV · WAVE ${game.wave.number}${referenceLoadout ? ' / T2 ×2' : ''} · 보상 없는 이동`);
}

export function forceDraft(game: Game): void {
  if (game.gameOver) return;
  game.enemies.clear(); game.microFx.clear(); game.bullets.clear(); game.fields.clear(); game.trails.clear(); game.beams.clear();
  game.craft.bits.clear();game.craft.heat.clear();game.craft.stamps.clear();
  for(const pad of game.pads){pad.disabled=0;pad.volleyRemaining=0;pad.charging=false;pad.charge=0;}
  game.wave.phase = 'draft'; game.draft.rerolls = 0;
  game.draft.open(condition => {
    if (condition === 'any') return true;
    for (const pad of game.pads) if (pad.level > 0 && (condition === 'turret' ? pad.isTurret : pad.kind === condition)) return true;
    return false;
  });
}

export function tierSummary(game: Game): string {
  let first = 0, second = 0, third = 0;
  for (const pad of game.pads) if (pad.isTurret && pad.level > 0) {
    const tier = evolutionTier(pad.level); if (tier === 0) first++; else if (tier === 1) second++; else third++;
  }
  return `${first} / ${second} / ${third}`;
}
