import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG, LANGUAGES, setLocale, t, notice, eventText, initialLocale, saveLocale } from '../src/i18n/index';

test('all 19 locales contain every UI/card key, placeholder and gameplay number', () => {
  assert.equal(LANGUAGES.length,19);
  const expected = Object.keys(CATALOG.en).sort();
  for (const [locale] of LANGUAGES) {
    assert.deepEqual(Object.keys(CATALOG[locale]).sort(),expected,locale);
    for (const key of expected) {
      const value = CATALOG[locale][key]; assert(value.trim(),`${locale}/${key}`);
      assert.deepEqual(value.match(/\{\w+\}/g) ?? [],CATALOG.en[key].match(/\{\w+\}/g) ?? [],`${locale}/${key} placeholders`);
      if (key.startsWith('desc.')) assert.deepEqual(value.match(/\d+/g),CATALOG.en[key].match(/\d+/g),`${locale}/${key} mechanics`);
    }
  }
});
test('existing simulation notices and active combat popups follow the selected locale', () => {
  setLocale('ko'); assert.equal(eventText('EVOLVED!'),'진화!');
  assert.equal(notice('◇ 자력 증폭'),'◇ 자력 증폭');
  setLocale('ja'); assert.equal(eventText('EVOLVED!'),'進化！');
  assert.equal(notice('◇ 자력 증폭'),'◇ 磁力増幅');
  assert.equal(notice('SECTOR 2 · 구역 확장 / 채굴기 가동'),t('sectorOpen',{n:2}));
  assert.equal(notice('GATLING Lv.3 · EVOLUTION!'),'ガトリング Lv.3 · 進化！');
  assert.equal(eventText('128'),'128');
  setLocale('en');
});
test('stored language wins and disabled storage cannot prevent language initialization', () => {
  const savedStorage = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const savedNavigator = Object.getOwnPropertyDescriptor(globalThis,'navigator');
  try {
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:{languages:['zh-HK','en']}});
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=> 'tr',setItem:()=>{throw new Error('blocked');}}});
    assert.equal(initialLocale(),'tr'); assert.doesNotThrow(()=>saveLocale('tr'));
    Object.defineProperty(globalThis,'localStorage',{configurable:true,get:()=>{throw new Error('blocked');}});
    assert.equal(initialLocale(),'zh-Hant');
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:{languages:['xx','hi-IN']}});
    assert.equal(initialLocale(),'hi');
  } finally {
    if (savedStorage) Object.defineProperty(globalThis,'localStorage',savedStorage); else Reflect.deleteProperty(globalThis,'localStorage');
    if (savedNavigator) Object.defineProperty(globalThis,'navigator',savedNavigator); else Reflect.deleteProperty(globalThis,'navigator');
  }
});
