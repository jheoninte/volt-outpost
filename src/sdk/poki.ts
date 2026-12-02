import { BALANCE as B } from '../config/balance';

export interface PokiSDK {
  init(): Promise<void>;
  gameLoadingFinished(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  commercialBreak(): Promise<unknown>;
  rewardedBreak(): Promise<boolean>;
}
declare global { interface Window { PokiSDK?: PokiSDK } }
export type AdResult = 'rewarded' | 'cancelled' | 'unavailable' | 'busy';
export type PlatformMode = 'mock' | 'poki' | 'offline';

export class PokiClient {
  busy = false;
  ready = false;
  private desiredPlaying = false;
  private announcedPlaying = false;
  private lastCommercial = -Infinity;
  private loadingFinished = false;
  constructor(
    readonly mode: PlatformMode,
    private readonly api: PokiSDK | undefined,
    private readonly block: (busy: boolean) => void,
    private readonly clock: () => number = () => performance.now() / 1000,
    private readonly mock: () => Promise<boolean> = () => new Promise(resolve => setTimeout(() => resolve(true), B.ads.mockMilliseconds)),
  ) {}
  async init(): Promise<boolean> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      if (this.mode === 'poki') {
        if (!this.api) return false;
        await Promise.race([this.api.init(), new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('SDK init timeout')), 5000); })]);
      }
      this.ready = true;
      if (this.api && this.mode === 'poki' && !this.loadingFinished) { this.api.gameLoadingFinished(); this.loadingFinished = true; }
      this.reconcile(); return true;
    } catch { this.ready = false; return false; }
    finally { if (timer) clearTimeout(timer); }
  }
  setPlaying(value: boolean): void { this.desiredPlaying = value; this.reconcile(); }
  private reconcile(): void {
    const next = this.ready && this.desiredPlaying && !this.busy;
    if (next === this.announcedPlaying) return;
    try {
      if (this.mode === 'poki') { if (next) this.api?.gameplayStart(); else this.api?.gameplayStop(); }
      this.announcedPlaying = next;
    } catch { /* A host failure must not crash a run. */ }
  }
  async rewarded(): Promise<AdResult> {
    if (this.busy) return 'busy';
    if (!this.ready || this.mode === 'offline') return 'unavailable';
    this.busy = true; this.lastCommercial = this.clock(); this.reconcile(); this.block(true);
    try {
      const success = this.mode === 'mock' ? await this.mock() : await this.api!.rewardedBreak();
      return success === true ? 'rewarded' : 'cancelled';
    } catch { return 'unavailable'; }
    finally { this.busy = false; this.block(false); this.reconcile(); }
  }
  async commercial(): Promise<boolean> {
    if (this.busy || !this.ready || this.mode === 'offline' || this.clock() - this.lastCommercial < B.ads.cooldownSeconds) return false;
    this.lastCommercial = this.clock(); this.busy = true; this.reconcile(); this.block(true);
    try {
      if (this.mode === 'mock') await this.mock(); else await this.api!.commercialBreak();
      return true;
    } catch { return false; }
    finally { this.busy = false; this.block(false); this.reconcile(); }
  }
}

/** Only the explicit Poki build loads this official external script. */
export async function loadPokiSDK(): Promise<PokiSDK | undefined> {
  if (window.PokiSDK) return window.PokiSDK;
  return new Promise(resolve => {
    const script = document.createElement('script');
    const timer = setTimeout(() => { script.remove(); resolve(undefined); }, 8000);
    script.src = 'https://game-cdn.poki.com/scripts/v2/poki-sdk.js';
    script.onload = () => { clearTimeout(timer); resolve(window.PokiSDK); };
    script.onerror = () => { clearTimeout(timer); resolve(undefined); };
    document.head.append(script);
  });
}
