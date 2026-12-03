import { Capacitor } from '@capacitor/core';
import { Haptics as NativeHaptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

type HapticCue = 'card' | 'build' | 'damage' | 'boss' | 'evolution';
const CUES = {
  card: { pattern: 12, priority: 1 },
  build: { pattern: 18, priority: 1 },
  damage: { pattern: 30, priority: 2 },
  boss: { pattern: [35, 40, 65], priority: 3 },
  evolution: { pattern: [20, 40, 45], priority: 4 },
} as const;

/** Short, event-driven touch feedback. Unsupported browsers simply skip it. */
export class Haptics {
  private readonly native = Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Haptics');
  readonly supported = this.native || (typeof navigator.vibrate === 'function' && matchMedia('(any-pointer: coarse)').matches);
  enabled = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  private unlocked = false;
  private blocked = true;
  private readyAt = 0;
  private priority = 0;

  constructor() {
    try {
      const saved = localStorage.getItem('volt-outpost-haptics');
      if (saved !== null) this.enabled = saved === 'on';
    } catch { /* Storage can be unavailable in embedded browsers. */ }
  }
  unlock(): void { this.unlocked = true; }
  toggle(): void {
    this.enabled = !this.enabled;
    if (!this.enabled) this.stop();
    try { localStorage.setItem('volt-outpost-haptics', this.enabled ? 'on' : 'off'); } catch { /* Optional preference. */ }
  }
  setBlocked(value: boolean): void {
    if (value && !this.blocked) this.stop();
    this.blocked = value;
  }
  private stop(): void {
    if (!this.supported || this.native) return;
    try { navigator.vibrate(0); } catch { /* The host may deny vibration. */ }
  }
  pulse(kind: HapticCue): void {
    if (!this.supported || !this.enabled || !this.unlocked || this.blocked || document.hidden) return;
    const cue = CUES[kind], now = performance.now();
    if (now < this.readyAt && cue.priority <= this.priority) return;
    this.readyAt = now + (kind === 'damage' ? 500 : 180);
    this.priority = cue.priority;
    if (this.native) {
      const request = kind === 'evolution'
        ? NativeHaptics.notification({ type: NotificationType.Success })
        : NativeHaptics.impact({ style: kind === 'boss' ? ImpactStyle.Heavy : kind === 'damage' ? ImpactStyle.Medium : ImpactStyle.Light });
      void request.catch(() => { /* Devices without a haptic motor can skip feedback. */ });
      return;
    }
    try { navigator.vibrate(cue.pattern as number | number[]); } catch { /* Gameplay never depends on haptics. */ }
  }
}

