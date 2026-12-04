// src/config/balance.ts

export const BALANCE = {
  worldSize: 1600,
  fixedDt: 1 / 60,
  maxFrameDt: 0.1,
  campaign: {
    stagePowerStep: 0.04,
    warningSeconds: 1.8,
    packetStarts: [0, 0.36, 0.70],
    packetShares: [0.25, 0.33, 0.42],
    packetSpacing: 0.22,
    maxPacketGapSeconds: 10,
    interceptRadius: 210,
    interceptStunSeconds: 0.3,
    interceptCooldownSeconds: 2,
    // Same enemy budget, different readable threats and directions. No hidden adaptation.
    profiles: [
      { lanes: 2, flank: 1, normal: 1, runner: 1, shielded: 1, tank: 1, disruptor: 0.8, splitter: 0.8 },
      { lanes: 3, flank: 3, normal: 1, runner: 1.8, shielded: 0.75, tank: 0.7, disruptor: 0.7, splitter: 1 },
      { lanes: 2, flank: 1, normal: 1, runner: 0.9, shielded: 0.8, tank: 0.8, disruptor: 1.8, splitter: 0.8 },
      { lanes: 3, flank: 1, normal: 0.8, runner: 1.3, shielded: 0.8, tank: 1, disruptor: 0.7, splitter: 1.8 },
      { lanes: 2, flank: 3, normal: 0.8, runner: 0.8, shielded: 1.8, tank: 1.4, disruptor: 0.8, splitter: 0.7 },
      { lanes: 4, flank: 1, normal: 0.8, runner: 1.1, shielded: 1.1, tank: 1.1, disruptor: 1.1, splitter: 1.1 },
    ],
  },
  // 초반 플레이어 36.4 DPS / 사거리 275 -> 포탑(33.3+ DPS, 사거리 310+)이 주력, 플레이어는 앞선 백업
  player: { speed: 260, radius: 16, range: 275, cooldown: 0.22, damage: 8 },
  bullet: { speed: 820, radius: 4, life: 0.65, capacity: 384 },
  // 기본 이속 82 (코어 도달 약 5.2초), 접촉 피해 12로 압박감 확보
  enemy: { hp: 20, speed: 82, radius: 17, spawnDistance: 480, contactDamage: 12, contactInterval: 1, capacity: 160 },
  wave: {
    countdown: 3,
    firstCountdown: 0,
    openingBurst: 3,
    openingInterval: 0.35,
    baseCount: 8,
    countGrowth: 3.5,
    earlyHpGrowth: 1.18,
    lateHpGrowth: 1.22,
    lateHpStarts: 6,
    runnerStarts: 2,
    shieldedStarts: 3,
    tankStarts: 4,
    disruptorStarts: 4,
    splitterStarts: 6,
    bossEvery: 5,
    clearScrap: 10,
    clearScrapPerWave: 3,
    spawnRadius: 430,
    maxScaleWave: 100,
    extraSpawnSeconds: 3,
    pacing: {
      probeEnd: 0.22,
      flankEnd: 0.55,
      climaxEnd: 0.88,
      climaxIntervalMult: 0.55,
      warningSeconds: 1.2,
      postClearLootSeconds: 1.5,
    },
  },
  // Boss HP is derived by bossHp(); targetSeconds calibrates W5 reference equipment only.
  boss: { targetSeconds: 22.5, referenceTurrets: 2, referenceLevel: 3, lateStarts: 10, lateHpMultiplier: 1.85, arrivalSeconds: 1, dropSeconds: 0.18 },
  // 모든 항목이 동일한 필드를 유지하도록 통일 (boss.hp는 레거시 호환용, 실제 보스 HP는 bossHp(wave) 사용)
  enemyTypes: {
    normal:    { hp: 1,    speed: 1,    radius: 17, damage: 1,   scrap: 3,  color: '#c47653' },
    runner:    { hp: 0.65, speed: 1.55, radius: 13, damage: 0.7, scrap: 3,  color: '#e7ba64' },
    shielded:  { hp: 1.85, speed: 0.72, radius: 18, damage: 1.4, scrap: 5,  color: '#5fa8d3' },
    tank:      { hp: 3,    speed: 0.6,  radius: 24, damage: 1.5, scrap: 6,  color: '#ad6b92' },
    disruptor: { hp: 1.15, speed: 0.9,  radius: 15, damage: 0.8, scrap: 6,  color: '#a855f7' },
    splitter:  { hp: 1.45, speed: 0.82, radius: 18, damage: 1.2, scrap: 4,  color: '#eab308' },
    boss:      { hp: 25,   speed: 0.5,  radius: 42, damage: 2,   scrap: 18, color: '#f19083' },
  },
  archetypes: {
    shieldedArcRad: (120 * Math.PI) / 180,
    shieldedReduction: 0.6,
    disruptorRange: 260,
    disruptorChargeSeconds: 1.0,
    disruptorDisableSeconds: 3.0,
    disruptorCooldownSeconds: 7.0,
    splitterCount: 3,
    splitterChildKind: 'runner' as const,
    splitterPopSpeed: 135,
  },
  // CORE baseCost scales upgrades; repairCost is the repeat repair price after max level.
  core: { hp: 300, radius: 42, hpPerLevel: 60, repairAmount: 100, repairCost: 24, waveClearHealRatio: 0.08 },
  particle: { capacity: 640, life: 0.4 },
  camera: { follow: 4, desktopSpan: 1100, portraitSpan: 740 },
  // 시작 10 스크랩(적 2마리 처치 후 10초 내 첫 개틀링 건설), costGrowth 1.44 & maxLevel 8로 후반 성장처 유지
  economy: { startingScrap: 10, costGrowth: 1.44, depositInterval: 0.05, padRadius: 37, maxLevel: 8, exitRadius: 50 },
  scrap: {
    capacity: 1024,
    piecesPerEnemy: 3,
    value: 2,
    scatterSpeed: 160,
    settleTime: 0.24,
    lifespanSeconds: 16,
    blinkLastSeconds: 3.5,
    magnetRadius: 120,
    magnetSpeed: 160,
    acceleration: 1300,
    collectRadius: 16,
    palette: { glow: '#ff456f', rim: '#d93862', body: '#ff6b4a', core: '#ffb4a8', trail: '#ff7856', pickup: '#ff8b9f' },
  },
  fever: { comboCount: 20, comboWindow: 1.25, duration: 3, auraRadius: 55 },
  // 수리 드론 최대 3기 × 1.6 HP/s = 4.8 HP/s (보스 24 DPS 대비 보조 역할 유지, 불사 방지)
  drone: { capacityPerKind: 3, speed: 210, collectRadius: 16, repairPerSecond: 1.6, cargoPieces: 5, homeRadius: 65 },
  combat: {
    weaponDamagePerLevel: 0.25,
    turretDamagePerLevel: 0.22,
    turretRatePerLevel: 0,
    slowDuration: 2.3,
    chainRange: 145,
    explosiveRadius: 64,
    explosiveDamageFraction: 0.5,
    criticalMultiplier: 2,
    multishotSpread: 0.12,
    stormDamage: 22,
    stormRange: 180,
    stormTargets: 2,
    iceExplosionDamage: 22,
    iceExplosionRadius: 95,
  },
  evolution: {
    thresholds: [3, 6],
    damageJump: 1.6,
    slowMotionSeconds: 0.15,
    timeScale: 0.25,
    color: '#ffdb83',
    gatlingBarrels: [1, 2, 4],
    explosiveEvery: 5,
    teslaChains: [2, 4, 6],
    teslaSlowCrit: [2, 2, 2.5],
    cryoSlow: [0.65, 0.5, 0.5],
    cryoRange: [0.8, 1.15, 1.25],
    freezeSeconds: 0.5,
    frostSeconds: 2,
    fieldTick: 0.25,
    railWidths: [12, 22, 32],
    knockback: 45,
    plasmaSeconds: 2.5,
    plasmaDps: 18,
    fieldCapacity: 64,
    buildPushRadius: 130,
    tier2PushRadius: 240,
    tier3PushRadius: 320,
    pushForce: 420,
    pushStunSeconds: 0.6,
    pushDamage: 14,
  },
  expansion: { initialHalfWidth: 360, halfWidthPerStage: 190, halfHeight: 380, waves: [3, 6], drillPerSecond: 0.8, drillCapacity: 36, drillCollectRadius: 55 },
  turret: {
    gatling: { damage: 10, range: 310, cooldown: 0.3, color: '#EAB308' },
    tesla: { damage: 20, range: 260, cooldown: 0.95, color: '#38BDF8' },
    cryo: { damage: 5, range: 195, cooldown: 1.2, color: '#83ebee' },
    railgun: { damage: 48, range: 480, cooldown: 1.7, color: '#ffb98a' },
  },
  fx: { beamCapacity: 96, numberCapacity: 128, numberLife: 0.7, upgradeLife: 0.9 },
  caliber: {
    gatlingSpread: (1.8 * Math.PI) / 180,
    barrelRecoil: 3,
    barrelSeconds: 0.12,
    barrelGap: 0.035,
    casingFadeSeconds: 1.5,
    teslaSeconds: 0.12,
    teslaSparkSeconds: 0.1,
    railBeamSeconds: 0.28,
    railScarSeconds: 4,
    railKick: 10,
    railHitStop: 0.04,
  },
  micro: {
    capacity: 256,
    magnetAnticipation: 0.08,
    magnetPopSpeed: 110,
    intakeSeconds: 0.14,
    chargeSeconds: 0.25,
    buildSeconds: 0.48,
    impactSeconds: 2 / 60,
    multiWindow: 0.4,
    multiCount: 5,
    lookAhead: 40,
    warningHp: 0.35,
    cardExitSeconds: 0.15,
    bossSlamRadius: 110,
  },
  polish: {
    decalCapacity: 160,
    decalHoldSeconds: 0,
    decalSeconds: 4,
    squashSeconds: 0.13,
    hitFlashSeconds: 0.06,
    bulletKnockbackSpeed: 85,
    bossHitStop: 0.05,
    evolutionHitStop: 0.05,
    recoilSeconds: 0.16,
    recoilPixels: 5,
    maxDpr: 2,
    canvasPixelBudget: 6000000,
    trailFrames: 4,
    trailCapacity: 1536,
    casingCapacity: 120,
    casingSeconds: 14.5,
    damageTextCooldown: 0.1,
    criticalPop: 1.4,
    coreDangerSeconds: 0.25,
  },
  ads: { cooldownSeconds: 120, mockMilliseconds: 1000, scrapBoostSeconds: 180, shieldSeconds: 8, shieldThreshold: 0.3 },
  audio: {
    voiceLimit: 24,
    bossVoiceReserve: 4,
    impactCooldown: 0.055,
    bossImpactCooldown: 0.075,
    explosionCooldown: 0.09,
    bossExplosionCooldown: 0.6,
    sameSoundCooldown: 0.05,
    teslaCooldown: 0.06,
    normalBpm: 128,
    bossBpm: 145,
    sampleRate: 44100,
    masterGain: 0.7,
    musicGain: 0.35,
    sfxGain: 0.8,
    musicCrossfadeSeconds: 1.5,
    draftLowpassHz: 600,
    openLowpassHz: 20000,
    filterCloseSeconds: 0.25,
    filterOpenSeconds: 0.2,
  },
} as const;

