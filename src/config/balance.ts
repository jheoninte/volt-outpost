export const BALANCE = {
  worldSize: 1600,
  fixedDt: 1 / 60,
  maxFrameDt: 0.1,
  player: { speed: 260, radius: 16, range: 390, cooldown: 0.17, damage: 12 },
  bullet: { speed: 820, radius: 4, life: 0.65, capacity: 384 },
  enemy: { hp: 20, speed: 55, radius: 17, spawnDistance: 480, contactDamage: 9, contactInterval: 1, capacity: 160 },
  wave: { countdown: 3, firstCountdown: 0, openingBurst: 3, openingInterval: 0.35, firstSpawnSpan: 44, earlySpawnSpan: 40, baseCount: 8, countGrowth: 3.5, hpGrowth: 1.16, baseInterval: 0.9, minInterval: 0.3, intervalDecay: 0.94, bossEvery: 5, clearScrap: 10, clearScrapPerWave: 2, spawnRadius: 430, maxScaleWave: 100 },
  enemyTypes: {
    normal: { hp: 1, speed: 1, radius: 17, damage: 1, scrap: 3, color: '#c47653' },
    runner: { hp: 0.65, speed: 1.75, radius: 13, damage: 0.7, scrap: 3, color: '#e7ba64' },
    tank: { hp: 3, speed: 0.6, radius: 24, damage: 1.5, scrap: 6, color: '#ad6b92' },
    boss: { hp: 25, speed: 0.5, radius: 42, damage: 3, scrap: 40, color: '#f19083' },
  },
  core: { hp: 300, radius: 42, hpPerLevel: 60, repairAmount: 100, repairCost: 30 },
  particle: { capacity: 640, life: 0.4 },
  camera: { follow: 4, desktopSpan: 1100, portraitSpan: 820 },
  economy: { startingScrap: 18, costGrowth: 1.38, depositInterval: 0.05, padRadius: 37, maxLevel: 6, exitRadius: 50 },
  scrap: { capacity: 1024, piecesPerEnemy: 3, value: 2, scatterSpeed: 160, settleTime: 0.24, magnetRadius: 120, magnetSpeed: 160, acceleration: 1300, collectRadius: 16 },
  fever: { comboCount: 20, comboWindow: 1.25, duration: 3, auraRadius: 55 },
  drone: { capacityPerKind: 5, speed: 210, collectRadius: 16, repairPerSecond: 5, cargoPieces: 5, homeRadius: 65 },
  combat: { weaponDamagePerLevel: 0.25, turretDamagePerLevel: 0.22, turretRatePerLevel: 0.09, slowDuration: 2.3, chainRange: 145, explosiveRadius: 64, explosiveDamageFraction: 0.5, criticalMultiplier: 2, multishotSpread: 0.12, stormDamage: 22, stormRange: 180, stormTargets: 2, iceExplosionDamage: 22, iceExplosionRadius: 95 },
  evolution: { thresholds: [3, 6], slowMotionSeconds: 0.15, timeScale: 0.25, color: '#ffdb83', gatlingBarrels: [1, 2, 4], explosiveEvery: 5, teslaChains: [2, 4, 6], teslaSlowCrit: [2, 2, 2.5], cryoSlow: [0.65, 0.5, 0.5], cryoRange: [0.8, 1.15, 1.25], freezeSeconds: 0.5, frostSeconds: 2, fieldTick: 0.25, railWidths: [12, 22, 32], knockback: 45, plasmaSeconds: 2.5, plasmaDps: 18, fieldCapacity: 64 },
  expansion: { initialHalfWidth: 360, halfWidthPerStage: 190, halfHeight: 380, waves: [3, 6], drillPerSecond: 1.5, drillCapacity: 60, drillCollectRadius: 55 },
  turret: {
    gatling: { damage: 10, range: 310, cooldown: 0.3, color: '#d5fc73' },
    tesla: { damage: 20, range: 260, cooldown: 0.95, color: '#8aa8ff' },
    cryo: { damage: 5, range: 195, cooldown: 1.2, color: '#83ebee' },
    railgun: { damage: 48, range: 480, cooldown: 1.7, color: '#ffb98a' },
  },
  fx: { beamCapacity: 96, numberCapacity: 128, numberLife: 0.7, upgradeLife: 0.9 },
  polish: { decalCapacity: 160, decalHoldSeconds: 4, decalSeconds: 5, squashSeconds: 0.13, hitFlashSeconds: 0.06, bulletKnockbackSpeed: 85, bossHitStop: 0.05, evolutionHitStop: 0.05, recoilSeconds: 0.16, recoilPixels: 5, maxDpr: 3, canvasPixelBudget: 6000000, trailFrames: 4, trailCapacity: 1536, casingCapacity: 96, casingSeconds: 0.45, damageTextCooldown: 0.1, criticalPop: 1.4, coreDangerSeconds: 0.25 },
  ads: { cooldownSeconds: 120, mockMilliseconds: 1000, scrapBoostSeconds: 180, shieldSeconds: 8, shieldThreshold: 0.3 },
  audio: { voiceLimit: 24, sameSoundCooldown: 0.05, teslaCooldown: 0.06, normalBpm: 128, bossBpm: 145, masterGain: 0.2, musicGain: 0.8, musicCrossfadeSeconds: 0.35, draftLowpassHz: 600, openLowpassHz: 20000, filterTransitionSeconds: 0.16 },
} as const;

