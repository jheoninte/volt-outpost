import { t } from './index';
export function translateStaticUi(): void {
  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach(element => { element.textContent = t(element.dataset.i18n!); });
  document.querySelectorAll<HTMLElement>('[data-i18n-aria]').forEach(element => { element.setAttribute('aria-label',t(element.dataset.i18nAria!)); });
  document.querySelector('#perk-list')!.setAttribute('aria-label', t('upgrades'));
  document.querySelector('#game')!.setAttribute('aria-label',`VOLT OUTPOST. ${t('moveKeys')}. ${t('moveTouch')}. ${t('buildHint')}.`);
  document.querySelector('.brand small')!.textContent = `${t('standStill')} / ${t('defend')}`;
  // Decorative sector/status labels are not additional gameplay instructions.
  document.querySelector('.status')!.textContent = t('defend');
  document.querySelector('.mission h1')!.textContent = t('defend');
  document.querySelector('.mission>.eyebrow')!.textContent = t('evolved');
  document.querySelector('.telemetry>.eyebrow')!.textContent = t('core');
  document.querySelector('.sector')!.textContent = `${t('sector')} 07`;
}
