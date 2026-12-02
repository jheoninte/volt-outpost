import { BALANCE as B, WAVE_PACING, enemyHp, type EnemyKind } from '../config/balance';

export class WaveDirector {
  number = 1;
  phase: 'countdown' | 'combat' | 'draft' = 'countdown';
  countdown: number = B.wave.firstCountdown;
  spawned = 0;
  spawnClock = 0;
  get isBoss(): boolean { return this.number % B.wave.bossEvery === 0; }
  get count(): number { return Math.floor(B.wave.baseCount + this.number * B.wave.countGrowth) + Number(this.isBoss); }
  get hp(): number { return enemyHp(this.number); }
  get targetSeconds(): number { return WAVE_PACING[Math.min(this.number, WAVE_PACING.length) - 1].targetSeconds + Math.max(0, this.number - WAVE_PACING.length) * B.wave.extraSpawnSeconds; }
  get interval(): number {
    if (this.number === 1 && this.spawned < B.wave.openingBurst) return B.wave.openingInterval;
    const profile = WAVE_PACING[Math.min(this.number, WAVE_PACING.length) - 1];
    const span = profile.spawnSeconds + Math.max(0, this.number - WAVE_PACING.length) * B.wave.extraSpawnSeconds;
    return span / Math.max(1, this.count - (this.number === 1 ? B.wave.openingBurst : 1));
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
        : this.number >= B.wave.tankStarts && this.spawned % 7 === 6 ? 'tank'
        : this.number >= B.wave.runnerStarts && this.spawned % 4 === 3 ? 'runner' : 'normal';
      if (spawn(kind)) { this.spawned++; this.spawnClock += this.interval; return false; }
    }
    if (this.spawned >= this.count && alive === 0) { this.phase = 'draft'; return true; }
    return false;
  }
  next(): void { if (this.phase !== 'draft') return; this.number++; this.phase = 'countdown'; this.countdown = B.wave.countdown; this.spawned = this.spawnClock = 0; }
  reset(): void { this.number = 1; this.phase = 'countdown'; this.countdown = B.wave.firstCountdown; this.spawned = this.spawnClock = 0; }
}
