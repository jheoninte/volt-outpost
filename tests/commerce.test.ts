import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AdCompletion } from '../src/commerce/adCompletion';
import { Commerce, REMOVE_ADS, type CommercePort, type PurchaseRecord } from '../src/commerce/commerce';
import { completeStage, freshProgress, readProgress, writeProgress } from '../src/systems/campaign';

function fixture() {
  let records: PurchaseRecord[] = [], active = true, reward = true, time = 1000, shown = 0, purchased = 0;
  const blocks: boolean[] = [];
  const port: CommercePort = {
    entitlements: async () => records, price: async () => '₩4,400',
    purchase: async () => { purchased++; records = [{ productIdentifier: REMOVE_ADS, transactionId: 'apple-1' }]; },
    restore: async () => {}, initializeAds: async () => {}, prepareAds: async () => {}, privacy: async () => {},
    interstitial: async () => { shown++; return true; }, rewarded: async () => reward,
  };
  const c = new Commerce(port, () => {}, busy => blocks.push(busy), () => active, () => time);
  return { c, port, blocks, set records(value: PurchaseRecord[]) { records = value; },
    set active(value: boolean) { active = value; }, set reward(value: boolean) { reward = value; },
    set time(value: number) { time = value; }, get shown() { return shown; }, get purchased() { return purchased; } };
}
test('earning an ad reward does not release input/audio until the native screen dismisses', async () => {
  const ad = new AdCompletion(true); let resolved = false;
  ad.finished.then(() => { resolved = true; });
  ad.markEarned(1); await Promise.resolve(); assert.equal(resolved, false);
  ad.dismiss(); assert.equal(await ad.finished, true);
  ad.fail(); ad.dismiss(); assert.equal(await ad.finished, true);
});
test('cancelled, invalid-reward, late-reward and failed native presentations never grant', async () => {
  for (const failure of ['cancel','invalid','fail']) {
    const ad = new AdCompletion(true);
    if (failure === 'invalid') { ad.markEarned(NaN); ad.markEarned(-1); }
    if (failure === 'fail') ad.fail(); else ad.dismiss();
    ad.markEarned(1); ad.dismiss(); assert.equal(await ad.finished, false);
  }
  const ad = new AdCompletion(false); ad.markShown(); ad.dismiss(); assert.equal(await ad.finished, true);
});
test('store price, verified purchase, restore and revoked entitlement govern automatic ads only', async () => {
  const f=fixture(); await f.c.initialize(); assert.equal(f.c.price,'₩4,400');
  assert.equal(await f.c.commercial(),true); assert.equal(f.shown,1);
  assert.equal(await f.c.buy(),true); assert.equal(f.purchased,1);
  assert.equal(await f.c.buy(),false); assert.equal(f.purchased,1);
  assert.equal(await f.c.commercial(),false); assert.equal(f.shown,1);
  assert.equal(await f.c.reward(),true,'remove ads does not remove optional rewarded eligibility');
  f.records=[{productIdentifier:REMOVE_ADS,transactionId:'apple-1',revocationDate:'2026-12-03'}];
  await f.c.refreshEntitlements(); assert.equal(f.c.removeAds,false);
  f.records=[{productIdentifier:REMOVE_ADS,transactionId:'apple-2'}];
  assert.equal(await f.c.restore(),true);
});
test('pending/cancelled/rejected purchases do not create entitlements and release busy state', async () => {
  const f=fixture(); await f.c.initialize();
  for(const error of ['User cancelled','Transaction pending','Unverified']) {
    f.port.purchase=async()=>{throw Error(error);};
    assert.equal(await f.c.buy(),false);assert.equal(f.c.removeAds,false);assert.equal(f.c.busy,false);
    assert.deepEqual(f.blocks.slice(-2),[true,false]);
  }
  f.port.purchase=async()=>{}; assert.equal(await f.c.buy(),false,'resolved purchase without an entitlement is insufficient');
});
test('duplicate taps and background actions cannot issue concurrent purchases or ads', async () => {
  const f=fixture(); await f.c.initialize();let complete!:()=>void;
  f.port.purchase=()=>new Promise(resolve=>{complete=resolve;});
  const buying=f.c.buy();assert.equal(f.c.busy,true);
  assert.equal(await f.c.buy(),false);assert.equal(await f.c.reward(),false);assert.equal(await f.c.commercial(),false);
  complete();await buying;f.active=false;
  assert.equal(await f.c.buy(),false);assert.equal(await f.c.restore(),false);assert.equal(await f.c.reward(),false);
});
test('successful rewarded viewing suppresses a following commercial for 120 seconds; cancellation does not', async () => {
  const f=fixture();await f.c.initialize();f.reward=false;
  assert.equal(await f.c.reward(),false);assert.equal(await f.c.commercial(),true);
  f.reward=true;assert.equal(await f.c.reward(),true);
  assert.equal(await f.c.commercial(),false);f.time=120999;assert.equal(await f.c.commercial(),false);
  f.time=121000;assert.equal(await f.c.commercial(),true);
});
test('unknown billing status and no-fill skip commercials without granting any bonus', async () => {
  const f=fixture();f.port.entitlements=async()=>{throw Error('offline');};
  f.port.prepareAds=async()=>{throw Error('no fill');};await f.c.initialize();
  assert.equal(f.c.removeAds,null);assert.equal(await f.c.commercial(),false);assert.equal(await f.c.reward(),false);
  const web=new Commerce(null,()=>{},()=>{},()=>true);await web.initialize();
  assert.equal(web.supported,false);assert.equal(await web.buy(),false);assert.equal(await web.reward(),false);
});
test('an offline refresh keeps a known entitlement, a successful empty current query removes it', async () => {
  const f=fixture();f.records=[{productIdentifier:REMOVE_ADS,transactionId:'apple-1'}];await f.c.initialize();
  f.port.entitlements=async()=>{throw Error('offline');};await f.c.refreshEntitlements();assert.equal(f.c.removeAds,true);
  f.port.entitlements=async()=>[];await f.c.refreshEntitlements();assert.equal(f.c.removeAds,false);
  f.port.entitlements=async()=>[{productIdentifier:REMOVE_ADS,transactionId:'approved-elsewhere'}];
  assert.equal(await f.c.commercial(),false,'deferred approval is rechecked before an automatic impression');
});
test('an older entitlement query cannot overwrite a newer StoreKit response', async () => {
  const f=fixture();let complete!:(value:PurchaseRecord[])=>void;
  f.port.entitlements=()=>new Promise(resolve=>{complete=resolve;});const older=f.c.refreshEntitlements();
  f.port.entitlements=async()=>[{productIdentifier:REMOVE_ADS,transactionId:'new'}];
  await f.c.refreshEntitlements();complete([]);await older;assert.equal(f.c.removeAds,true);
});
test('stage clear persists one pending commercial and an earned next-operation boost across reload', () => {
  const progress=freshProgress();assert.equal(progress.pendingCommercial,false);
  completeStage(progress,0,80);assert.equal(progress.pendingCommercial,true);
  progress.nextScrapBoost=true;
  const records=new Map<string,string>();const storage={getItem:(key:string)=>records.get(key)??null,setItem:(key:string,value:string)=>records.set(key,value)};
  writeProgress(storage,progress);const restored=readProgress(storage);
  assert.equal(restored.pendingCommercial,true);assert.equal(restored.nextScrapBoost,true);
});
