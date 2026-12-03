import { surface, type Surface } from './background';
import { isNativeApp } from '../core/nativeShell';

type Ink = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
const CELL = 128;
const FOUNDRY_ART = import.meta.env?.MODE === 'ios' || isNativeApp;
function tone(hex: string, amount: number): string {
  const rgb=parseInt(hex.slice(1),16);
  return `rgb(${Math.min(255,Math.round((rgb>>16)*amount))},${Math.min(255,Math.round((rgb>>8&255)*amount))},${Math.min(255,Math.round((rgb&255)*amount))})`;
}
function shape(c: Ink, d: string, fill: string, stroke = '#090C12', width = 2): void {
  const p = new Path2D(d);
  if(width){c.save();c.translate(1,3);c.fillStyle=tone(fill,.42);c.fill(p);c.restore();}
  if(width){
    const paint=c.createLinearGradient(-35,-45,28,38);
    paint.addColorStop(0,tone(fill,1.35));paint.addColorStop(.28,tone(fill,1.12));paint.addColorStop(.52,fill);paint.addColorStop(1,tone(fill,.64));c.fillStyle=paint;
  } else c.fillStyle = fill;
  c.fill(p);
  if (width) {
    c.strokeStyle = stroke; c.lineWidth = width; c.stroke(p);
    c.save();c.clip(p);c.translate(1,1);c.strokeStyle=tone(fill,1.5);c.lineWidth=1;c.stroke(p);c.restore();
    c.save();c.clip(p);c.translate(-1,-1);c.strokeStyle=tone(fill,.45);c.lineWidth=1;c.stroke(p);c.restore();
  }
}
function box(c: Ink, x: number, y: number, w: number, h: number, color: string): void {
  c.fillStyle = color; c.fillRect(x,y,w,h);
  if(w>7&&h>7){c.fillStyle=tone(color,1.35);c.fillRect(x,y,w,1);c.fillRect(x,y,1,h);c.fillStyle='#090C1280';c.fillRect(x+w-1,y,1,h);c.fillRect(x,y+h-1,w,1);}
}
function disc(c: Ink, x: number, y: number, r: number, color: string, edge = '#10171b', line = 2): void {
  const paint=c.createRadialGradient(x-r*.33,y-r*.4,r*.08,x,y,r);
  paint.addColorStop(0,tone(color,1.35));paint.addColorStop(.45,color);paint.addColorStop(1,tone(color,.52));
  c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fillStyle=paint; c.fill(); c.strokeStyle=edge;c.lineWidth=line;c.stroke();
}
function bolt(c: Ink, x: number, y: number): void { disc(c,x,y,2.4,'#b9b9a5','#273339',1);box(c,x-1.2,y-.5,2.4,1,'#526069'); }
function pipe(c: Ink, d: string, color: string, width = 4): void { const p=new Path2D(d); c.strokeStyle='#0b1318';c.lineWidth=width+3;c.stroke(p);c.strokeStyle=color;c.lineWidth=width;c.stroke(p); }
function wear(c: Ink): void { box(c,-17,-13,7,1,'#e8dfbd');box(c,15,12,4,2,'#282b2c');box(c,-9,19,6,1,'#b8b6a0'); }

