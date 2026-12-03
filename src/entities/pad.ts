import { BALANCE as B, PAD_DEFINITIONS, padCost, type PadKind, type TurretKind } from '../config/balance';

export class Pad {
  readonly x: number;
  readonly y: number;
  readonly kind: PadKind;
  readonly label: string;
  readonly symbol: string;
  readonly color: string;
  readonly baseCost: number;
  readonly unlockStage: number;
  readonly upgradeBaseCost?: number;
  disabled = 0;
  recoil = 0;
  shots = 0;
  level = 0;
  paid = 0;
  depositClock = 0;
  lockedUntilExit = false;
  occupied = false;
  depositing = false;
  cooldown = 0;
  angle = -Math.PI / 2;
  flash = 0;
  upgradeFx = 0;
  popTime = 0;
  charging = false;
  charge = 0;
  muzzleAngle = 0;
  muzzleSize = 1;
  readonly barrelRecoil = new Float32Array(4);
  readonly barrelFlash = new Float32Array(4);
  volleyRemaining = 0;
  volleyBarrels = 1;
  volleyOrdinal = 0;
  volleyClock = 0;
  volleyGap = 0;
  volleyAngle = 0;
  volleyDamage = 0;
  volleyCritical = false;
  volleyTier = 0;

  constructor(definition: (typeof PAD_DEFINITIONS)[number]) {
    this.x = B.worldSize / 2 + definition.x;
    this.y = B.worldSize / 2 + definition.y;
    this.kind = definition.kind; this.label = definition.label;
    this.symbol = definition.symbol; this.color = definition.color; this.baseCost = definition.baseCost;
    this.unlockStage = definition.unlockStage ?? 0;
    this.upgradeBaseCost = definition.upgradeBaseCost;
  }
  get isTurret(): boolean { return this.kind in B.turret; }
  get turretKind(): TurretKind { return this.kind as TurretKind; }
  get limit(): number { return this.kind === 'collector' || this.kind === 'repair' ? B.drone.capacityPerKind : B.economy.maxLevel; }
  get cost(): number {
    if (this.kind === 'core' && this.level >= this.limit) return B.core.repairCost;
    return this.upgradeBaseCost && this.level > 0 ? padCost(this.upgradeBaseCost, this.level - 1) : padCost(this.baseCost, this.level);
  }
  reset(): void {
    this.disabled = this.recoil = this.shots = this.level = this.paid = this.depositClock = this.cooldown = this.flash = this.upgradeFx = 0;
    this.lockedUntilExit = this.occupied = this.depositing = false; this.angle = -Math.PI / 2;
    this.popTime = this.charge = 0; this.charging = false;
    this.muzzleAngle = 0; this.muzzleSize = 1;
    this.barrelRecoil.fill(0);this.barrelFlash.fill(0);
    this.volleyRemaining=this.volleyOrdinal=this.volleyClock=this.volleyDamage=0;
    this.volleyBarrels=1;this.volleyCritical=false;
  }
}
