/** Analytic critically damped spring: mutates fixed state, independent of frame rate. */
export class CameraSpring {
  vx = 0;
  vy = 0;
  constructor(public x: number, public y: number) {}
  update(dt: number, targetX: number, targetY: number, frequency = 7): void {
    const decay = Math.exp(-frequency * dt);
    const dx = this.x - targetX, dy = this.y - targetY;
    const cx = this.vx + frequency * dx, cy = this.vy + frequency * dy;
    this.x = targetX + (dx + cx * dt) * decay;
    this.y = targetY + (dy + cy * dt) * decay;
    this.vx = (this.vx - frequency * cx * dt) * decay;
    this.vy = (this.vy - frequency * cy * dt) * decay;
  }
}

export function buildPopScale(progress: number): number {
  const p = Math.max(0, Math.min(1, progress));
  const start = p < .45 ? .2 : p < .72 ? 1.38 : .92;
  const end = p < .45 ? 1.38 : p < .72 ? .92 : 1;
  const t = p < .45 ? p / .45 : p < .72 ? (p - .45) / .27 : (p - .72) / .28;
  return start + (end - start) * t * t * (3 - 2 * t);
}

export function shortestAngle(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}
