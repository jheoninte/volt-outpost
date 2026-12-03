import { CombatSound } from './systems/craft';
import './style.css';
import './ios-foundry.css';
import { BALANCE as B } from './config/balance';
import { Input } from './core/input';
import { Haptics } from './core/haptics';
import { initializeNativeShell, isNativeApp } from './core/nativeShell';
import { Game } from './systems/game';
import { createRenderer } from './render';
import { CARDS, RARITIES } from './config/cards';
import { Sfx } from './audio/sfx';
import { PokiClient, loadPokiSDK, type AdResult } from './sdk/poki';
import { FrameMetrics } from './core/frameMetrics';
import { JuiceStress } from './qa/juiceStress';
import { BalanceDebug } from './qa/balanceDebug';
import { visualSceneName, visualRandom, prepareVisualScene } from './qa/visualScene';
import { workshopArt } from './rendering/workshopArt';

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const app = document.querySelector<HTMLElement>('#app')!;
// The explicit build mode also covers local release QA without a native bridge.
const iosApp = import.meta.env.MODE === 'ios' || isNativeApp;
document.body.classList.toggle('ios-foundry', iosApp);
if (iosApp) {
  document.querySelectorAll<HTMLElement>('.boosters, .draft-actions, .build-tag').forEach(element => { element.hidden = true; });
}
for (const event of ['contextmenu', 'selectstart', 'dragstart']) {
  app.addEventListener(event, event => event.preventDefault());
}
const ctx = canvas.getContext('2d', { alpha: false })!;
const healthText = document.querySelector<HTMLElement>('#core-health')!;
const healthFill = document.querySelector<HTMLElement>('#core-fill')!;
const killsText = document.querySelector<HTMLElement>('#kills')!;
const timeText = document.querySelector<HTMLElement>('#time')!;
const walletText = document.querySelector<HTMLElement>('#wallet')!;
const botsText = document.querySelector<HTMLElement>('#bots')!;
const comboText = document.querySelector<HTMLElement>('#combo')!;
const comboFill = document.querySelector<HTMLElement>('#combo-fill')!;
const toast = document.querySelector<HTMLElement>('#toast')!;
const objective = document.querySelector<HTMLElement>('#objective')!;
const overlay = document.querySelector<HTMLElement>('#overlay')!;
const pauseButton = document.querySelector<HTMLButtonElement>('#pause')!;
const resumeButton = document.querySelector<HTMLButtonElement>('#resume')!;
const overlayTitle = document.querySelector<HTMLElement>('#overlay-title')!;
const overlayDescription = document.querySelector<HTMLElement>('#overlay-description')!;
const overlayLabel = document.querySelector<HTMLElement>('#overlay-label')!;
const defeatArt = document.querySelector<HTMLElement>('#defeat-art')!;
const runResults = document.querySelector<HTMLElement>('#run-results')!;
const resultWave = document.querySelector<HTMLElement>('#result-wave')!;
const resultTime = document.querySelector<HTMLElement>('#result-time')!;
const resultKills = document.querySelector<HTMLElement>('#result-kills')!;
const resultScrap = document.querySelector<HTMLElement>('#result-scrap')!;
let defeatRemaining = -1;
const stressMode = import.meta.env.DEV && new URLSearchParams(window.location.search).get('qa') === 'juice';
const qaScene = import.meta.env.DEV ? visualSceneName(window.location.search) : null;
const animatedQa = import.meta.env.DEV && (qaScene === 'micro' || qaScene === 'warning') && new URLSearchParams(window.location.search).has('qaMotion');
const game = new Game(qaScene ? visualRandom() : Math.random, !stressMode && !qaScene);
if (import.meta.env.DEV && qaScene) prepareVisualScene(game, qaScene);
const stress = stressMode ? new JuiceStress(game) : null;
const metrics = import.meta.env.DEV ? new FrameMetrics() : null;
const sfx = new Sfx((state, track, cutoff) => {
  canvas.dataset.bgmState = state; canvas.dataset.bgmTrack = track; canvas.dataset.bgmFilterHz = String(cutoff);
});
const haptics = new Haptics();
const hapticsButton = document.querySelector<HTMLButtonElement>('#haptics')!;
function refreshHaptics(): void {
  hapticsButton.hidden = !haptics.supported;
  hapticsButton.textContent = `진동 ${haptics.enabled ? '켜짐' : '꺼짐'}`;
  hapticsButton.setAttribute('aria-pressed', String(haptics.enabled));
}
hapticsButton.addEventListener('click', () => { haptics.toggle(); refreshHaptics(); });
refreshHaptics();
let sdk: PokiClient;
let initializing = true, adBlocked = false;
const adStatus = document.querySelector<HTMLElement>('#ad-status')!;
const platformStatus = document.querySelector<HTMLElement>('#platform-status')!;
const reroll = document.querySelector<HTMLButtonElement>('#reroll')!;
const scrapBoostButton = document.querySelector<HTMLButtonElement>('#scrap-boost')!;
const shieldButton = document.querySelector<HTMLButtonElement>('#shield-boost')!;
const draftModal = document.querySelector<HTMLElement>('#draft')!;
const draftHeading = document.querySelector<HTMLElement>('#draft-heading')!;
const cardGrid = document.querySelector<HTMLElement>('#card-grid')!;
const perkList = document.querySelector<HTMLElement>('#perk-list')!;
const waveText = document.querySelector<HTMLElement>('#wave')!;
const waveDetail = document.querySelector<HTMLElement>('#wave-detail')!;
const muteButton = document.querySelector<HTMLButtonElement>('#mute')!;
const takeAll = document.querySelector<HTMLButtonElement>('#take-all')!;
const buildContext = document.querySelector<HTMLElement>('#build-context')!;
const buildName = document.querySelector<HTMLElement>('#build-name')!;
const buildCost = document.querySelector<HTMLElement>('#build-cost')!;
const buildAction = document.querySelector<HTMLElement>('#build-action')!;
const buildFill = document.querySelector<HTMLElement>('#build-fill')!;
// A single cached illustration follows the real nearby pad, never a fake HUD control.
const buildArt = document.createElement('canvas');
buildArt.className = 'build-illustration'; buildArt.width = buildArt.height = 192;
buildArt.setAttribute('aria-hidden', 'true'); buildContext.append(buildArt);
const buildArtCtx = buildArt.getContext('2d')!;
let buildArtKey = '';
let muted = sfx.userMuted, focusLost = false, nativeSuspended = false, draftRevision = -1, draftWasOpen = false;
let shots = 0, pickups = 0, evolutions = 0, waves = 0;
let weaponSoundCursor=0,soundRevision=game.craft.revision;
let deposits = 0, purchases = 0, earnedAtHud = 0, walletPulseParity = false;
let selectedSlot = -1, selectedRevision = -1, selectionTime = 0;
let uiSuspended = false;
const cardButtons: HTMLButtonElement[] = [];
for (let slot = 0; slot < 3; slot++) {
  const button = document.createElement('button'); button.className = 'perk-card';
  button.addEventListener('click', () => chooseCard(slot));
  cardButtons.push(button); cardGrid.append(button);
}
const perkBadges: HTMLElement[] = [];
for (const card of CARDS) {
  const badge = document.createElement('span'); badge.className = `perk-badge ${card.rarity}`;
  badge.hidden = true; perkBadges.push(badge); perkList.append(badge);
}
function syncActivity(): void {
  const suspended = adBlocked || paused || document.hidden;
  if (suspended !== uiSuspended) {
    uiSuspended = suspended; document.body.classList.toggle('ui-paused', suspended);
  }
  const playing = !initializing && !adBlocked && !paused && !game.gameOver && !game.draft.active;
  sdk?.setPlaying(playing); sfx.setBlocked(adBlocked || focusLost || (game.gameOver && defeatRemaining <= 0) || initializing || document.hidden);
  haptics.setBlocked(adBlocked || focusLost || paused || game.gameOver || initializing || document.hidden);
  let charge=0;for(const pad of game.pads)if(pad.charging)charge=Math.max(charge,pad.charge);
  sfx.setCombatPaused(paused||adBlocked||game.draft.active||game.gameOver||initializing,charge);
}
function updateAdButtons(): void {
  const available = !!sdk?.ready && sdk.mode !== 'offline' && !adBlocked && !initializing && selectedSlot < 0;
  const suffix = sdk?.mode === 'mock' ? 'DEV MOCK' : 'Ad';
  reroll.disabled = !available || game.draft.rerolls >= 1;
  reroll.textContent = `↻ REROLL · ${suffix}`;
  takeAll.disabled = !available; takeAll.textContent = `✦ ALL 3 · ${suffix}`;
  scrapBoostButton.disabled = !available || game.scrapBoost > 0;
  scrapBoostButton.textContent = game.scrapBoost > 0 ? `◇ ×2  ${Math.ceil(game.scrapBoost)}s` : `◇ ×2 / 3:00 · ${suffix}`;
  shieldButton.disabled = !available; shieldButton.textContent = `✚ 100% + SHIELD · ${suffix}`;
  shieldButton.hidden = game.gameOver || game.shieldUsed || game.coreHp / game.coreMax > B.ads.shieldThreshold;
}
function reportAd(result: AdResult): boolean {
  if (result === 'rewarded') return true;
  game.notify(result === 'cancelled' ? '광고 취소 · 보상이 지급되지 않았습니다' : '광고를 이용할 수 없습니다'); return false;
}
async function reward(action: 'reroll' | 'all' | 'scrap' | 'shield'): Promise<void> {
  if (!sdk || adBlocked || initializing || paused || game.gameOver || selectedSlot >= 0) return;
  if (action === 'reroll' && (!game.draft.active || game.draft.rerolls >= 1)) return;
  if (action === 'all' && (!game.draft.active || !game.wave.isBoss)) return;
  if (action === 'scrap' && game.scrapBoost > 0) return;
  if (action === 'shield' && (game.shieldUsed || game.coreHp / game.coreMax > B.ads.shieldThreshold)) return;
  const bossDraft = game.draft.active && game.wave.isBoss;
  if (!reportAd(await sdk.rewarded())) { updateHud(); return; }
  if (action === 'reroll') game.rerollCards();
  if (action === 'all') { game.takeAllCards(); sfx.card(); }
  if (action === 'scrap') game.scrapBoost = B.ads.scrapBoostSeconds;
  if (action === 'shield') game.rewardShield();
  // A successful rewarded break already occupied this natural break; no back-to-back commercial.
  if (bossDraft && action === 'all') game.notify('✦ ALL 3 · 다음 웨이브 준비');
  input.clear(); accumulator = 0; previousTime = performance.now(); refreshDraft(); updateHud();
}
reroll.addEventListener('click', () => { void reward('reroll'); });
takeAll.addEventListener('click', () => { void reward('all'); });
scrapBoostButton.addEventListener('click', () => { void reward('scrap'); });
shieldButton.addEventListener('click', () => { void reward('shield'); });
function refreshDraft(): void {
  const open = game.draft.active;
  document.body.classList.toggle('draft-open', open);
  draftModal.hidden = !open; draftModal.inert = paused || adBlocked;
  if (open && game.draft.revision !== draftRevision) {
    draftRevision = game.draft.revision;
    draftHeading.textContent = `WAVE ${String(game.wave.number).padStart(2, '0')} CLEAR`;
    takeAll.hidden = !game.wave.isBoss;
    for (let i = 0; i < 3; i++) {
      const card = CARDS[game.draft.choices[i]], rarity = RARITIES[card.rarity], button = cardButtons[i];
      button.className = `perk-card ${card.rarity}`;
      const metric = card.id === 'storm' ? '15% CHAIN ×2' : card.id === 'shatter' ? 'KO → ICE BLAST' : card.metric;
      button.innerHTML = `<span class="card-rarity">${rarity.name}<small>${i + 1}</small></span><img class="card-art" src="${workshopArt().card(card.id)}" alt="" draggable="false"><strong>${card.name}</strong><span class="card-metric">${metric}</span><span class="card-description">${card.description}</span><span class="card-pick">장착하기 <b>＋</b></span>`;
      button.setAttribute('aria-label', `${i + 1}. ${card.name}. ${card.description}`);
    }
  }
  if (open && !draftWasOpen) { input.clear(); accumulator = 0; cardButtons[0].focus(); }
  draftWasOpen = open; updateAdButtons(); syncActivity();
}
function chooseCard(slot: number): void {
  if (paused || adBlocked || initializing || !game.draft.active || selectedSlot >= 0) return;
  selectedSlot = slot; selectedRevision = game.draft.revision; selectionTime = B.micro.cardExitSeconds;
  haptics.pulse('card');
  draftModal.classList.add('draft-choosing');
  for (let i = 0; i < cardButtons.length; i++) {
    cardButtons[i].classList.toggle('selected', i === slot); cardButtons[i].disabled = true;
  }
  input.clear(); accumulator = 0; updateAdButtons();
}
function finishCardChoice(): void {
  const slot = selectedSlot;
  selectedSlot = -1; selectionTime = 0;
  draftModal.classList.remove('draft-choosing');
  for (const button of cardButtons) { button.classList.remove('selected'); button.disabled = false; }
  if (!game.draft.active || game.draft.revision !== selectedRevision) { refreshDraft(); return; }
  const bossDraft = game.wave.isBoss;
  if (!game.chooseCard(slot)) return;
  sfx.card();
  input.clear(); accumulator = 0; previousTime = performance.now();
  refreshDraft(); updateHud(); canvas.focus({ preventScroll: true });
  if (bossDraft) void sdk.commercial();
}
window.addEventListener('keydown', event => {
  void sfx.unlock();
  if (event.code === 'KeyM' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey &&
      !(event.target instanceof HTMLElement && (event.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)))) {
    event.preventDefault(); toggleMute();
  }
  if (event.code === 'Tab' && game.draft.active && !paused && !adBlocked) {
    event.preventDefault();
    if (selectedSlot >= 0) return;
    const focusables = cardButtons.concat(reroll.disabled ? [] : [reroll], takeAll.hidden || takeAll.disabled ? [] : [takeAll]);
    const index = focusables.indexOf(document.activeElement as HTMLButtonElement);
    focusables[(index + (event.shiftKey ? focusables.length - 1 : 1) + focusables.length) % focusables.length].focus();
  }
  if (game.draft.active && !event.repeat && ['Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3'].includes(event.code)) {
    event.preventDefault(); chooseCard(Number(event.code.slice(-1)) - 1);
  }
});
document.addEventListener('pointerdown', () => { void sfx.unlock(); haptics.unlock(); });
function refreshMute(): void {
  muteButton.textContent = muted ? '♪×' : '♪';
  muteButton.setAttribute('aria-label', muted ? '소리 켜기' : '음소거'); muteButton.setAttribute('aria-pressed', String(muted));
}
function toggleMute(): void { muted = !muted; sfx.setMuted(muted); refreshMute(); }
muteButton.addEventListener('click', toggleMute); refreshMute();
let paused = false, hudTimer = 0, accumulator = 0, previousTime = 0;
const input = new Input(canvas, () => setPaused(!paused));
const view = createRenderer(canvas, ctx, game, input);
window.addEventListener('resize', view.resize); view.resize();
const debug = import.meta.env.DEV ? new BalanceDebug(game, () => !adBlocked && !initializing && selectedSlot < 0, resume => {
  input.clear(); accumulator = 0; previousTime = performance.now();
  if (resume) {
    overlayTitle.textContent = '잠시 정지'; overlayLabel.textContent = 'SYSTEM STANDBY';
    overlayDescription.textContent = '준비되면 전투를 계속하세요.'; resumeButton.textContent = '전투 계속하기 →';
    view.resetCamera(); setPaused(false);
  }
  refreshDraft(); updateHud();
}, () => metrics?.fps ?? 0) : null;

