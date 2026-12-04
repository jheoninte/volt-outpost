// Pinned upstream 8.0.1 leaves a JS promise pending on rewarded cancellation
// and when no root VC exists. Keep this small MIT-licensed source correction
// reproducible across npm ci; never silently patch a different upstream file.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const base = path.join(root, 'node_modules/@capacitor-community/admob');
const pkg = JSON.parse(await fs.readFile(path.join(base,'package.json'),'utf8'));
if (pkg.version !== '8.0.1') throw Error('Review AdMob native patch before changing its pinned version');
const file = path.join(base,'ios/Sources/AdMobPlugin/Rewarded/AdRewardExecutor.swift');
let source = await fs.readFile(file,'utf8');
if (!source.includes('// VOLT: complete cancelled native calls')) {
  const start = source.indexOf('    func showRewardVideoAd('), end = source.indexOf('    func ad(_ ad:',start);
  if (start < 0 || end < 0 || !source.includes('var rewardedAd: RewardedAd!')) throw Error('AdMob reward source changed');
  source = source.slice(0,start) + `    // VOLT: complete cancelled native calls
    private var pendingShowCall: CAPPluginCall?

    func showRewardVideoAd(_ call: CAPPluginCall) {
        guard let root = plugin?.getRootVC(), let ad = rewardedAd else {
            call.reject("Rewarded ad is not ready")
            return
        }
        pendingShowCall = call
        ad.present(from: root, userDidEarnRewardHandler: {
            let reward = ad.adReward
            self.plugin?.notifyListeners(RewardAdPluginEvents.Rewarded.rawValue,
                data: ["type": reward.type, "amount": reward.amount])
            self.pendingShowCall?.resolve(["type": reward.type, "amount": reward.amount])
            self.pendingShowCall = nil
        })
    }

` + source.slice(end);
  source = source.replace('        NSLog("RewardFullScreenDelegate Ad failed', '        pendingShowCall?.reject("Rewarded ad failed to present")\n        pendingShowCall = nil\n        rewardedAd = nil\n        NSLog("RewardFullScreenDelegate Ad failed');
  source = source.replace('        NSLog("RewardFullScreenDelegate Ad did dismiss', '        pendingShowCall?.reject("Rewarded ad closed without reward")\n        pendingShowCall = nil\n        rewardedAd = nil\n        NSLog("RewardFullScreenDelegate Ad did dismiss');
  await fs.writeFile(file,source);
}
const interstitial = path.join(base,'ios/Sources/AdMobPlugin/Interstitial/AdInterstitialExecutor.swift');
source = await fs.readFile(interstitial,'utf8');
if (!source.includes('// VOLT: reject absent presentation context')) {
  const start=source.indexOf('    func showInterstitial('),end=source.indexOf('    func ad(_ ad:',start);
  if(start<0||end<0)throw Error('AdMob interstitial source changed');
  source=source.slice(0,start)+`    // VOLT: reject absent presentation context
    func showInterstitial(_ call: CAPPluginCall) {
        guard let root = plugin?.getRootVC(), let ad = interstitial else {
            call.reject("Interstitial ad is not ready")
            return
        }
        ad.present(from: root)
        call.resolve([:])
        interstitial = nil
    }

`+source.slice(end);
  await fs.writeFile(interstitial,source);
}
// The upstream plugin attaches ConsentExecutor.plugin only in initialize(),
// which starts MobileAds. Attach the presenter without starting ads so UMP can
// complete first in regions that require a form.
const plugin = path.join(base,'ios/Sources/AdMobPlugin/AdMobPlugin.swift');
source = await fs.readFile(plugin,'utf8');
if (!source.includes('// VOLT: consent presenter before SDK startup')) {
  for (const method of ['requestConsentInfo','showConsentForm','showPrivacyOptionsForm']) {
    const needle = `            self.consentExecutor.${method}(call`;
    if (!source.includes(needle)) throw Error(`AdMob consent source changed: ${method}`);
    source = source.replace(needle, `            // VOLT: consent presenter before SDK startup\n            self.consentExecutor.plugin = self\n${needle}`);
  }
  await fs.writeFile(plugin,source);
}
console.log('Applied pinned AdMob native cancellation correction (Xcode validation still required).');
