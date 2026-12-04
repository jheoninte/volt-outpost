import { t } from '../i18n/index';
import { FONT_EMPHASIS } from '../core/typography';
import { BALANCE as B } from '../config/balance';
import type { Game } from '../systems/game';
import { surface, type Surface } from './background';

function displace(x: Float32Array,y: Float32Array,a: number,b: number,dx: number,dy: number,amplitude: number,tick: number,seed: number): void {
  if(b-a<=1)return;const m=(a+b)>>1,d=Math.sin(seed*17.1+m*13.7+tick*2.3)*amplitude;
  x[m]=(x[a]+x[b])*.5-dy*d;y[m]=(y[a]+y[b])*.5+dx*d;
  displace(x,y,a,m,dx,dy,amplitude*.53,tick,seed);displace(x,y,m,b,dx,dy,amplitude*.53,tick,seed);
}
/** Six segments, seven reusable points, quantized to two simulation frames. */
export function lightningPoints(x: Float32Array,y: Float32Array,sx: number,sy: number,ex: number,ey: number,time: number,seed: number): void {
  x[0]=sx;y[0]=sy;x[6]=ex;y[6]=ey;
  const dx=ex-sx,dy=ey-sy,length=Math.hypot(dx,dy)||1;
  displace(x,y,0,6,dx/length,dy/length,Math.min(18,length*.11),Math.floor((time+1e-9)*30),seed);
}

/** Persistent death/explosion marks only; rail cuts fade separately on the simulation clock. */
export class BattleScars {
  readonly decalCanvas: Surface;
  private readonly ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  private revision=-1; private serial=0; private wave=0;
  stamps=0;
  constructor(image: Surface=surface(B.worldSize,B.worldSize)) {this.decalCanvas=image;this.ctx=image.getContext('2d') as CanvasRenderingContext2D;}
  sync(game: Game): void {
    const c=this.ctx;
    if(this.revision!==game.craft.revision){c.clearRect(0,0,B.worldSize,B.worldSize);this.revision=game.craft.revision;this.serial=0;this.stamps=0;this.wave=game.wave.number;}
    if(this.wave!==game.wave.number){this.fade(.08);this.wave=game.wave.number;}
    for(const mark of game.craft.scars.items){
      if(!mark.active||mark.kind===2||mark.serial<=this.serial)continue;
      c.save();c.globalAlpha=mark.kind===1?.15:.21;
      c.translate(mark.x,mark.y);c.rotate(mark.angle);c.fillStyle=mark.kind===1?'#111b20':'#080d13';
      c.beginPath();
      for(let i=0;i<9;i++){const angle=i*Math.PI*2/9,r=mark.size*(.66+.23*Math.sin(i*17.3+mark.serial));const x=Math.cos(angle)*r,y=Math.sin(angle)*r*.53;if(i===0)c.moveTo(x,y);else c.lineTo(x,y);}
      c.closePath();c.fill();
      if(mark.serial%3===0){c.beginPath();c.ellipse(mark.size*.4,-3,mark.size*.28,mark.size*.17,.4,0,Math.PI*2);c.fill();}
      c.fillStyle='#080c12';c.fillRect(-mark.size*.7,-2,mark.size*.9,3);
      c.restore();this.stamps++;
      if(this.stamps%64===0)this.fade(.045);
    }
    this.serial=game.craft.serial;
  }
  private fade(alpha: number): void {const c=this.ctx;c.save();c.globalCompositeOperation='destination-out';c.globalAlpha=alpha;c.fillStyle='#000';c.fillRect(0,0,B.worldSize,B.worldSize);c.restore();}
  draw(c: CanvasRenderingContext2D): void {c.drawImage(this.decalCanvas,0,0);}
}

