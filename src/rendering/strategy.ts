import { BALANCE as B } from '../config/balance';
import type { Game } from '../systems/game';
import type { WorkshopArt } from './workshopArt';

type Enemy = Game['enemies']['items'][number];
const DASH = [5, 5];
const EMPTY: number[] = [];
export function drawStrategicHull(ctx: CanvasRenderingContext2D, e: Enemy, art: WorkshopArt, time: number, reducedMotion: boolean): void {
  const kind = e.kind === 'shielded' ? 0 : e.kind === 'disruptor' ? 1 : 2;
  ctx.save();ctx.translate(reducedMotion?0:e.joltX,reducedMotion?0:e.joltY);
  if(kind===0)ctx.rotate(e.facing+Math.PI/2);
  else if(!reducedMotion)ctx.translate(0,-Math.abs(Math.sin(e.gait))*1.2);
  art.draw(ctx,47+kind,0,0,76);
  if(e.flash>0){ctx.globalAlpha=.6;art.draw(ctx,50+kind,0,0,76);ctx.globalAlpha=1;}
  if(kind===2){
    ctx.globalCompositeOperation='lighter';ctx.globalAlpha=reducedMotion?.35:.24+Math.sin(time*5+e.phase)*.12;
    ctx.strokeStyle='#ffda68';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,17,0,Math.PI*2);ctx.stroke();
  }
  ctx.restore();
  if(kind===0){
    ctx.save();ctx.rotate(e.facing);ctx.globalCompositeOperation='lighter';
    ctx.strokeStyle='#38bdf855';ctx.lineWidth=7;ctx.beginPath();ctx.arc(0,0,27,-B.archetypes.shieldedArcRad/2,B.archetypes.shieldedArcRad/2);ctx.stroke();
    ctx.strokeStyle='#c8f5ff';ctx.lineWidth=2;ctx.stroke();ctx.restore();
  }
}
export function drawEmpTelegraphs(ctx: CanvasRenderingContext2D, game: Game, scale: number): void {
  ctx.save();
  for(const e of game.enemies.items){
    if(!e.active||e.kind!=='disruptor'||!e.charging)continue;
    const pad=game.pads[e.empTarget];if(!pad)continue;
    const progress=1-e.charge/B.archetypes.disruptorChargeSeconds;
    ctx.strokeStyle='#090c12';ctx.lineWidth=4/scale;ctx.beginPath();ctx.moveTo(e.x,e.y);ctx.lineTo(pad.x,pad.y);ctx.stroke();
    ctx.strokeStyle='#dab1ff';ctx.lineWidth=1.5/scale;ctx.setLineDash(DASH);ctx.lineDashOffset=-game.elapsed*12;ctx.stroke();ctx.setLineDash(EMPTY);
    ctx.fillStyle='#a855f715';ctx.beginPath();ctx.arc(pad.x,pad.y,42,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#e0b8ff';ctx.lineWidth=2/scale;ctx.beginPath();ctx.arc(pad.x,pad.y,42,-Math.PI/2,-Math.PI/2+Math.PI*2*progress);ctx.stroke();
    // Converging brackets identify the affected machine rather than the player's position.
    ctx.strokeRect(pad.x-31,pad.y-31,62,62);
    if (game.campaignStage >= 0 && game.player.interceptTarget >= 0 && game.enemies.items[game.player.interceptTarget] === e) {
      ctx.strokeStyle='#ffda88';ctx.lineWidth=2.5/scale;
      ctx.beginPath();ctx.arc(e.x,e.y,27,0,Math.PI*2);ctx.stroke();
      ctx.beginPath();ctx.moveTo(e.x-34,e.y);ctx.lineTo(e.x-23,e.y);ctx.moveTo(e.x+23,e.y);ctx.lineTo(e.x+34,e.y);ctx.stroke();
    }
  }
  ctx.restore();
}
export function drawDisabledTurret(ctx: CanvasRenderingContext2D, time: number, remaining: number, reducedMotion: boolean): void {
  ctx.save();ctx.strokeStyle='#090c12';ctx.lineWidth=6;ctx.beginPath();ctx.moveTo(-12,-12);ctx.lineTo(12,12);ctx.moveTo(12,-12);ctx.lineTo(-12,12);ctx.stroke();
  ctx.strokeStyle='#e1bcff';ctx.lineWidth=2;ctx.stroke();
  ctx.beginPath();ctx.arc(0,0,35,-Math.PI/2,-Math.PI/2+Math.PI*2*remaining/B.archetypes.disruptorDisableSeconds);ctx.stroke();
  if(reducedMotion||Math.sin(time*16)>.1){ctx.beginPath();ctx.moveTo(-27,-8);ctx.lineTo(-20,-16);ctx.lineTo(-23,-2);ctx.lineTo(-16,-6);ctx.stroke();}
  ctx.restore();
}
export function drawRushWarnings(ctx: CanvasRenderingContext2D, game: Game, width: number, height: number): void {
  if(game.wave.phase!=='combat' && !(game.campaignStage >= 0 && game.wave.phase === 'countdown'))return;
  const portrait=width<height,landscape=height<500&&!portrait;
  const left=landscape?225:portrait?24:235,right=width-(landscape?205:portrait?24:215);
  const top=portrait?Math.min(258,height/2-45):100,bottom=height-(portrait?210:80);
  ctx.save();ctx.lineJoin='miter';
  for(let side=0;side<4;side++){
    if(!game.wave.warnings[side])continue;
    const x=side===0?left:side===1?right:width*.70,y=side===2?top:side===3?bottom:portrait?height*.38:(top+bottom)/2;
    ctx.save();ctx.translate(x,y);ctx.rotate(side===0?0:side===1?Math.PI:side===2?Math.PI/2:-Math.PI/2);
    ctx.globalAlpha=.65+.35*game.wave.warnings[side];
    for(let pass=0;pass<2;pass++){
      ctx.strokeStyle=pass?'#ff9488':'#090c12';ctx.lineWidth=pass?3:7;
      ctx.beginPath();ctx.moveTo(-7,-10);ctx.lineTo(3,0);ctx.lineTo(-7,10);ctx.moveTo(1,-10);ctx.lineTo(11,0);ctx.lineTo(1,10);ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}