export type TurretKind = keyof typeof BALANCE.turret;
export type PadKind = TurretKind | 'core' | 'weapon' | 'collector' | 'repair';
export const PAD_DEFINITIONS: readonly { kind: PadKind; x: number; y: number; baseCost: number; label: string; symbol: string; color: string; unlockStage?: number; upgradeBaseCost?: number }[] = [
  { kind: 'gatling', x: -110, y: 140, baseCost: 12, upgradeBaseCost: 45, label: '개틀링', symbol: 'Ⅰ', color: '#d5fc73' },
  { kind: 'gatling', x: 185, y: -145, baseCost: 26, label: '개틀링', symbol: 'Ⅰ', color: '#d5fc73' },
  { kind: 'tesla', x: -190, y: -145, baseCost: 40, label: '테슬라', symbol: 'ϟ', color: '#a4b9ff' },
  { kind: 'cryo', x: 185, y: 145, baseCost: 32, label: '냉각', symbol: '❄', color: '#83ebee' },
  { kind: 'railgun', x: 0, y: -265, baseCost: 60, label: '레일건', symbol: 'Ⅱ', color: '#ffb98a' },
  { kind: 'core', x: 0, y: 100, baseCost: 24, label: '코어 / 수리', symbol: '+', color: '#e3d88d' },
  { kind: 'weapon', x: 0, y: 255, baseCost: 22, label: '기체 무장', symbol: '↑', color: '#f3bc87' },
  { kind: 'collector', x: -300, y: 20, baseCost: 36, label: '수집 드론', symbol: '◇', color: '#88e6c4' },
  { kind: 'repair', x: 300, y: 20, baseCost: 42, label: '수리 드론', symbol: '+', color: '#a7e5d5' },
  { kind: 'tesla', x: -480, y: -140, baseCost: 48, label: '외곽 테슬라', symbol: 'ϟ', color: '#a4b9ff', unlockStage: 1 },
  { kind: 'gatling', x: -480, y: 140, baseCost: 40, label: '외곽 개틀링', symbol: 'Ⅰ', color: '#d5fc73', unlockStage: 1 },
  { kind: 'railgun', x: 480, y: -140, baseCost: 64, label: '외곽 레일건', symbol: 'Ⅱ', color: '#ffb98a', unlockStage: 2 },
  { kind: 'cryo', x: 480, y: 140, baseCost: 44, label: '외곽 냉각', symbol: '❄', color: '#83ebee', unlockStage: 2 },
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
