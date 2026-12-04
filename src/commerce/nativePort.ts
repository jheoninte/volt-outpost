import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { AdMob, AdmobConsentStatus, InterstitialAdPluginEvents as I, RewardAdPluginEvents as R } from '@capacitor-community/admob';
import { NativePurchases, PURCHASE_TYPE } from '@capgo/native-purchases';
import { REMOVE_ADS, type CommercePort } from './commerce';
import { AdCompletion } from './adCompletion';
import { enableAnalytics, disableAnalytics } from '../analytics/analytics';

// Google sample units are the default for device integration tests. Live units
// require a separate explicit build after consent and device validation.
const live = import.meta.env.VITE_NATIVE_ADS_LIVE === 'true';
const interstitialId = live ? 'ca-app-pub-6762072012517736/2783066577' : 'ca-app-pub-3940256099942544/4411468910';
const rewardedId = live ? 'ca-app-pub-6762072012517736/5576750878' : 'ca-app-pub-3940256099942544/1712485313';
export async function createNativePort(): Promise<CommercePort | null> {
  if (Capacitor.getPlatform() !== 'ios' || !Capacitor.isPluginAvailable('AdMob') || !Capacitor.isPluginAvailable('NativePurchases')) return null;
  let initialized = false, consentReady = false, interstitialLoaded = 0, rewardLoaded = 0;
  async function consent(): Promise<void> {
    let info = await AdMob.requestConsentInfo();
    if (info.status === AdmobConsentStatus.REQUIRED && info.isConsentFormAvailable) info = await AdMob.showConsentForm();
    consentReady = info.canRequestAds;
    // Collection stays off until consent is confirmed and is switched off again if it is withdrawn.
    if (!consentReady) { await disableAnalytics(); throw Error('Ads unavailable without consent readiness'); }
    void enableAnalytics();
    if (!initialized) { await AdMob.initialize(); initialized = true; }
  }
  async function show(reward: boolean): Promise<boolean> {
    const loaded = reward ? rewardLoaded : interstitialLoaded;
    if (!loaded || Date.now() - loaded > 50 * 60_000) return false;
    if (reward) rewardLoaded = 0; else interstitialLoaded = 0;
    const handles: PluginListenerHandle[] = [];
    const completion = new AdCompletion(reward);
    try {
      if (reward) {
        handles.push(await AdMob.addListener(R.Rewarded, value => completion.markEarned(value.amount)));
        handles.push(await AdMob.addListener(R.Dismissed, () => completion.dismiss()));
        handles.push(await AdMob.addListener(R.FailedToShow, () => completion.fail()));
        // The SDK promise resolves on earning, before the native screen closes.
        // Only Dismissed ends our input/audio block; cancellation earns nothing.
        void AdMob.showRewardVideoAd().catch(() => completion.fail());
      } else {
        handles.push(await AdMob.addListener(I.Showed, () => completion.markShown()));
        handles.push(await AdMob.addListener(I.Dismissed, () => completion.dismiss()));
        handles.push(await AdMob.addListener(I.FailedToShow, () => completion.fail()));
        void AdMob.showInterstitial().catch(() => completion.fail());
      }
      return await completion.finished;
    } finally { await Promise.all(handles.map(handle => handle.remove())); }
  }
  return {
    entitlements: async () => (await NativePurchases.getPurchases({ productType: PURCHASE_TYPE.INAPP, onlyCurrentEntitlements: true })).purchases,
    price: async () => {
      if (!(await NativePurchases.isBillingSupported()).isBillingSupported) return null;
      const { products } = await NativePurchases.getProducts({ productIdentifiers: [REMOVE_ADS], productType: PURCHASE_TYPE.INAPP });
      return products.find(product => product.identifier === REMOVE_ADS)?.priceString ?? null;
    },
    purchase: async () => { await NativePurchases.purchaseProduct({ productIdentifier: REMOVE_ADS, productType: PURCHASE_TYPE.INAPP, isConsumable: false }); },
    restore: () => NativePurchases.restorePurchases(),
    initializeAds: consent,
    prepareAds: async () => {
      if (!initialized || !consentReady) throw Error('Ads not initialized');
      const options = { isTesting: !live, npa: true };
      // Independent loads: a no-fill in one format must not discard the other.
      const result = await Promise.allSettled([
        AdMob.prepareInterstitial({ ...options, adId: interstitialId }).then(() => { interstitialLoaded = Date.now(); }),
        AdMob.prepareRewardVideoAd({ ...options, adId: rewardedId }).then(() => { rewardLoaded = Date.now(); }),
      ]);
      if (result.every(r => r.status === 'rejected')) throw Error('No fill');
    },
    interstitial: () => show(false), rewarded: () => show(true),
    mute: muted => AdMob.setApplicationMuted({ muted }),
    privacy: async () => { await AdMob.showPrivacyOptionsForm(); interstitialLoaded = rewardLoaded = 0; consentReady = false; await consent(); },
  };
}
