export const REMOVE_ADS = 'com.interest.voltoutpost.remove_ads';
export interface PurchaseRecord { productIdentifier?: string; transactionId: string; revocationDate?: string; verificationError?: string }
export interface CommercePort {
  entitlements(): Promise<PurchaseRecord[]>;
  price(): Promise<string | null>;
  purchase(): Promise<void>;
  restore(): Promise<void>;
  initializeAds(): Promise<void>;
  prepareAds(): Promise<void>;
  interstitial(): Promise<boolean>;
  rewarded(): Promise<boolean>;
  privacy(): Promise<void>;
  mute?(muted: boolean): Promise<void>;
}
// This controller is independent of the native SDK so cancellation, repeated
// taps and refunds can be checked without ever issuing a real purchase.
export class Commerce {
  removeAds: boolean | null = null;
  price: string | null = null;
  busy = false;
  adsReady = false;
  private lastRewardAt = -Infinity;
  private preparing: Promise<void> | null = null;
  private entitlementQuery = 0;
  constructor(readonly port: CommercePort | null, private changed: () => void,
    private blocked: (busy: boolean) => void, private foreground: () => boolean,
    private now: () => number = () => Date.now()) {}
  get supported(): boolean { return this.port !== null; }
  setMuted(muted: boolean): void { void this.port?.mute?.(muted).catch(() => {}); }
  async initialize(): Promise<void> {
    if (!this.port) return;
    await this.refreshEntitlements();
    try { this.price = await this.port.price(); } catch { this.price = null; }
    this.changed();
    if (await this.exclusive(async () => { await this.port!.initializeAds(); return true; })) await this.prepareAds();
  }
  async refreshEntitlements(): Promise<boolean> {
    if (!this.port) return false;
    const query = ++this.entitlementQuery;
    try {
      const records = await this.port.entitlements();
      if (query !== this.entitlementQuery) return false;
      this.removeAds = records.some(p => p.productIdentifier === REMOVE_ADS && !!p.transactionId && !p.revocationDate && !p.verificationError);
      this.changed(); return true;
    } catch { return false; } // Offline query must not revoke a previously verified entitlement.
  }
  private async prepareAds(): Promise<void> {
    if (!this.port || this.preparing) return this.preparing ?? undefined;
    this.preparing = (async () => {
      try { await this.port!.prepareAds(); this.adsReady = true; }
      catch { this.adsReady = false; }
      this.changed();
    })();
    try { await this.preparing; } finally { this.preparing = null; }
  }
  private async exclusive(action: () => Promise<boolean>): Promise<boolean> {
    if (!this.port || this.busy || !this.foreground()) return false;
    this.busy = true; this.blocked(true); this.changed();
    try { return await action(); } catch { return false; }
    finally { this.busy = false; this.blocked(false); this.changed(); }
  }
  async buy(): Promise<boolean> {
    if (!this.price || this.removeAds === true) return false;
    return this.exclusive(async () => {
      await this.port!.purchase();
      // A purchase promise alone is insufficient: ask StoreKit's verified,
      // current entitlements, including deferred approval and revocation.
      return await this.refreshEntitlements() && this.removeAds === true;
    });
  }
  async restore(): Promise<boolean> {
    return this.exclusive(async () => { await this.port!.restore(); return await this.refreshEntitlements() && this.removeAds === true; });
  }
  async commercial(): Promise<boolean> {
    if (this.busy || !this.foreground()) return false;
    // Deferred approvals and purchases completed elsewhere may arrive while
    // the game stays foregrounded. Recheck before an automatic impression.
    await this.refreshEntitlements();
    if (this.removeAds !== false || !this.adsReady || this.now() - this.lastRewardAt < 120_000) return false;
    const shown = await this.exclusive(() => this.port!.interstitial());
    if (!this.busy) void this.prepareAds();
    return shown;
  }
  async reward(): Promise<boolean> {
    if (!this.adsReady) { if (!this.busy) void this.prepareAds(); return false; }
    const granted = await this.exclusive(async () => {
      if (!await this.port!.rewarded()) return false;
      this.lastRewardAt = this.now(); return true;
    });
    if (!this.busy) void this.prepareAds();
    return granted;
  }
  async privacy(): Promise<boolean> {
    return this.exclusive(async () => { await this.port!.privacy(); this.adsReady = false; return true; }).then(async ok => { await this.prepareAds(); return ok; });
  }
}