/** Authored mechanical illustrations, rasterized once; no vector construction in combat loops. */
export class WorkshopArt {
  private readonly resolution = FOUNDRY_ART ? 2 : 1;
  readonly image: Surface = surface(1024 * this.resolution,896 * this.resolution);
  private readonly cards = new Map<string,string>();
  constructor() {
    const c=this.image.getContext('2d') as Ink;
    const r=this.resolution;
    c.scale(r,r);
    for(let i=0;i<24;i++) {
      c.save();c.translate(i%8*CELL+64,Math.floor(i/8)*CELL+68);
      if(i===0) this.mech(c);
      else if(i===1) this.reactor(c);
      else if(i>=2&&i<=5) this.enemy(c,i-2);
      else if(i===6) this.pad(c);
      else if(i>=8&&i<20) this.turret(c,Math.floor((i-8)/3),(i-8)%3);
      else if(i===20||i===21) this.bot(c,i===21);
      if(i!==7&&i<22){
        for(let j=0;j<5;j++){box(c,-13+(j*17+i*3)%26,-12+(j*11+i)%30,2+j%3,1,j%2?'#ddd4b477':'#090c1288');}
      }
      c.restore();
    }
    // Four pre-tinted silhouettes retain the exact holes/edge shape of each enemy.
    for(let i=0;i<4;i++) {
      const x=(24+i)%8*CELL,y=Math.floor((24+i)/8)*CELL;
      c.drawImage(this.image,(2+i)*CELL*r,0,CELL*r,CELL*r,x,y,CELL,CELL);
      c.save();c.beginPath();c.rect(x,y,CELL,CELL);c.clip();c.globalCompositeOperation='source-in';
      box(c,x,y,CELL,CELL,'#ffffff');c.restore();
    }
    for(let index=33;index<40;index++){
      c.save();c.translate(index%8*CELL+64,Math.floor(index/8)*CELL+68);
      if(index===33||index===34){
        c.strokeStyle='#090c12';c.lineWidth=2;c.beginPath();c.moveTo(-17,-28);c.lineTo(-9,-12);c.lineTo(-14,-4);c.lineTo(0,6);c.lineTo(-3,22);c.moveTo(-9,-12);c.lineTo(6,-15);c.moveTo(0,6);c.lineTo(17,2);c.lineTo(23,13);c.stroke();
        c.strokeStyle='#c58a514d';c.lineWidth=1;c.beginPath();c.moveTo(-15,-28);c.lineTo(-7,-12);c.lineTo(-12,-4);c.stroke();
      }else if(index===35){
        const ice=new Path2D('M-22 10 L-16-21 L-5-30 L3-11 L19-24 L25 6 L12 24 L-7 18Z');
        c.fillStyle='#8ad7ed40';c.fill(ice);c.strokeStyle='#b8eaffaa';c.lineWidth=1;c.stroke(ice);
        const facets=new Path2D('M-16-21 L-4 2 L19-24 M-4 2 L12 24 M-4 2 L-22 10');
        c.strokeStyle='#c8f1ff99';c.lineWidth=1;c.stroke(facets);
      }else if(index===36){
        pipe(c,'M-26-6 L-17-17 L-11-10 L-2-23 M15-16 L26-8 L21 1 M-21 9 L-11 18 L-5 12 M7 22 L17 15 L14 7','#bceaff',1);
      }else{
        const v=index-37;
        shape(c,`M0 ${-19-v*3} L4-6 L${16+v*2}-10 L7 1 L13 10 L2 6 L-5 17 L-6 4 L-18 3 L-7-4 L-12-14 L-2-7Z`,'#f4ae42','#c16a2e',1);
        shape(c,'M0-11 L3-3 L9 0 L2 3 L-2 9 L-3 2 L-9-1 L-2-4Z','#fff2ca','#fff2ca',0);
      }
      c.restore();
    }
    // Dedicated heavy shield, antenna jammer and three-core splitter silhouettes.
    for(let kind=0;kind<3;kind++) {
      const index=47+kind,x=index%8*CELL,y=Math.floor(index/8)*CELL;
      c.save();c.translate(x+64,y+68);this.strategicEnemy(c,kind);wear(c);c.restore();
      const mask=50+kind,mx=mask%8*CELL,my=Math.floor(mask/8)*CELL;
      c.drawImage(this.image,x*r,y*r,CELL*r,CELL*r,mx,my,CELL,CELL);
      c.save();c.beginPath();c.rect(mx,my,CELL,CELL);c.clip();c.globalCompositeOperation='source-in';box(c,mx,my,CELL,CELL,'#ffffff');c.restore();
    }
    // Boss running gear stays planted; only the separate armored hull reacts to impact.
    const chassisX=4*CELL,chassisY=3*CELL,hullX=5*CELL,hullY=3*CELL;
    c.drawImage(this.image,5*CELL*r,0,CELL*r,CELL*r,chassisX,chassisY,CELL,CELL);
    c.clearRect(chassisX+32,chassisY+24,64,88);
    c.drawImage(this.image,(5*CELL+32)*r,24*r,64*r,88*r,hullX+32,hullY+24,64,88);
    for (const index of [30,32]) {
      const x=index%8*CELL,y=Math.floor(index/8)*CELL;
      c.drawImage(this.image,index===30?hullX*r:0,index===30?hullY*r:0,CELL*r,CELL*r,x,y,CELL,CELL);
      c.save();c.beginPath();c.rect(x,y,CELL,CELL);c.clip();c.globalCompositeOperation='source-in';
      box(c,x,y,CELL,CELL,'#ffffff');c.restore();
    }
    for(let tier=0;tier<3;tier++){
      c.save();c.translate((40+tier)%8*CELL+64,Math.floor((40+tier)/8)*CELL+68);this.turret(c,0,tier,false);c.restore();
      c.save();c.translate((43+tier)%8*CELL+64,Math.floor((43+tier)/8)*CELL+68);
      box(c,-4,-46,8,35,'#11252e');box(c,-3,-45,3,32,'#94aaa4');box(c,-5,-47,10,7,'#263e47');box(c,-3,-47,6,2,tier===2?'#f4bf68':tier===1?'#cba051':'#b0b5a5');c.restore();
    }
    c.drawImage(this.image,4*CELL*r,4*CELL*r,CELL*r,CELL*r,6*CELL,5*CELL,CELL,CELL);
    c.save();c.beginPath();c.rect(6*CELL,5*CELL,CELL,CELL);c.clip();c.globalCompositeOperation='source-in';box(c,6*CELL,5*CELL,CELL,CELL,'#FBBF24');c.restore();
  }
  draw(c: CanvasRenderingContext2D, index: number, x: number, y: number, size = 90): void {
    const r=this.resolution;
    c.drawImage(this.image,index%8*CELL*r,Math.floor(index/8)*CELL*r,CELL*r,CELL*r,x-size/2,y-size*68/128,size,size);
  }
  card(id: string): string {
    const cached=this.cards.get(id);if(cached)return cached;
    const canvas=document.createElement('canvas');canvas.width=420;canvas.height=210;
    const c=canvas.getContext('2d')!;
    c.translate(210,112);c.strokeStyle='#a2937040';c.lineWidth=1;
    for(let i=-180;i<190;i+=24){c.beginPath();c.moveTo(i,-100);c.lineTo(i,90);c.stroke();}
    for(let i=-100;i<100;i+=24){c.beginPath();c.moveTo(-190,i);c.lineTo(190,i);c.stroke();}
    const kind=id==='chain'||id==='storm'?1:id==='shatter'?2:id==='range'||id==='pierce'?3:0;
    c.save();c.rotate(-.22);this.draw(c,id==='core'?1:id==='speed'||id==='magnet'||id==='scrap'?0:8+kind*3+1,0,0,190);c.restore();
    c.setLineDash([4,4]);c.strokeStyle='#947b4e';c.beginPath();c.arc(0,0,85,-.6,3.7);c.stroke();c.setLineDash([]);
    if(id==='scrap'||id==='magnet') for(let i=0;i<5;i++){const x=-130+i*17,y=45-i*13;c.save();c.translate(x,y);c.rotate(.5);box(c,-5,-7,10,14,'#b97525');box(c,-3,-6,6,10,'#ffc455');c.restore();}
    // Illustrate the offered effect, rather than relying on a generic class icon.
    c.lineCap='round';c.lineJoin='round';
    if(id==='haste'||id==='multi'||id==='crit') {
      c.fillStyle='#a76335';
      for(let i=0;i<3;i++){c.save();c.translate(72+i*27,-56+i*19);c.rotate(.2);box(c,-3,-22,7,32,'#d7a64e');box(c,-2,-23,5,13,'#ffdb7a');c.restore();}
      c.strokeStyle='#518b88';c.lineWidth=4;for(let i=0;i<3;i++){c.beginPath();c.moveTo(55+i*22,-12);c.lineTo(63+i*22,-22);c.stroke();}
    } else if(id==='storm'||id==='chain') {
      for(let i=0;i<3;i++){const x=90+i%2*40,y=-45+i*43;disc(c,x,y,12,'#b26946','#455b5a',2);c.strokeStyle='#4d9eaa';c.lineWidth=4;c.beginPath();c.moveTo(13,-30);c.lineTo(49,-42+i*13);c.lineTo(40,-17+i*18);c.lineTo(x,y);c.stroke();disc(c,x,y,3,'#eac265');}
    } else if(id==='shatter') {for(let i=0;i<6;i++){c.save();c.translate(100,15);c.rotate(i*Math.PI/3);box(c,-2,-37,4,24,'#65aab0');c.restore();}}
    else if(id==='pierce'||id==='range'){c.strokeStyle='#bc7545';c.lineWidth=5;c.beginPath();c.moveTo(0,-60);c.lineTo(0,-95);c.stroke();}
    const url=canvas.toDataURL('image/png');this.cards.set(id,url);return url;
  }
  private pad(c: Ink): void {
    shape(c,'M-36-29 L-25-40 H25 L38-27 V27 L25 40 H-25 L-38 27Z','#090f13');
    shape(c,'M-36-34 L-25-45 H25 L36-34 V22 L25 33 H-25 L-36 22Z','#38484a');
    shape(c,'M-28-28 L-19-36 H19 L28-28 V17 L19 25 H-19 L-28 17Z','#1b2a2e');
    for(let i=0;i<5;i++)box(c,-20+i*9,25,5,4,i%2?'#282d2b':'#ae9451');
    bolt(c,-28,-31);bolt(c,28,-31);bolt(c,-28,19);bolt(c,28,19);
    box(c,-20,-25,40,1,'#72847b');
  }
  private mech(c: Ink): void {
    pipe(c,'M-14 15 Q-34 20-35-8','#b57b49',5);
    shape(c,'M-26-22 L-16-30 H13 L26-18 V16 L15 26 H-15 L-26 16Z','#778f84');
    shape(c,'M-22-23 L-12-32 H10 L22-21 V10 L12 20 H-12 L-22 11Z','#e1d4af');
    shape(c,'M11-29 L22-21 V10 L12 20 H6 V-10Z','#a29777','#a29777',0);
    shape(c,'M-15-22 L-9-28 H7 L15-20 V-3 H-15Z','#324850');
    shape(c,'M-13-19 L-7-23 H10 V-9 L4-5 H-13Z','#f3ad46');
    box(c,-11,-20,17,3,'#ffe9a4');box(c,8,-18,3,7,'#be6d36');
    // A high-visibility hardhat and broad shoulder silhouette belong only to the engineer.
    shape(c,'M-20-18 V-27 Q-18-40-3-40 Q12-39 14-28 V-18Z','#e4a140');
    shape(c,'M-19-28 Q-15-40-3-40 V-25 H-19Z','#ffd06b','#ffd06b',0);
    box(c,-23,-23,40,5,'#f4bd54');box(c,-17,-16,29,7,'#182f39');box(c,-12,-15,19,3,'#b3e0d6');
    shape(c,'M-35-15 L-28-22 H-21 V5 L-29 9 H-37Z','#d3c9a7');
    shape(c,'M25-15 L34-10 V10 L22 15 L17 6Z','#c2b99c');
    box(c,-36,-12,7,12,'#cb7545');box(c,21,-9,9,9,'#525f5c');
    box(c,-34,-17,9,4,'#f4e4b7');box(c,-33,-10,4,9,'#e1b46c');
    shape(c,'M5-32 H17 L20-9 L16 1 H4Z','#354a4f');
    box(c,7,-40,9,25,'#718b86');box(c,8,-43,7,8,'#17272c');box(c,9,-42,3,5,'#bac8ad');
    box(c,-12,8,23,5,'#586a62');box(c,-9,10,6,2,'#f3ad46');bolt(c,-18,13);bolt(c,17,13);wear(c);
    pipe(c,'M-14-28 V-39','#627d79',2);disc(c,-14,-41,2,'#ffbc59');
  }
  private reactor(c: Ink): void {
    shape(c,'M-42-24 L-24-42 H24 L42-24 V26 L24 43 H-24 L-42 26Z','#0a141a');
    shape(c,'M-40-30 L-24-46 H24 L40-30 V17 L24 33 H-24 L-40 17Z','#65705f');
    for(let i=0;i<4;i++){c.save();c.rotate(i*Math.PI/2);shape(c,'M-34-24 L-24-35 H-16 V-19 L-24-11 H-35Z','#c0b68f');box(c,-31,-25,5,14,'#d48a45');bolt(c,-27,-28);c.restore();}
    disc(c,0,-7,28,'#273e44');disc(c,0,-9,22,'#0b242c');disc(c,0,-10,16,'#eab34b');disc(c,-2,-13,9,'#d4f7ce');
    box(c,-7,-35,14,7,'#e6d7a9');box(c,-10,19,20,5,'#17272b');
    for(let i=0;i<4;i++)box(c,-7+i*4,20,2,3,'#71e6c7');
    if(FOUNDRY_ART){
      // Machined retaining ring, segmented status lamps and a hot glass power cell.
      for(let i=0;i<12;i++){
        c.save();c.translate(0,-9);c.rotate(i*Math.PI/6);
        shape(c,'M-3-29 H3 L4-25 H-4Z',i%3===0?'#f8d17c':'#6e9ca4','#152b34',.7);
        c.restore();
      }
      disc(c,0,-10,15,'#c87e28','#ffe9a2',1);
      disc(c,-1,-12,10,'#ffe6a0','#ffd16c',1);
      disc(c,-3,-15,5,'#ffffed','#fff4bc',.5);
      for(let side=-1;side<=1;side+=2){
        box(c,side*35-3,-13,6,20,'#184350');box(c,side*35-1,-11,2,15,'#75fff0');
        bolt(c,side*30,19);bolt(c,side*30,-26);
      }
      pipe(c,'M-27 23 L-20 29 H20 L27 23','#6ccad1',1.2);
    }
  }
  private turret(c: Ink, kind: number, tier: number, includeBarrels=true): void {
    const trim=tier===2?'#f4bf68':tier===1?'#cba051':'#b0b5a5';
    disc(c,0,5,27+tier*3,'#132127');disc(c,0,0,25+tier*3,'#526762');
    shape(c,'M-21-18 L-12-27 H14 L23-16 V17 L12 23 H-13 L-23 13Z','#4A5568');
    shape(c,'M-18-20 L-9-27 H12 L20-16 V9 L9 17 H-11 L-20 9Z','#718096');
    if(tier>0){box(c,-23,-10,5,24,trim);box(c,18,-10,5,24,trim);}
    if(kind===0){
      pipe(c,'M-12 8 Q-38 20-34-8','#5b4932',10);
      for(let i=0;i<6;i++){c.save();c.translate(-31-i%2*2,-8+i*5);c.rotate(-.35);box(c,-5,-2,11,4,'#c9a25e');box(c,3,-2,4,4,'#f1c881');c.restore();}
      const barrels=tier===2?4:tier===1?2:1;
      if(includeBarrels)for(let i=0;i<barrels;i++){const x=(i-(barrels-1)/2)*8;box(c,x-4,-46,8,35,'#11252e');box(c,x-3,-45,3,32,'#94aaa4');box(c,x-5,-47,10,7,'#263e47');box(c,x-3,-47,6,2,trim);}
      shape(c,'M-16-18 L-12-26 H12 L17-16 V4 L9 13 H-10 L-17 4Z','#69735c');
      box(c,-13,-19,26,5,trim);box(c,-7,-10,14,16,'#354f53');box(c,-5,-7,10,4,'#e2c889');
    } else if(kind===1){
      pipe(c,'M-22 12 Q-44-5-22-20','#b66c43',4);
      box(c,-9,-39,18,48,'#8e6544');
      for(let i=0;i<4+tier;i++){shape(c,`M-18 ${-36+i*7} L-14 ${-40+i*7} H14 L18 ${-36+i*7} L13 ${-32+i*7} H-13Z`,i%2?'#a4b9b3':'#e2dfc8');}
      disc(c,0,-39,12+tier*3,'#345664');disc(c,-3,-42,7+tier,'#91e4d5');
      if(tier>0){pipe(c,'M-27 7 V-22 M27 7 V-22',trim,4);disc(c,-27,-24,6,'#e0dbbd');disc(c,27,-24,6,'#e0dbbd');}
    } else if(kind===2){
      shape(c,'M-22-29 Q-30-29-30-18 V10 Q-30 20-20 20 H-12 V-29Z','#639da4');
      box(c,-28,-17,15,5,'#d0e9d4');box(c,-28,8,15,5,'#c9e2cf');
      pipe(c,'M-17-24 Q6-40 10-21','#9bc6bd',4);
      shape(c,'M-5-32 H14 L22-16 L16 3 H-3 L-11-13Z','#5b848c');
      box(c,-2,-43,14,28,'#b2d8ce');box(c,0,-44,10,6,'#244b5b');
      for(let i=0;i<4;i++)box(c,-3,-35+i*5,16,2,'#e0f0d7');
      disc(c,7,1,9,'#20424c');disc(c,7,1,5,'#b0e4db');
      if(tier===2){shape(c,'M-13-17 L-29-37 L-24-42 L-7-21Z','#d5efe2');shape(c,'M14-18 L31-37 L36-31 L20-10Z','#d5efe2');}
    } else {
      shape(c,'M-19 12 L-14-42 L-6-52 H-1 V5Z','#4e727a');
      shape(c,'M19 12 L14-42 L6-52 H1 V5Z','#4e727a');
      box(c,-11,-42,5,44,'#d2c9a7');box(c,6,-42,5,44,'#d2c9a7');
      for(let i=0;i<5;i++){box(c,-20,-28+i*7,11,3,'#213e47');box(c,9,-28+i*7,11,3,'#213e47');}
      box(c,-3,-37,6,36,tier===2?'#f0a5b0':'#81d5d0');disc(c,0,11,12,'#374f53');disc(c,0,10,6,trim);
    }
    bolt(c,-15,17);bolt(c,15,17);wear(c);
    if(FOUNDRY_ART){
      // Fine machining is rendered into the atlas, including the split barrel bodies.
      pipe(c,'M-18 12 L-12 19 H12 L19 12','#adc6c9',.8);
      for(let side=-1;side<=1;side+=2){
        box(c,side*20-1,-4,2,10,'#223843');box(c,side*20-1,-4,1,8,kind===0?'#f1c76f':'#7be1ed');
        for(let i=0;i<3;i++)box(c,side*17-2,2+i*3,4,1,'#101e28');
      }
      if(kind===3){box(c,-2,-38,1,35,'#e6ffff');box(c,1,-36,1,32,'#50dbec');}
      if(kind===1){c.strokeStyle='#d6fffa';c.lineWidth=.8;c.beginPath();c.arc(-3,-42,5+tier,Math.PI,Math.PI*1.65);c.stroke();}
    }
    if(tier===2){box(c,-11,20,22,3,'#f1b352');box(c,-7,20,5,3,'#fff1b7');}
  }
  private strategicEnemy(c: Ink, kind: number): void {
    if(kind===0) {
      pipe(c,'M-19 7 L-33 24 L-36 16 M19 7 L33 24 L36 16','#586579',6);
      shape(c,'M-30-17 L0-36 L30-17 V17 L0 34 L-30 17Z','#19232e');
      shape(c,'M-24-14 L0-28 L24-14 V13 L0 26 L-24 13Z','#4b6b7b');
      shape(c,'M-20-17 L0-29 L20-17 L12-7 H-12Z','#90c6dc');
      box(c,-16,0,32,9,'#26353d');box(c,-9,2,18,3,'#d4eff3');
      pipe(c,'M0 13 V23','#d4a36e',3);bolt(c,-18,14);bolt(c,18,14);
    } else if(kind===1) {
      pipe(c,'M-12 8 L-29 24 L-37 15 M12 8 L29 24 L37 15','#596274',5);
      shape(c,'M0-29 L20-12 L16 21 L0 30 L-16 21 L-20-12Z','#695572');
      pipe(c,'M-14-6 L-29-28 L-23-40 M14-6 L29-28 L23-40','#b49cc7',5);
      disc(c,-23,-39,5,'#e1bafa');disc(c,23,-39,5,'#e1bafa');
      shape(c,'M-9-14 H9 L13 1 L0 14 L-13 1Z','#272637');disc(c,0,-1,7,'#c691ee');
      box(c,-5,17,10,4,'#e2be6a');bolt(c,-12,9);bolt(c,12,9);
    } else {
      for(let i=0;i<3;i++){
        c.save();c.rotate(i*Math.PI*2/3);
        pipe(c,'M0 0 L0-27 L9-35','#7c795c',5);
        disc(c,0,-15,19,'#6a6652');disc(c,0,-17,12,'#d1a747');disc(c,-2,-20,5,'#fff0a1');c.restore();
      }
      disc(c,0,0,8,'#293239');bolt(c,0,0);
    }
  }
  private enemy(c: Ink, kind: number): void {
    if(kind===1){
      pipe(c,'M-7 9 L-27 23 L-38 19 M7 9 L27 23 L38 19','#526878',5);
      shape(c,'M0-38 L22 6 L13 28 H-13 L-22 6Z','#1a202a');shape(c,'M0-34 L17 2 L9 20 H-9 L-17 2Z','#bc7950');
      shape(c,'M0-26 L9-2 L0 5 L-9-2Z','#e5ba73');box(c,-6,8,12,4,'#fbd49a');disc(c,0,10,3,'#fb8050');return;
    }
    if(kind===2){
      shape(c,'M-37-23 L-26-32 H26 L37-23 V22 L27 32 H-27 L-37 22Z','#18202a');
      shape(c,'M-34-26 H-20 V26 H-34Z','#566477');shape(c,'M20-26 H34 V26 H20Z','#566477');
      for(let y=-22;y<27;y+=8){box(c,-36,y,18,4,'#283849');box(c,18,y,18,4,'#283849');}
      shape(c,'M-23-22 L-12-33 H13 L24-22 V16 L11 26 H-12 L-23 15Z','#a05a52');
      shape(c,'M11-29 L24-22 V16 L11 26 H5 V-10Z','#753e41','#753e41',0);
      shape(c,'M-16-22 H16 V-5 L8 2 H-8 L-16-5Z','#d28a68');box(c,-13,-15,26,6,'#212f38');box(c,-10,-14,20,3,'#ffae65');
      box(c,-14,8,28,6,'#522e35');bolt(c,-14,16);bolt(c,14,16);return;
    }
    if(kind===3){
      for(let i=0;i<3;i++)for(let s=-1;s<=1;s+=2){c.save();c.scale(s,1);pipe(c,`M18 ${-15+i*16} L40 ${-24+i*19} L49 ${-10+i*19}`,'#71808a',8);c.restore();}
      shape(c,'M-29-29 L-14-42 H17 L31-26 V25 L16 38 H-15 L-31 22Z','#273b49');
      shape(c,'M-24-27 L-11-37 H12 L26-23 V7 L13 20 H-13 L-26 7Z','#b7604b');
      shape(c,'M-13-31 H14 L20-22 L12-9 H-12 L-20-22Z','#e3a36f');
      box(c,-16,-20,32,8,'#182b37');box(c,-12,-19,24,4,'#ffb353');disc(c,0,10,14,'#263c46');disc(c,0,10,8,'#f7a454');
      box(c,-11,29,22,4,'#705154');bolt(c,-20,16);bolt(c,20,16);return;
    }
    pipe(c,'M-13-8 L-26-19 L-31-9 M13-8 L26-19 L31-9 M-13 9 L-27 22 L-21 29 M13 9 L27 22 L21 29','#648080',5);
    shape(c,'M-16-21 L-7-29 H9 L18-18 V15 L8 23 H-9 L-18 13Z','#a35043');
    shape(c,'M-13-20 L-5-25 H7 L13-17 V-3 H-13Z','#cf8460');box(c,-12,-14,24,7,'#253844');box(c,-8,-13,16,3,'#ffc884');
    shape(c,'M8-23 L18-18 V15 L8 23 H3 V-3Z','#783c3a','#783c3a',0);
    box(c,-10,3,20,4,'#6e3837');box(c,-7,11,14,3,'#e7a36d');bolt(c,-11,16);bolt(c,11,16);
  }
  private bot(c: Ink, repair: boolean): void {
    pipe(c,'M-18-4 L-32-15 M18-4 L32-15','#657b77',4);disc(c,-32,-15,8,'#b7c4af');disc(c,32,-15,8,'#b7c4af');
    shape(c,'M-19-17 L-10-25 H12 L21-13 V11 L10 20 H-10 L-20 11Z',repair?'#88b9b3':'#e0c79a');
    box(c,-12,-10,25,9,'#213942');box(c,-8,-8,16,4,'#8fe4d7');box(c,-7,7,14,3,'#af6f40');
    if(repair){box(c,-2,3,4,14,'#f0e8c7');box(c,-7,8,14,4,'#f0e8c7');}
  }
}
let art: WorkshopArt | undefined;
export function workshopArt(): WorkshopArt { return art ??= new WorkshopArt(); }
