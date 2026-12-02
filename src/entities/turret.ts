import { BALANCE as B, evolutionTier, type RunModifiers } from '../config/balance';
import type { Pad } from './pad';

export function turretRange(pad: Pad, modifiers: RunModifiers): number {
  const tier = evolutionTier(pad.level);
  return B.turret[pad.turretKind].range * modifiers.turretRange * (pad.kind === 'cryo' ? B.evolution.cryoRange[tier] : 1);
}

function fillRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); }
function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, line = 3): void { ctx.strokeStyle = color; ctx.lineWidth = line; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); }

/** Distinct Canvas silhouettes; animation uses simulation time and stops on drafts. */
export function drawTurret(ctx: CanvasRenderingContext2D, pad: Pad, time: number, reducedMotion: boolean): void {
  const tier = evolutionTier(pad.level);
  const accent = tier === 2 ? '#ffd980' : tier === 1 ? '#83e6f5' : B.turret[pad.turretKind].color;
  ctx.save();
  const phase = 1 - pad.recoil / B.polish.recoilSeconds;
  const recoil = pad.recoil > 0 ? Math.cos(phase * Math.PI * 1.75) * Math.exp(-phase * 3.5) * B.polish.recoilPixels : 0;
  const bounce = reducedMotion ? 1 : 1 + Math.sin(pad.upgradeFx / B.fx.upgradeLife * Math.PI * 3) * pad.upgradeFx * 0.16;
  ctx.scale(bounce, bounce);
  if (tier === 2) {
    ctx.save(); ctx.rotate(reducedMotion ? 0 : time * 0.7);
    for (let i = 0; i < 8; i++) { ctx.rotate(Math.PI / 4); fillRect(ctx, -5, -28, 10, 7, '#b89b57'); }
    ctx.restore();
  }
  fillRect(ctx, -21, -19, 42, 40, tier === 2 ? '#76603c' : '#4d5d58');
  fillRect(ctx, -17, -16, 34, 32, '#263d37');
  if (tier > 0) { fillRect(ctx, -20, 11, 40, 3, accent); fillRect(ctx, -20, -15, 3, 28, accent); }
  if (pad.kind === 'tesla') {
    ctx.translate(0, recoil * .5);
    fillRect(ctx, -8, -25, 16, 37, '#a77f55');
    for (let i = 0; i < 3 + tier; i++) fillRect(ctx, -14 - tier * 2, -21 + i * 7, 28 + tier * 4, 3, accent);
    if (tier >= 1) circle(ctx, 0, -13, 22, accent, 2);
    if (tier === 2) {
      circle(ctx, 0, -16, 9, '#f09df8', 5);
      for (let i = 0; i < 3; i++) { const a = time * (reducedMotion ? 0 : 2) + i * Math.PI * 2 / 3; fillRect(ctx, Math.cos(a) * 25 - 3, -16 + Math.sin(a) * 15 - 3, 6, 6, '#f0acff'); }
    }
  } else if (pad.kind === 'cryo') {
    if (tier === 2) {
      ctx.strokeStyle = accent; ctx.lineWidth = 4; ctx.beginPath();
      for (let i = 0; i <= 6; i++) { const a = i * Math.PI / 3; ctx.lineTo(Math.cos(a) * 22, Math.sin(a) * 22); } ctx.closePath(); ctx.stroke();
      circle(ctx, 0, 0, 10 + recoil * .4, '#b9faff', 6);
    } else {
      ctx.save(); ctx.rotate(pad.angle + Math.PI / 2);
      const nozzles = tier === 1 ? 3 : 1;
      for (let i = 0; i < nozzles; i++) { ctx.save(); ctx.rotate((i - (nozzles - 1) / 2) * 0.7); fillRect(ctx, -5, -30 + recoil, 10, 24, accent); ctx.restore(); }
      circle(ctx, 0, 0, 11, '#9bdee0', 5); ctx.restore();
    }
  } else {
    ctx.save(); ctx.rotate(pad.angle + Math.PI / 2);
    if (pad.kind === 'gatling') {
      const barrels = B.evolution.gatlingBarrels[tier];
      for (let i = 0; i < barrels; i++) {
        const x = (i - (barrels - 1) / 2) * 7;
        const rotationOffset = tier === 2 && !reducedMotion ? Math.sin(time * 12 + i * Math.PI / 2) * 2 : 0;
        fillRect(ctx, x - 2, -34 + rotationOffset + recoil, 5, 26, accent);
        if (pad.flash > 0) fillRect(ctx, x - 3, -42, 7, 10, '#fff8c6');
      }
      fillRect(ctx, -11, -9, 22, 20, '#3c554c'); fillRect(ctx, -5, -6, 10, 8, accent);
    } else {
      ctx.translate(0, recoil);
      fillRect(ctx, -12 - tier * 3, -35 - tier * 3, 5, 42, accent); fillRect(ctx, 7 + tier * 3, -35 - tier * 3, 5, 42, accent);
      fillRect(ctx, -6, -30, 12, 34, '#9a9686');
      if (tier === 2) { ctx.fillStyle = '#eea3ff'; ctx.beginPath(); ctx.moveTo(0, -43); ctx.lineTo(12, -20); ctx.lineTo(0, -9); ctx.lineTo(-12, -20); ctx.closePath(); ctx.fill(); }
      if (pad.flash > 0) fillRect(ctx, -4 - tier * 2, -48, 8 + tier * 4, 16, '#fff1cf');
    }
    ctx.restore();
  }
  ctx.restore();
}
