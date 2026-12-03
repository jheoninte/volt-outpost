import { BALANCE as B, PAD_DEFINITIONS } from '../config/balance';
import { surface, type Surface } from './background';
import type { Game } from '../systems/game';

type Paint = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
const TAU = Math.PI * 2;
function panel(c: Paint, x: number, y: number, w: number, h: number, cut = 8): void {
  c.beginPath(); c.moveTo(x + cut, y); c.lineTo(x + w - cut, y); c.lineTo(x + w, y + cut);
  c.lineTo(x + w, y + h - cut); c.lineTo(x + w - cut, y + h); c.lineTo(x + cut, y + h);
  c.lineTo(x, y + h - cut); c.lineTo(x, y + cut); c.closePath();
}
function plate(c: Paint, x: number, y: number, w: number, h: number, light: string, dark: string): void {
  c.fillStyle = '#050d13'; panel(c, x + 3, y + 5, w, h); c.fill();
  const metal = c.createLinearGradient(x, y, x + w * .7, y + h);
  metal.addColorStop(0, light); metal.addColorStop(.45, dark); metal.addColorStop(1, '#101c25');
  c.fillStyle = metal; panel(c, x, y, w, h); c.fill(); c.strokeStyle = '#718790'; c.lineWidth = 1; c.stroke();
  panel(c, x + 3, y + 3, w - 6, h - 6, 6); c.strokeStyle = '#0b1821'; c.stroke();
}
function lamp(c: Paint, x: number, y: number, cyan = false): void {
  plate(c, x - 21, y - 8, 42, 16, '#5c6e74', '#273740');
  c.fillStyle = '#070f17'; c.fillRect(x - 16, y - 4, 32, 7);
  c.fillStyle = cyan ? '#62f6ef' : '#ffca63'; c.fillRect(x - 14, y - 2, 28, 3);
  c.save(); c.globalCompositeOperation = 'lighter';
  const glow = c.createRadialGradient(x, y, 1, x, y, 65);
  glow.addColorStop(0, cyan ? '#46e8ee50' : '#ffb64d60'); glow.addColorStop(1, '#00000000');
  c.fillStyle = glow; c.fillRect(x - 65, y - 65, 130, 130); c.restore();
}

