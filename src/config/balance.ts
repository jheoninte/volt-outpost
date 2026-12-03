export const BALANCE = {
  worldSize: 1600,
  fixedDt: 1 / 60,
  maxFrameDt: 0.1,
  player: { speed: 260, radius: 16, range: 275, cooldown: 0.22, damage: 8 },
  bullet: { speed: 820, radius: 4, life: 0.65, capacity: 384 },
  enemy: { hp: 20, speed: 82, radius: 17, spawnDistance: 480, contactDamage: 12, contactInterval: 1, capacity: 160 },
  wave: { countdown: 3, firstCountdown: 0, openingBurst: 3, openingInterval: 0.35, baseCount: 8, countGrowth: 3.5, earlyHpGrowth: 1.18, lateHpGrowth: 1.22, lateHpStarts: 6, runnerStarts: 3, tankStarts: 4, bossEvery: 5, clearScrap: 10, clearScrapPerWave: 2, spawnRadius: 430, maxScaleWave: 100, extraSpawnSeconds: 3 },
  boss: { targetSeconds: 22.5, referenceTurrets: 2, referenceLevel: 3, lateStarts: 10, lateHpMultiplier: 1.85, arrivalSeconds: 1, dropSeconds: .18 },
  enemyTypes: {
    normal: { hp: 1, speed: 1, radius: 17, damage: 1, scrap: 3, color: '#c47653' },
    runner: { hp: 0.65, speed: 1.55, radius: 13, damage: 0.7, scrap: 3, color: '#e7ba64' },
    tank: { hp: 3, speed: 0.6, radius: 24, damage: 1.5, scrap: 6, color: '#ad6b92' },
    // Legacy schema multiplier; boss HP is exclusively calculated by bossHp(), not this field.
    boss: { hp: 25, speed: 0.5, radius: 42, damage: 2, scrap: 40, color: '#f19083' },
  },
  // repairCost is the repeat-repair price at max level; CORE baseCost controls upgrades.
  core: { hp: 300, radius: 42, hpPerLevel: 60, repairAmount: 100, repairCost: 30 },
  particle: { capacity: 640, life: 0.4 },
  camera: { follow: 4, desktopSpan: 1100, portraitSpan: 740 },
  economy: { startingScrap: 10, costGrowth: 1.44, depositInterval: 0.05, padRadius: 37, maxLevel: 8, exitRadius: 50 },
  scrap: { capacity: 1024, piecesPerEnemy: 3, value: 2, scatterSpeed: 160, settleTime: 0.24, magnetRadius: 120, magnetSpeed: 160, acceleration: 1300, collectRadius: 16, palette: { glow: '#ff982f', rim: '#e97721', body: '#ffbf3c', core: '#fff0a3', trail: '#ffb33c', pickup: '#ffd16b' } },
  fever: { comboCount: 20, comboWindow: 1.25, duration: 3, auraRadius: 55 },
  drone: { capacityPerKind: 3, speed: 210, collectRadius: 16, repairPerSecond: 1.6, cargoPieces: 5, homeRadius: 65 },
  combat: { weaponDamagePerLevel: 0.25, turretDamagePerLevel: 0.22, turretRatePerLevel: 0, slowDuration: 2.3, chainRange: 145, explosiveRadius: 64, explosiveDamageFraction: 0.5, criticalMultiplier: 2, multishotSpread: 0.12, stormDamage: 22, stormRange: 180, stormTargets: 2, iceExplosionDamage: 22, iceExplosionRadius: 95 },
  evolution: { thresholds: [3, 6], damageJump: 1.6, slowMotionSeconds: 0.15, timeScale: 0.25, color: '#ffdb83', gatlingBarrels: [1, 2, 4], explosiveEvery: 5, teslaChains: [2, 4, 6], teslaSlowCrit: [2, 2, 2.5], cryoSlow: [0.65, 0.5, 0.5], cryoRange: [0.8, 1.15, 1.25], freezeSeconds: 0.5, frostSeconds: 2, fieldTick: 0.25, railWidths: [12, 22, 32], knockback: 45, plasmaSeconds: 2.5, plasmaDps: 18, fieldCapacity: 64 },
  expansion: { initialHalfWidth: 360, halfWidthPerStage: 190, halfHeight: 380, waves: [3, 6], drillPerSecond: 0.8, drillCapacity: 36, drillCollectRadius: 55 },
  turret: {
    gatling: { damage: 10, range: 310, cooldown: 0.3, color: '#EAB308' },
    tesla: { damage: 20, range: 260, cooldown: 0.95, color: '#38BDF8' },
    cryo: { damage: 5, range: 195, cooldown: 1.2, color: '#83ebee' },
    railgun: { damage: 48, range: 480, cooldown: 1.7, color: '#ffb98a' },
  },
  fx: { beamCapacity: 96, numberCapacity: 128, numberLife: 0.7, upgradeLife: 0.9 },
  caliber: { gatlingSpread: 1.8*Math.PI/180, barrelRecoil: 3, barrelSeconds: .12, barrelGap: .035, casingFadeSeconds: 1.5, teslaSeconds: .12, teslaSparkSeconds: .1, railBeamSeconds: .28, railKick: 10, railHitStop: .04 },
  micro: { capacity: 256, magnetAnticipation: .08, magnetPopSpeed: 110, intakeSeconds: .14, chargeSeconds: .25, buildSeconds: .48, impactSeconds: 2 / 60, multiWindow: .4, multiCount: 5, lookAhead: 40, warningHp: .35, cardExitSeconds: .15, bossSlamRadius: 110 },
  polish: { decalCapacity: 160, decalHoldSeconds: 0, decalSeconds: 4, squashSeconds: 0.13, hitFlashSeconds: 0.06, bulletKnockbackSpeed: 85, bossHitStop: 0.05, evolutionHitStop: 0.05, recoilSeconds: 0.16, recoilPixels: 5, maxDpr: 2, canvasPixelBudget: 6000000, trailFrames: 4, trailCapacity: 1536, casingCapacity: 120, casingSeconds: 14.5, damageTextCooldown: 0.1, criticalPop: 1.4, coreDangerSeconds: 0.25 },
  ads: { cooldownSeconds: 120, mockMilliseconds: 1000, scrapBoostSeconds: 180, shieldSeconds: 8, shieldThreshold: 0.3 },
  audio: { voiceLimit: 24, sameSoundCooldown: 0.05, teslaCooldown: 0.06, normalBpm: 128, bossBpm: 145, sampleRate: 44100, masterGain: 0.7, musicGain: 0.35, sfxGain: 0.8, musicCrossfadeSeconds: 1.5, draftLowpassHz: 600, openLowpassHz: 20000, filterCloseSeconds: 0.25, filterOpenSeconds: 0.2 },
} as const;