export type TurretKind = keyof typeof BALANCE.turret;
export type PadKind = TurretKind | 'core' | 'weapon' | 'collector' | 'repair';

// Poki 글로벌 플레이테스트 대응 짧은 영문 라벨
export const PAD_DEFINITIONS: readonly {
  kind: PadKind;
  x: number;
  y: number;
  baseCost: number;
  label: string;
  symbol: string;
  color: string;
  unlockStage?: number;
  upgradeBaseCost?: number;
}[] = [
  { kind: 'gatling', x: -110, y: 140, baseCost: 15, label: 'GATLING', symbol: 'Ⅰ', color: '#EAB308' },
  { kind: 'gatling', x: 185, y: -145, baseCost: 15, label: 'GATLING', symbol: 'Ⅰ', color: '#EAB308' },
  { kind: 'tesla', x: -190, y: -145, baseCost: 25, label: 'TESLA', symbol: 'ϟ', color: '#38BDF8' },
  { kind: 'cryo', x: 185, y: 145, baseCost: 25, label: 'CRYO', symbol: '❄', color: '#83ebee' },
  { kind: 'railgun', x: 0, y: -265, baseCost: 40, label: 'RAILGUN', symbol: 'Ⅱ', color: '#ffb98a' },
  { kind: 'core', x: 0, y: 100, baseCost: 24, label: 'CORE / FIX', symbol: '+', color: '#e3d88d' },
  { kind: 'weapon', x: 0, y: 255, baseCost: 22, label: 'MECH GUN', symbol: '↑', color: '#f3bc87' },
  { kind: 'collector', x: -300, y: 20, baseCost: 36, label: 'LOOT BOT', symbol: '◇', color: '#88e6c4' },
  { kind: 'repair', x: 300, y: 20, baseCost: 42, label: 'FIX BOT', symbol: '+', color: '#a7e5d5' },
  { kind: 'tesla', x: -480, y: -140, baseCost: 25, label: 'OUTER TESLA', symbol: 'ϟ', color: '#38BDF8', unlockStage: 1 },
  { kind: 'gatling', x: -480, y: 140, baseCost: 15, label: 'OUTER GATLING', symbol: 'Ⅰ', color: '#EAB308', unlockStage: 1 },
  { kind: 'railgun', x: 480, y: -140, baseCost: 40, label: 'OUTER RAIL', symbol: 'Ⅱ', color: '#ffb98a', unlockStage: 2 },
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
  stormChance: number;
  iceExplosion: boolean;
  pierce: number;
  turretRate: number;
  turretRange: number;
  teslaChains: number;
  turretCrit: number;
  scrapGain: number;
  magnetRange: number;
  moveSpeed: number;
  multishot: number;
  coreHealth: number;
}