/** High-detail iOS environment. Every gradient, bevel, bolt and reflection is baked once. */
export class FoundryDeck {
  readonly paintCount = 1;
  readonly image: Surface = surface(B.worldSize, B.worldSize);
  readonly reactorHalo: Surface = surface(384, 384);
  readonly blasts: Surface = surface(1024, 256);
  constructor() {
    const c = this.image.getContext('2d') as Paint, center = B.worldSize / 2;
    c.fillStyle = '#0b141d'; c.fillRect(0, 0, B.worldSize, B.worldSize);
    for (let y = 0; y < B.worldSize; y += 80) for (let x = 0; x < B.worldSize; x += 80) {
      const variant = (x / 80 * 7 + y / 80 * 11) % 5;
      const metal = c.createLinearGradient(x, y, x + 60, y + 80);
      metal.addColorStop(0, variant === 0 ? '#2d3e49' : '#253640'); metal.addColorStop(.6, '#1c2a34'); metal.addColorStop(1, '#17232e');
      c.fillStyle = metal; panel(c, x + 2, y + 2, 76, 76, 5); c.fill();
      c.strokeStyle = '#46596366'; c.lineWidth = 1; c.stroke();
      c.strokeStyle = '#09151e'; c.beginPath(); c.moveTo(x + 3, y + 75); c.lineTo(x + 75, y + 75); c.lineTo(x + 75, y + 5); c.stroke();
      for (let i = 0; i < 2; i++) {
        const bx = x + (i ? 70 : 9), by = y + (i ? 70 : 9);
        c.fillStyle = '#0c1820'; c.beginPath(); c.arc(bx, by, 2, 0, TAU); c.fill();
        c.fillStyle = '#65798299'; c.fillRect(bx - 1, by - 1, 2, 1);
      }
      if (variant === 0) { c.strokeStyle = '#56707a18'; c.strokeRect(x + 16, y + 16, 48, 48); }
      if (variant === 2) {
        c.strokeStyle = '#7298a314'; c.beginPath(); c.moveTo(x + 15, y + 20); c.lineTo(x + 31, y + 36); c.moveTo(x + 63, y + 60); c.lineTo(x + 48, y + 45); c.stroke();
      }
    }
    // Recessed cable channels deliberately stay much quieter than weapon beams.
    for (const pad of PAD_DEFINITIONS) {
      c.beginPath(); c.moveTo(center, center); c.lineTo(center + pad.x, center); c.lineTo(center + pad.x, center + pad.y);
      c.strokeStyle = '#060f17'; c.lineWidth = 9; c.stroke();
      c.strokeStyle = '#4a626d'; c.lineWidth = 5; c.stroke();
      c.strokeStyle = '#10242d'; c.lineWidth = 3; c.stroke();
      c.strokeStyle = '#72d7dc38'; c.lineWidth = 1; c.stroke();
    }
    // Fixed armored north/south bulkheads. Expansion gates remain open to the sides.
    const hh = B.expansion.halfHeight;
    for (let side = -1; side <= 1; side += 2) {
      const y = center + side * hh;
      c.fillStyle = '#050d14bb'; c.fillRect(60, y - 27, B.worldSize - 120, 66);
      for (let x = 80; x < B.worldSize - 80; x += 120) {
        plate(c, x, y - 20, 116, 34, '#5f737e', '#233540');
        c.fillStyle = '#0c1921'; c.fillRect(x + 10, y - 12, 95, 12);
        for (let j = 0; j < 5; j++) {
          c.fillStyle = '#cca551'; c.beginPath(); c.moveTo(x + 12 + j * 18, y - 12); c.lineTo(x + 20 + j * 18, y - 12); c.lineTo(x + 28 + j * 18, y); c.lineTo(x + 20 + j * 18, y); c.closePath(); c.fill();
        }
        lamp(c, x + 58, y + side * 11);
      }
    }
    // Heavy ventilation piers and warm work lights provide depth at the arena edges.
    for (let side = -1; side <= 1; side += 2) for (let row = 0; row < 4; row++) {
      const x = center + side * 336 - 19, y = center - 304 + row * 190;
      plate(c, x, y, 38, 83, '#667981', '#293b44');
      c.fillStyle = '#0a1720'; c.fillRect(x + 5, y + 9, 28, 60);
      for (let k = 0; k < 8; k++) { c.fillStyle = '#536771'; c.fillRect(x + 6, y + 12 + k * 7, 26, 2); c.fillStyle = '#111f28'; c.fillRect(x + 7, y + 14 + k * 7, 24, 3); }
      lamp(c, x + 19, y + 78);
    }
    for (let i = 0; i < 3; i++) {
      const x = center + 190 + i * 37, y = center + 326 - i % 2 * 22;
      plate(c, x, y, 33, 31, '#657b7f', '#344952');
      c.fillStyle = '#b3934e'; c.fillRect(x + 6, y + 1, 3, 27); c.fillRect(x + 24, y + 1, 3, 27);
      c.fillStyle = '#192832'; c.fillRect(x + 13, y + 10, 9, 3);
    }
    // Fine wear is deterministic and never touches the simulation's random generator.
    for (let i = 0; i < 4200; i++) {
      const x = (i * 193 + i % 7 * 17) % B.worldSize, y = (i * 397 + i % 13 * 11) % B.worldSize;
      c.fillStyle = i % 3 ? '#a7c1c409' : '#00000024'; c.fillRect(x, y, 1 + i % 5, 1);
    }
    const h = this.reactorHalo.getContext('2d') as Paint;
    const bloom = h.createRadialGradient(192, 192, 12, 192, 192, 192);
    bloom.addColorStop(0, '#6cf5ee50'); bloom.addColorStop(.3, '#0fbfca2c'); bloom.addColorStop(1, '#0ba6b900');
    h.fillStyle = bloom; h.fillRect(0, 0, 384, 384);
    for (let i = 0; i < 3; i++) {
      h.strokeStyle = i === 0 ? '#81ffefb0' : '#41ced75c'; h.lineWidth = i === 0 ? 2 : 1;
      h.beginPath(); h.arc(192, 192, 91 + i * 26, 0, TAU); h.stroke();
    }
    for (let i = 0; i < 12; i++) {
      const a = i * TAU / 12, cs = Math.cos(a), sn = Math.sin(a);
      h.strokeStyle = '#62e4e9a0'; h.lineWidth = 1; h.beginPath(); h.moveTo(192 + cs * 91, 192 + sn * 91); h.lineTo(192 + cs * 151, 192 + sn * 151); h.stroke();
      h.fillStyle = '#bafff3'; h.fillRect(190 + cs * 117, 190 + sn * 117, 4, 4);
    }
    // Sixteen authored blast frames: incandescent core -> broken flame -> smoke.
    // Baked soft edges, never Canvas filters/shadowBlur in a combat frame.
    const b = this.blasts.getContext('2d') as Paint;
    for(let frame=0;frame<16;frame++){
      const t=frame/15,ox=frame%8*128+64,oy=Math.floor(frame/8)*128+64;
      b.save();b.beginPath();b.rect(ox-64,oy-64,128,128);b.clip();
      for(let lobe=0;lobe<7;lobe++){
        const a=lobe*TAU/7+frame*.12,r=5+t*24;
        const x=ox+Math.cos(a)*r,y=oy+Math.sin(a)*r*.7;
        const radius=8+Math.sin(t*Math.PI)*15;
        const fire=b.createRadialGradient(x-2,y-3,0,x,y,radius);
        fire.addColorStop(0,frame<6?'#fff4c9dd':frame<10?'#ffa74b99':'#65717955');
        fire.addColorStop(.38,frame<7?'#ffb74ba0':frame<11?'#bd632b65':'#384b5544');
        fire.addColorStop(1,'#18242c00');b.globalAlpha=1-t*.8;
        b.fillStyle=fire;b.fillRect(x-radius,y-radius,radius*2,radius*2);
      }
      b.globalAlpha=(1-t)*.85;b.strokeStyle='#ffdb91';b.lineWidth=1.5;
      b.beginPath();b.ellipse(ox,oy,9+t*52,5+t*31,0,0,TAU);b.stroke();
      b.restore();
    }
  }
  draw(c: CanvasRenderingContext2D): void { c.drawImage(this.image, 0, 0); }
  reactor(c: CanvasRenderingContext2D, x: number, y: number, time: number, reduced: boolean): void {
    c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = reduced ? .8 : .75 + Math.sin(time * 2) * .1;
    c.drawImage(this.reactorHalo, x - 192, y - 192); c.restore();
  }
  explosions(c: CanvasRenderingContext2D,game: Game,reduced: boolean): void {
    c.save();
    for(const decal of game.decals.items){
      if(!decal.active)continue;
      const age=B.polish.decalSeconds-decal.life;
      if(age<0||age>=.48)continue;
      const frame=Math.min(15,Math.floor(age/.48*16)),size=Math.min(180,55+decal.radius*2.5);
      c.globalAlpha=reduced?.28:.85;
      c.drawImage(this.blasts,frame%8*128,Math.floor(frame/8)*128,128,128,decal.x-size/2,decal.y-size*.58,size,size);
    }
    c.restore();
  }
}

