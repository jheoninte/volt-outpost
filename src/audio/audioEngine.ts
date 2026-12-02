import { BALANCE as B } from '../config/balance';

export const MUTE_STORAGE_KEY = 'volt-outpost.userMuted';
export type MuteStorage = Pick<Storage, 'getItem' | 'setItem'>;
function browserStorage(): MuteStorage | undefined {
  try { return globalThis.localStorage; } catch { return undefined; }
}

/** Also used by OfflineAudioContext QA so the measured mix uses the shipping graph. */
export function createAudioGraph(context: BaseAudioContext, silent: boolean, muffled = false) {
  const master = context.createGain(); master.gain.value = silent ? 0 : B.audio.masterGain;
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -16; compressor.knee.value = 6; compressor.ratio.value = 12;
  compressor.attack.value = .003; compressor.release.value = .18;
  const bgmBus = context.createGain(); bgmBus.gain.value = B.audio.musicGain;
  const sfxBus = context.createGain(); sfxBus.gain.value = B.audio.sfxGain;
  const filter = context.createBiquadFilter(); filter.type = 'lowpass'; filter.Q.value = .6;
  filter.frequency.value = muffled ? B.audio.draftLowpassHz : B.audio.openLowpassHz;
  bgmBus.connect(filter); filter.connect(compressor);
  sfxBus.connect(compressor); compressor.connect(master); master.connect(context.destination);
  return { master, bgmBus, sfxBus, filter };
}

/** One context and one compressor for the whole game. Only the BGM bus is filtered. */
export class AudioEngine {
  context: AudioContext | null = null;
  bgmBus: GainNode | null = null;
  sfxBus: GainNode | null = null;
  master: GainNode | null = null;
  filter: BiquadFilterNode | null = null;
  userMuted = false;
  systemMuted = false;
  private muffled = false;
  constructor(private readonly storage = browserStorage()) {
    try { this.userMuted = storage?.getItem(MUTE_STORAGE_KEY) === 'true'; } catch { /* Storage can be denied. */ }
  }
  get silent(): boolean { return this.userMuted || this.systemMuted; }
  async unlock(): Promise<void> {
    if (!this.context) {
      // Keep 20kHz filter headroom. Full-track PCM memory is separate from download size.
      const context = new AudioContext({ sampleRate: B.audio.sampleRate });
      this.context = context;
      const graph = createAudioGraph(context, this.silent, this.muffled);
      this.master = graph.master; this.bgmBus = graph.bgmBus; this.sfxBus = graph.sfxBus; this.filter = graph.filter;
    }
    // Called directly within pointerdown/keydown, including subsequent iOS interruptions.
    if (this.context.state !== 'running' && this.context.state !== 'closed') await this.context.resume();
  }
  setUserMuted(value: boolean): void {
    this.userMuted = value;
    try { this.storage?.setItem(MUTE_STORAGE_KEY, String(value)); } catch { /* Session mute still works. */ }
    this.syncVolume();
  }
  setSystemMuted(value: boolean): void {
    if (this.systemMuted === value) return;
    this.systemMuted = value; this.syncVolume();
  }
  private syncVolume(): void {
    if (!this.context || !this.master) return;
    const now = this.context.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.silent ? 0 : B.audio.masterGain, now);
  }
  setMuffled(value: boolean): void {
    if (value === this.muffled) return;
    this.muffled = value;
    if (!this.context || !this.filter) return;
    const now = this.context.currentTime, frequency = this.filter.frequency;
    if (typeof frequency.cancelAndHoldAtTime === 'function') frequency.cancelAndHoldAtTime(now);
    else { frequency.cancelScheduledValues(now); frequency.setValueAtTime(Math.max(1, frequency.value), now); }
    frequency.exponentialRampToValueAtTime(value ? B.audio.draftLowpassHz : B.audio.openLowpassHz,
      now + (value ? B.audio.filterCloseSeconds : B.audio.filterOpenSeconds));
  }
}
