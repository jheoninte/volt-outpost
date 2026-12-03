import { BALANCE as B } from '../config/balance';
import { Bgm, type BgmLoader, type MusicReport } from './bgm';
import { AudioEngine } from './audioEngine';
import { CombatSound, type CombatSoundKind, type WeaponSound } from '../systems/craft';
export class Sfx {
  private get context(): AudioContext | null { return this.engine.context; }
  private get output(): GainNode | null { return this.engine.sfxBus; }
  private noise: AudioBuffer | null = null;
  private get muted(): boolean { return this.engine.userMuted; }
  private get blocked(): boolean { return this.engine.systemMuted; }
  get userMuted(): boolean { return this.engine.userMuted; }
  private readonly impactReady = new Float64Array(6);
  private lastShot = -1;
  private lastPickup = -1;
  private voices = 0;
  private lastTesla = -1;
  private lastPing = -1; private lastEmp = -1;
  private lastCard = -1;
  private lastEvolution = -1;
  private lastWave = -1;
  private lastBuildTick = -1;
  private lastBuildChord = -1;
  private lastCryo=-1;private lastShatter=-1;private lastRail=-1;private lastCharge=-1;
  private combatPaused=false;
  private chargeOscillator: OscillatorNode|null=null;
  private chargeGain: GainNode|null=null;
  private readonly bgm: Bgm;
  constructor(report?: MusicReport, load?: BgmLoader, private readonly engine = new AudioEngine()) { this.bgm = new Bgm(report, load); }