export type TurretKind = keyof typeof BALANCE.turret;
export type PadKind = TurretKind | 'core' | 'weapon' | 'collector' | 'repair';
export const PAD_DEFINITIONS: readonly { kind: PadKind; x: number; y: number; baseCost: number; label: string; symbol: string; color: string; unlockStage?: number; upgradeBaseCost?: number }[] = [
  { kind: 'gatling', x: -110, y: 140, baseCost: 15, label: 'GATLING', symbol: 'Ⅰ', color: '#EAB308' },
  { kind: 'gatling', x: 185, y: -145, baseCost: 15, label: 'GATLING', symbol: 'Ⅰ', color: '#EAB308' },
  { kind: 'tesla', x: -190, y: -145, baseCost: 25, label: 'TESLA', symbol: 'ϟ', color: '#38BDF8' },
  { kind: 'cryo', x: 185, y: 145, baseCost: 25, label: 'CRYO', symbol: '❄', color: '#83ebee' },
  { kind: 'railgun', x: 0, y: -265, baseCost: 40, label: 'RAILGUN', symbol: 'Ⅱ', color: '#ffb98a' },
  { kind: 'core', x: 0, y: 100, baseCost: 24, label: 'CORE', symbol: '+', color: '#e3d88d' },
  { kind: 'weapon', x: 0, y: 255, baseCost: 22, label: 'MECH', symbol: '↑', color: '#f3bc87' },
  { kind: 'collector', x: -300, y: 20, baseCost: 36, label: 'COLLECTOR', symbol: '◇', color: '#88e6c4' },
  { kind: 'repair', x: 300, y: 20, baseCost: 42, label: 'REPAIR', symbol: '+', color: '#a7e5d5' },
  { kind: 'tesla', x: -480, y: -140, baseCost: 25, label: 'OUTER TESLA', symbol: 'ϟ', color: '#38BDF8', unlockStage: 1 },
  { kind: 'gatling', x: -480, y: 140, baseCost: 15, label: 'OUTER GATLING', symbol: 'Ⅰ', color: '#EAB308', unlockStage: 1 },
  { kind: 'railgun', x: 480, y: -140, baseCost: 40, label: 'OUTER RAILGUN', symbol: 'Ⅱ', color: '#ffb98a', unlockStage: 2 },
  { kind: 'cryo', x: 480, y: 140, baseCost: 25, label: 'OUTER CRYO', symbol: '❄', color: '#83ebee', unlockStage: 2 },
];

