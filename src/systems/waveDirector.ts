import { BALANCE as B, type EnemyKind } from '../config/balance';

export class WaveDirector {
  number = 1;
  phase: 'countdown' | 'combat' | 'draft' = 'countdown';
  countdown: number = B.wave.firstCountdown;
  spawned = 0;
  spawnClock = 0;
  get isBoss(): boolean { return this.number % B.wave.bossEvery === 0; }
  get count(): number { return Math.floor(B.wave.baseCount + this.number * B.wave.countGrowth) + Number(this.isBoss); }
  get hp(): number { return Math.floor(B.enemy.hp * B.wave.hpGrowth ** Math.min(this.number - 1, B.wave.maxScaleWave - 1)); }
  get interval(): number {
    if (this.number === 1) return this.spawned < B.wave.openingBurst ? B.wave.openingInterval : B.wave.firstSpawnSpan / (this.count - B.wave.openingBurst);
    if (this.number <= 5) return B.wave.earlySpawnSpan / Math.max(1, this.count - 1);
    return Math.max(B.wave.minInterval, B.wave.baseInterval * B.wave.intervalDecay ** (this.number - 1));
  }
  update(dt: number, alive: number, spawn: (kind: EnemyKind) => boolean): boolean {
    if (this.phase === 'draft') return false;
    if (this.phase === 'countdown') {
      this.countdown = Math.max(0, this.countdown - dt);
      if (this.countdown > 1e-9) return false;
      this.countdown = 0; this.phase = 'combat';
    }
    this.spawnClock -= dt;
    if (this.spawned < this.count && this.spawnClock <= 0) {
      const kind: EnemyKind = this.isBoss && this.spawned === 0 ? 'boss'
        : this.number >= 3 && this.spawned % 7 === 6 ? 'tank'
        : this.number >= 2 && this.spawned % 4 === 3 ? 'runner' : 'normal';
      if (spawn(kind)) { this.spawned++; this.spawnClock += this.interval; return false; }
    }
    if (this.spawned >= this.count && alive === 0) { this.phase = 'draft'; return true; }
    return false;
  }
  next(): void { if (this.phase !== 'draft') return; this.number++; this.phase = 'countdown'; this.countdown = B.wave.countdown; this.spawned = this.spawnClock = 0; }
  reset(): void { this.number = 1; this.phase = 'countdown'; this.countdown = B.wave.firstCountdown; this.spawned = this.spawnClock = 0; }
}
