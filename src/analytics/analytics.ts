import { Capacitor, registerPlugin } from '@capacitor/core';

// Firebase Analytics is native-iOS only and stays off until the Google consent
// flow reports that data collection may proceed. The native plugin is addressed
// through Capacitor directly so the web build never bundles the Firebase JS SDK.
// Events are fire-and-forget: failures never affect gameplay; nothing is sent on web/Poki.
type Params = Record<string, string | number | boolean>;
interface NativeAnalytics {
  setEnabled(options: { enabled: boolean }): Promise<void>;
  logEvent(options: { name: string; params?: Params }): Promise<void>;
}
const native = registerPlugin<NativeAnalytics>('FirebaseAnalytics');
let enabled = false;
const available = () => Capacitor.getPlatform() === 'ios' && Capacitor.isPluginAvailable('FirebaseAnalytics');

/** Call after consent allows data collection. Idempotent. */
export async function enableAnalytics(): Promise<void> {
  if (enabled || !available()) return;
  try { await native.setEnabled({ enabled: true }); enabled = true; } catch { /* Analytics unavailable. */ }
}

/** Call when consent is missing or withdrawn. Safe to call repeatedly. */
export async function disableAnalytics(): Promise<void> {
  enabled = false;
  if (!available()) return;
  try { await native.setEnabled({ enabled: false }); } catch { /* Analytics unavailable. */ }
}

export function logEvent(name: string, params?: Params): void {
  if (!enabled) return;
  void native.logEvent({ name, params }).catch(() => { /* Never block play. */ });
}
