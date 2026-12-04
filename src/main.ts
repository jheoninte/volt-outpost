import { CombatSound } from './systems/craft';
import { logEvent } from './analytics/analytics';
import './style.css';
import './ios-foundry.css';
import './typography.css';
import './campaign.css';
import { CAMPAIGN, segmentForWave, campaignWaveHint } from './config/campaign';
import { readProgress, writeProgress, freshProgress, completeStage, type CampaignProgress } from './systems/campaign';
import { CampaignShell, shellText } from './ui/campaignShell';
import { Commerce, type CommercePort } from './commerce/commerce';
import { CommerceShell } from './ui/commerceShell';
import { loadTypography, setTypography } from './core/typography';
import { t, LANGUAGES, getLocale, setLocale, initialLocale, saveLocale, padName, notice, type Locale } from './i18n/index';
import { translateStaticUi } from './i18n/ui';
setLocale(initialLocale()); setTypography(getLocale());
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
const platformQa = import.meta.env.DEV && new URLSearchParams(window.location.search).get('qa') === 'platform';
const campaignEnabled = !qaScene && !stressMode && !platformQa;
document.body.classList.toggle('campaign-mode', campaignEnabled);
type Screen = 'title' | 'home' | 'playing' | 'segment' | 'victory' | 'defeat';
let screen: Screen = campaignEnabled ? 'title' : 'playing';
let campaignQaFrozen = false;
document.body.dataset.screen = screen;
let progress: CampaignProgress = freshProgress();
let storageAvailable = true;
try { progress = readProgress(localStorage); } catch { storageAvailable = false; }
let activeStage = progress.selected;
let shell: CampaignShell;
let commerce: Commerce | null = null;
let commerceUi: CommerceShell;
let deploying = false, resultRewardClaimed = false;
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
  hapticsButton.textContent = `${t('vibration')} ${t(haptics.enabled ? 'on' : 'off')}`;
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
const CARD_METRICS: Record<string,string> = {storm:'15% · ϟ ×2',shatter:'❄ → ✹',pierce:'➜ +1',haste:'» +20%',range:'◎ +15%',chain:'ϟ +1',crit:'✦ +15%',scrap:'◇ +25%',magnet:'⊕ +40%',speed:'↗ +15%',multi:'⋔ +1',core:'♥ +20% · ✚ 40%'};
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
function systemBlocked(): boolean { return initializing || adBlocked || focusLost || nativeSuspended || document.hidden; }
function syncActivity(): void {
  const suspended = screen !== 'playing' || systemBlocked() || paused;
  if (suspended !== uiSuspended) {
    uiSuspended = suspended; document.body.classList.toggle('ui-paused', suspended);
  }
  const playing = screen === 'playing' && !systemBlocked() && !paused && !game.gameOver && !game.draft.active;
  sdk?.setPlaying(playing); sfx.setBlocked(screen !== 'playing' || systemBlocked() || (game.gameOver && defeatRemaining <= 0));
  haptics.setBlocked(screen !== 'playing' || systemBlocked() || paused || game.gameOver);
  let charge=0;for(const pad of game.pads)if(pad.charging)charge=Math.max(charge,pad.charge);
  sfx.setCombatPaused(screen !== 'playing'||paused||adBlocked||game.draft.active||game.gameOver||initializing,charge);
}
function updateAdButtons(): void {
  if (campaignEnabled) {
    reroll.disabled = screen !== 'playing' || !game.draft.active || game.draft.rerolls >= 1 || paused || adBlocked || selectedSlot >= 0;
    reroll.textContent = shellText('↻ 무료 리롤 · 1회', '↻ FREE REROLL · 1');
    takeAll.hidden = true;
    return;
  }
  const available = !!sdk?.ready && sdk.mode !== 'offline' && !adBlocked && !initializing && selectedSlot < 0;
  const suffix = (import.meta.env.DEV && sdk?.mode === 'mock') ? 'DEV MOCK' : t('ad');
  reroll.disabled = !available || game.draft.rerolls >= 1;
  reroll.textContent = `↻ ${t('reroll')} · ${suffix}`;
  takeAll.disabled = !available; takeAll.textContent = `✦ ${t('takeAll')} · ${suffix}`;
  scrapBoostButton.disabled = !available || game.scrapBoost > 0;
  scrapBoostButton.textContent = game.scrapBoost > 0 ? `◇ ×2  ${Math.ceil(game.scrapBoost)}s` : `◇ ×2 / 3:00 · ${suffix}`;
  shieldButton.disabled = !available; shieldButton.textContent = `✚ 100% + ${t('shield')} · ${suffix}`;
  shieldButton.hidden = game.gameOver || game.shieldUsed || game.coreHp / game.coreMax > B.ads.shieldThreshold;
}
function reportAd(result: AdResult): boolean {
  if (result === 'rewarded') return true;
  game.notify(result === 'cancelled' ? 'adCancelled' : 'adUnavailable'); return false;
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
  if (bossDraft && action === 'all') game.notify('takeAll');
  input.clear(); accumulator = 0; previousTime = performance.now(); refreshDraft(); updateHud();
}
reroll.addEventListener('click', () => {
  if (campaignEnabled) {
    if (reroll.disabled) return;
    game.rerollCards(); input.clear(); refreshDraft();
  } else void reward('reroll');
});
takeAll.addEventListener('click', () => { void reward('all'); });
scrapBoostButton.addEventListener('click', () => { void reward('scrap'); });
shieldButton.addEventListener('click', () => { void reward('shield'); });
function refreshDraft(): void {
  if (campaignEnabled && screen === 'playing' && game.draft.active && game.wave.number === CAMPAIGN.segmentEnds[2]) {
    finishOperation(); return;
  }
  const open = game.draft.active && screen === 'playing';
  document.body.classList.toggle('draft-open', open);
  draftModal.hidden = !open; draftModal.inert = paused || adBlocked;
  if (open && game.draft.revision !== draftRevision) {
    draftRevision = game.draft.revision;
    draftHeading.textContent = `${t('wave')} ${String(game.wave.number).padStart(2, '0')} · ${t('clear')}`;
    if (campaignEnabled) document.querySelector<HTMLElement>('.draft-subtitle')!.textContent = `${shellText('다음 공세', 'NEXT')}: ${campaignWaveHint(game.wave.number + 1, getLocale() !== 'ko')}`;
    takeAll.hidden = campaignEnabled || !game.wave.isBoss;
    for (let i = 0; i < 3; i++) {
      const card = CARDS[game.draft.choices[i]], rarity = RARITIES[card.rarity], button = cardButtons[i];
      button.className = `perk-card ${card.rarity}${selectedSlot === i ? " selected" : ""}`; button.disabled = selectedSlot >= 0;
      const metric = CARD_METRICS[card.id];
      const name = t(`card.${card.id}`), description = t(`desc.${card.id}`);
      button.innerHTML = `<span class="card-rarity">${t(card.rarity)}<small>${i + 1}</small></span><img class="card-art" src="${workshopArt().card(card.id)}" alt="" draggable="false"><strong>${name}</strong><span class="card-metric">${metric}</span><span class="card-description">${description}</span><span class="card-pick">${t('equip')} <b>＋</b></span>`;
      button.setAttribute('aria-label', `${i + 1}. ${name}. ${description}`);
    }
  }
  if (open && !draftWasOpen) { logEvent('wave_clear', { wave: game.wave.number }); input.clear(); accumulator = 0; draftModal.scrollTop = 0; cardButtons[0].focus({ preventScroll: true }); }
  draftWasOpen = open; updateAdButtons(); syncActivity();
}
function chooseCard(slot: number): void {
  if (screen !== 'playing' || paused || systemBlocked() || !game.draft.active || selectedSlot >= 0) return;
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
  refreshDraft(); updateHud(); if (!paused) canvas.focus({ preventScroll: true });
  if (campaignEnabled && (game.wave.number === 4 || game.wave.number === 7)) {
    saveCheckpoint(); showCampaignResult('segment');
  } else if (bossDraft && !campaignEnabled) void sdk.commercial();
}
window.addEventListener('keydown', event => {
  void sfx.unlock();
  if (document.querySelector('dialog[open]')) return;
  if (event.code === 'KeyM' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey &&
      !(event.target instanceof HTMLElement && (event.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)))) {
    event.preventDefault(); toggleMute();
  }
  if (screen === 'playing' && event.code === 'Tab' && game.draft.active && !paused && !systemBlocked()) {
    event.preventDefault();
    if (selectedSlot >= 0) return;
    const focusables = cardButtons.concat(reroll.disabled ? [] : [reroll], takeAll.hidden || takeAll.disabled ? [] : [takeAll]);
    const index = focusables.indexOf(document.activeElement as HTMLButtonElement);
    focusables[(index + (event.shiftKey ? focusables.length - 1 : 1) + focusables.length) % focusables.length].focus();
  }
  if (screen === 'playing' && game.draft.active && !event.repeat && ['Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3'].includes(event.code)) {
    event.preventDefault(); chooseCard(Number(event.code.slice(-1)) - 1);
  }
});
document.addEventListener('pointerdown', () => { void sfx.unlock(); haptics.unlock(); });
function refreshMute(): void {
  muteButton.textContent = muted ? '♪×' : '♪';
  muteButton.setAttribute('aria-label', t(muted ? 'unmute' : 'mute')); muteButton.setAttribute('aria-pressed', String(muted));
  shell?.setSound(muted);
}
function toggleMute(): void { muted = !muted; sfx.setMuted(muted); commerce?.setMuted(muted); refreshMute(); }
muteButton.addEventListener('click', toggleMute); refreshMute();
let paused = false, hudTimer = 0, accumulator = 0, previousTime = 0;
const input = new Input(canvas, () => setPaused(!paused));
const view = createRenderer(canvas, ctx, game, input);
window.addEventListener('resize', view.resize); view.resize();
const debug = import.meta.env.DEV ? new BalanceDebug(game, () => !adBlocked && !initializing && selectedSlot < 0, resume => {
  input.clear(); accumulator = 0; previousTime = performance.now();
  if (resume) {
    overlayTitle.textContent = t('paused'); overlayLabel.textContent = t('pause');
    overlayDescription.textContent = t('pauseDesc'); resumeButton.textContent = `${t('resume')} →`;
    view.resetCamera(); setPaused(false);
  }
  refreshDraft(); updateHud();
}, () => metrics?.fps ?? 0) : null;

