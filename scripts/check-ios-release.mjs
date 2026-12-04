import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import plist from 'plist';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = name => fs.readFile(path.join(root, name), 'utf8');
const json = async name => JSON.parse(await read(name));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
async function files(directory, prefix = '') {
  const result = [];
  for (const entry of await fs.readdir(path.join(root, directory, prefix), { withFileTypes: true })) {
    const name = path.posix.join(prefix, entry.name);
    if (entry.isDirectory()) result.push(...await files(directory, name));
    else result.push(name);
  }
  return result.sort();
}

// Run after ios:sync. Validate the material actually copied into the native target.
const config = await json('ios/App/App/capacitor.config.json');
const services = await json('ios/services.json');
assert.equal(config.appId, services.apple.bundleId, 'Native bundle ID must match the registered app');
assert.equal(config.webDir, 'dist-ios');
assert.equal(config.server, undefined, 'Release must package local assets without a server override');
assert.equal(config.ios?.webContentsDebuggingEnabled ?? false, false);
assert.deepEqual([...config.packageClassList].sort(), ['AdMobPlugin', 'AppPlugin', 'FirebaseAnalyticsPlugin', 'HapticsPlugin', 'NativePurchasesPlugin', 'StatusBarPlugin']);
const info = plist.parse(await read('ios/App/App/Info.plist'));
assert.equal(info.GADApplicationIdentifier, services.admob.appId);
assert.equal(info.GADDelayAppMeasurementInit, true);
assert.equal(info.FIREBASE_ANALYTICS_COLLECTION_ENABLED, false, 'Analytics stays off until consent');
assert.ok(info.NSUserTrackingUsageDescription);
const skad = await json('docs/admob-skadnetwork.json');
assert.deepEqual(info.SKAdNetworkItems.map(item => item.SKAdNetworkIdentifier), skad.identifiers);
assert.equal((await json('node_modules/@capacitor-community/admob/package.json')).version, '8.0.1');
assert.ok((await read('node_modules/@capacitor-community/admob/ios/Sources/AdMobPlugin/Rewarded/AdRewardExecutor.swift')).includes('// VOLT: complete cancelled native calls'), 'Run npm install/postinstall to apply native cancellation correction');
assert.ok((await read('node_modules/@capacitor-community/admob/ios/Sources/AdMobPlugin/AdMobPlugin.swift')).includes('// VOLT: consent presenter before SDK startup'));
assert.equal(info.CFBundleDisplayName, config.appName);
assert.equal(info.CFBundleDevelopmentRegion, 'ko');
assert.equal(info.ITSAppUsesNonExemptEncryption, false);
assert.deepEqual(info.UIRequiredDeviceCapabilities, ['arm64']);
for (const key of ['UISupportedInterfaceOrientations', 'UISupportedInterfaceOrientations~ipad']) {
  assert.deepEqual(info[key], ['UIInterfaceOrientationPortrait'], `${key}: portrait-only gameplay`);
}
const project = await read('ios/App/App.xcodeproj/project.pbxproj');
const settings = key => [...project.matchAll(new RegExp(`\\b${key} = ([^;]+);`, 'g'))].map(match => match[1]);
assert.deepEqual(settings('PRODUCT_BUNDLE_IDENTIFIER'), [config.appId, config.appId], 'Debug/Release bundle IDs must match Capacitor');
assert.deepEqual(settings('DEVELOPMENT_TEAM'), [services.apple.teamId, services.apple.teamId], 'Debug/Release teams must match the registered app');
for (const purchase of services.purchases) assert.ok(purchase.productId.startsWith(`${config.appId}.`));
const versions = settings('MARKETING_VERSION'), builds = settings('CURRENT_PROJECT_VERSION');
assert.equal(versions.length, 2); assert.ok(versions.every(value => value === versions[0] && /^\d+\.\d+(\.\d+)?$/.test(value)));
assert.equal(builds.length, 2); assert.ok(builds.every(value => value === builds[0] && /^[1-9]\d*$/.test(value)));
assert.ok(project.includes('PrivacyInfo.xcprivacy in Resources'));
const privacy = plist.parse(await read('ios/App/App/PrivacyInfo.xcprivacy'));
assert.equal(privacy.NSPrivacyTracking, false);
for (const key of ['NSPrivacyTrackingDomains', 'NSPrivacyAccessedAPITypes']) assert.deepEqual(privacy[key], []);
assert.ok(privacy.NSPrivacyCollectedDataTypes.length >= 3, 'Privacy manifest must declare analytics/ads data');
const capacitorVersion = (await json('node_modules/@capacitor/ios/package.json')).version;
assert.ok((await read('ios/App/CapApp-SPM/Package.swift')).includes(`exact: "${capacitorVersion}"`), 'SPM and npm Capacitor versions must match');
const icons = await json('ios/App/App/Assets.xcassets/AppIcon.appiconset/Contents.json');
assert.deepEqual(settings('ASSETCATALOG_COMPILER_APPICON_NAME'), ['AppIcon', 'AppIcon']);
const iconSource = await json('docs/ios-app-icon-provenance.json');
assert.equal(iconSource.images.length, icons.images.length);
for (const expected of iconSource.images) {
  assert.ok(icons.images.some(image => image.filename === expected.filename));
  const data = await fs.readFile(path.join(root, iconSource.assetCatalog, expected.filename));
  assert.equal(hash(data), expected.sha256, `App icon differs from supplied ZIP: ${expected.filename}`);
}
const icon = icons.images.find(image => image.size === '1024x1024');
assert.ok(icon?.filename);
const png = await fs.readFile(path.join(root, 'ios/App/App/Assets.xcassets/AppIcon.appiconset', icon.filename));
assert.equal(png.subarray(1, 4).toString(), 'PNG');
assert.equal(png.readUInt32BE(16), 1024); assert.equal(png.readUInt32BE(20), 1024);

