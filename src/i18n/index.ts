import { CATALOG, LANGUAGES, type Locale } from './catalog';
export { CATALOG, LANGUAGES, type Locale } from './catalog';
let locale: Locale = 'en';
export function getLocale(): Locale { return locale; }
export function isLocale(value: string | null): value is Locale { return LANGUAGES.some(([id]) => id === value); }
export function setLocale(value: Locale): void { locale = value; }
export function t(key: string, values?: Record<string,string|number>): string {
  const text = CATALOG[locale][key];
  if (text === undefined) throw new Error(`Missing translation: ${locale}/${key}`);
  return values ? text.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? `{${k}}`)) : text;
}
export function initialLocale(): Locale {
  try { const saved = localStorage.getItem('volt-language'); if (isLocale(saved)) return saved; } catch { /* Storage may be disabled. */ }
  const preferred = typeof navigator === 'undefined' ? [] : navigator.languages ?? [navigator.language];
  for (const language of preferred) {
    if (/^zh/i.test(language)) return /Hant|TW|HK|MO/i.test(language) ? 'zh-Hant' : 'zh-Hans';
    const base = language.split('-')[0].toLowerCase();
    if (isLocale(base)) return base;
  }
  return 'en';
}
export function saveLocale(value: Locale): void { try { localStorage.setItem('volt-language', value); } catch { /* Keep session choice. */ } }

const PAD_KEYS: Record<string,string> = {
  GATLING:'gatling',TESLA:'tesla',CRYO:'cryo',RAILGUN:'railgun','CORE / FIX':'coreFix','MECH GUN':'mechGun',
  'LOOT BOT':'lootBot','FIX BOT':'fixBot','OUTER TESLA':'outerTesla','OUTER GATLING':'outerGatling','OUTER RAIL':'outerRail','OUTER CRYO':'outerCryo',
};
export function padName(label: string): string { return t(PAD_KEYS[label] ?? 'core'); }
const EVENTS: Record<string,string> = {'EVOLVED!':'evolved','MULTI x5!':'multi'};
export function eventText(text: string): string { return EVENTS[text] ? t(EVENTS[text]) : text; }

// Simulation retains its canonical event strings and stays DOM/locale independent.
// Translate at presentation time so an already-visible notice changes immediately.
export function notice(text: string): string {
  if (!text) return text;
  if (CATALOG[locale][text]) return t(text);
  if (text === 'ϟ MAGNET FEVER · 전장 전체 흡수') return t('magnetFever');
  const sector = /^SECTOR (\d+) · 구역 확장 \/ 채굴기 가동$/.exec(text);
  if (sector) return t('sectorOpen', {n:sector[1]});
  for (const key in PAD_KEYS) {
    const label = PAD_KEYS[key];
    if (!text.startsWith(`${key} `)) continue;
    return `${t(label)} ${text.slice(key.length+1).replace('수리 완료',t('repaired')).replace('EVOLUTION!',t('evolved')).replace('Lv.',t('level'))}`;
  }
  // Card acquisition notice: the canonical Korean name is used by the simulation.
  for (const key in CATALOG.ko) if (key.startsWith('card.') && text.endsWith(CATALOG.ko[key])) {
    return text.slice(0,-CATALOG.ko[key].length) + t(key);
  }
  return text;
}