function setPaused(value: boolean): void {
  if (screen !== 'playing') { input.clear(); return; }
  if (!value && systemBlocked()) return;
  if (game.gameOver && !value) return;
  paused = value; refreshOverlayText(); input.clear(); accumulator = 0; previousTime = performance.now();
  haptics.setBlocked(value || adBlocked || focusLost || game.gameOver || initializing || document.hidden);
  overlay.hidden = !value;
  pauseButton.setAttribute('aria-pressed', String(value));
  pauseButton.setAttribute('aria-label', t(value ? 'resume' : 'pause'));
  if (value) resumeButton.focus(); else canvas.focus({ preventScroll: true });
  refreshDraft();
  if (!value && game.draft.active) cardButtons[0].focus({ preventScroll: true });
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
    overlayTitle.textContent = t('paused'); overlayLabel.textContent = t('pause');
    overlayDescription.textContent = t('pauseDesc'); resumeButton.textContent = `${t('resume')} →`;
  }
  setPaused(false); updateHud();
});

function beginDefeat(): void {
  if (campaignEnabled) {
    input.clear(); accumulator = 0; sfx.defeat(); showCampaignResult('defeat'); return;
  }
  defeatRemaining = 1.15;
  input.clear(); accumulator = 0;
  document.body.classList.add('game-ended'); overlay.classList.add('is-gameover');
  defeatArt.hidden = runResults.hidden = false;
  overlayTitle.textContent = t('lost'); overlayLabel.textContent = t('lost');
  overlayDescription.textContent = t('lostDesc');
  for (const enemy of game.enemies.items) if (enemy.active && enemy.kind === 'boss') {
    overlayDescription.textContent = t('bossLeft', {n:Math.ceil(enemy.hp / enemy.maxHp * 100)});
    break;
  }
  resultWave.textContent = `${t('wave')} ${String(game.wave.number).padStart(2, '0')}`;
  resultTime.textContent = `${Math.floor(game.elapsed / 60)}:${String(Math.floor(game.elapsed % 60)).padStart(2, '0')}`;
  resultKills.textContent = game.kills.toLocaleString(); resultScrap.textContent = Math.floor(game.earned).toLocaleString();
  resumeButton.textContent = `${t('retry')} →`;
  sfx.defeat();
  setPaused(true); overlay.hidden = true;
  pauseButton.disabled = true;
}
window.addEventListener('blur', () => { focusLost = true; if (!game.gameOver) setPaused(true); syncActivity(); });
window.addEventListener('focus', () => { focusLost = nativeSuspended || document.hidden; syncActivity(); if (!commerce?.busy) void commerce?.refreshEntitlements(); });
document.addEventListener('visibilitychange', () => {
  focusLost = nativeSuspended || document.hidden || !document.hasFocus();
  if (document.hidden && !game.gameOver) setPaused(true);
  syncActivity();
});