const assets = [];
for (const name of await files('dist-ios')) {
  const bytes = await fs.readFile(path.join(root, 'dist-ios', name));
  const packaged = await fs.readFile(path.join(root, 'ios/App/App/public', name));
  assert.equal(hash(packaged), hash(bytes), `Stale native asset: ${name}; run npm run ios:sync`);
  if (/\.(js|html|css)$/.test(name)) {
    const text = bytes.toString();
    for (const forbidden of ['game-cdn.poki.com', 'DEV MOCK ADS', 'BALANCE LAB', 'qaReady', '/src/main.ts']) {
      assert.ok(!text.includes(forbidden), `Development/platform code in ${name}: ${forbidden}`);
    }
  }
  assets.push({ name, bytes: bytes.length, sha256: hash(bytes) });
}
for (const name of ['index.html', 'audio/bgm-main.mp3', 'audio/bgm-boss.mp3']) assert.ok(assets.some(asset => asset.name === name));
const bytes = assets.reduce((sum, asset) => sum + asset.bytes, 0);
// Runtime switching among 19 offline languages and the requested Inter/Noto Sans
// replace the single-locale pack. Retain the former target in the report.
const originalTarget = 3_000_000, localizedBudget = 3_300_000;
// User-supplied title art has a separate, narrow allowance; code/audio/font
// regressions must still respect the existing localized core ceiling.
const titleNames = new Set(['images/title-hangar.webp', 'images/volt-logo.webp']);
const titleBytes = assets.filter(asset => titleNames.has(asset.name)).reduce((sum, asset) => sum + asset.bytes, 0);
const titleBudget = 240_000, coreBytes = bytes - titleBytes;
assert.equal(assets.filter(asset => titleNames.has(asset.name)).length, titleNames.size);
assert.ok(coreBytes < localizedBudget, `Localized core assets exceed the 3.3 MB ceiling: ${coreBytes}`);
assert.ok(titleBytes <= titleBudget, `Requested title art exceeds its 240 KB allowance: ${titleBytes}`);
if (bytes >= originalTarget) console.log(`Total package is ${bytes-originalTarget} bytes over the original 3 MB target (including ${titleBytes} bytes of requested title art)`);
const report = { checkedAt: new Date().toISOString(), appId: config.appId, version: versions[0], build: builds[0], capacitorVersion,
  webAssetBytes: bytes, originalTarget, localizedBudget, coreBytes, titleBytes, titleBudget, assets, scope: 'Static local package checks; no Xcode compilation, signing or device certification.' };
await fs.mkdir(path.join(root, '.qa'), { recursive: true });
await fs.writeFile(path.join(root, '.qa/ios-release-check.json'), JSON.stringify(report, null, 2));
console.log(`iOS package checks passed: ${config.appId} ${versions[0]} (${builds[0]}), ${bytes.toLocaleString()} web asset bytes`);
