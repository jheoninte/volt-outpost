import { Game } from '../systems/game';
import { estimatedDps, forceDraft, jumpWave, tierSummary } from './balanceTools';

export class BalanceDebug {
  private readonly panel = document.createElement('aside');
  private readonly output = document.createElement('pre');
  private readonly buttons: HTMLButtonElement[] = [];
  private readonly income = new Float64Array(61);
  private readonly seconds = new Float64Array(61).fill(-1);
  private lastSecond = -1;
  private excludedIncome = 0;
  private lastEarned = 0;
  private timer = 0;
  private cheated = false;
  constructor(private readonly game: Game, private readonly canAct: () => boolean, private readonly changed: (resume: boolean) => void, private readonly fps: () => number) {
    const style = document.createElement('style');
    style.textContent = '#balance-debug{position:absolute;left:16px;top:78px;z-index:65;width:min(330px,calc(100vw - 32px));max-height:calc(100dvh - 94px);overflow:auto;padding:16px;border:1px solid #78b8dd;border-top:3px solid #78b8dd;background:#07121bf5;color:#daecf2;box-shadow:0 8px 40px #000a;font:11px Consolas,monospace}#balance-debug[hidden]{display:none}#balance-debug strong{color:#9edaff;letter-spacing:2px}#balance-debug pre{line-height:1.9;font:inherit;white-space:pre-wrap}#balance-debug nav{display:grid;grid-template-columns:1fr 1fr;gap:7px}#balance-debug button{min-height:44px;padding:8px;background:#18303e;border:1px solid #3c6378;color:#d7edff;font:10px Consolas,monospace}#balance-debug button:disabled{opacity:.3}#balance-debug small{display:block;color:#91a9b8;line-height:1.7;margin-top:10px}';
    document.head.append(style);
    this.panel.id = 'balance-debug'; this.panel.hidden = true;
    this.panel.setAttribute('aria-label', '개발용 밸런스 HUD');
    const title = document.createElement('strong'); title.textContent = 'BALANCE LAB · DEV ONLY';
    const nav = document.createElement('nav');
    this.add(nav, '+100 Scrap', () => { game.wallet += 100; game.earned += 100; this.excludedIncome += 100; }, false);
    this.add(nav, 'Next Wave →', () => jumpWave(game, game.wave.number + 1), true);
    this.add(nav, 'Wave 5 Boss · T2×2', () => jumpWave(game, 5, true), true);
    for(const wave of [1,3,10])this.add(nav, `Wave ${wave}`, () => jumpWave(game,wave),true);
    this.add(nav, 'Force Card Draft', () => forceDraft(game), false);
    const help = document.createElement('small'); help.textContent = '` / ~ 토글 · DPS는 단일 대상, 상시 명중·사거리 가정. 범위/관통/감속 시너지 제외. MPM은 최근 60초 게임 시간, 치트 자원 제외. W5 버튼은 카드 없는 T2 개틀링 2기로 초기화합니다.';
    this.panel.append(title, this.output, nav, help); document.querySelector('#app')!.append(this.panel);
    window.addEventListener('keydown', event => {
      if (event.code !== 'Backquote' || event.repeat || !this.canAct()) return;
      event.preventDefault(); this.panel.hidden = !this.panel.hidden; this.timer = 0;
    });
  }
  private add(nav: HTMLElement, label: string, action: () => void, resume: boolean): void {
    const button = document.createElement('button'); button.textContent = label;
    button.addEventListener('click', () => {
      if (!this.canAct()) return;
      action(); this.cheated = true; this.timer = 0; this.changed(resume);
    });
    this.buttons.push(button); nav.append(button);
  }
  update(dt: number): void {
    const game = this.game, second = Math.floor(game.elapsed);
    if (second < this.lastSecond || game.earned < this.lastEarned) {
      this.seconds.fill(-1); this.excludedIncome = 0; this.lastSecond = -1; this.cheated = false;
    }
    this.lastEarned = game.earned;
    if (second !== this.lastSecond) {
      this.lastSecond = second; const index = second % 61;
      this.seconds[index] = game.elapsed; this.income[index] = game.earned - this.excludedIncome;
    }
    if (this.panel.hidden) return;
    this.timer -= dt; if (this.timer > 0) return; this.timer = .2;
    let enemies = 0, bullets = 0, scraps = 0, particles = 0;
    for (const item of game.enemies.items) if (item.active) enemies++;
    for (const item of game.bullets.items) if (item.active) bullets++;
    for (const item of game.scraps.items) if (item.active) scraps++;
    for (const item of game.particles.items) if (item.active) particles++;
    let oldest = game.elapsed, baseline = game.earned - this.excludedIncome;
    for (let i = 0; i < 61; i++) if (this.seconds[i] >= game.elapsed - 60 && this.seconds[i] >= 0 && this.seconds[i] < oldest) { oldest = this.seconds[i]; baseline = this.income[i]; }
    const minutes = (game.elapsed - oldest) / 60;
    const mpm = minutes > 1 / 60 ? (game.earned - this.excludedIncome - baseline) / minutes : 0;
    this.output.textContent = `WAVE ${game.wave.number} · ${game.wave.phase} / P${game.wave.pacingPhase} · ${this.cheated ? 'CHEATED' : 'NATURAL'}\nDPS (single)   ${estimatedDps(game).toFixed(1)}\nSCRAP / MIN    ${Math.max(0, mpm).toFixed(1)}\nPOOLS E/B/S/P  ${enemies}/${bullets}/${scraps}/${particles}\nFPS            ${this.fps().toFixed(1)}\nTIER 1 / 2 / 3 ${tierSummary(game)}\nPURCHASES      ${game.purchases}\nSINCE UPGRADE  ${(game.elapsed - game.lastPurchaseAt).toFixed(1)}s\nTARGET WAVE    ${game.wave.targetSeconds}s\nSCRAP EXPIRED  ${game.expiredScrap}\nEMP DISABLED   ${game.pads.reduce((n,p)=>n+Number(p.disabled>0),0)}`;
    for (const button of this.buttons) button.disabled = !this.canAct();
  }
}