function updateHud(): void {
  if (campaignEnabled) {
    const stageProgress = document.querySelector<HTMLElement>('#stage-progress');
    if (stageProgress) {
      const boost = Math.ceil(game.scrapBoost);
      stageProgress.textContent = `${shellText('작전','OP')} ${String(activeStage + 1).padStart(2,'0')} · ${shellText('구간','SECTOR')} ${segmentForWave(game.wave.number) + 1} / 3${boost > 0 ? ` · ${shellText('보급','SCRAP')} ×2 ${Math.floor(boost / 60)}:${String(boost % 60).padStart(2,'0')}` : ''}`;
    }
  }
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
    buildName.textContent = `${padName(focusPad.label)} · ${t('level')}${focusPad.level}`;
    buildCost.textContent = maxed ? t('max') : `◇ ${focusPad.paid}/${focusPad.cost}`;
    buildAction.textContent = t(maxed ? 'fullyUpgraded' : focusPad.lockedUntilExit ? 'reenter' : focusPad.depositing ? 'assembling' : 'standStill');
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
  waveText.textContent = `${t('wave')} ${String(game.wave.number).padStart(2, '0')}${game.wave.isBoss ? ` / ${t('boss')}` : ''}`;
  let alive = 0; for (const enemy of game.enemies.items) if (enemy.active) alive++;
  waveDetail.textContent = game.draft.active ? t('selectUpgrade') : game.wave.phase === 'loot' ? t('collect') : game.wave.phase === 'countdown' ? t('nextIn',{n:Math.ceil(game.wave.countdown)}) : t('hostiles',{n:alive + game.wave.count - game.wave.spawned});
  if (campaignEnabled && !game.draft.active && game.wave.phase === 'combat') {
    if (game.player.interceptTarget >= 0) waveDetail.textContent = shellText('EMP 저지 사격', 'EMP INTERCEPT');
    else if (game.wave.nextPacketSeconds >= 4 && alive <= 3) waveDetail.textContent = shellText(`다음 공세 ${Math.ceil(game.wave.nextPacketSeconds)}초`, `NEXT PUSH ${Math.ceil(game.wave.nextPacketSeconds)}s`);
  }
  if (stressMode) { waveText.textContent = 'DEV · JUICE STRESS'; waveDetail.textContent = '100 HOSTILES / 320+ SHOTS'; }
  for (let i = 0; i < CARDS.length; i++) {
    const count = game.draft.stacks[i], card = CARDS[i], badge = perkBadges[i];
    badge.hidden = count === 0; badge.textContent = `${card.icon}${count > 1 ? ` ${count}` : ''}`;
    badge.title = `${t(`card.${card.id}`)} ×${count}: ${t(`desc.${card.id}`)}`; badge.setAttribute('aria-label', badge.title);
  }
  comboText.textContent = game.fever > 0 ? `ϟ ${t('fever')} ${game.fever.toFixed(1)}` : `${game.combo} / ${B.fever.comboCount}`;
  comboFill.style.width = `${game.fever > 0 ? game.fever / B.fever.duration * 100 : game.combo / B.fever.comboCount * 100}%`;
  document.body.classList.toggle('fever', game.fever > 0);
  toast.textContent = notice(game.banner); toast.hidden = game.bannerTime <= 0 || paused;
  objective.textContent = t(game.builtCount === 0 ? 'objective' : 'objective2');
  updateAdButtons();
}

