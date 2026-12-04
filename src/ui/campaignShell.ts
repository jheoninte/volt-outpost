import { CAMPAIGN } from '../config/campaign';
import type { CampaignProgress } from '../systems/campaign';
import { getLocale } from '../i18n';

export const shellText = (ko: string, en: string): string => getLocale() === 'ko' ? ko : en;
const icon = (path: string) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="${path}"/></svg>`;
const gear = icon('M9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1 1-3ZM15 12a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z');
const arrow = icon('m9 5 7 7-7 7');

export class CampaignShell {
  readonly root = document.querySelector<HTMLElement>('#campaign-shell')!;
  private home: HTMLElement;
  private result: HTMLElement;
  private menu: HTMLDialogElement;
  private settings: HTMLDialogElement;
  private resultAction: (() => void) | null = null;
  private menuOpener: HTMLElement | null = null;
  private muted = false;
  constructor(private actions: { start: () => void; select: (stage: number) => void; home: () => void; mute: () => void; language: () => void }) {
    this.root.insertAdjacentHTML('beforeend', `
      <section id="home-screen" class="shell-scene" hidden aria-labelledby="home-stage-name">
        <img class="hangar-background" src="./images/title-hangar.webp" alt="" />
        <div class="home-shade"></div>
        <header class="home-header"><span class="base-status"><i></i> OUTPOST COMMAND</span><button id="home-settings" class="shell-icon" aria-label="${shellText('설정','Settings')}">${gear}</button></header>
        <img class="home-logo" src="./images/volt-logo.webp" alt="VOLT OUTPOST" />
        <div class="home-dock">
          <button id="home-stage-select" class="stage-selector"><span id="home-chapter"></span><span id="home-completed"></span>${arrow}</button>
          <div class="home-mission"><div class="mission-index" id="home-stage-number">01</div><div><span class="shell-eyebrow" id="home-area"></span><h1 id="home-stage-name"></h1></div></div>
          <p id="home-brief"></p>
          <ol class="operation-route" id="home-route"></ol>
          <button id="home-start" class="shell-primary"><span id="home-start-label"></span>${arrow}</button>
          <p class="checkpoint-copy" id="home-save-note"></p>
          <div class="home-bottom"><span>VOLT / FIELD OPERATIONS</span><button id="home-shop" hidden></button><button id="home-guide"></button></div>
        </div>
      </section>
      <section id="campaign-result" class="shell-scene" hidden aria-labelledby="campaign-result-title">
        <div class="result-vignette"></div><div class="operation-result-card">
          <span class="shell-eyebrow" id="campaign-result-label"></span><div class="result-emblem" aria-hidden="true">ϟ</div>
          <h1 id="campaign-result-title"></h1><p id="campaign-result-description"></p>
          <ol class="operation-route" id="result-route"></ol>
          <div class="operation-stats" id="campaign-stats"></div>
          <p class="checkpoint-copy" id="campaign-result-note"></p>
          <button id="campaign-continue" class="shell-primary"></button><button id="campaign-reward" class="shell-secondary" hidden></button><button id="campaign-home" class="shell-secondary"></button>
        </div>
      </section>
      <dialog id="stage-dialog" class="shell-dialog" aria-labelledby="stage-dialog-title"><div class="shell-dialog-header"><div><span class="shell-eyebrow">FIELD OPERATIONS</span><h2 id="stage-dialog-title"></h2></div><button class="shell-icon" data-close aria-label="${shellText('닫기','Close')}">×</button></div><div id="stage-list"></div></dialog>
      <dialog id="home-settings-dialog" class="shell-dialog" aria-labelledby="home-settings-title"><div class="shell-dialog-header"><div><span class="shell-eyebrow">BASE TERMINAL</span><h2 id="home-settings-title"></h2></div><button class="shell-icon" data-close aria-label="${shellText('닫기','Close')}">×</button></div><div id="home-settings-content"></div></dialog>`);
    this.home = this.root.querySelector('#home-screen')!;
    this.result = this.root.querySelector('#campaign-result')!;
    this.menu = this.root.querySelector('#stage-dialog')!;
    this.settings = this.root.querySelector('#home-settings-dialog')!;
    this.on('home-start', actions.start);
    this.on('home-stage-select', () => this.open(this.menu));
    this.on('home-settings', () => this.openSettings());
    this.on('home-guide', () => this.openSettings(true));
    this.on('campaign-home', actions.home);
    this.on('campaign-continue', () => this.resultAction?.());
    this.root.querySelectorAll<HTMLButtonElement>('[data-close]').forEach(button => button.addEventListener('click', () => this.close(button.closest('dialog')!)));
    for (const dialog of [this.menu, this.settings]) dialog.addEventListener('close', () => this.menuOpener?.focus({ preventScroll: true }));
  }
  private on(id: string, callback: () => void): void { this.root.querySelector(`#${id}`)!.addEventListener('click', callback); }
  private text(id: string, value: string): void { this.root.querySelector(`#${id}`)!.textContent = value; }
  private open(dialog: HTMLDialogElement): void { this.menuOpener = document.activeElement as HTMLElement; dialog.showModal(); }
  private close(dialog: HTMLDialogElement): void { dialog.close(); }
  boot(percent: number, label: string): void {
    this.text('boot-label', label); this.text('boot-percent', `${percent}%`);
    this.root.querySelector<HTMLElement>('#boot-fill')!.style.width = `${percent}%`;
  }
  setSound(muted: boolean): void {
    this.muted = muted;
    const button = this.root.querySelector<HTMLButtonElement>('#home-sound');
    if (!button) return;
    button.innerHTML = `${shellText('사운드', 'Sound')}<span>${shellText(muted ? '꺼짐' : '켜짐', muted ? 'OFF' : 'ON')}</span>`;
    button.setAttribute('aria-pressed', String(!muted));
  }
  private route(id: string, segment: number, cleared = false): void {
    this.root.querySelector(`#${id}`)!.innerHTML = [shellText('거점 확보','Establish'), shellText('전선 확장','Expand'), shellText('최종 결전','Defend')].map((name, i) => `<li class="${cleared || i < segment ? 'route-done' : i === segment ? 'route-current' : ''}"><b>${cleared || i < segment ? '✓' : `0${i + 1}`}</b><span>${name}</span></li>`).join('');
  }
  showHome(progress: CampaignProgress, saved: boolean): void {
    this.root.hidden = false; this.home.hidden = false; this.result.hidden = true;
    this.root.querySelector<HTMLElement>('#title-screen')!.hidden = true;
    const stage = CAMPAIGN.stages[progress.selected], cp = progress.checkpoint?.stage === progress.selected ? progress.checkpoint : null;
    const segment = cp ? cp.state.wave <= 3 ? 0 : cp.state.wave <= 6 ? 1 : 2 : 0;
    this.text('home-chapter', shellText('CHAPTER 01 · 전초기지 복구','CHAPTER 01 · RESTORATION'));
    this.text('home-completed', shellText(`완수 ${progress.best.filter(n => n > 0).length} / ${CAMPAIGN.stages.length}`, `${progress.best.filter(n => n > 0).length} / ${CAMPAIGN.stages.length} RESTORED`));
    this.text('home-stage-number', String(progress.selected + 1).padStart(2, '0'));
    this.text('home-area', shellText(stage.area, `OUTPOST ${String(progress.selected + 1).padStart(2, '0')}`));
    this.text('home-stage-name', shellText(stage.name, ['First ignition','Scrap corridor','Broken signal','Fractured front','Iron tide','The last outpost'][progress.selected]));
    this.text('home-brief', cp ? shellText(`구간 ${segment + 1}부터 저장한 기지로 복귀합니다.`, `Return to your saved base in sector ${segment + 1}.`) : shellText(stage.brief, 'Build your defenses. Expand the base. Survive the final assault.'));
    this.text('home-start-label', cp ? shellText('작전 이어하기','CONTINUE OPERATION') : progress.best[progress.selected] ? shellText('다시 출격','REPLAY OPERATION') : shellText('작전 시작','START OPERATION'));
    this.text('home-save-note', saved ? shellText('구간마다 자동 저장 · 전투 중 홈 복귀 시 구간 처음부터', 'Saved between sectors · Leaving combat restarts the current sector') : shellText('저장 공간에 접근할 수 없습니다 · 이번 접속 동안만 진행 유지', 'Storage unavailable · Progress lasts for this session only'));
    this.text('home-guide', shellText('플레이 방법','HOW TO PLAY'));
    this.route('home-route', segment);
    this.renderStages(progress);
  }
  private renderStages(progress: CampaignProgress): void {
    this.text('stage-dialog-title', shellText('작전 선택','Select operation'));
    const list = this.root.querySelector('#stage-list')!; list.replaceChildren();
    CAMPAIGN.stages.forEach((stage, index) => {
      const button = document.createElement('button'); button.className = `stage-option${index === progress.selected ? ' is-selected' : ''}`;
      button.disabled = index > progress.unlocked;
      button.setAttribute('aria-pressed', String(index === progress.selected));
      const resume = progress.checkpoint?.stage === index;
      button.innerHTML = `<b>${String(index + 1).padStart(2,'0')}</b><span><strong>${shellText(stage.name, `Operation ${index + 1}`)}</strong><small>${index > progress.unlocked ? shellText('이전 작전 완수 후 개방','Complete the previous operation') : resume ? shellText('저장된 작전','Saved operation') : progress.best[index] ? shellText(`완수 · 최고 코어 ${progress.best[index]}%`, `Restored · Best core ${progress.best[index]}%`) : shellText('출격 가능','Ready to deploy')}</small></span><i>${index > progress.unlocked ? '−' : progress.best[index] ? '✓' : '→'}</i>`;
      button.addEventListener('click', () => { this.close(this.menu); this.actions.select(index); }); list.append(button);
    });
  }
  openSettings(guide = false): void {
    this.text('home-settings-title', guide ? shellText('플레이 방법','How to play') : shellText('기지 설정','Settings'));
    const content = this.root.querySelector('#home-settings-content')!;
    if (guide) content.innerHTML = `<ol class="guide-list"><li>${shellText('화면을 드래그하거나 WASD·방향키로 메카를 이동하세요. 공격은 자동입니다.','Drag, or use WASD / arrow keys to move. Weapons fire automatically.')}</li><li>${shellText('스크랩을 모으고 발판 위에 멈춰 포탑을 건설·강화하세요. Lv.3과 Lv.6에서 진화합니다.','Collect scrap. Stand still on pads to build and upgrade. Turrets evolve at Lv.3 and Lv.6.')}</li><li>${shellText('화살표는 다음 공세 방향입니다. 공세 사이에 회수·건설하고, 채굴기가 가득 차기 전에 비우세요.','Arrows warn of the next assault. Collect and build between attacks. Empty full drills to resume production.')}</li><li>${shellText('보라색 EMP 충전 중 가까이 접근하면 메카가 우선 사격해 충전을 끊습니다. 탄환이 실제로 맞아야 합니다.','Move close to a charging purple EMP unit to prioritize it. A mech bullet must hit to interrupt the charge.')}</li><li>${shellText('웨이브마다 카드 하나를 선택하세요. 3구간 완수 시 다음 작전이 열리며, 실패하면 구간 시작부터 재도전합니다.','Choose a card after each wave. Clear three sectors to unlock the next operation. Retry a failed sector from its checkpoint.')}</li></ol>`;
    else {
      content.innerHTML = `<button id="home-sound" class="settings-row">${shellText('사운드 켜기 / 끄기','Toggle sound')}<span>♪</span></button><button id="home-language" class="settings-row">${shellText('언어 변경','Language')}<span>→</span></button><p class="checkpoint-copy">${shellText('진행 기록은 이 기기에 저장됩니다. 브라우저 데이터를 삭제하면 초기화됩니다.','Progress is stored on this device. Clearing browser data removes it.')}</p>`;
      this.on('home-sound', this.actions.mute);
      this.setSound(this.muted);
      this.on('home-language', () => { this.close(this.settings); this.actions.language(); });
    }
    this.open(this.settings);
  }
  hide(): void { this.root.hidden = true; this.home.hidden = this.result.hidden = true; }
  showResult(options: { kind: 'segment' | 'victory' | 'defeat'; segment: number; stage: number; health: number; time: number; kills: number; primary: string; action: () => void; saved: boolean; lastThreat?: string; bossRemaining?: number }): void {
    const o = options, win = o.kind === 'victory', lost = o.kind === 'defeat';
    this.root.hidden = false; this.home.hidden = true; this.result.hidden = false;
    this.result.dataset.kind = o.kind;
    this.resultAction = o.action;
    this.text('campaign-result-label', `${shellText('작전','OPERATION')} ${String(o.stage + 1).padStart(2,'0')} / ${lost ? 'SIGNAL LOST' : win ? 'RESTORATION COMPLETE' : 'SECTOR SECURED'}`);
    this.text('campaign-result-title', lost ? shellText('방어선 붕괴','Defense breached') : win ? shellText('전초기지 복구 완료','Outpost restored') : shellText(`${o.segment}구간 복구 완료`,`Sector ${o.segment} secured`));
    this.text('campaign-result-description', lost ? shellText('구간 시작의 기지로 돌아가 다른 전략을 시도하세요.','Return to the sector checkpoint and try a different strategy.') : win ? shellText('공세를 막아냈습니다. 다음 전초기지가 기다립니다.','Assault repelled. Your next outpost awaits.') : shellText('지은 포탑과 선택한 카드가 다음 구간에 유지됩니다.','Your turrets and cards carry into the next sector.'));
    if (lost && o.lastThreat) this.text('campaign-result-description', `${shellText('마지막 코어 피격', 'Last core hit')}: ${o.lastThreat}${o.bossRemaining === undefined ? '' : shellText(` · 보스 잔여 ${o.bossRemaining}%`, ` · Boss remaining ${o.bossRemaining}%`)}. ${shellText('구간 시작으로 돌아가 투자·동선을 바꿔보세요.', 'Retry the sector with a different build or route.')}`);
    this.route('result-route', o.segment, win);
    this.root.querySelector('#campaign-stats')!.innerHTML = `<div><span>${shellText('코어 상태','CORE')}</span><strong>${Math.max(0, Math.ceil(o.health))}<small>%</small></strong></div><div><span>${shellText('작전 시간','TIME')}</span><strong>${Math.floor(o.time/60)}:${String(Math.floor(o.time%60)).padStart(2,'0')}</strong></div><div><span>${shellText('격파','ELIMINATED')}</span><strong>${o.kills}</strong></div>`;
    this.text('campaign-result-note', o.saved ? shellText(lost ? '완료한 구간은 유지됩니다.' : '진행 기록 저장 완료', lost ? 'Completed sectors are preserved.' : 'Progress saved') : shellText('기기 저장 불가 · 이번 접속 동안만 진행 유지','Device storage unavailable · Session progress only'));
    this.text('campaign-continue', o.primary); this.text('campaign-home', shellText('홈으로 돌아가기','RETURN HOME'));
    this.root.querySelector<HTMLButtonElement>('#campaign-home')!.hidden = win && o.stage === CAMPAIGN.stages.length - 1;
    this.root.querySelector<HTMLButtonElement>('#campaign-continue')!.focus({ preventScroll: true });
    this.result.scrollTop = 0;
  }
}