export function createRunModifiers(): RunModifiers {
  return {
    stormChance: 0,
    iceExplosion: false,
    pierce: 0,
    turretRate: 1,
    turretRange: 1,
    teslaChains: 0,
    turretCrit: 0,
    scrapGain: 1,
    magnetRange: 1,
    moveSpeed: 1,
    multishot: 0,
    coreHealth: 1,
  };
}

/** 1~15웨이브 목표 전투 시간 및 스폰 구간(잔당 정리·스크랩 수거를 위해 5~8초 여유 부여) */
export const WAVE_PACING = [
  { targetSeconds: 28, spawnSeconds: 22 }, // Wave 1
  { targetSeconds: 34, spawnSeconds: 27 }, // Wave 2
  { targetSeconds: 40, spawnSeconds: 33 }, // Wave 3 (1차 확장 + 실드 등장)
  { targetSeconds: 45, spawnSeconds: 38 }, // Wave 4 (탱커 + 디스럽터 등장)
  { targetSeconds: 56, spawnSeconds: 48 }, // Wave 5 (1차 보스)
  { targetSeconds: 48, spawnSeconds: 41 }, // Wave 6 (2차 확장 + 스플리터 등장)
  { targetSeconds: 50, spawnSeconds: 43 }, // Wave 7
  { targetSeconds: 52, spawnSeconds: 45 }, // Wave 8
  { targetSeconds: 54, spawnSeconds: 47 }, // Wave 9
  { targetSeconds: 64, spawnSeconds: 56 }, // Wave 10 (2차 보스)
  { targetSeconds: 54, spawnSeconds: 47 }, // Wave 11
  { targetSeconds: 56, spawnSeconds: 49 }, // Wave 12
  { targetSeconds: 58, spawnSeconds: 51 }, // Wave 13
  { targetSeconds: 60, spawnSeconds: 53 }, // Wave 14
  { targetSeconds: 70, spawnSeconds: 62 }, // Wave 15 (3차 보스)
] as const;