  async unlock(): Promise<void> {
    try {
      await this.engine.unlock();
      if (this.context && !this.noise) {
        this.noise = this.context.createBuffer(1, this.context.sampleRate * 0.6, this.context.sampleRate);
        const samples = this.noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        this.sync();
        this.bgm.attach(this.context, this.engine.bgmBus!);
      }
      this.bgm.retry();
    } catch (error) { console.warn('[VOLT audio] Audio unlock unavailable; retry on next input.', error); }
  }
  setMuted(value: boolean): void { this.engine.setUserMuted(value); this.sync(); }
  setBlocked(value: boolean): void { if (this.blocked === value) return; this.engine.setSystemMuted(value); this.sync(); }
  private sync(): void {
    this.bgm.setBlocked(this.muted || this.blocked);
    if(this.muted||this.blocked)this.cancelCharge();
  }
  setCombatPaused(value: boolean,remainingCharge=0): void {
    if(value===this.combatPaused)return;
    this.combatPaused=value;
    if(value)this.cancelCharge();else if(remainingCharge>0)this.railCharge(remainingCharge);
  }
  private cancelCharge(): void {
    if(!this.context||!this.chargeOscillator)return;
    this.chargeGain!.gain.cancelScheduledValues(this.context.currentTime);this.chargeGain!.gain.setValueAtTime(0,this.context.currentTime);
    this.chargeOscillator.stop();this.chargeOscillator=null;this.chargeGain=null;
  }
  private tone(frequency: number, endFrequency: number, duration: number, type: OscillatorType, gain = 0.4, delay = 0, charge=false, priority=false): void {
    if (!this.context || !this.output || this.muted || this.blocked || this.context.state !== 'running' || this.voices >= B.audio.voiceLimit-(priority?0:B.audio.bossVoiceReserve)) return;
    const start = this.context.currentTime + delay, oscillator = this.context.createOscillator(), volume = this.context.createGain();
    oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, start); oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), start + duration);
    volume.gain.setValueAtTime(0.001, start); volume.gain.linearRampToValueAtTime(gain, start + (charge?Math.max(.004,duration-.015):.004)); volume.gain.exponentialRampToValueAtTime(0.001, start + duration);
    oscillator.connect(volume); volume.connect(this.output); this.voices++;
    oscillator.onended = () => { oscillator.disconnect(); volume.disconnect(); this.voices--;if(this.chargeOscillator===oscillator){this.chargeOscillator=null;this.chargeGain=null;} };
    if(charge){this.chargeOscillator=oscillator;this.chargeGain=volume;}
    oscillator.start(start); oscillator.stop(start + duration + 0.01);
  }
  private noiseTap(duration: number,gain: number,frequency: number,pitch: number,priority=false): void {
    if(!this.context||!this.output||!this.noise||this.muted||this.blocked||this.context.state!=='running'||this.voices>=B.audio.voiceLimit-(priority?0:B.audio.bossVoiceReserve))return;
    const now=this.context.currentTime,source=this.context.createBufferSource(),filter=this.context.createBiquadFilter(),volume=this.context.createGain();
    source.buffer=this.noise;source.playbackRate.value=pitch;filter.type='bandpass';filter.frequency.value=frequency*pitch;filter.Q.value=.7;
    volume.gain.setValueAtTime(.001,now);volume.gain.linearRampToValueAtTime(gain,now+.003);volume.gain.exponentialRampToValueAtTime(.001,now+duration);
    source.connect(filter);filter.connect(volume);volume.connect(this.output);this.voices++;
    source.onended=()=>{source.disconnect();filter.disconnect();volume.disconnect();this.voices--;};source.start(now,0,duration);source.stop(now+duration+.01);
  }
  shot(): void {
    if(this.combatPaused)return;
    const now = this.context?.currentTime ?? 0; if (now - this.lastShot < B.audio.sameSoundCooldown) return;
    this.lastShot = now; const pitch=.92+Math.random()*.16;
    this.noiseTap(.027,.16,1700,pitch);this.tone(180*pitch,95*pitch,.022,'square',.045);
  }
  pickup(pitch: number): void {
    const now = this.context?.currentTime ?? 0; if (now - this.lastPickup < B.audio.sameSoundCooldown) return;
    this.lastPickup = now; const hz = 500 * 2 ** (pitch / 18); this.tone(hz, hz * 1.3, 0.09, 'sine', 0.32);
  }
  tesla(chain=1): void {
    if(this.combatPaused)return;
    const now = this.context?.currentTime ?? 0; if (now - this.lastTesla < B.audio.teslaCooldown) return; this.lastTesla = now;
    const pitch=(1+.35*(Math.max(1,Math.min(6,chain))-1)/5)*(.93+Math.random()*.14);
    this.tone(1100*pitch,260*pitch,.09,'sawtooth',.10);this.noiseTap(.06,.08,2800,pitch);
  }
  cryo(): void {
    const now=this.context?.currentTime??0;if(this.combatPaused||now-this.lastCryo<.12)return;this.lastCryo=now;
    this.noiseTap(.1,.11,950,.93+Math.random()*.14);
  }
  shatter(): void {
    const now=this.context?.currentTime??0;if(this.combatPaused||now-this.lastShatter<.08)return;this.lastShatter=now;
    const pitch=.93+Math.random()*.14;
    for(let i=0;i<3;i++)this.tone((1800+i*650)*pitch,(2100+i*650)*pitch,.08,'triangle',.13,i*.025);
  }
  railCharge(remaining: number=B.micro.chargeSeconds): void {
    const now=this.context?.currentTime??0;if(this.combatPaused||now-this.lastCharge<.05)return;this.lastCharge=now;this.cancelCharge();
    const duration=Math.max(.02,Math.min(B.micro.chargeSeconds,remaining)),pitch=.93+Math.random()*.14;
    this.tone(220*4**(1-duration/B.micro.chargeSeconds)*pitch,880*pitch,duration,'triangle',.11,0,true);
  }
  railFire(): void {
    this.cancelCharge();const now=this.context?.currentTime??0;if(this.combatPaused||now-this.lastRail<.08)return;this.lastRail=now;
    const pitch=.93+Math.random()*.14;
    this.tone(95*pitch,32*pitch,.18,'sine',.5);this.tone(2400*pitch,500*pitch,.035,'square',.10);
    this.tone(65*pitch,35*pitch,.12,'sine',.13,.045);
  }
  impact(kind: CombatSoundKind): void {
    if(!this.context||!this.output||!this.noise||this.combatPaused||this.muted||this.blocked||this.context.state!=='running')return;
    const index=kind-CombatSound.bulletHit,now=this.context.currentTime;
    if(now+1e-9<this.impactReady[index])return;
    const boss=kind===CombatSound.bossBulletHit||kind===CombatSound.bossEnergyHit;
    const cooldown=kind===CombatSound.bossExplosion?B.audio.bossExplosionCooldown
      :kind===CombatSound.explosion?B.audio.explosionCooldown
      :boss?B.audio.bossImpactCooldown:B.audio.impactCooldown;
    this.impactReady[index]=now+cooldown;
    const pitch=.93+Math.random()*.14;
    if(kind===CombatSound.bossExplosion){
      // Four reserved voices keep the victory blast audible over saturated rapid fire.
      this.noiseTap(.42,.34,420,pitch,true);
      this.tone(85*pitch,27*pitch,.60,'sine',.45,0,false,true);
      this.noiseTap(.16,.16,2100,pitch,true);
      this.tone(170*pitch,48*pitch,.32,'triangle',.10,.09,false,true);
    }else if(kind===CombatSound.explosion){
      this.noiseTap(.12,.20,650,pitch);this.tone(130*pitch,45*pitch,.14,'sine',.18);
    }else if(kind===CombatSound.energyHit||kind===CombatSound.bossEnergyHit){
      this.noiseTap(boss?.065:.035,boss?.10:.055,boss?1350:2300,pitch);
      this.tone((boss?720:1500)*pitch,(boss?160:550)*pitch,boss?.085:.045,'triangle',boss?.12:.065);
    }else{
      this.noiseTap(boss?.045:.019,boss?.11:.065,boss?1100:2400,pitch);
      this.tone((boss?280:650)*pitch,(boss?105:300)*pitch,boss?.07:.025,'triangle',boss?.10:.04);
    }
  }
  weapon(kind: WeaponSound,value: number): void {
    if(kind>=CombatSound.bulletHit){this.impact(kind as CombatSoundKind);return;}
    if(kind===0)this.shot();else if(kind===1)this.tesla(value);else if(kind===2)this.cryo();else if(kind===3)this.shatter();else if(kind===4)this.railCharge();else if(kind===5)this.railFire();
    else if(kind===6){const now=this.context?.currentTime??0;if(this.combatPaused||now-this.lastPing<.06)return;this.lastPing=now;const pitch=.93+Math.random()*.14;this.tone(2200*pitch,1300*pitch,.045,'triangle',.10);}
    else {const now=this.context?.currentTime??0;if(this.combatPaused||now-this.lastEmp<.1)return;this.lastEmp=now;this.noiseTap(.12,.12,850,1);this.tone(420,90,.18,'sawtooth',.09);}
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
  defeat(): void {
    this.noiseTap(.34, .25, 580, 1, true);
    this.tone(110, 28, .65, 'sine', .38, 0, false, true);
    this.tone(240, 58, .55, 'triangle', .16, .12, false, true);
    this.tone(440, 90, .38, 'sine', .09, .32, false, true);
  }
  music(active: boolean, boss: boolean, draft = false): void {
    this.engine.setMuffled(draft);
    this.bgm.setState(active, boss, draft);
  }
}