function setPaused(value: boolean): void {
  if (!value && (adBlocked || focusLost || document.hidden || initializing)) return;
  if (game.gameOver && !value) return;
  paused = value; input.clear(); accumulator = 0; previousTime = performance.now();
  haptics.setBlocked(value || adBlocked || focusLost || game.gameOver || initializing || document.hidden);
  overlay.hidden = !value;
  pauseButton.setAttribute('aria-pressed', String(value));
  pauseButton.setAttribute('aria-label', value ? '계속하기' : '일시정지');
  if (value) resumeButton.focus(); else canvas.focus({ preventScroll: true });
  refreshDraft();
  if (!value && game.draft.active) cardButtons[0].focus();
}
pauseButton.addEventListener('click', () => setPaused(!paused));
resumeButton.addEventListener('click', () => {
  if (adBlocked || initializing || defeatRemaining > 0) return;
  if (game.gameOver) {
    defeatRemaining = -1;
    document.body.classList.remove('game-ended'); overlay.classList.remove('is-gameover');
    defeatArt.hidden = runResults.hidden = true;
    game.reset(); view.resetCamera(); hudTimer = 0;
    shots = pickups = evolutions = waves = deposits = purchases = earnedAtHud = 0;
    overlayTitle.textContent = '잠시 정지'; overlayLabel.textContent = 'SYSTEM STANDBY';
    overlayDescription.textContent = '준비되면 전투를 계속하세요.'; resumeButton.textContent = '전투 계속하기 →';
  }
  setPaused(false); updateHud();
});

