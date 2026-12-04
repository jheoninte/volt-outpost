// Reward-earned and full-screen-dismissed are different native events.
// Never resume game/audio merely because the earned callback arrived.
export class AdCompletion {
  readonly finished: Promise<boolean>;
  private resolve!: (value: boolean) => void;
  private settled = false;
  private earned = false;
  private shown = false;
  constructor(private reward: boolean) { this.finished = new Promise(done => { this.resolve = done; }); }
  markShown(): void { if (!this.settled) this.shown = true; }
  markEarned(amount: number): void { if (!this.settled && Number.isFinite(amount) && amount > 0) this.earned = true; }
  dismiss(): void { this.settle(this.reward ? this.earned : this.shown); }
  fail(): void { this.settle(false); }
  private settle(value: boolean): void {
    if (this.settled) return;
    this.settled = true; this.resolve(value);
  }
}
