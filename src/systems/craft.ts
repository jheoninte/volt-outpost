import { ObjectPool } from '../core/pool';
import { BALANCE as B } from '../config/balance';

export const CombatSound = { bulletHit: 8, energyHit: 9, bossBulletHit: 10, bossEnergyHit: 11, explosion: 12, bossExplosion: 13 } as const;
export type CombatSoundKind = typeof CombatSound[keyof typeof CombatSound];
export type WeaponSound = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | CombatSoundKind; // Gatling, Tesla, cryo, shatter, charge, rail.

/** Cosmetic RNG and bounded craft state never consume the economy/combat random stream. */
export class Craft {
  readonly scars = new ObjectPool(128, () => ({ active: false as boolean, serial: 0, x: 0, y: 0, endX: 0, endY: 0, size: 0, angle: 0, kind: 0, life: 0 }));
  readonly bits = new ObjectPool(192, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 0, size: 0, angle: 0, spin: 0, kind: 0 }));
  readonly heat = new ObjectPool(24, () => ({ active: false, x: 0, y: 0, endX: 0, endY: 0, life: 0, flash: 0, serial: 0 }));
  readonly stamps = new ObjectPool(8, () => ({ active: false, x: 0, y: 0, life: 0, kind: 0 }));
  readonly sounds = new ObjectPool(64, () => ({ active: false as boolean, serial: 0, kind: 0 as WeaponSound, value: 0 }));
  private soundTime = 0;
  private readonly impactReady = new Float64Array(6);
  soundSerial = 0;
  trauma = 0;
  serial = 0;
  railSerial = 0;
  revision = 0;
  kickX = 0; kickY = 0; kickVX = 0; kickVY = 0;
  bannerTime = 0; bannerBoss = false; bannerWave = 0;
  private seed = 147;
  private casingCursor = 0;
  reset(): void {
    this.scars.clear(); this.bits.clear(); this.heat.clear(); this.stamps.clear();
    this.soundTime=0;this.impactReady.fill(0);
    this.sounds.clear();this.soundSerial=0;this.trauma=0;
    this.serial = this.railSerial = this.casingCursor = 0; this.seed = 147; this.revision++;
    this.kickX = this.kickY = this.kickVX = this.kickVY = this.bannerTime = 0;
    this.bannerWave = 0; this.bannerBoss = false;
  }
  random(): number { this.seed = Math.imul(this.seed,1664525)+1013904223|0; return (this.seed>>>0)/4294967296; }
  nextCasing(): number { return this.casingCursor++ % 120; }
  sound(kind: WeaponSound,value=0): void {
    const event=this.sounds.items[this.soundSerial%this.sounds.items.length];
    event.active=true;event.serial=++this.soundSerial;event.kind=kind;event.value=value;
  }
  impact(kind: CombatSoundKind): void {
    const index=kind-CombatSound.bulletHit;
    if(this.soundTime+1e-9<this.impactReady[index])return;
    const cooldown=kind===CombatSound.bossExplosion?B.audio.bossExplosionCooldown
      :kind===CombatSound.explosion?B.audio.explosionCooldown
      :kind>=CombatSound.bossBulletHit?B.audio.bossImpactCooldown:B.audio.impactCooldown;
    this.impactReady[index]=this.soundTime+cooldown;
    this.sound(kind);
  }
  addTrauma(amount: number): void {this.trauma=Math.min(.3,this.trauma+amount);}
  scar(x: number,y: number,size: number,kind = 0,endX = x,endY = y): void {
    const mark = this.scars.items[this.serial % this.scars.items.length];
    mark.active = true; mark.serial = ++this.serial; mark.x=x;mark.y=y;mark.endX=endX;mark.endY=endY;
    mark.size=size;mark.kind=kind;mark.angle=this.random()*Math.PI*2;
    mark.life=kind===2?B.caliber.railScarSeconds:0;
  }
  leak(x: number,y: number): void {
    for(let kind=0;kind<2;kind++){
      const bit=this.bits.acquire();if(!bit)return;
      bit.x=x;bit.y=y;bit.vx=(this.random()-.5)*18;bit.vy=kind?-30:-17;
      bit.kind=kind===0?0:2;bit.life=bit.maxLife=kind===0?.65:.22;
      bit.size=kind===0?5:2;bit.angle=0;bit.spin=0;
    }
  }
  shatter(x: number,y: number): void {
    this.sound(3);this.addTrauma(.10);
    for(let i=0;i<10;i++){
      const bit=this.bits.acquire();if(!bit)return;
      const a=this.random()*Math.PI*2,v=60+this.random()*130;
      bit.x=x;bit.y=y;bit.vx=Math.cos(a)*v;bit.vy=Math.sin(a)*v;
      bit.kind=1;bit.life=bit.maxLife=.35+this.random()*.3;
      bit.size=3+this.random()*4;bit.angle=a;bit.spin=(this.random()-.5)*15;
    }
  }
  streak(x: number,y: number,angle: number): void {
    for(let i=0;i<3;i++){
      const bit=this.bits.acquire();if(!bit)return;
      const a=angle+(this.random()-.5)*.28;
      bit.x=x+Math.cos(angle)*10;bit.y=y+Math.sin(angle)*10;
      bit.vx=Math.cos(a)*(180+this.random()*120);bit.vy=Math.sin(a)*(180+this.random()*120);
      bit.angle=a;bit.kind=3;bit.spin=0;bit.size=11+this.random()*9;bit.life=bit.maxLife=.14+this.random()*.06;
    }
  }
  stamp(x: number,y: number,kind: number): void {
    const stamp=this.stamps.acquire();if(!stamp)return;
    stamp.x=x;stamp.y=y;stamp.kind=kind;stamp.life=.85;
  }
  rail(x: number,y: number,endX: number,endY: number,angle: number): void {
    this.railSerial++;
    const heat=this.heat.acquire();if(heat){heat.x=x;heat.y=y;heat.endX=endX;heat.endY=endY;heat.life=2.5;heat.flash=1/60;heat.serial=this.railSerial;}
    this.scar(x,y,3,2,endX,endY);
    this.kickX=-Math.cos(angle)*B.caliber.railKick;this.kickY=-Math.sin(angle)*B.caliber.railKick;
    this.kickVX=this.kickVY=0;
  }
  announce(wave: number,boss: boolean): void { this.bannerTime=1.2;this.bannerWave=wave;this.bannerBoss=boss; }
  update(dt: number): void {
    this.soundTime+=dt;
    this.bannerTime=Math.max(0,this.bannerTime-dt);
    this.trauma=Math.max(0,this.trauma-dt*2.6);
    for(const mark of this.scars.items)if(mark.active&&mark.kind===2){mark.life-=dt;if(mark.life<=0)mark.active=false;}
    this.kickVX+=(-260*this.kickX-26*this.kickVX)*dt;this.kickVY+=(-260*this.kickY-26*this.kickVY)*dt;
    this.kickX+=this.kickVX*dt;this.kickY+=this.kickVY*dt;
    for(const bit of this.bits.items)if(bit.active){
      bit.life-=dt;if(bit.life<=0){bit.active=false;continue;}
      bit.x+=bit.vx*dt;bit.y+=bit.vy*dt;bit.angle+=bit.spin*dt;
      if(bit.kind===1){bit.vx*=.96;bit.vy*=.96;}else if(bit.kind===0)bit.size+=dt*6;
    }
    for(const heat of this.heat.items)if(heat.active){heat.life-=dt;heat.flash=Math.max(0,heat.flash-dt);if(heat.life<=0)heat.active=false;}
    for(const stamp of this.stamps.items)if(stamp.active){stamp.life-=dt;if(stamp.life<=0)stamp.active=false;}
  }
}
