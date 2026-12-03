import { BALANCE as B, WAVE_PACING, enemyHp, waveCompositionWeights, type EnemyKind } from '../config/balance';

const KINDS: readonly EnemyKind[] = ['normal', 'runner', 'shielded', 'tank', 'disruptor', 'splitter'];
const PLAN_CAPACITY = Math.ceil(B.wave.baseCount + B.wave.maxScaleWave * B.wave.countGrowth) + 2;

export class WaveDirector {
  number = 1;
  phase: 'countdown' | 'combat' | 'loot' | 'draft' = 'countdown';
  countdown: number = B.wave.firstCountdown;
  spawned = 0;
  spawnClock = 0;
  combatTime = 0;
  lootClock = 0;
  readonly warnings = new Float32Array(4);
  readonly spawnTimes = new Float64Array(PLAN_CAPACITY);
  readonly spawnSides = new Uint8Array(PLAN_CAPACITY);
  private readonly spawnKinds = new Uint8Array(PLAN_CAPACITY);
  private plannedWave = 0;
  constructor(private readonly random: () => number = Math.random) {}
  get isBoss(): boolean { return this.number % B.wave.bossEvery === 0; }
  get count(): number { return Math.floor(B.wave.baseCount + Math.min(this.number, B.wave.maxScaleWave) * B.wave.countGrowth) + Number(this.isBoss); }
  get hp(): number { return enemyHp(this.number); }
  get targetSeconds(): number { return WAVE_PACING[Math.min(this.number, WAVE_PACING.length) - 1].targetSeconds; }
  get spawnSeconds(): number { return Math.min(WAVE_PACING[Math.min(this.number, WAVE_PACING.length) - 1].spawnSeconds, this.targetSeconds * B.wave.pacing.climaxEnd); }
  get pacingPhase(): number {
    const progress = this.combatTime / this.targetSeconds;
    return this.phase === 'loot' || progress >= B.wave.pacing.climaxEnd ? 4 : progress < B.wave.pacing.probeEnd ? 1 : progress < B.wave.pacing.flankEnd ? 2 : 3;
  }
  get interval(): number { return this.spawned < this.count - 1 ? this.spawnTimes[this.spawned + 1] - this.spawnTimes[this.spawned] : 0; }
  private plan(): void {
    const probe = this.targetSeconds * B.wave.pacing.probeEnd;
    const flank = this.targetSeconds * B.wave.pacing.flankEnd;
    const total = flank + Math.max(0, this.spawnSeconds - flank) / B.wave.pacing.climaxIntervalMult;
    const weights = waveCompositionWeights(this.number);
    const lane = this.number === 1 ? 3 : Math.floor(this.random() * 4);
    for (let i = 0; i < this.count; i++) {
      const mass = i / Math.max(1, this.count - 1) * total;
      let time = mass < flank ? mass : flank + (mass - flank) * B.wave.pacing.climaxIntervalMult;
      // Flanking attacks arrive as a two/three-lane packet, not a rotating single file.
      if (time >= probe && time < flank) {
        const packetSpan = total / Math.max(1, this.count - 1) * (this.number < 3 ? 2 : 3);
        time = probe + Math.floor((time - probe) / packetSpan) * packetSpan;
      }
      if (this.number === 1 && i < B.wave.openingBurst) time = i * B.wave.openingInterval;
      this.spawnTimes[i] = time;
      this.spawnSides[i] = time < probe ? lane : (lane + (time < flank ? i % (this.number < 3 ? 2 : 3) : i % 4)) % 4;
      // Strategic enemies enter after the probe, preserving an easy-to-read opening.
      let sum = 0;
      for (const kind of KINDS) if (time >= probe || (kind !== 'shielded' && kind !== 'disruptor')) sum += weights[kind] ?? 0;
      let roll = this.random() * sum, selected = 0;
      for (let k = 0; k < KINDS.length; k++) {
        if (time < probe && (KINDS[k] === 'shielded' || KINDS[k] === 'disruptor')) continue;
        roll -= weights[KINDS[k]] ?? 0;
        if (roll <= 0) { selected = k; break; }
      }
      this.spawnKinds[i] = selected;
    }
    this.plannedWave = this.number;
  }
  update(dt: number, alive: number, spawn: (kind: EnemyKind, side: number) => boolean): boolean {
    if (this.phase === 'draft') return false;
    if (this.phase === 'countdown') {
      this.countdown = Math.max(0, this.countdown - dt);
      if (this.countdown > 1e-9) return false;
      this.countdown = 0; this.phase = 'combat';
    }
    if (this.plannedWave !== this.number) this.plan();
    this.warnings.fill(0);
    if (this.phase === 'loot') {
      this.lootClock = Math.max(0, this.lootClock - dt);
      if (this.lootClock <= 1e-9) { this.phase = 'draft'; return true; }
      return false;
    }
    this.combatTime += dt;
    this.spawnClock = this.spawned < this.count ? this.spawnTimes[this.spawned] - this.combatTime : 0;
    // Aggregate imminent rushes by side. Successful spawns alone advance the plan.
    for (let i = this.spawned; i < this.count; i++) {
      const remaining = this.spawnTimes[i] - this.combatTime;
      if (remaining > B.wave.pacing.warningSeconds) break;
      if (this.spawnTimes[i] >= this.targetSeconds * B.wave.pacing.flankEnd && remaining > 0)
        this.warnings[this.spawnSides[i]] = Math.max(this.warnings[this.spawnSides[i]], 1 - remaining / B.wave.pacing.warningSeconds);
    }
    let didSpawn = false;
    while (this.spawned < this.count && this.spawnTimes[this.spawned] <= this.combatTime + 1e-9) {
      const kind = this.isBoss && this.spawned === 0 ? 'boss' : KINDS[this.spawnKinds[this.spawned]];
      if (!spawn(kind, this.spawnSides[this.spawned])) {
        // Pool backpressure extends this phase rather than emitting overdue enemies in cleanup.
        this.combatTime = this.spawnTimes[this.spawned];
        break;
      }
      this.spawned++; didSpawn = true;
    }
    if (didSpawn) return false;
    if (this.spawned >= this.count && alive === 0) {
      this.phase = 'loot'; this.lootClock = B.wave.pacing.postClearLootSeconds;
    }
    return false;
  }
  next(): void {
    if (this.phase !== 'draft') return;
    this.number++; this.phase = 'countdown'; this.countdown = B.wave.countdown; this.clearPlan();
  }
  private clearPlan(): void {
    this.spawned = this.spawnClock = this.combatTime = this.lootClock = this.plannedWave = 0;
    this.warnings.fill(0);
  }
  reset(): void { this.number = 1; this.phase = 'countdown'; this.countdown = B.wave.firstCountdown; this.clearPlan(); }
}