function frame(now: number): void {
  const frameStarted = metrics ? performance.now() : 0;
  const actualDelta = Math.max(0, (now - previousTime) / 1000);
  const delta = Math.min(B.maxFrameDt, actualDelta); previousTime = now;
  if (screen === 'playing' && !campaignQaFrozen && selectedSlot >= 0 && !systemBlocked() && !paused) {
    selectionTime -= delta;
    if (selectionTime <= 1e-9) finishCardChoice();
  }
  if (screen === 'playing' && !campaignQaFrozen && !systemBlocked() && !paused && !game.draft.active && (!qaScene || animatedQa)) {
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
  if (screen === 'playing' && !paused && !adBlocked) {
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
  sfx.music(screen === 'playing' && !systemBlocked() && !game.gameOver, game.wave.isBoss && game.wave.phase === 'combat', game.draft.active || paused);
  debug?.update(delta);
  if (screen === 'playing' || screen === 'segment' || screen === 'victory' || screen === 'defeat') view.render(paused || screen !== 'playing', campaignQaFrozen || screen !== 'playing' || (qaScene && !animatedQa) || adBlocked || initializing || focusLost || document.hidden ? 0 : delta);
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
  shell.boot(15, shellText('현장 장비 준비 중', 'Preparing field equipment'));
  await Promise.allSettled(Array.from(document.querySelectorAll<HTMLImageElement>('#title-screen img'), image => image.decode()));
  shell.boot(45, shellText('기지 시스템 연결 중', 'Connecting base systems'));
  await loadTypography();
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
    adStatus.textContent = (import.meta.env.DEV && sdk.mode === 'mock') ? 'DEV MOCK · AD FLOW · 1s' : t('adBreak');
    refreshDraft(); syncActivity();
  });
  const ready = await sdk.init(); initializing = false;
  shell.boot(100, shellText('출격 준비 완료', 'Ready to deploy'));
  platformStatus.textContent = iosApp ? '' : (import.meta.env.DEV && sdk.mode === 'mock') ? 'DEV MOCK ADS' : sdk.mode === 'offline' ? t('offline') : ready ? t('sdkReady') : t('sdkUnavailable');
  if (!ready) game.notify('sdkUnavailable');
  updateHud(); syncActivity();
  if (campaignEnabled) {
    // Briefly retain the completed loading state; no extra title-screen tap.
    await new Promise(resolve => setTimeout(resolve, 450));
    showHome();
    if (iosApp && isNativeApp) {
      // Native SDKs are lazy and never requested by the web/Poki edition.
      void import('./commerce/nativePort').then(async ({ createNativePort }) => {
        await connectCommerce(await createNativePort());
      }).catch(() => { /* Offline/native setup failures never block a free operation. */ });
    }
  }
}
function refreshOverlayText(): void {
  overlayTitle.textContent = t(game.gameOver ? 'lost' : 'paused');
  overlayLabel.textContent = t(game.gameOver ? 'lost' : 'pause');
  overlayDescription.textContent = t(game.gameOver ? 'lostDesc' : 'pauseDesc');
  if (game.gameOver) for (const enemy of game.enemies.items) if (enemy.active && enemy.kind === 'boss') {
    overlayDescription.textContent = t('bossLeft',{n:Math.ceil(enemy.hp/enemy.maxHp*100)}); break;
  }
  resumeButton.textContent = `${t(game.gameOver ? 'retry' : 'resume')} →`;
  resultWave.textContent = `${t('wave')} ${String(game.wave.number).padStart(2,'0')}`;
}
function refreshLocalizedUi(): void {
  translateStaticUi(); refreshOverlayText(); refreshMute(); refreshHaptics();
  pauseButton.setAttribute('aria-label',t(paused ? 'resume' : 'pause'));
  const languageButton = document.querySelector<HTMLButtonElement>('#language')!;
  languageButton.setAttribute('aria-label',t('language'));
  document.querySelector('#language-code')!.textContent = getLocale().startsWith('zh') ? (getLocale()==='zh-Hans'?'简':'繁') : getLocale().toUpperCase();
  document.querySelectorAll<HTMLButtonElement>('#language-options button').forEach(button => { button.setAttribute('aria-pressed',String(button.dataset.locale===getLocale())); });
  draftRevision = -1; refreshDraft(); updateHud();
  adStatus.textContent = (import.meta.env.DEV && sdk?.mode === 'mock') ? 'DEV MOCK · AD FLOW · 1s' : t('adBreak');
  if (!iosApp) platformStatus.textContent = !sdk ? t('connecting') : (import.meta.env.DEV && sdk.mode === 'mock') ? 'DEV MOCK ADS' : t(sdk.mode === 'offline' ? 'offline' : sdk.ready ? 'sdkReady' : 'sdkUnavailable');
  document.querySelector('#pause-home')!.textContent = shellText('홈으로 · 구간 시작부터 재개', 'Home · Restart this sector on return');
  if (screen === 'home') shell.showHome(progress, storageAvailable);
  refreshCommerce();
}
function setupLanguageMenu(): void {
  const dialog = document.querySelector<HTMLDialogElement>('#language-dialog')!;
  const trigger = document.querySelector<HTMLButtonElement>('#language')!;
  const settingsTrigger = document.querySelector<HTMLButtonElement>('#language-settings')!;
  const list = document.querySelector<HTMLElement>('#language-options')!;
  let wasPaused = false, interrupted = false, opener = trigger;
  for (const [locale, name] of LANGUAGES) {
    const button = document.createElement('button'); button.type = 'button';
    button.lang = locale; button.dataset.locale = locale; button.textContent = name;
    button.addEventListener('click', () => {
      setLocale(locale); saveLocale(locale); setTypography(locale); refreshLocalizedUi();
      void loadTypography();
    });
    list.append(button);
  }
  function open(button: HTMLButtonElement): void {
    if (adBlocked || initializing || defeatRemaining > 0 || dialog.open) return;
    opener = button;
    wasPaused = paused; interrupted = false; setPaused(true); dialog.showModal();
    list.querySelector<HTMLButtonElement>(`[data-locale="${getLocale()}"]`)!.focus({preventScroll:true});
  }
  trigger.addEventListener('click',() => open(trigger));
  settingsTrigger.addEventListener('click',() => open(settingsTrigger));
  function close(): void {
    if (!dialog.open) return;
    dialog.close();
    if (screen === 'home') {
      document.querySelector<HTMLButtonElement>('#home-settings')!.focus({ preventScroll: true });
      return;
    }
    if (!wasPaused && !interrupted && !focusLost && !document.hidden && !game.gameOver) setPaused(false);
    else (paused ? settingsTrigger : opener).focus({preventScroll:true});
  }
  document.querySelector('#language-close')!.addEventListener('click',close);
  dialog.addEventListener('cancel',event => { event.preventDefault(); close(); });
  window.addEventListener('blur',() => { if (dialog.open) interrupted = true; });
  document.addEventListener('visibilitychange',() => { if (dialog.open && document.hidden) interrupted = true; });
}
function persistProgress(): void {
  try { storageAvailable = writeProgress(localStorage, progress); } catch { storageAvailable = false; }
}
function changeScreen(next: Screen): void {
  screen = next; document.body.dataset.screen = next;
  input.clear(); accumulator = 0; previousTime = performance.now();
  canvas.inert = next !== 'playing';
  overlay.hidden = true; draftModal.hidden = true;
  document.body.classList.remove('draft-open', 'game-ended');
  if (next === 'playing' && systemBlocked()) setPaused(true);
  else syncActivity();
}
function showHome(): void {
  paused = false; selectedSlot = -1; defeatRemaining = -1;
  draftModal.classList.remove('draft-choosing');
  changeScreen('home');
  shell.showHome(progress, storageAvailable);
  document.querySelector<HTMLButtonElement>('#home-start')!.focus({ preventScroll: true });
}
function saveCheckpoint(): void {
  progress.checkpoint = { stage: activeStage, state: game.checkpoint() };
  persistProgress();
}
function resetPresentation(): void {
  paused = false; selectedSlot = -1; selectedRevision = -1; selectionTime = 0; defeatRemaining = -1;
  shots = pickups = evolutions = waves = deposits = purchases = earnedAtHud = 0;
  soundRevision = game.craft.revision; weaponSoundCursor = 0;
  draftRevision = -1; draftWasOpen = false;
  pauseButton.disabled = false;
  overlay.classList.remove('is-gameover'); draftModal.classList.remove('draft-choosing');
  view.resetCamera(); hudTimer = 0;
}
function startOperation(): void { void deployOperation(); }
async function deployOperation(): Promise<void> {
  if (initializing || adBlocked || deploying) return;
  const cp = progress.checkpoint;
  if (cp && cp.stage !== progress.selected && !window.confirm(shellText('다른 작전을 시작하면 저장된 작전의 기지가 초기화됩니다. 시작할까요?', 'Starting another operation replaces your saved base. Continue?'))) return;
  deploying = true;
  try {
    if (progress.pendingCommercial && (!cp || cp.stage !== progress.selected)) {
      // Persist consumption before presenting. Home/reload cannot create a
      // duplicate break, and a no-fill never holds progression hostage.
      if (commerce?.supported && systemBlocked()) return;
      progress.pendingCommercial = false; persistProgress();
      if (commerce?.supported) await commerce.commercial();
    }
  activeStage = progress.selected; game.campaignStage = activeStage;
  if (cp && cp.stage === activeStage) game.restoreCheckpoint(cp.state);
  else {
    game.reset(); game.wave.powerMultiplier = 1 + activeStage * B.campaign.stagePowerStep;
    if (progress.nextScrapBoost) { game.scrapBoost = B.ads.scrapBoostSeconds; progress.nextScrapBoost = false; }
    saveCheckpoint();
  }
  resetPresentation(); shell.hide(); changeScreen('playing');
  refreshDraft(); updateHud(); if (!paused) canvas.focus({ preventScroll: true });
  } finally { deploying = false; }
}
function retrySector(): void {
  if (progress.checkpoint?.stage !== activeStage) return;
  game.restoreCheckpoint(progress.checkpoint.state); resetPresentation();
  shell.hide(); changeScreen('playing'); refreshDraft(); updateHud(); if (!paused) canvas.focus({ preventScroll: true });
}
function finishOperation(): void {
  // Changing screen before drawing the result makes repeated frame/UI refreshes idempotent.
  if (screen !== 'playing') return;
  game.draft.active = false;
  completeStage(progress, activeStage, game.coreHp / game.coreMax * 100);
  persistProgress(); showCampaignResult('victory');
}
function showCampaignResult(kind: 'segment' | 'victory' | 'defeat'): void {
  changeScreen(kind); paused = false;
  resultRewardClaimed = false;
  const nextStage = activeStage + 1;
  const threatNames = { normal: '일반 적', runner: '러너', shielded: '방패병', tank: '중장갑', disruptor: 'EMP', splitter: '분열체', boss: '보스' };
  let bossRemaining: number | undefined;
  if (kind === 'defeat') for (const enemy of game.enemies.items) if (enemy.active && enemy.kind === 'boss') { bossRemaining = Math.ceil(enemy.hp / enemy.maxHp * 100 - 1e-9); break; }
  shell.showResult({ kind, segment: segmentForWave(game.wave.number), stage: activeStage,
    lastThreat: game.lastCoreThreat ? shellText(threatNames[game.lastCoreThreat], game.lastCoreThreat.toUpperCase()) : undefined, bossRemaining,
    health: game.coreHp / game.coreMax * 100, time: game.elapsed, kills: game.kills, saved: storageAvailable,
    primary: kind === 'segment' ? shellText('다음 구간으로 →', 'NEXT SECTOR →') : kind === 'defeat' ? shellText('구간 재도전 →', 'RETRY SECTOR →') : nextStage < CAMPAIGN.stages.length ? shellText('다음 스테이지 →', 'NEXT OPERATION →') : shellText('홈으로 돌아가기 →', 'RETURN HOME →'),
    action: () => {
      if (screen !== kind) return;
      if (kind === 'defeat') retrySector();
      else if (kind === 'victory') {
        if (nextStage >= CAMPAIGN.stages.length) { showHome(); return; }
        progress.selected = nextStage; persistProgress(); startOperation();
      } else {
        shell.hide(); changeScreen('playing'); refreshDraft(); updateHud(); if (!paused) canvas.focus({ preventScroll: true });
      }
    },
  });
  refreshCommerce();
  syncActivity();
}
function refreshCommerce(): void {
  commerceUi?.refresh();
  const button = document.querySelector<HTMLButtonElement>('#campaign-reward');
  if (!button) return;
  button.hidden = !commerce?.supported || !commerce.adsReady || (screen !== 'segment' && screen !== 'victory');
  button.disabled = !!commerce?.busy || resultRewardClaimed || (screen === 'victory' && progress.nextScrapBoost);
  button.textContent = resultRewardClaimed || (screen === 'victory' && progress.nextScrapBoost) ? shellText('보급 확보 · 스크랩 ×2 / 3분', 'BONUS SECURED · SCRAP ×2 / 3 MIN') : screen === 'victory' ? shellText('보상 광고 · 다음 작전 스크랩 ×2 / 3분', 'WATCH AD · NEXT OPERATION SCRAP ×2 / 3 MIN') : shellText('보상 광고 · 다음 구간 스크랩 ×2 / 3분', 'WATCH AD · NEXT SECTOR SCRAP ×2 / 3 MIN');
  document.querySelector<HTMLButtonElement>('#home-start')!.disabled = !!commerce?.busy;
  document.querySelector<HTMLButtonElement>('#campaign-continue')!.disabled = !!commerce?.busy;
  document.querySelector<HTMLButtonElement>('#campaign-home')!.disabled = !!commerce?.busy;
}
async function connectCommerce(port: CommercePort | null): Promise<void> {
  commerce = new Commerce(port, refreshCommerce, busy => {
    adBlocked = busy; input.clear(); accumulator = 0; previousTime = performance.now();
    refreshDraft(); syncActivity();
  }, () => !focusLost && !nativeSuspended && !document.hidden);
  commerce.setMuted(muted); refreshCommerce(); await commerce.initialize();
}
async function campaignReward(): Promise<void> {
  if (!commerce || resultRewardClaimed || (screen !== 'segment' && screen !== 'victory') || (screen === 'victory' && progress.nextScrapBoost)) return;
  const resultScreen = screen;
  if (!await commerce.reward()) return;
  if (screen !== resultScreen) return;
  resultRewardClaimed = true;
  if (screen === 'victory') progress.nextScrapBoost = true;
  else if (progress.checkpoint) {
    game.scrapBoost = B.ads.scrapBoostSeconds;
    progress.checkpoint.state.values.scrapBoost = game.scrapBoost;
  }
  persistProgress(); refreshCommerce();
}
shell = new CampaignShell({ start: startOperation, home: showHome, mute: toggleMute,
  language: () => document.querySelector<HTMLButtonElement>('#language')!.click(),
  select: stage => { progress.selected = stage; persistProgress(); shell.showHome(progress, storageAvailable); },
});
shell.setSound(muted);
commerceUi = new CommerceShell(() => commerce, () => { void campaignReward(); });
refreshCommerce();
if (!campaignEnabled) shell.hide();
else {
  canvas.inert = true;
  document.querySelector<HTMLElement>('#stage-progress')!.hidden = false;
  document.querySelectorAll<HTMLElement>('.draft-actions').forEach(node => { node.hidden = false; });
}
document.querySelector('#pause-home')!.addEventListener('click', () => { if (campaignEnabled && screen === 'playing' && !adBlocked) showHome(); });
if (import.meta.env.DEV) {
  // Development-only transition probes; this branch is removed from release bundles.
  Object.assign(window, { __campaignQa: { game, progress, state: () => screen, refresh: () => { refreshDraft(); updateHud(); }, defeat: beginDefeat, commerce: connectCommerce, freeze: (value: boolean) => { campaignQaFrozen = value; input.clear(); accumulator = 0; } } });
}
setupLanguageMenu(); refreshLocalizedUi();
updateHud(); previousTime = performance.now(); requestAnimationFrame(frame); void boot();