/** Extra presentation layers reuse existing event lifetimes and bounded pools. */
export function drawFoundryImpacts(c: CanvasRenderingContext2D, game: Game, glows: { draw(c: CanvasRenderingContext2D, x: number, y: number, radius: number, color: number): void }, reduced: boolean): void {
  c.save(); c.globalCompositeOperation = 'lighter';
  for (const fx of game.microFx.items) {
    if (!fx.active || fx.kind !== 2) continue;
    const t = 1 - fx.life / fx.maxLife, radius = 12 + t * fx.size;
    c.globalAlpha = (1 - t) * (reduced ? .14 : .42); glows.draw(c, fx.x, fx.y, radius * 1.6, 3);
    c.strokeStyle = '#ffcf79'; c.lineWidth = 1 + (1 - t) * 4;
    c.beginPath(); c.ellipse(fx.x, fx.y, radius, radius * .65, 0, 0, TAU); c.stroke();
    if (!reduced) for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8 + fx.x, r = radius * .8;
      c.strokeStyle = i % 2 ? '#fff1cb' : '#ff9b3d'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(fx.x + Math.cos(a) * r, fx.y + Math.sin(a) * r * .7);
      c.lineTo(fx.x + Math.cos(a) * (r + (1 - t) * 17), fx.y + Math.sin(a) * (r + (1 - t) * 17) * .7); c.stroke();
    }
  }
  for (const pad of game.pads) if (pad.level > 0 && pad.isTurret && pad.disabled <= 0 && pad.unlockStage <= game.expansionStage) {
    c.globalAlpha = .13; glows.draw(c, pad.x, pad.y + 7, 56, pad.kind === 'cryo' || pad.kind === 'tesla' ? 1 : 3);
  }
  c.restore();
}