const COMPOSITIONS: readonly Partial<Record<EnemyKind, number>>[] = [
  { normal: 1 },
  { normal: .72, runner: .28 },
  { normal: .48, runner: .34, shielded: .18 },
  { normal: .34, runner: .24, shielded: .16, tank: .14, disruptor: .12 },
  { normal: .30, runner: .28, shielded: .16, tank: .12, disruptor: .14 },
  { normal: .20, runner: .22, shielded: .18, tank: .12, disruptor: .14, splitter: .14 },
  { normal: .12, runner: .22, shielded: .20, tank: .14, disruptor: .16, splitter: .16 },
  { normal: .08, runner: .20, shielded: .20, tank: .16, disruptor: .18, splitter: .18 },
];
export function waveCompositionWeights(wave: number): Partial<Record<EnemyKind, number>> {
  return COMPOSITIONS[wave <= 5 ? Math.max(0, Math.floor(wave) - 1) : wave <= 7 ? 5 : wave <= 10 ? 6 : 7];
}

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
  const referenceDps =
    (BALANCE.boss.referenceTurrets * BALANCE.turret.gatling.damage * turretPower(BALANCE.boss.referenceLevel)) / BALANCE.turret.gatling.cooldown +
    BALANCE.player.damage / BALANCE.player.cooldown;
  return Math.ceil(
    ((referenceDps * BALANCE.boss.targetSeconds * enemyHp(wave)) / enemyHp(BALANCE.wave.bossEvery)) *
      (wave >= BALANCE.boss.lateStarts ? BALANCE.boss.lateHpMultiplier : 1),
  );
}

