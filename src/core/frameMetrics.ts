/** Development-only, preallocated CPU/rAF sampler. No heap arrays in the frame loop. */
export class FrameMetrics {
  private readonly cpu = new Float64Array(180);
  private readonly intervals = new Float64Array(180);
  private count = 0;
  fps = 0;
  cpuP95 = 0;
  intervalP95 = 0;
  record(cpuMs: number, intervalMs: number): boolean {
    this.cpu[this.count] = cpuMs; this.intervals[this.count++] = intervalMs;
    if (this.count < this.cpu.length) return false;
    let total = 0; for (const duration of this.intervals) total += duration;
    this.fps = 1000 * this.count / total;
    this.cpu.sort(); this.intervals.sort();
    this.cpuP95 = this.cpu[Math.floor(this.count * .95)];
    this.intervalP95 = this.intervals[Math.floor(this.count * .95)]; this.count = 0;
    return true;
  }
  discardPartial(): void { this.count = 0; }
}