function beginDefeat(): void {
  defeatRemaining = 1.15;
  input.clear(); accumulator = 0;
  document.body.classList.add('game-ended'); overlay.classList.add('is-gameover');
  defeatArt.hidden = runResults.hidden = false;
  overlayTitle.textContent = '코어 붕괴'; overlayLabel.textContent = 'OUTPOST LOST';
  overlayDescription.textContent = '전력을 재정비하고, 다시 방어선을 세워보세요.';
  for (const enemy of game.enemies.items) if (enemy.active && enemy.kind === 'boss') {
    overlayDescription.textContent = `보스의 남은 체력 ${Math.ceil(enemy.hp / enemy.maxHp * 100)}%. 다음 출격에서 마무리하세요.`;
    break;
  }
  resultWave.textContent = `WAVE ${String(game.wave.number).padStart(2, '0')}`;
  resultTime.textContent = `${Math.floor(game.elapsed / 60)}:${String(Math.floor(game.elapsed % 60)).padStart(2, '0')}`;
  resultKills.textContent = game.kills.toLocaleString(); resultScrap.textContent = Math.floor(game.earned).toLocaleString();
  resumeButton.textContent = '다시 출격하기 →';
  sfx.defeat();
  setPaused(true); overlay.hidden = true;
  pauseButton.disabled = true;
}
window.addEventListener('blur', () => { focusLost = true; if (!game.gameOver) setPaused(true); syncActivity(); });
window.addEventListener('focus', () => { focusLost = nativeSuspended || document.hidden; syncActivity(); });
document.addEventListener('visibilitychange', () => {
  focusLost = nativeSuspended || document.hidden || !document.hasFocus();
  if (document.hidden && !game.gameOver) setPaused(true);
  syncActivity();
});

