import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { StatusBar } from '@capacitor/status-bar';

export const isNativeApp = Capacitor.isNativePlatform();

/** Native lifecycle events complement browser visibility events in WKWebView. */
export async function initializeNativeShell(onActive: (active: boolean) => void): Promise<void> {
  if (!isNativeApp) return;
  try { await App.addListener('appStateChange', state => onActive(state.isActive)); }
  catch { /* Browser visibility handling remains available. */ }
  try { await StatusBar.hide(); }
  catch { /* Safe-area CSS also handles a visible status bar. */ }
}
