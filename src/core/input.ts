export class Input {
  x = 0;
  y = 0;
  pointerId: number | null = null;
  originX = 0;
  originY = 0;
  pointerX = 0;
  pointerY = 0;
  get radius(): number { return Math.max(44, Math.min(62, window.innerWidth * 0.13)); }
  private keys = new Set<string>();
  constructor(canvas: HTMLCanvasElement, onPause: () => void) {
    const movementKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'];
    window.addEventListener('keydown', event => {
      if (document.querySelector('dialog[open]')) return;
      if (document.body.dataset.screen && document.body.dataset.screen !== 'playing') return;
      if (movementKeys.includes(event.code)) { event.preventDefault(); this.keys.add(event.code); }
      if (event.code === 'Escape' && !event.repeat) onPause();
    });
    window.addEventListener('keyup', event => this.keys.delete(event.code));
    canvas.addEventListener('pointerdown', event => {
      event.preventDefault();
      if (document.body.dataset.screen && document.body.dataset.screen !== 'playing') return;
      if (this.pointerId !== null || event.button !== 0) return;
      const bounds = canvas.getBoundingClientRect();
      this.pointerId = event.pointerId;
      this.originX = this.pointerX = event.clientX - bounds.left;
      this.originY = this.pointerY = event.clientY - bounds.top;
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', event => {
      if (event.pointerId === this.pointerId) {
        const bounds = canvas.getBoundingClientRect();
        this.pointerX = event.clientX - bounds.left; this.pointerY = event.clientY - bounds.top;
        const dx = this.pointerX - this.originX, dy = this.pointerY - this.originY, distance = Math.hypot(dx, dy);
        if (distance > this.radius * 1.8) {
          this.originX = this.pointerX - dx / distance * this.radius * 1.8;
          this.originY = this.pointerY - dy / distance * this.radius * 1.8;
        }
      }
    });
    const release = (event: PointerEvent) => { if (event.pointerId === this.pointerId) this.pointerId = null; };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('lostpointercapture', release);
  }
  update(): void {
    this.x = Number(this.keys.has('KeyD') || this.keys.has('ArrowRight')) - Number(this.keys.has('KeyA') || this.keys.has('ArrowLeft'));
    this.y = Number(this.keys.has('KeyS') || this.keys.has('ArrowDown')) - Number(this.keys.has('KeyW') || this.keys.has('ArrowUp'));
    if (this.pointerId !== null) {
      this.x = (this.pointerX - this.originX) / this.radius;
      this.y = (this.pointerY - this.originY) / this.radius;
      if (Math.hypot(this.x, this.y) < 0.12) this.x = this.y = 0;
    }
    const length = Math.hypot(this.x, this.y);
    if (length > 1) { this.x /= length; this.y /= length; }
  }
  clear(): void { this.keys.clear(); this.pointerId = null; this.x = this.y = 0; }
}