function updateHud(): void {
  document.body.classList.toggle('has-build', game.builtCount > 0);
  let focusPad = game.builtCount === 0 ? game.pads[0] : undefined;
  let nearest = 95;
  if (!focusPad) for (const pad of game.pads) {
    if (pad.unlockStage > game.expansionStage) continue;
    const distance = Math.hypot(pad.x - game.player.x, pad.y - game.player.y);
    if (distance < nearest) { focusPad = pad; nearest = distance; }
  }
  buildContext.hidden = !focusPad;
  if (focusPad) {
    const artIndex = focusPad.isTurret ? 8 + (focusPad.kind === 'gatling' ? 0 : focusPad.kind === 'tesla' ? 1 : focusPad.kind === 'cryo' ? 2 : 3) * 3 + (focusPad.level >= 6 ? 2 : focusPad.level >= 3 ? 1 : 0) : focusPad.kind === 'core' ? 1 : focusPad.kind === 'repair' ? 21 : focusPad.kind === 'collector' ? 20 : 0;
    const key = `${artIndex}`;
    if (key !== buildArtKey) {
      buildArtKey = key; buildArtCtx.clearRect(0, 0, 192, 192);
      workshopArt().draw(buildArtCtx, artIndex, 96, 104, 226);
    }
    const maxed = focusPad.level >= focusPad.limit && !(focusPad.kind === 'core' && game.coreHp < game.coreMax);
    buildName.textContent = `${focusPad.label} · Lv.${focusPad.level}`;
    buildCost.textContent = maxed ? 'MAX' : `◇ ${focusPad.paid}/${focusPad.cost}`;
    buildAction.textContent = maxed ? '최종 단계 완성' : focusPad.lockedUntilExit ? '발판에서 나갔다 다시 들어오세요' : focusPad.depositing ? '스크랩으로 조립 중' : '발판에 멈춰서 조립';
    buildFill.style.width = `${maxed ? 100 : focusPad.paid / focusPad.cost * 100}%`;
  }
  const percent = Math.max(0, Math.ceil(game.coreHp / game.coreMax * 100));
  healthText.textContent = `${percent}%`; healthFill.style.width = `${percent}%`;
  healthFill.style.background = percent < 30 ? '#e28b62' : iosApp ? '' : '#8fc7ad';
  killsText.textContent = String(game.kills).padStart(3, '0');
  timeText.textContent = `${String(Math.floor(game.elapsed / 60)).padStart(2, '0')}:${String(Math.floor(game.elapsed % 60)).padStart(2, '0')}`;
  walletText.textContent = String(game.wallet);
  if (game.earned > earnedAtHud) {
    walletPulseParity = !walletPulseParity;
    walletText.classList.toggle('intake-a', walletPulseParity);
    walletText.classList.toggle('intake-b', !walletPulseParity);
  }
  earnedAtHud = game.earned;
  let drones = 0; for (const drone of game.drones.items) if (drone.active) drones++;
  botsText.textContent = String(drones).padStart(2, '0');
  waveText.textContent = `WAVE ${String(game.wave.number).padStart(2, '0')}${game.wave.isBoss ? ' / BOSS' : ''}`;
  let alive = 0; for (const enemy of game.enemies.items) if (enemy.active) alive++;
  waveDetail.textContent = game.draft.active ? 'SELECT AN UPGRADE' : game.wave.phase === 'loot' ? 'COLLECT SCRAP' : game.wave.phase === 'countdown' ? `NEXT IN ${Math.ceil(game.wave.countdown)}s` : `HOSTILES ${alive + game.wave.count - game.wave.spawned}`;
  if (stressMode) { waveText.textContent = 'DEV · JUICE STRESS'; waveDetail.textContent = '100 HOSTILES / 320+ SHOTS'; }
  for (let i = 0; i < CARDS.length; i++) {
    const count = game.draft.stacks[i], card = CARDS[i], badge = perkBadges[i];
    badge.hidden = count === 0; badge.textContent = `${card.icon}${count > 1 ? ` ${count}` : ''}`;
    badge.title = `${card.name} ×${count}: ${card.description}`; badge.setAttribute('aria-label', badge.title);
  }
  comboText.textContent = game.fever > 0 ? `ϟ FEVER ${game.fever.toFixed(1)}s` : `${game.combo} / ${B.fever.comboCount}`;
  comboFill.style.width = `${game.fever > 0 ? game.fever / B.fever.duration * 100 : game.combo / B.fever.comboCount * 100}%`;
  document.body.classList.toggle('fever', game.fever > 0);
  toast.textContent = game.banner; toast.hidden = game.bannerTime <= 0 || paused;
  objective.textContent = game.builtCount === 0 ? '점선 발판에서 멈추면 자동 건설' : '스크랩을 모아 포탑을 진화시키고 드론을 고용하세요.';
  updateAdButtons();
}

