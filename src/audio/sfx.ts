import { BALANCE as B } from '../config/balance';
import { Music, type MusicReport } from './music';
export class Sfx {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private muted = false;
  private blocked = false;
  private lastShot = -1;
  private lastPickup = -1;
  private voices = 0;
  private lastTesla = -1;
  private lastCard = -1;
  private lastEvolution = -1;
  private lastWave = -1;
  private lastBuildTick = -1;
  private lastBuildChord = -1;
  private readonly bgm: Music;
  constructor(report?: MusicReport, createAudio?: () => HTMLAudioElement) { this.bgm = new Music(report, createAudio); }

  async unlock(): Promise<void> {
    try {
      if (!this.context) {
        this.context = new AudioContext(); this.master = this.context.createGain();
        const compressor = this.context.createDynamicsCompressor();
        compressor.threshold.value = -20; compressor.knee.value = 18; compressor.ratio.value = 5; compressor.attack.value = 0.003; compressor.release.value = 0.18;
        this.master.connect(compressor); compressor.connect(this.context.destination);
        this.noise = this.context.createBuffer(1, this.context.sampleRate * 0.12, this.context.sampleRate);
        const samples = this.noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        this.sync();
        this.bgm.attach(this.context, this.master);
      }
      if (this.context.state === 'suspended') await this.context.resume();
      this.bgm.retry();
    } catch { /* Audio unavailable: the game remains playable. */ }
  }
  setMuted(value: boolean): void { this.muted = value; this.sync(); }
  setBlocked(value: boolean): void { if (this.blocked === value) return; this.blocked = value; this.sync(); }
  private sync(): void {
    this.bgm.setBlocked(this.muted || this.blocked);
    if (this.context && this.master) {
      this.master.gain.cancelScheduledValues(this.context.currentTime);
      this.master.gain.setValueAtTime(this.muted || this.blocked ? 0 : B.audio.masterGain, this.context.currentTime);
    }
  }
  private tone(frequency: number, endFrequency: number, duration: number, type: OscillatorType, gain = 0.4, delay = 0): void {
    if (!this.context || !this.master || this.muted || this.blocked || this.context.state !== 'running' || this.voices >= B.audio.voiceLimit) return;
    const start = this.context.currentTime + delay, oscillator = this.context.createOscillator(), volume = this.context.createGain();
    oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, start); oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), start + duration);
    volume.gain.setValueAtTime(0.001, start); volume.gain.linearRampToValueAtTime(gain, start + 0.004); volume.gain.exponentialRampToValueAtTime(0.001, start + duration);
    oscillator.connect(volume); volume.connect(this.master); this.voices++;
    oscillator.onended = () => { oscillator.disconnect(); volume.disconnect(); this.voices--; };
    oscillator.start(start); oscillator.stop(start + duration + 0.01);
  }
  shot(): void {
    const now = this.context?.currentTime ?? 0; if (now - this.lastShot < B.audio.sameSoundCooldown) return;
    this.lastShot = now; this.tone(150, 45, 0.055, 'square', 0.16);
  }
  pickup(pitch: number): void {
    const now = this.context?.currentTime ?? 0; if (now - this.lastPickup < B.audio.sameSoundCooldown) return;
    this.lastPickup = now; const hz = 500 * 2 ** (pitch / 18); this.tone(hz, hz * 1.3, 0.09, 'sine', 0.32);
  }
  tesla(): void {
    const now = this.context?.currentTime ?? 0; if (now - this.lastTesla < B.audio.teslaCooldown) return; this.lastTesla = now;
    this.tone(850, 100, 0.11, 'sawtooth', 0.12);
    if (!this.context || !this.master || !this.noise || this.muted || this.blocked || this.voices >= B.audio.voiceLimit || this.context.state !== 'running') return;
    const source = this.context.createBufferSource(), volume = this.context.createGain(); source.buffer = this.noise;
    volume.gain.setValueAtTime(0.12, this.context.currentTime); volume.gain.exponentialRampToValueAtTime(0.001, this.context.currentTime + 0.1);
    source.connect(volume); volume.connect(this.master); this.voices++;
    source.onended = () => { source.disconnect(); volume.disconnect(); this.voices--; }; source.start();
  }
  evolution(): void { const now = this.context?.currentTime ?? 0; if (now - this.lastEvolution < 0.1) return; this.lastEvolution = now; for (let i = 0; i < 4; i++) this.tone(330 * 2 ** (i / 3), 440 * 2 ** (i / 3), 0.22, 'triangle', 0.45, i * 0.07); }
  card(): void { const now = this.context?.currentTime ?? 0; if (now - this.lastCard < B.audio.sameSoundCooldown) return; this.lastCard = now; this.tone(660, 990, 0.12, 'sine', 0.5); this.tone(990, 1320, 0.18, 'triangle', 0.35, 0.08); }
  wave(): void { const now = this.context?.currentTime ?? 0; if (now - this.lastWave < B.audio.sameSoundCooldown) return; this.lastWave = now; this.tone(220, 440, 0.18, 'triangle', 0.3); }
  buildTick(progress: number): void {
    const now = this.context?.currentTime ?? 0;
    if (now - this.lastBuildTick < .05) return;
    this.lastBuildTick = now;
    const hz = 280 * 2 ** (Math.max(0, Math.min(1, progress)) * 1.8);
    this.tone(hz, hz * 1.12, .045, 'triangle', .17);
  }
  buildComplete(): void {
    const now = this.context?.currentTime ?? 0;
    if (now - this.lastBuildChord < .15) return;
    this.lastBuildChord = now;
    this.tone(523.25, 523.25, .21, 'triangle', .23);
    this.tone(659.25, 659.25, .23, 'triangle', .18);
    this.tone(783.99, 783.99, .26, 'sine', .22);
  }
  music(active: boolean, boss: boolean, draft = false): void {
    this.bgm.setState(active, boss, draft);
  }
}
