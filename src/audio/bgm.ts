import { BALANCE as B } from '../config/balance';

export type MusicReport = (state: string, track: string, cutoff: number) => void;
export type BgmLoader = (context: AudioContext, url: string) => Promise<AudioBuffer>;
type Voice = { buffer: AudioBuffer | null; source: AudioBufferSourceNode | null; gain: GainNode | null; offset: number; startedAt: number };
const URLS = ['./audio/bgm-main.mp3', './audio/bgm-boss.mp3'];
async function loadBuffer(context: AudioContext, url: string): Promise<AudioBuffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return context.decodeAudioData(await response.arrayBuffer());
}

/** Two reusable decoded buffers; sources are recreated only after output was stopped. */
export class Bgm {
  private readonly voices: Voice[] = [
    { buffer: null, source: null, gain: null, offset: 0, startedAt: 0 },
    { buffer: null, source: null, gain: null, offset: 0, startedAt: 0 },
  ];
  private context: AudioContext | null = null;
  private active = false;
  private boss = false;
  private muffled = false;
  private blocked = false;
  private selected = 0;
  private loaded = false;
  ready: Promise<void> = Promise.resolve();
  constructor(private readonly report?: MusicReport, private readonly load: BgmLoader = loadBuffer) {}
  attach(context: AudioContext, bus: AudioNode): void {
    if (this.context) return;
    this.context = context;
    this.ready = Promise.all(this.voices.map(async (voice, i) => {
      voice.gain = context.createGain(); voice.gain.gain.value = 0; voice.gain.connect(bus);
      try {
        voice.buffer = await this.load(context, URLS[i]);
        if (!(voice.buffer.duration > 0)) throw new Error('Empty audio buffer');
      } catch (error) {
        voice.buffer = null;
        console.warn(`[VOLT audio] BGM unavailable: ${URLS[i]}`, error);
      }
      this.sync();
    })).then(() => { this.loaded = true; this.sync(); });
    this.emit('loading');
  }
  setState(active: boolean, boss: boolean, muffled: boolean): void {
    if (active === this.active && boss === this.boss && muffled === this.muffled) return;
    this.active = active; this.boss = boss; this.muffled = muffled; this.sync();
  }
  setBlocked(value: boolean): void { if (value !== this.blocked) { this.blocked = value; this.sync(); } }
  retry(): void { this.sync(); }
  private fade(voice: Voice, target: number, immediate = false): void {
    if (!this.context || !voice.gain) return;
    const now = this.context.currentTime, gain = voice.gain.gain;
    if (typeof gain.cancelAndHoldAtTime === 'function') gain.cancelAndHoldAtTime(now);
    else { gain.cancelScheduledValues(now); gain.setValueAtTime(gain.value, now); }
    if (immediate) gain.setValueAtTime(target, now);
    else gain.linearRampToValueAtTime(target, now + B.audio.musicCrossfadeSeconds);
  }
  private sync(): void {
    const context = this.context;
    if (!context) return;
    if (!this.active || this.blocked || context.state !== 'running') {
      for (const voice of this.voices) if (voice.source) {
        voice.offset = (voice.offset + Math.max(0, context.currentTime - voice.startedAt)) % voice.buffer!.duration;
        voice.source.stop(); voice.source.disconnect(); voice.source = null; this.fade(voice, 0, true);
      }
      this.emit('paused'); return;
    }
    const desired = this.boss ? 1 : 0;
    // A missing boss track keeps the main loop playing, and vice versa.
    const next = this.voices[desired].buffer ? desired : this.voices[1-desired].buffer ? 1-desired : desired;
    let started = false;
    for (const voice of this.voices) if (voice.buffer && !voice.source) {
      const source = context.createBufferSource(); source.buffer = voice.buffer; source.loop = true;
      source.connect(voice.gain!); voice.startedAt = context.currentTime;
      source.start(0, voice.offset); voice.source = source; started = true;
    }
    if (next !== this.selected || started) {
      this.selected = next;
      for (let i = 0; i < this.voices.length; i++) this.fade(this.voices[i], i === next ? 1 : 0);
    }
    this.emit(this.voices[next].source ? 'playing' : this.loaded ? 'unavailable' : 'loading');
  }
  private emit(state: string): void {
    this.report?.(state, this.selected ? 'boss' : 'main', this.muffled ? B.audio.draftLowpassHz : B.audio.openLowpassHz);
  }
}