function frame(now: number): void {
  const frameStarted = metrics ? performance.now() : 0;
  const actualDelta = Math.max(0, (now - previousTime) / 1000);
  const delta = Math.min(B.maxFrameDt, actualDelta); previousTime = now;
  if (selectedSlot >= 0 && !initializing && !adBlocked && !paused && !document.hidden) {
    selectionTime -= delta;
    if (selectionTime <= 1e-9) finishCardChoice();
  }
  if (!initializing && !adBlocked && !paused && !game.draft.active && (!qaScene || animatedQa)) {
    const stopped = game.hitStop > 0;
    game.hitStop = Math.max(0, game.hitStop - delta);
    const timeScale = game.evolutionSlow > 0 ? B.evolution.timeScale : 1;
    if (!stopped) game.evolutionSlow = Math.max(0, game.evolutionSlow - delta);
    accumulator += stopped ? 0 : delta * timeScale;
    while (accumulator >= B.fixedDt) {
      const coreBefore = game.coreHp;
      input.update(); game.update(B.fixedDt, input.x, input.y); stress?.update(); view.updateCamera(B.fixedDt);
      if (game.coreHp < coreBefore) haptics.pulse('damage');
      accumulator -= B.fixedDt;
      if (game.draft.active) { accumulator = 0; input.clear(); refreshDraft(); updateHud(); break; }
      if (game.gameOver) {
        beginDefeat(); updateHud(); break;
      }
      if (game.hitStop > 0) { accumulator = 0; break; }
    }
    hudTimer -= delta; if (hudTimer <= 0) { updateHud(); hudTimer = 0.1; }
  }
  if (defeatRemaining > 0 && !adBlocked && !focusLost && !document.hidden) {
    defeatRemaining = Math.max(0, defeatRemaining - delta);
    if (defeatRemaining === 0) {
      overlay.hidden = false; pauseButton.disabled = false;
      resumeButton.focus({ preventScroll: true }); void sdk.commercial();
    }
  }
  if (!paused && !adBlocked) {
    if(soundRevision!==game.craft.revision){soundRevision=game.craft.revision;weaponSoundCursor=0;}
    const last=game.craft.soundSerial;
    // Process boss destruction before routine effects can occupy the mixer's voices.
    for(let priority=0;priority<2;priority++)for(let serial=Math.max(weaponSoundCursor+1,last-game.craft.sounds.items.length+1);serial<=last;serial++){
      const event=game.craft.sounds.items[(serial-1)%game.craft.sounds.items.length];
      if(event.serial===serial&&(event.kind===CombatSound.bossExplosion)===(priority===0)){
        sfx.weapon(event.kind,event.value);
        if(event.kind===CombatSound.bossExplosion)haptics.pulse('boss');
      }
    }weaponSoundCursor=last;
    if (game.shotSerial !== shots) { sfx.shot(); shots = game.shotSerial; }
    if (game.pickupSerial !== pickups) { sfx.pickup(game.pickupPitch); pickups = game.pickupSerial; }
    if (game.evolutionSerial !== evolutions) { sfx.evolution(); haptics.pulse('evolution'); evolutions = game.evolutionSerial; }
    if (game.waveSerial !== waves) { sfx.wave(); waves = game.waveSerial; }
    if (game.depositSerial !== deposits) { sfx.buildTick(game.depositProgress); deposits = game.depositSerial; }
    if (game.purchases !== purchases) { sfx.buildComplete(); haptics.pulse('build'); purchases = game.purchases; }
  }
  syncActivity();
  sfx.music(!adBlocked && !initializing && !game.gameOver, game.wave.isBoss && game.wave.phase === 'combat', game.draft.active || paused);
  debug?.update(delta);
  view.render(paused, (qaScene && !animatedQa) || adBlocked || initializing || focusLost || document.hidden ? 0 : delta);
  if (import.meta.env.DEV && qaScene && !initializing && canvas.dataset.qaReady !== qaScene) {
    refreshDraft(); canvas.dataset.qaReady = qaScene;
  }
  if (metrics) {
    if (!initializing && !adBlocked && !paused && !game.draft.active && !game.gameOver && actualDelta > 0 && actualDelta < .1) {
      if (metrics.record(performance.now() - frameStarted, actualDelta * 1000)) {
        canvas.dataset.fps = metrics.fps.toFixed(1); canvas.dataset.frameCpuP95 = metrics.cpuP95.toFixed(2);
        canvas.dataset.frameIntervalP95 = metrics.intervalP95.toFixed(2);
        let enemies = 0, bullets = 0;
        for (const enemy of game.enemies.items) if (enemy.active) enemies++;
        for (const bullet of game.bullets.items) if (bullet.active) bullets++;
        canvas.dataset.enemies = String(enemies); canvas.dataset.bullets = String(bullets);
      }
    } else metrics.discardPartial();
  }
  requestAnimationFrame(frame);
}
async function boot(): Promise<void> {
  await initializeNativeShell(active => {
    nativeSuspended = !active;
    focusLost = !active || document.hidden;
    input.clear(); accumulator = 0; previousTime = performance.now();
    if (!active && !game.gameOver) setPaused(true);
    syncActivity();
  });
  const pokiBuild = !iosApp && import.meta.env.VITE_POKI_ENABLED === 'true';
  const api = pokiBuild ? await loadPokiSDK() : undefined;
  sdk = new PokiClient(iosApp ? 'offline' : pokiBuild ? 'poki' : import.meta.env.DEV ? 'mock' : 'offline', api, busy => {
    adBlocked = busy; input.clear(); accumulator = 0; previousTime = performance.now();
    adStatus.hidden = !busy;
    adStatus.textContent = sdk.mode === 'mock' ? 'DEV MOCK · AD FLOW · 1s' : 'AD BREAK';
    refreshDraft(); syncActivity();
  });
  const ready = await sdk.init(); initializing = false;
  platformStatus.textContent = iosApp ? '' : sdk.mode === 'mock' ? 'DEV MOCK ADS' : sdk.mode === 'offline' ? 'LOCAL BUILD · ADS OFF' : ready ? 'POKI SDK READY' : 'SDK UNAVAILABLE · ADS OFF';
  if (!ready) game.notify('SDK 연결 실패 · 광고 없이 플레이할 수 있습니다');
  updateHud(); syncActivity();
}
updateHud(); previousTime = performance.now(); requestAnimationFrame(frame); void boot();
