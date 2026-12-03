import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { StatusBar } from '@capacitor/status-bar';
import { observeNativeActivity } from './nativeLifecycle';

export const isNativeApp = Capacitor.isNativePlatform();

/** Native lifecycle events complement browser visibility events in WKWebView. */
export async function initializeNativeShell(onActive: (active: boolean) => void): Promise<void> {
  if (!isNativeApp) return;
  await observeNativeActivity(App, onActive);
  try { await StatusBar.hide(); }
  catch { /* Safe-area CSS also handles a visible status bar. */ }
}
