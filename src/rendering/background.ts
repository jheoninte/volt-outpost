import { BALANCE as B, PAD_DEFINITIONS } from '../config/balance';

export type Surface = OffscreenCanvas | HTMLCanvasElement;
type Paint = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

export function surface(width: number, height: number): Surface {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height; return canvas;
}

function warningStrip(ctx: Paint, x: number, y: number, w: number, h: number): void {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = '#191d22'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#a99a48';
  for (let i = -h; i < w; i += 24) {
    ctx.beginPath(); ctx.moveTo(x + i, y); ctx.lineTo(x + i + 11, y);
    ctx.lineTo(x + i + 11 + h, y + h); ctx.lineTo(x + i + h, y + h); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

/** The 1600x1600 world is painted once. Resize, camera and expansion reuse it. */
export class BackgroundCache {
  readonly image: Surface;
  readonly paintCount = 1;
  constructor(image: Surface = surface(B.worldSize, B.worldSize)) {
    this.image = image;
    const ctx = image.getContext('2d') as Paint;
    const center = B.worldSize / 2;
    ctx.fillStyle = '#151A22'; ctx.fillRect(0, 0, B.worldSize, B.worldSize);
    for (let y = 0; y < B.worldSize; y += 160) for (let x = 0; x < B.worldSize; x += 160) {
      ctx.fillStyle = (x + y) % 320 ? '#1C232E' : '#19212A'; ctx.fillRect(x + 3, y + 3, 153, 153);
      ctx.fillStyle = '#202938'; ctx.fillRect(x + 5, y + 4, 148, 1);
      ctx.fillStyle = '#0b0f17'; ctx.fillRect(x + 155, y + 5, 2, 151);
      ctx.fillStyle = '#344052'; ctx.fillRect(x + 11, y + 11, 3, 3); ctx.fillRect(x + 145, y + 145, 3, 3);
    }
    ctx.strokeStyle = '#1D2432'; ctx.lineWidth = 1; ctx.beginPath();
    for (let p = 0; p <= B.worldSize; p += 40) { ctx.moveTo(p + .5, 0); ctx.lineTo(p + .5, B.worldSize); ctx.moveTo(0, p + .5); ctx.lineTo(B.worldSize, p + .5); }
    ctx.stroke();
    ctx.fillStyle = '#222A30'; ctx.fillRect(center - 350, center - 330, 700, 670);
    ctx.strokeStyle = '#3d494a'; ctx.lineWidth = 2; ctx.strokeRect(center - 350, center - 330, 700, 670);
    ctx.strokeStyle = '#242f35'; ctx.lineWidth = 1;
    for (let i = -300; i <= 300; i += 100) { ctx.beginPath(); ctx.moveTo(center + i, center - 328); ctx.lineTo(center + i, center + 338); ctx.stroke(); }
    const halfW = B.expansion.initialHalfWidth, halfH = B.expansion.halfHeight;
    warningStrip(ctx, center - halfW, center - halfH, halfW * 2, 9);
    warningStrip(ctx, center - halfW, center + halfH - 9, halfW * 2, 9);
    warningStrip(ctx, center - halfW, center - halfH, 9, halfH * 2);
    warningStrip(ctx, center + halfW - 9, center - halfH, 9, halfH * 2);
    warningStrip(ctx, 5, 5, B.worldSize - 10, 8); warningStrip(ctx, 5, B.worldSize - 13, B.worldSize - 10, 8);
    ctx.strokeStyle = '#142128'; ctx.lineWidth = 8;
    for (const pad of PAD_DEFINITIONS) {
      ctx.beginPath(); ctx.moveTo(center, center); ctx.lineTo(center + pad.x, center); ctx.lineTo(center + pad.x, center + pad.y); ctx.stroke();
    }
    ctx.strokeStyle = '#3c555a'; ctx.lineWidth = 1;
    for (const pad of PAD_DEFINITIONS) {
      ctx.beginPath(); ctx.moveTo(center, center); ctx.lineTo(center + pad.x, center); ctx.lineTo(center + pad.x, center + pad.y); ctx.stroke();
    }
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = i === 1 ? '#447a864d' : '#304e634d'; ctx.lineWidth = i === 1 ? 3 : 1;
      ctx.beginPath(); ctx.arc(center, center, 91 + i * 24, 0, Math.PI * 2); ctx.stroke();
    }
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      ctx.strokeStyle = '#6eafbf44'; ctx.lineWidth = 2; ctx.beginPath();
      ctx.moveTo(center + Math.cos(a) * 94, center + Math.sin(a) * 94);
      ctx.lineTo(center + Math.cos(a) * 137, center + Math.sin(a) * 137); ctx.stroke();
    }
    // Maintenance hatches, cooling grates, worn paint and cable runs stay in this cache.
    for(let side=-1;side<=1;side+=2) for(let row=0;row<3;row++) {
      const x=center+side*302-20,y=center-245+row*225;
      ctx.fillStyle='#0c171d';ctx.fillRect(x+3,y+5,42,64);
      ctx.fillStyle='#405052';ctx.fillRect(x,y,42,62);
      ctx.fillStyle='#1a2a31';ctx.fillRect(x+4,y+5,34,51);
      for(let slot=0;slot<7;slot++){ctx.fillStyle='#0c181f';ctx.fillRect(x+7,y+8+slot*7,28,4);ctx.fillStyle='#526263';ctx.fillRect(x+7,y+8+slot*7,28,1);}
      ctx.fillStyle='#a88e55';ctx.fillRect(x+5,y+57,13,2);
    }
    for(let i=0;i<48;i++) {
      const x=center-330+(i*137)%650,y=center-315+(i*233)%630;
      ctx.fillStyle=i%3?'#85938912':'#060d152c';ctx.fillRect(x,y,4+i%7,1);
    }
    ctx.strokeStyle='#63757535';ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(center-290,center+325);ctx.lineTo(center-290,center+287);ctx.lineTo(center-195,center+287);ctx.stroke();
    ctx.fillStyle='#9a95664d';ctx.font='bold 30px Impact,sans-serif';ctx.textAlign='left';ctx.fillText('07',center+265,center+315);
    // Seeded dust/grain is baked only once; it never consumes gameplay RNG.
    let seed=917;
    for(let i=0;i<14000;i++){
      seed=Math.imul(seed,1664525)+1013904223|0;const x=(seed>>>0)%B.worldSize;
      seed=Math.imul(seed,1664525)+1013904223|0;const y=(seed>>>0)%B.worldSize;
      ctx.fillStyle=i%4?'#a6a6970b':'#090C121f';ctx.fillRect(x,y,i%13===0?4:1,1);
    }
  }
  draw(ctx: CanvasRenderingContext2D): void { ctx.drawImage(this.image, 0, 0); }
}

/** Reusable halo sprites avoid per-object shadowBlur, filters or gradients. */
export class GlowAtlas {
  readonly image: Surface;
  constructor() {
    this.image = surface(256, 64);
    const ctx = this.image.getContext('2d') as Paint;
    const colors = [B.scrap.palette.glow, '#86e9ff', '#b49dff', '#ffb35c'];
    for (let i = 0; i < colors.length; i++) {
      const x = i * 64 + 32, gradient = ctx.createRadialGradient(x, 32, 0, x, 32, 32);
      gradient.addColorStop(0, colors[i] + '80'); gradient.addColorStop(.25, colors[i] + '30'); gradient.addColorStop(1, colors[i] + '00');
      ctx.fillStyle = gradient; ctx.fillRect(i * 64, 0, 64, 64);
    }
  }
  draw(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: number): void {
    ctx.drawImage(this.image, color * 64, 0, 64, 64, x - radius, y - radius, radius * 2, radius * 2);
  }
}
