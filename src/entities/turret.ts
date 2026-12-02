import { BALANCE as B, evolutionTier, type RunModifiers } from '../config/balance';
import type { Pad } from './pad';
import { workshopArt } from '../rendering/workshopArt';
import { buildPopScale } from '../core/microJuice';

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
  workshopArt().draw(ctx,8+kind*3+tier,0,recoil,100+tier*4);
  if(pad.flash>0 && pad.kind!=='tesla') {
    ctx.fillStyle='#fff0bb';ctx.beginPath();ctx.moveTo(-5,-35+recoil);ctx.lineTo(-10,-46+recoil);ctx.lineTo(-2,-43+recoil);ctx.lineTo(1,-54+recoil);ctx.lineTo(8,-41+recoil);ctx.lineTo(4,-34+recoil);ctx.closePath();ctx.fill();
  }
  if(tier===2 && !reducedMotion) {
    ctx.globalAlpha=.6+Math.sin(time*5)*.25;ctx.fillStyle=pad.kind==='tesla'?'#a8e8f3':'#ffe4a3';ctx.fillRect(-3,15,6,3);ctx.globalAlpha=1;
  }
  ctx.restore();
}
