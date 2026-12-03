import { BALANCE as B, evolutionTier, type RunModifiers } from '../config/balance';
import type { Pad } from './pad';
import { workshopArt } from '../rendering/workshopArt';
import { buildPopScale } from '../core/microJuice';

export function gatlingBarrelIndex(ordinal: number,barrels: number): number {
  const i=ordinal%barrels;return barrels===4?(i===0?0:i===1?3:i===2?1:2):i;
}
export function barrelKick(remaining: number): number {return B.caliber.barrelRecoil*(Math.max(0,remaining)/B.caliber.barrelSeconds)**2;}

export function turretRange(pad: Pad, modifiers: RunModifiers): number {
  const tier = evolutionTier(pad.level);
  return B.turret[pad.turretKind].range * modifiers.turretRange * (pad.kind === 'cryo' ? B.evolution.cryoRange[tier] : 1);
}

/** The atlas owns mechanical detail; only aiming, recoil and assembly move per frame. */
export function drawTurret(ctx: CanvasRenderingContext2D, pad: Pad, time: number, reducedMotion: boolean): void {
  const tier = evolutionTier(pad.level);
  const kind = pad.kind === 'gatling' ? 0 : pad.kind === 'tesla' ? 1 : pad.kind === 'cryo' ? 2 : 3;
  const phase = 1 - pad.recoil / B.polish.recoilSeconds;
  const recoil = pad.recoil > 0 ? Math.cos(phase * Math.PI * 1.75) * Math.exp(-phase * 3.5) * B.polish.recoilPixels : 0;
  ctx.save();
  if (!reducedMotion && pad.popTime > 0) {
    const progress = 1 - pad.popTime / B.micro.buildSeconds;
    ctx.translate(0, -Math.sin(progress * Math.PI) * 8);
    const pop = buildPopScale(progress); ctx.scale(pop,pop);
  }
  if (pad.kind !== 'tesla') ctx.rotate(pad.angle + Math.PI / 2);
  if(kind===0){
    const size=100+tier*4,barrels=B.evolution.gatlingBarrels[tier];
    for(let i=0;i<barrels;i++)workshopArt().draw(ctx,43+tier,(i-(barrels-1)/2)*8*size/128,reducedMotion?0:barrelKick(pad.barrelRecoil[i]),size);
    workshopArt().draw(ctx,40+tier,0,0,size);
    for(let i=0;i<barrels;i++)if(pad.barrelFlash[i]>0){
      ctx.save();ctx.translate((i-(barrels-1)/2)*8*size/128,-43+(reducedMotion?0:barrelKick(pad.barrelRecoil[i])));
      ctx.rotate(pad.muzzleAngle);ctx.scale(pad.muzzleSize,pad.muzzleSize);workshopArt().draw(ctx,37+(pad.shots+i)%3,0,0,34);ctx.restore();
    }
  }else workshopArt().draw(ctx,8+kind*3+tier,0,recoil,100+tier*4);
  if(tier===2 && !reducedMotion && pad.disabled<=0) {
    ctx.globalAlpha=.6+Math.sin(time*5)*.25;ctx.fillStyle=pad.kind==='tesla'?'#a8e8f3':'#ffe4a3';ctx.fillRect(-3,15,6,3);ctx.globalAlpha=1;
  }
  ctx.restore();
}
