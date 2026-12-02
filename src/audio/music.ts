import { BALANCE as B } from '../config/balance';

type Voice = { audio: HTMLAudioElement; gain: GainNode; source: MediaElementAudioSourceNode };
export type MusicReport = (state: string, track: string, cutoff: number) => void;

function browserAudio(): HTMLAudioElement {
  const audio = new Audio(); audio.hidden = true; document.body.append(audio); return audio;
}

/** Stream two user tracks rather than decoding six minutes into large PCM buffers. */
export class Music {
  private readonly voices: Voice[] = [];
  private context: AudioContext | null = null;
  private filter: BiquadFilterNode | null = null;
  private selected = 0;
  private active = false;
  private boss = false;
  private draft = false;
  private blocked = false;
  private revision = 0;
  private pauseTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly urls = ['audio/main.m4a', 'audio/boss.m4a'];

  constructor(private readonly report?: MusicReport, private readonly createAudio = browserAudio) {}

  attach(context: AudioContext, destination: AudioNode): void {
    if (this.context) return;
    this.context = context;
    this.selected = this.boss ? 1 : 0;
    this.filter = context.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.Q.value = .6;
    this.filter.frequency.value = this.draft ? B.audio.draftLowpassHz : B.audio.openLowpassHz;
    const bus = context.createGain(); bus.gain.value = B.audio.musicGain;
    this.filter.connect(bus); bus.connect(destination);
    for (const url of this.urls) {
      const index = this.voices.length;
      const audio = this.createAudio(); audio.src = url; audio.preload = 'none'; audio.loop = true;
      audio.setAttribute('playsinline', '');
      audio.setAttribute('data-bgm-track', index === 1 ? 'boss' : 'main');
      const source = context.createMediaElementSource(audio), gain = context.createGain();
      gain.gain.value = 0; source.connect(gain); gain.connect(this.filter);
      audio.addEventListener('error', () => { if (index === this.selected) this.emit('unavailable'); });
      this.voices.push({ audio, gain, source });
    }
    // Prime both elements inside the first user gesture, silently. Later boss switches
    // then reuse elements already authorized by iOS/Safari autoplay policies.
    for (let i = 0; i < this.voices.length; i++) {
      const voice = this.voices[i];
      void voice.audio.play().then(() => {
        if (i !== this.selected || !this.active || this.blocked) voice.audio.pause();
        else this.fade(voice.gain, 1);
        if (i === this.selected) this.emit(this.active && !this.blocked ? 'playing' : 'paused');
      }).catch(() => { if (i === this.selected) this.emit('gesture-required'); });
    }
  }

  setState(active: boolean, boss: boolean, draft: boolean): void {
    const changed = active !== this.active || boss !== this.boss;
    const filterChanged = draft !== this.draft;
    this.active = active; this.boss = boss; this.draft = draft;
    if (filterChanged && this.context && this.filter) {
      const now = this.context.currentTime, frequency = this.filter.frequency;
      frequency.cancelScheduledValues(now); frequency.setValueAtTime(frequency.value, now);
      frequency.exponentialRampToValueAtTime(draft ? B.audio.draftLowpassHz : B.audio.openLowpassHz, now + B.audio.filterTransitionSeconds);
      this.emit(this.active && !this.blocked ? 'playing' : 'paused');
    }
    if (changed) this.sync();
  }

  setBlocked(value: boolean): void {
    if (value === this.blocked) return;
    this.blocked = value; this.sync();
  }

  /** Called from subsequent user gestures if the browser rejected a previous play. */
  retry(): void {
    if (this.active && !this.blocked && this.voices[this.selected]?.audio.paused) this.sync();
  }

  private fade(gain: GainNode, target: number, immediate = false): void {
    if (!this.context) return;
    const now = this.context.currentTime;
    gain.gain.cancelScheduledValues(now);
    if (immediate) gain.gain.setValueAtTime(target, now);
    else { gain.gain.setValueAtTime(gain.gain.value, now); gain.gain.linearRampToValueAtTime(target, now + B.audio.musicCrossfadeSeconds); }
  }

  private sync(): void {
    if (!this.context || this.voices.length !== 2) return;
    if (this.pauseTimer) clearTimeout(this.pauseTimer);
    const revision = ++this.revision;
    if (!this.active || this.blocked) {
      for (const voice of this.voices) { this.fade(voice.gain, 0, true); voice.audio.pause(); }
      this.emit('paused'); return;
    }
    const next = this.boss ? 1 : 0, old = this.selected, voice = this.voices[next];
    this.selected = next;
    if (next !== old && next === 1) { try { voice.audio.currentTime = 0; } catch { /* Metadata may still be loading. */ } }
    this.emit('loading');
    void voice.audio.play().then(() => {
      if (revision !== this.revision || !this.active || this.blocked) return;
      this.fade(voice.gain, 1);
      if (next !== old) {
        this.fade(this.voices[old].gain, 0);
        this.pauseTimer = setTimeout(() => { if (revision === this.revision) this.voices[old].audio.pause(); }, B.audio.musicCrossfadeSeconds * 1000);
      }
      this.emit('playing');
    }).catch(() => { if (revision === this.revision) this.emit('gesture-required'); });
  }

  private emit(state: string): void {
    this.report?.(state, this.selected === 1 ? 'boss' : 'main', this.draft ? B.audio.draftLowpassHz : B.audio.openLowpassHz);
  }
}