export function drawCraftGround(c: CanvasRenderingContext2D,game: Game,scale: number): void {
  c.save();
  for(const mark of game.craft.scars.items)if(mark.active&&mark.kind===2){
    c.globalAlpha=.21*Math.max(0,mark.life/B.caliber.railScarSeconds);
    c.strokeStyle='#160e0b';c.lineWidth=5;c.beginPath();c.moveTo(mark.x,mark.y);c.lineTo(mark.endX,mark.endY);c.stroke();
  }
  for(const h of game.craft.heat.items)if(h.active){
    c.globalAlpha=Math.min(.7,h.life/2.5);c.strokeStyle=h.life>1.7?'#FB923C':h.life>.8?'#a8462d':'#61292a';c.lineWidth=3;
    c.beginPath();c.moveTo(h.x,h.y);c.lineTo(h.endX,h.endY);c.stroke();
    c.globalAlpha=Math.min(.5,h.life/2.5);c.strokeStyle='#F43F5E';c.lineWidth=1;c.stroke();
  }
  c.textAlign='center';c.font=`900 ${Math.max(10,11/scale)}px ${FONT_EMPHASIS}`;
  for(const stamp of game.craft.stamps.items)if(stamp.active){
    c.save();c.translate(stamp.x,stamp.y);c.scale(1,.68);c.globalAlpha=Math.min(.8,stamp.life/.2);
    c.fillStyle=stamp.kind?'#eabf76':'#f0c16a';const text=t(stamp.kind?'multi':'overcharge');c.fillText(text,0,0);
    // Stencil cuts use the floor hue instead of adding another luminous HUD element.
    c.globalAlpha*=.8;c.fillStyle='#222a30';c.fillRect(-45,-9,90,1);c.fillRect(-45,-3,90,1);c.restore();
  }
  c.restore();
}
export function drawCraftBits(c: CanvasRenderingContext2D,game: Game): void {
  c.save();
  for(const bit of game.craft.bits.items)if(bit.active){
    c.save();c.translate(bit.x,bit.y);c.rotate(bit.angle);c.globalAlpha=Math.min(1,bit.life/bit.maxLife);
    if(bit.kind===0){c.globalAlpha*=.32;c.fillStyle='#070b10';c.beginPath();c.arc(0,0,bit.size,0,Math.PI*2);c.fill();}
    else if(bit.kind===1){c.fillStyle='#bdeeff';c.strokeStyle='#4087a2';c.lineWidth=1;c.beginPath();c.moveTo(-bit.size,bit.size*.6);c.lineTo(0,-bit.size);c.lineTo(bit.size*.7,bit.size*.4);c.closePath();c.fill();c.stroke();}
    else if(bit.kind===3){c.globalCompositeOperation='lighter';c.strokeStyle='#ffddb0';c.lineWidth=1.5;c.beginPath();c.moveTo(-bit.size,0);c.lineTo(bit.size*.5,0);c.stroke();}
    else{c.globalCompositeOperation='lighter';c.fillStyle='#FB923C';c.fillRect(-1,-3,2,5);}
    c.restore();
  }c.restore();
}
export function chargeArc(c: CanvasRenderingContext2D,x: number,y: number,progress: number,radius: number,color: string): void {
  if(progress<=0||progress>=1)return;
  c.save();c.strokeStyle='#090c12b0';c.lineWidth=3;c.beginPath();c.arc(x,y,radius,-1.2,1.2);c.stroke();
  c.strokeStyle=color;c.lineWidth=1.5;c.beginPath();c.arc(x,y,radius,-1.2,-1.2+progress*2.4);c.stroke();c.restore();
}
export function drawCraftBanner(c: CanvasRenderingContext2D,game: Game,width: number,height: number,reduced: boolean): void {
  const remaining=game.craft.bannerTime;if(remaining<=0||game.draft.active)return;
  const age=1.2-remaining,w=Math.min(350,width-42),h=42;
  const travel=reduced?0:age<.13?Math.pow(1-age/.13,2)*width:remaining<.2?Math.pow(1-remaining/.2,2)*width:0;
  const y=height*(width<height?.36:.29),jolt=!reduced&&age<.2?Math.sin(age*170)*2:0;
  c.save();c.translate(width/2,y+jolt);
  for(let side=-1;side<=1;side+=2){
    c.save();c.translate(side*travel,0);c.fillStyle='#111820';c.fillRect(side<0?-w/2+3:3,5,w/2,h);
    c.fillStyle='#414c55';c.fillRect(side<0?-w/2:0,0,w/2,h);c.fillStyle='#8d9a9e';c.fillRect(side<0?-w/2:0,0,w/2,1);
    c.fillStyle=game.craft.bannerBoss?'#de7752':'#b79b59';c.fillRect(side<0?-w/2:w/2-5,0,5,h);c.restore();
  }
  if(travel<10){c.font=`650 18px ${FONT_EMPHASIS}`;c.textAlign='center';c.fillStyle='#efe5c6';c.fillText(game.craft.bannerBoss?t('warning'):`${t('wave')} ${String(game.craft.bannerWave).padStart(2,'0')} / ${t('defend')}`,0,27,440);}
  c.restore();
}