export function padCost(baseCost: number, level: number): number {
  return Math.floor(baseCost * BALANCE.economy.costGrowth ** level);
}

export function evolutionTier(level: number): 0 | 1 | 2 {
  return level >= BALANCE.evolution.thresholds[1] ? 2 : level >= BALANCE.evolution.thresholds[0] ? 1 : 0;
}

export type EnemyKind = keyof typeof BALANCE.enemyTypes;
export interface RunModifiers {
  stormChance: number; iceExplosion: boolean; pierce: number;
  turretRate: number; turretRange: number; teslaChains: number; turretCrit: number;
  scrapGain: number; magnetRange: number; moveSpeed: number; multishot: number; coreHealth: number;
}
export function createRunModifiers(): RunModifiers {
  return { stormChance: 0, iceExplosion: false, pierce: 0, turretRate: 1, turretRange: 1, teslaChains: 0, turretCrit: 0, scrapGain: 1, magnetRange: 1, moveSpeed: 1, multishot: 0, coreHealth: 1 };
}


/** Target total combat seconds and scheduled spawn spans; clears still require actual kills. */
export const WAVE_PACING = [
  { targetSeconds: 28, spawnSeconds: 21 },
  { targetSeconds: 35, spawnSeconds: 28 },
  { targetSeconds: 40, spawnSeconds: 33 },
  { targetSeconds: 45, spawnSeconds: 38 },
  { targetSeconds: 55, spawnSeconds: 48 },
  { targetSeconds: 50, spawnSeconds: 43 },
  { targetSeconds: 50, spawnSeconds: 43 },
  { targetSeconds: 50, spawnSeconds: 43 },
  { targetSeconds: 50, spawnSeconds: 43 },
  { targetSeconds: 65, spawnSeconds: 58 },
] as const;

export function enemyHp(wave: number): number {
  const steps = Math.min(Math.max(0, wave - 1), BALANCE.wave.maxScaleWave - 1);
  const early = Math.min(steps, BALANCE.wave.lateHpStarts - 2);
  return Math.floor(BALANCE.enemy.hp * BALANCE.wave.earlyHpGrowth ** early * BALANCE.wave.lateHpGrowth ** (steps - early));
}
export function turretPower(level: number): number {
  if (level <= 0) return 0;
  const evolutions = evolutionTier(level);
  return (1 + BALANCE.combat.turretDamagePerLevel) ** (level - 1 - evolutions) * BALANCE.evolution.damageJump ** evolutions;
}
export function bossHp(wave: number): number {
  const referenceDps = BALANCE.boss.referenceTurrets * BALANCE.turret.gatling.damage * turretPower(BALANCE.boss.referenceLevel) / BALANCE.turret.gatling.cooldown + BALANCE.player.damage / BALANCE.player.cooldown;
  return Math.ceil(referenceDps * BALANCE.boss.targetSeconds * enemyHp(wave) / enemyHp(BALANCE.wave.bossEvery) * (wave >= BALANCE.boss.lateStarts ? BALANCE.boss.lateHpMultiplier : 1));
}
export const SCRAP_GRADES = [
  { multiplier: 1, palette: BALANCE.scrap.palette, glowIndex: 0, size: 1 },
  { multiplier: 5, palette: { glow: '#ffb326', rim: '#ed8b16', body: '#ffda5c', core: '#fff6c9', trail: '#ffce4b', pickup: '#ffe18a' }, glowIndex: 0, size: 1.3 },
  { multiplier: 20, palette: { glow: '#bc7aff', rim: '#8a4ce0', body: '#c292ff', core: '#ffe8ff', trail: '#d4a8ff', pickup: '#e0b5ff' }, glowIndex: 2, size: 1.55 },
] as const;
export const SCRAP_DROPS = { goldStarts: 3, goldChance: .08, goldGrowth: .02, goldCap: .3, violetStarts: 6, violetChance: .015, violetGrowth: .005, violetCap: .06, bossPieces: 18 } as const;
export function scrapGrade(wave: number, roll: number, boss = false): number {
  if (boss) return wave >= 10 ? 2 : 1;
  const violet = wave < SCRAP_DROPS.violetStarts ? 0 : Math.min(SCRAP_DROPS.violetCap, SCRAP_DROPS.violetChance + (wave - SCRAP_DROPS.violetStarts) * SCRAP_DROPS.violetGrowth);
  const gold = wave < SCRAP_DROPS.goldStarts ? 0 : Math.min(SCRAP_DROPS.goldCap, SCRAP_DROPS.goldChance + (wave - SCRAP_DROPS.goldStarts) * SCRAP_DROPS.goldGrowth);
  return roll < violet ? 2 : roll < violet + gold ? 1 : 0;
}
