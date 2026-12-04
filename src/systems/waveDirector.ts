import { BALANCE as B, WAVE_PACING, enemyHp, waveCompositionWeights, type EnemyKind } from '../config/balance';

const KINDS = ['normal', 'runner', 'shielded', 'tank', 'disruptor', 'splitter'] as const satisfies readonly EnemyKind[];
const PLAN_CAPACITY = Math.ceil(B.wave.baseCount + B.wave.maxScaleWave * B.wave.countGrowth) + 2;

export class WaveDirector {
  number = 1;
  powerMultiplier = 1;
  campaignStage = -1;
  phase: 'countdown' | 'combat' | 'loot' | 'draft' = 'countdown';
  countdown: number = B.wave.firstCountdown;
  spawned = 0;
  spawnClock = 0;
  combatTime = 0;
  lootClock = 0;
  readonly warnings = new Float32Array(4);
  readonly spawnTimes = new Float64Array(PLAN_CAPACITY);
  readonly spawnSides = new Uint8Array(PLAN_CAPACITY);
  readonly spawnOffsets = new Float32Array(PLAN_CAPACITY);
  private readonly spawnKinds = new Uint8Array(PLAN_CAPACITY);
  private planRandomState = 0;
  private plannedWave = 0;
  constructor(private readonly random: () => number = Math.random) {}
  get isBoss(): boolean { return this.number % B.wave.bossEvery === 0; }
  get count(): number { return Math.floor(B.wave.baseCount + Math.min(this.number, B.wave.maxScaleWave) * B.wave.countGrowth) + Number(this.isBoss); }
  get hp(): number { return enemyHp(this.number) * this.powerMultiplier; }
  get targetSeconds(): number { return WAVE_PACING[Math.min(this.number, WAVE_PACING.length) - 1].targetSeconds; }
  get spawnSeconds(): number { return Math.min(WAVE_PACING[Math.min(this.number, WAVE_PACING.length) - 1].spawnSeconds, this.targetSeconds * B.wave.pacing.climaxEnd); }
  get pacingPhase(): number {
    const progress = this.combatTime / this.targetSeconds;
    return this.phase === 'loot' || progress >= B.wave.pacing.climaxEnd ? 4 : progress < B.wave.pacing.probeEnd ? 1 : progress < B.wave.pacing.flankEnd ? 2 : 3;
  }
  get interval(): number { return this.spawned < this.count - 1 ? this.spawnTimes[this.spawned + 1] - this.spawnTimes[this.spawned] : 0; }
  get nextPacketSeconds(): number {
    return this.spawned < this.count ? Math.max(0, this.spawnTimes[this.spawned] - this.combatTime) : 0;
  }
  private planRoll(): number {
    this.planRandomState = (Math.imul(this.planRandomState, 1664525) + 1013904223) | 0;
    return (this.planRandomState >>> 0) / 4294967296;
  }
  private planCampaign(): void {
    const profile = B.campaign.profiles[Math.min(B.campaign.profiles.length - 1, this.campaignStage)];
    const weights = waveCompositionWeights(this.number);
    this.planRandomState = (this.campaignStage + 1) * 7919 + this.number * 104729;
    const lane = this.number === 1 ? 3 : Math.floor(this.planRoll() * 4);
    let index = 0;
    for (let packet = 0; packet < 3; packet++) {
      const size = packet === 2 ? this.count - index : Math.floor(this.count * B.campaign.packetShares[packet]);
      let disruptors = 0;
      for (let j = 0; j < size; j++, index++) {
        this.spawnTimes[index] = Math.min(this.targetSeconds * B.campaign.packetStarts[packet], packet * B.campaign.maxPacketGapSeconds) + j * B.campaign.packetSpacing;
        this.spawnSides[index] = this.number === 1 ? 3 : (lane + (packet === 0 ? 0 : profile.flank + (packet === 2 ? j % profile.lanes : 0))) % 4;
        this.spawnOffsets[index] = 0.25 + this.planRoll() * 0.5;
        let total = 0;
        for (const kind of KINDS) if (!(kind === 'disruptor' && disruptors >= 1)) total += (weights[kind] ?? 0) * profile[kind];
        let roll = this.planRoll() * total, selected = 0;
        for (let k = 0; k < KINDS.length; k++) {
          if (KINDS[k] === 'disruptor' && disruptors >= 1) continue;
          roll -= (weights[KINDS[k]] ?? 0) * profile[KINDS[k]];
          if (roll <= 0) { selected = k; break; }
        }
        // Teach one new threat in isolation before using it in a mixed packet.
        if (packet === 0 && j === 0 && !this.isBoss) selected = this.number === 2 ? 1 : this.number === 3 ? 2 : this.number === 4 ? 4 : this.number === 6 ? 5 : selected;
        if (packet === 0 && !this.isBoss && j > 0 && this.number <= 6) this.spawnTimes[index] += 2.4;
        this.spawnKinds[index] = selected;
        if (KINDS[selected] === 'disruptor') disruptors++;
      }
    }
    // The original opening teaches first-build controls without a sudden initial pile-up.
    if (this.number === 1) for (let i = 0; i < this.count; i++) this.spawnTimes[i] = i < B.wave.openingBurst ? i * B.wave.openingInterval : 6 + (i - B.wave.openingBurst) * 2.5;
    this.plannedWave = this.number;
  }
  private plan(): void {
    if (this.campaignStage >= 0) { this.planCampaign(); return; }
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
  update(dt: number, alive: number, spawn: (kind: EnemyKind, side: number, offset?: number) => boolean): boolean {
    if (this.phase === 'draft') return false;
    if (this.phase === 'countdown') {
      this.countdown = Math.max(0, this.countdown - dt);
      if (this.campaignStage >= 0) {
        if (this.plannedWave !== this.number) this.plan();
        this.updateWarnings(this.countdown);
      }
      if (this.countdown > 1e-9) return false;
      this.countdown = 0; this.phase = 'combat';
    }
    if (this.plannedWave !== this.number) this.plan();
    if (this.phase === 'loot') {
      this.lootClock = Math.max(0, this.lootClock - dt);
      if (this.lootClock <= 1e-9) { this.phase = 'draft'; return true; }
      return false;
    }
    this.combatTime += dt;
    this.spawnClock = this.spawned < this.count ? this.spawnTimes[this.spawned] - this.combatTime : 0;
    // Aggregate imminent rushes by side. Successful spawns alone advance the plan.
    this.updateWarnings(0);
    let didSpawn = false;
    while (this.spawned < this.count && this.spawnTimes[this.spawned] <= this.combatTime + 1e-9) {
      const kind = this.isBoss && this.spawned === 0 ? 'boss' : KINDS[this.spawnKinds[this.spawned]];
      if (!spawn(kind, this.spawnSides[this.spawned], this.campaignStage >= 0 ? this.spawnOffsets[this.spawned] : undefined)) {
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
  private updateWarnings(countdown: number): void {
    this.warnings.fill(0);
    const lead = this.campaignStage >= 0 ? B.campaign.warningSeconds : B.wave.pacing.warningSeconds;
    for (let i = this.spawned; i < this.count; i++) {
      const remaining = this.spawnTimes[i] - this.combatTime + countdown;
      if (remaining > lead) break;
      if (remaining > 0 && (this.campaignStage >= 0 || this.spawnTimes[i] >= this.targetSeconds * B.wave.pacing.flankEnd))
        this.warnings[this.spawnSides[i]] = Math.max(this.warnings[this.spawnSides[i]], 1 - remaining / lead);
    }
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
