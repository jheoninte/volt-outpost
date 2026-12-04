import type { Commerce } from '../commerce/commerce';
import { shellText as text } from './campaignShell';

export class CommerceShell {
  private dialog: HTMLDialogElement;
  private message = '';
  constructor(private commerce: () => Commerce | null, reward: () => void) {
    const root = document.querySelector('#campaign-shell')!;
    root.insertAdjacentHTML('beforeend', `<dialog id="shop-dialog" class="shell-dialog" aria-labelledby="shop-title"><div class="shell-dialog-header"><div><span class="shell-eyebrow">OUTPOST SUPPLY</span><h2 id="shop-title"></h2></div><button id="shop-close" class="shell-icon" aria-label="${text('닫기','Close')}">×</button></div><div class="shop-product"><h3 id="shop-product-name"></h3><p id="shop-description"></p><button id="shop-buy" class="shell-primary"></button></div><button id="shop-restore" class="shell-secondary"></button><button id="shop-privacy" class="shell-secondary"></button><p id="shop-status" class="checkpoint-copy" role="status" aria-live="polite"></p></dialog>`);
    this.dialog = document.querySelector('#shop-dialog')!;
    document.querySelector('#home-shop')!.addEventListener('click', () => { this.message = ''; this.refresh(); this.dialog.showModal(); });
    document.querySelector('#shop-close')!.addEventListener('click', () => { if (!this.commerce()?.busy) this.dialog.close(); });
    this.dialog.addEventListener('cancel', e => { if (this.commerce()?.busy) e.preventDefault(); });
    this.dialog.addEventListener('close', () => document.querySelector<HTMLButtonElement>('#home-shop')!.focus());
    document.querySelector('#shop-buy')!.addEventListener('click', () => { void this.run('buy'); });
    document.querySelector('#shop-restore')!.addEventListener('click', () => { void this.run('restore'); });
    document.querySelector('#shop-privacy')!.addEventListener('click', () => { void this.run('privacy'); });
    const button = document.querySelector<HTMLButtonElement>('#campaign-reward')!;
    button.addEventListener('click', reward);
  }
  private async run(action: 'buy' | 'restore' | 'privacy'): Promise<void> {
    const commerce = this.commerce(); if (!commerce || commerce.busy) return;
    this.message = ''; const success = await commerce[action]();
    this.message = action === 'privacy' ? text(success ? '광고 개인정보 설정을 반영했습니다.' : '개인정보 설정을 열 수 없습니다.', success ? 'Ad privacy choices updated.' : 'Privacy choices are unavailable.') :
      success ? text('광고 제거가 적용되었습니다. 보상 광고는 선택해서 이용할 수 있습니다.', 'Automatic ads removed. Optional rewarded ads remain available.') :
      text('적용된 구매를 확인하지 못했습니다. 취소·승인 대기·네트워크 상태를 확인한 뒤 구매 복원을 이용하세요.', 'No active purchase confirmed. If cancelled, pending approval, or offline, try Restore Purchases later.');
    this.refresh();
  }
  refresh(): void {
    const c = this.commerce(), supported = !!c?.supported;
    const button = document.querySelector<HTMLButtonElement>('#home-shop')!;
    button.hidden = !supported; button.disabled = !!c?.busy; button.textContent = text('상점','SHOP');
    const set = (id: string, value: string) => { document.querySelector('#' + id)!.textContent = value; };
    set('shop-title', text('기지 보급소','Outpost supply'));
    set('shop-product-name', text('스테이지 전환 광고 제거','Remove stage transition ads'));
    set('shop-description', text('한 번 구매하면 작전 완수 후 다음 스테이지 출격 전 자동 전면 광고를 영구 제거합니다. 선택형 보상 광고와 그 보상은 포함되지 않습니다.', 'One purchase permanently removes automatic interstitials between completed operations and the next deployment. Optional rewarded ads and their bonuses are separate.'));
    const buy = document.querySelector<HTMLButtonElement>('#shop-buy')!;
    buy.disabled = !supported || !!c?.busy || !c?.price || c.removeAds === true;
    set('shop-buy', c?.removeAds === true ? text('구매 적용됨','PURCHASE ACTIVE') : c?.price ? text(`${c.price} · 1회 구매`,`${c.price} · ONE-TIME`) : text('현재 구입할 수 없음','CURRENTLY UNAVAILABLE'));
    for (const id of ['shop-restore','shop-privacy','shop-close']) document.querySelector<HTMLButtonElement>('#' + id)!.disabled = !!c?.busy;
    set('shop-restore', text('구매 복원','Restore purchases'));
    set('shop-privacy', text('광고 개인정보 설정','Ad privacy choices'));
    set('shop-status', c?.busy ? text('처리 중입니다…','Processing…') : this.message || text('가격은 App Store의 현지 통화로 표시됩니다.','Prices are provided by the App Store in your local currency.'));
  }
}