export const SCRAP_GRADES = [
  { multiplier: 1, palette: BALANCE.scrap.palette, glowIndex: 0, size: 1 },
  { multiplier: 5, palette: { glow: '#ff456f', rim: '#d82e69', body: '#ff4f90', core: '#ffd0df', trail: '#ff65a3', pickup: '#ff9ec5' }, glowIndex: 0, size: 1.3 },
  { multiplier: 20, palette: { glow: '#bc7aff', rim: '#8a4ce0', body: '#c292ff', core: '#ffe8ff', trail: '#d4a8ff', pickup: '#e0b5ff' }, glowIndex: 2, size: 1.55 },
] as const;

export const SCRAP_DROPS = {
  goldStarts: 3,
  goldChance: 0.08,
  goldGrowth: 0.02,
  goldCap: 0.3,
  violetStarts: 6,
  violetChance: 0.015,
  violetGrowth: 0.005,
  violetCap: 0.06,
  bossPieces: 18,
} as const;

export function scrapGrade(wave: number, roll: number, boss = false): number {
  if (boss) return wave >= 10 ? 2 : 1;
  const violet = wave < SCRAP_DROPS.violetStarts ? 0 : Math.min(SCRAP_DROPS.violetCap, SCRAP_DROPS.violetChance + (wave - SCRAP_DROPS.violetStarts) * SCRAP_DROPS.violetGrowth);
  const gold = wave < SCRAP_DROPS.goldStarts ? 0 : Math.min(SCRAP_DROPS.goldCap, SCRAP_DROPS.goldChance + (wave - SCRAP_DROPS.goldStarts) * SCRAP_DROPS.goldGrowth);
  return roll < violet ? 2 : roll < violet + gold ? 1 : 0;
}
