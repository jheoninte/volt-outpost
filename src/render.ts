import { t, eventText } from './i18n/index';
import { FONT_INFO, FONT_NUMERIC, FONT_EMPHASIS } from './core/typography';
import { drawStrategicHull, drawEmpTelegraphs, drawDisabledTurret, drawRushWarnings } from './rendering/strategy';
import { BALANCE as B, evolutionTier, SCRAP_GRADES } from './config/balance';
import type { Input } from './core/input';
import { Game, CENTER as half } from './systems/game';
import { drawTurret } from './entities/turret';
import { workshopArt } from './rendering/workshopArt';
import { BackgroundCache, GlowAtlas } from './rendering/background';
import { CameraSpring } from './core/microJuice';
import { EdgeIndicators } from './rendering/edgeIndicators';
import { BattleScars, lightningPoints, drawCraftGround, drawCraftBits, drawCraftBanner, chargeArc } from './rendering/craft';
import { drawCoreRupture } from './rendering/defeat';
import { FoundryDeck, drawFoundryImpacts } from './rendering/foundry';
import { isNativeApp } from './core/nativeShell';

const TRAIL_COLORS = ['#edc979', '#87eaff', '#ffba6b'];
const NO_DASH: number[] = [];
const PAD_DASH = [7, 5];
const REPAIR_DASH = [3, 4];
const GUIDE_DASH = [5, 8];
const RAIL_DASH = [5,5];

export function createRenderer(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, game: Game, input: Input) {
const { player, enemies, bullets, particles } = game;
const foundry = import.meta.env.MODE === 'ios' || isNativeApp ? new FoundryDeck() : null;
const background = foundry ?? new BackgroundCache();
const glows = new GlowAtlas();
const art = workshopArt();
canvas.dataset.backgroundPaints = String(background.paintCount);
canvas.dataset.backgroundMode = typeof OffscreenCanvas !== 'undefined' ? 'offscreen' : 'detached-canvas';
let vignette: CanvasGradient, dangerVignette: CanvasGradient;
const camera = new CameraSpring(half, half + 40);
const edges = new EdgeIndicators();
const scars = new BattleScars();
const lightningX=new Float32Array(7),lightningY=new Float32Array(7);
let lastRailFlash=0,lastCraftRevision=-1;
let defeatAge = 0;
let width = 0, height = 0, scale = 1, dpr = 1, elapsed = 0, coreHp: number = B.core.hp;
let trauma = 0, shakeClock = 0;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const coreGlow = ctx.createRadialGradient(half, half, 12, half, half, 185);
coreGlow.addColorStop(0, '#95f4ff45'); coreGlow.addColorStop(.4, '#5ac7eb18'); coreGlow.addColorStop(1, '#5ac7eb00');
function resize(): void {
  width = window.innerWidth; height = window.innerHeight;
  dpr = Math.min(window.devicePixelRatio || 1, B.polish.maxDpr, Math.max(1, Math.sqrt(B.polish.canvasPixelBudget / (width * height))));
  canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
  const outer = Math.hypot(width, height) / 2;
  vignette = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * .22, width / 2, height / 2, outer);
  vignette.addColorStop(0, '#02050a00'); vignette.addColorStop(.65, '#02050a18'); vignette.addColorStop(1, '#02050a9c');
  dangerVignette = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * .18, width / 2, height / 2, outer);
  dangerVignette.addColorStop(0, '#ff3a2800'); dangerVignette.addColorStop(.55, '#ff3a2810'); dangerVignette.addColorStop(1, '#ff3a28dd');
  scale = Math.min(width / (width < height ? B.camera.portraitSpan : B.camera.desktopSpan), height / 760);
}
function updateCamera(dt: number): void {
  const speed = B.player.speed * game.modifiers.moveSpeed;
  const leadX = reducedMotion ? 0 : player.vx / speed * B.micro.lookAhead / scale;
  const leadY = reducedMotion ? 0 : player.vy / speed * B.micro.lookAhead / scale;
  const viewHalfW = Math.min(half, width / scale / 2), viewHalfH = Math.min(half, height / scale / 2);
  let targetX = Math.max(viewHalfW, Math.min(B.worldSize - viewHalfW, player.x * 0.75 + half * 0.25 + leadX));
  if (game.expansionStage === 0 && viewHalfW > B.expansion.initialHalfWidth + 20) {
    targetX = Math.max(game.rightBound - viewHalfW + 20, Math.min(game.leftBound + viewHalfW - 20, targetX));
  }
  const targetY = Math.max(viewHalfH, Math.min(B.worldSize - viewHalfH, player.y * 0.75 + half * 0.25 + leadY));
  camera.update(dt, targetX, targetY);
}
function resetCamera(): void { camera.x = half; camera.y = half + 40; camera.vx = camera.vy = 0; trauma = shakeClock = 0; }
function rect(x: number, y: number, w: number, h: number, color: string): void { ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), w, h); }
function ring(x: number, y: number, radius: number, color: string, lineWidth = 1): void {
  ctx.strokeStyle = color; ctx.lineWidth = lineWidth; ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.stroke();
}
function floor(): void {
  background.draw(ctx);
  const halfH = B.expansion.halfHeight;
  ctx.strokeStyle = '#84dfc566'; ctx.lineWidth = 4;
  ctx.strokeRect(game.leftBound, half - halfH, game.rightBound - game.leftBound, halfH * 2);
  for (let side = -1; side <= 1; side += 2) {
    const stage = side < 0 ? 1 : 2;
    if (game.expansionStage >= stage) continue;
    const x = half + side * B.expansion.initialHalfWidth;
    ctx.strokeStyle = '#85e5e9'; ctx.globalAlpha = 0.35 + Math.sin(elapsed * 4) * 0.1;
    ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x, half - halfH); ctx.lineTo(x, half + halfH); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.fillStyle = '#a6d9ce'; ctx.textAlign = 'center'; ctx.font = `${Math.max(13, 12 / scale)}px ${FONT_NUMERIC}`;
    // These automatic-expansion labels sit at the far arena edges. In a
    // portrait camera they clip through the resource/core HUD; the sector
    // route already communicates progression, so retain labels on wide views.
    if (width >= height) ctx.fillText(`${t('wave')} ${B.expansion.waves[stage - 1]}`, x - side * 30, half - halfH + 25);
  }
  for (const drill of game.drills) {
    if (drill.stage > game.expansionStage) continue;
    rect(drill.x - 25, drill.y - 21, 50, 43, '#41594b');
    rect(drill.x - 18, drill.y - 16, 36, 32, '#172d26');
    ctx.save(); ctx.translate(drill.x, drill.y); ctx.rotate(reducedMotion || drill.stored >= B.expansion.drillCapacity ? 0 : elapsed * 2);
    rect(-16, -3, 32, 6, '#94d9b8'); rect(-3, -16, 6, 32, '#94d9b8'); ctx.restore();
    ctx.font = `${Math.max(14, 13 / scale)}px ${FONT_NUMERIC}`; ctx.fillStyle = '#b6eecb'; ctx.textAlign = 'center';
    if(drill.stored>=B.expansion.drillCapacity){
      ctx.save();ctx.globalAlpha=reducedMotion?1:.65+Math.sin(elapsed*8)*.35;ctx.fillStyle='#ffe297';
      ctx.beginPath();ctx.moveTo(drill.x,drill.y-40);ctx.lineTo(drill.x+8,drill.y-32);ctx.lineTo(drill.x,drill.y-24);ctx.lineTo(drill.x-8,drill.y-32);ctx.closePath();ctx.fill();ctx.restore();
    }
    ctx.fillText(`${t('drill')} ◇ ${Math.floor(drill.stored)}/${B.expansion.drillCapacity}`, drill.x, drill.y - 48 - 20 / scale);
  }
}
function contactShadow(x: number, y: number, rx: number, ry: number): void {
  ctx.fillStyle='rgba(0,0,0,0.38)';ctx.beginPath();ctx.ellipse(x+4,y+6,rx,ry,0,0,Math.PI*2);ctx.fill();
}
function energyWires(): void {
  const danger=game.coreHp/game.coreMax<=B.micro.warningHp;
  ctx.save();ctx.globalCompositeOperation='lighter';
  for(const pad of game.pads){
    if(!pad.isTurret||!pad.level||pad.unlockStage>game.expansionStage)continue;
    const dx=pad.x-half,dy=pad.y-half,length=Math.abs(dx)+Math.abs(dy);
    if(danger){ctx.globalAlpha=.08+Math.max(0,Math.sin(elapsed*6))*.16;ctx.strokeStyle='#ff755e';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(half,half);ctx.lineTo(pad.x,half);ctx.lineTo(pad.x,pad.y);ctx.stroke();}
    const progress=(elapsed*85+pad.x*.13)%Math.max(1,length);
    const x=progress<Math.abs(dx)?half+Math.sign(dx)*progress:pad.x;
    const y=progress<Math.abs(dx)?half:half+Math.sign(dy)*(progress-Math.abs(dx));
    ctx.globalAlpha=.55;glows.draw(ctx,x,y,7,danger?3:1);rect(x-1.3,y-1.3,2.6,2.6,danger?'#ff9c81':'#a1e3d5');
  }
  ctx.restore();
}
function telegraphs(): void {
  ctx.save();ctx.lineWidth=1.5/scale;
  for(const pad of game.pads)if(pad.charging){
    const range=B.turret.railgun.range*game.modifiers.turretRange;
    ctx.globalAlpha=.5+(1-pad.charge/B.micro.chargeSeconds)*.45;
    ctx.setLineDash(RAIL_DASH);ctx.strokeStyle='#f87171';ctx.beginPath();ctx.moveTo(pad.x,pad.y);ctx.lineTo(pad.x+Math.cos(pad.angle)*range,pad.y+Math.sin(pad.angle)*range);ctx.stroke();ctx.setLineDash(NO_DASH);
    ring(pad.x+Math.cos(pad.angle)*36,pad.y+Math.sin(pad.angle)*36,3+pad.charge/B.micro.chargeSeconds*17,'#7dd3fc',1.5);
  }
  for(const e of enemies.items)if(e.active&&e.kind==='boss'&&e.charging){
    ctx.globalAlpha=1;ctx.fillStyle='#ff6d4720';ctx.beginPath();ctx.arc(e.aimX,e.aimY,B.micro.bossSlamRadius,0,Math.PI*2);ctx.fill();
    ring(e.aimX,e.aimY,B.micro.bossSlamRadius,'#ff986c',1.5/scale);
    ctx.strokeStyle='#ffe1a1';ctx.lineWidth=3;ctx.beginPath();ctx.arc(e.x,e.y,e.radius+8,-Math.PI/2,-Math.PI/2+Math.PI*2*(1-e.charge/B.micro.chargeSeconds));ctx.stroke();
    ctx.strokeStyle='#ffb18d';ctx.lineWidth=1.5/scale;ctx.beginPath();ctx.moveTo(e.x,e.y);ctx.lineTo(e.aimX,e.aimY);ctx.stroke();
  }
  ctx.restore();
}
function groundMicro(): void {
  for(const fx of game.microFx.items)if(fx.active&&fx.kind===2){
    const t=1-fx.life/fx.maxLife;
    ctx.save();ctx.globalAlpha=(1-t)*.42;ring(fx.x,fx.y,15+t*fx.size,'#d9c9a5',2+(1-t)*3);ctx.restore();
  }
}
function foregroundMicro(): void {
  ctx.save();ctx.globalCompositeOperation='lighter';
  for(const fx of game.microFx.items){
    if(!fx.active||fx.kind===2)continue;
    ctx.save();ctx.translate(fx.x,fx.y);
    if(fx.kind===0){
      ctx.rotate(fx.angle);ctx.strokeStyle='#ffffff';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-fx.size,0);ctx.lineTo(fx.size,0);ctx.moveTo(0,-fx.size*.7);ctx.lineTo(0,fx.size*.7);ctx.stroke();ring(0,0,fx.size*.7,'#ffe8bb',1);
    } else if(fx.kind===3){
      ctx.globalAlpha=Math.min(1,fx.life/(1/60));art.draw(ctx,37,0,0,fx.size*2);
    } else if(fx.kind===4){
      ctx.globalAlpha=fx.life/fx.maxLife;art.draw(ctx,fx.angle?46:36,0,0,fx.size);
    } else {
      const t=1-fx.life/fx.maxLife;ctx.globalAlpha=Math.min(1,fx.life/.045);glows.draw(ctx,0,0,11,0);
      ctx.rotate(t*3);rect(-2,-3,4,6,'#ffd374');rect(-1,-2,2,4,'#fff4c3');
    }
    ctx.restore();
  }
  ctx.restore();
}
function core(): void {
  if(foundry&&!game.gameOver)foundry.reactor(ctx,half,half,elapsed,reducedMotion);
  if(!game.gameOver){ctx.save();ctx.globalCompositeOperation='lighter';ctx.fillStyle=coreGlow;ctx.fillRect(half-185,half-185,370,370);ctx.restore();}
  if(game.shield>0)ring(half,half,95,'#8af4f1',5);
  contactShadow(half,half+20,51,22);
  ctx.save(); if(game.gameOver)ctx.globalAlpha=.38;
  art.draw(ctx,1,half,half,foundry?154:132); ctx.restore();
  if(game.coreHp<=game.coreMax*.5)art.draw(ctx,34,half,half,foundry?154:132);
  if(game.gameOver)return;
  if(game.coreHp/game.coreMax<=B.micro.warningHp)ring(half,half,55,'#ff806966',2);
  ring(half,half-10,23+Math.sin(elapsed*3)*2,'#93e8d12b',3);
  rect(half-39,half-70,78,5,'#0a151b');rect(half-39,half-70,78*coreHp/game.coreMax,5,coreHp<90?'#f08056':'#92d5c1');
}
function mech(): void {
  contactShadow(player.x,player.y+15,27,12);
  ctx.save();ctx.translate(player.x,player.y);
  ctx.save();ctx.rotate(player.lowerAngle+Math.PI/2);
  const walk=Math.sin(player.stride)*3;
  rect(-17,8+walk,13,20,'#192b33');rect(4,8-walk,13,20,'#192b33');
  rect(-16,9+walk,10,11,'#93a293');rect(5,9-walk,10,11,'#93a293');
  rect(-17,23+walk,14,5,'#d1c29e');rect(4,23-walk,14,5,'#d1c29e');
  ctx.restore();
  ctx.translate(reducedMotion?0:player.leanX,reducedMotion?0:player.leanY);
  ctx.rotate(player.angle+Math.PI/2);art.draw(ctx,0,0,player.recoil*.35,88);
  if(player.intake>0){ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=(reducedMotion?.18:.5)*player.intake/B.micro.intakeSeconds;art.draw(ctx,32,0,player.recoil*.35,88);ctx.restore();}
  if(player.muzzle>0){ctx.fillStyle='#fff0bb';ctx.beginPath();ctx.moveTo(3,-27);ctx.lineTo(0,-40);ctx.lineTo(7,-35);ctx.lineTo(10,-44);ctx.lineTo(15,-29);ctx.closePath();ctx.fill();}
  ctx.restore();
}
function drawPads(): void {
  for(const pad of game.pads){
    if(pad.unlockStage>game.expansionStage)continue;
    const maxed=pad.level>=pad.limit&&!(pad.kind==='core'&&game.coreHp<game.coreMax);
    const first=pad===game.pads[0]&&game.builtCount===0;
    const tier=evolutionTier(pad.level),color=tier===2?'#f1c477':tier===1?'#7cd7cf':'#bfbd9e';
    contactShadow(pad.x,pad.y+17,35,15);
    ctx.save();ctx.translate(pad.x,pad.y);
    art.draw(ctx,6,0,2,103);
    if(first||pad.occupied){ctx.strokeStyle=first?'#f4c172':'#8bdacb';ctx.lineWidth=2;ctx.setLineDash(PAD_DASH);ctx.lineDashOffset=reducedMotion?0:-elapsed*14;ctx.beginPath();ctx.arc(0,0,42,0,Math.PI*2);ctx.stroke();ctx.setLineDash(NO_DASH);}
    if(pad.level>0&&pad.isTurret){if(pad.disabled>0)ctx.globalAlpha=.48;ctx.save();if(foundry)ctx.scale(1.12,1.12);drawTurret(ctx,pad,elapsed,reducedMotion);ctx.restore();ctx.globalAlpha=1;}
    else if(pad.kind==='collector'||pad.kind==='repair')art.draw(ctx,pad.kind==='repair'?21:20,0,0,pad.level>0?68:48);
    else if(pad.level===0&&pad.isTurret){ctx.globalAlpha=.28;art.draw(ctx,8+(pad.kind==='gatling'?0:pad.kind==='tesla'?1:pad.kind==='cryo'?2:3)*3,0,0,63);ctx.globalAlpha=1;}
    else{ctx.fillStyle='#b4c8bb';ctx.font=`bold ${Math.max(28,22/scale)}px ${FONT_INFO}`;ctx.textAlign='center';ctx.fillText(pad.kind==='weapon'?'↑':'+',0,9);}
    if(pad.upgradeFx>0){ctx.globalAlpha=pad.upgradeFx/B.fx.upgradeLife;ring(0,0,40+(1-pad.upgradeFx/B.fx.upgradeLife)*65,color,3);ctx.globalAlpha=1;}
    // Quiet distant machinery; expose full purchase details as the engineer approaches.
    ctx.textAlign='center';ctx.font=`bold ${Math.max(10,9/scale)}px ${FONT_INFO}`;
    ctx.fillStyle=game.wallet>=pad.cost?'#f0d299':'#91a69e';
    ctx.font=`bold ${Math.max(14,13/scale)}px ${FONT_NUMERIC}`;ctx.fillText(pad.level?`${t('level')}${pad.level}`:`◇ ${pad.cost}`,0,44+14/scale);
    if(pad.paid>0||pad.occupied){
      ctx.strokeStyle='#f3c675';ctx.lineWidth=4;ctx.beginPath();ctx.arc(0,-3,34,-Math.PI/2,-Math.PI/2+Math.PI*2*pad.paid/pad.cost);ctx.stroke();
      for(let i=0;i<6;i++)rect(-24+i*9,30,5,4,i/6<pad.paid/pad.cost?'#f3c675':'#526561');
      rect(-30,40+30/scale,60,4,'#17252b');rect(-30,40+30/scale,60*pad.paid/pad.cost,4,'#f3c675');
    }
    ctx.restore();
  }
}
function scrapVisible(s: Game['scraps']['items'][number]): boolean {
  return reducedMotion || s.magnetAge>0 || s.age<B.scrap.lifespanSeconds-B.scrap.blinkLastSeconds || Math.floor(s.age*8)%2===0;
}
function drawScrap(): void {
  for (const s of game.scraps.items) if (s.active && scrapVisible(s)) contactShadow(s.x,s.y,5*SCRAP_GRADES[s.grade].size,2.5);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const s of game.scraps.items) {
    if (!s.active || !scrapVisible(s)) continue;
    const bounce = s.age < B.scrap.settleTime ? Math.sin(s.age / B.scrap.settleTime * Math.PI) * 14 : Math.sin(elapsed * 3 + s.x) * 1.5;
    const shimmer = reducedMotion ? 1 : .9 + Math.sin(elapsed * 5 + s.x * .07 + s.y * .11) * .1;
    const grade = SCRAP_GRADES[s.grade], palette = grade.palette, size = grade.size;
    ctx.globalAlpha = shimmer; glows.draw(ctx, s.x, s.y - bounce, 21 * size, grade.glowIndex); ctx.globalAlpha = 1;
    if (s.grade === 0) {
      rect(s.x - 4, s.y - 5 - bounce, 8, 10, palette.rim);
      rect(s.x - 3, s.y - 5 - bounce, 6, 8, palette.body);
      rect(s.x - 2, s.y - 4 - bounce, 3, 5, palette.core);
    } else {
      ctx.fillStyle = palette.rim; ctx.beginPath(); ctx.moveTo(s.x, s.y - bounce - 7 * size);
      ctx.lineTo(s.x + 5 * size, s.y - bounce); ctx.lineTo(s.x, s.y - bounce + 7 * size);
      ctx.lineTo(s.x - 5 * size, s.y - bounce); ctx.closePath(); ctx.fill();
      rect(s.x - 2 * size, s.y - bounce - 4 * size, 4 * size, 8 * size, palette.body);
      rect(s.x - size, s.y - bounce - 3 * size, 2 * size, 4 * size, palette.core);
    }
    if (shimmer > .985) {
      rect(s.x + 5 * size, s.y - 9 * size - bounce, 1, 5, palette.core);
      rect(s.x + 3 * size, s.y - 7 * size - bounce, 5, 1, palette.core);
    }
    if (s.speed > 0) {
      const length = Math.hypot(player.x - s.x, player.y - s.y) || 1;
      const trail = Math.min(32, s.speed * .035);
      ctx.strokeStyle = palette.trail; ctx.globalAlpha = .65; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(s.x, s.y - bounce);
      ctx.lineTo(s.x - (player.x - s.x) / length * trail, s.y - bounce - (player.y - s.y) / length * trail); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}

function drawDrones(): void {
  for (const d of game.drones.items) {
    if (!d.active) continue;
    const bob = reducedMotion ? 0 : Math.sin(elapsed * 6 + d.phase) * 3;
    ctx.save(); ctx.translate(d.x, d.y);
    ctx.fillStyle = '#061a1488'; ctx.beginPath(); ctx.ellipse(0, 12, 14, 6, 0, 0, Math.PI * 2); ctx.fill();
    rect(-8, -9 + bob, 16, 13, d.repair ? '#afdcbf' : '#6fceb3');
    rect(-5, -7 + bob, 10, 6, '#123e36'); rect(-3, -6 + bob, 2, 3, '#ccffe5'); rect(2, -6 + bob, 2, 3, '#ccffe5');
    const rotor = 11 + Math.sin(elapsed * 45) * 3;
    rect(-20, -6 + bob, rotor, 2, '#91e6c3'); rect(10, -6 + bob, rotor, 2, '#91e6c3');
    if (d.repair) {
      rect(-1, -18 + bob, 3, 8, '#d1f3b6'); rect(-4, -15 + bob, 9, 2, '#d1f3b6');
      if (game.coreHp < game.coreMax && Math.hypot(d.x - half, d.y - half) < B.drone.homeRadius) {
        ctx.strokeStyle = '#a4e2be66'; ctx.lineWidth = 1; ctx.setLineDash(REPAIR_DASH); ctx.lineDashOffset = -elapsed * 20;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(half - d.x, half - d.y); ctx.stroke(); ctx.setLineDash(NO_DASH);
      }
    } else for (let i = 0; i < d.pieces; i++) rect(-10 + i * 4, 5 + bob, 3, 4, B.scrap.palette.body);
    ctx.restore();
  }
}
function drawFields(): void {
  for (const field of game.fields.items) {
    if (!field.active) continue;
    ctx.save(); ctx.globalAlpha = 0.16 * Math.min(1, field.life);
    if (field.cryo) {
      ctx.fillStyle = '#82dce7'; ctx.beginPath(); ctx.arc(field.x, field.y, field.radius, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.4; ring(field.x, field.y, field.radius, '#9df7ff', 2);
    } else {
      ctx.globalAlpha=.075*Math.min(1,field.life);ctx.lineWidth = field.radius * 2; ctx.strokeStyle = '#b24b2a'; ctx.beginPath(); ctx.moveTo(field.x, field.y); ctx.lineTo(field.endX, field.endY); ctx.stroke();
      ctx.globalAlpha = .42*Math.min(1,field.life); ctx.lineWidth = 2; ctx.strokeStyle = '#FB923C'; ctx.stroke();
    }
    ctx.restore();
  }
}
function drawTrails(): void {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const lifetime = B.polish.trailFrames * B.fixedDt;
  for (let age = 0; age < B.polish.trailFrames; age++) {
    for (let tint = 0; tint < 3; tint++) {
      ctx.beginPath(); let visible = false;
      for (const trail of game.trails.items) {
        if (!trail.active || trail.tint !== tint || Math.min(3, Math.floor(trail.life / lifetime * 4)) !== age) continue;
        ctx.moveTo(trail.x, trail.y); ctx.lineTo(trail.endX, trail.endY); visible = true;
      }
      if (!visible) continue;
      ctx.strokeStyle = TRAIL_COLORS[tint]; ctx.lineWidth = 6; ctx.globalAlpha = (age + 1) * .025; ctx.stroke();
      ctx.lineWidth = 1.5 + age * .4; ctx.globalAlpha = (age + 1) * .12; ctx.stroke();
    }
  }
  ctx.restore();
}
function drawBeams(): void {
  ctx.save();ctx.globalCompositeOperation='lighter';
  for(const beam of game.beams.items){
    if(!beam.active)continue;const life=beam.life/beam.maxLife;
    if(beam.kind===1){
      lightningPoints(lightningX,lightningY,beam.x,beam.y,beam.endX,beam.endY,elapsed,beam.x+beam.y);
      ctx.beginPath();ctx.moveTo(lightningX[0],lightningY[0]);for(let i=1;i<7;i++)ctx.lineTo(lightningX[i],lightningY[i]);
      if(foundry){
        ctx.globalAlpha=life*.12;ctx.lineWidth=16;ctx.strokeStyle=beam.color;ctx.stroke();
        ctx.globalAlpha=life*.45;glows.draw(ctx,beam.endX,beam.endY,25,beam.color==='#FBBF24'?3:1);
      }
      ctx.globalAlpha=life*.5;ctx.lineWidth=4;ctx.strokeStyle=beam.color;ctx.stroke();
      ctx.globalAlpha=life;ctx.lineWidth=1.5;ctx.strokeStyle='#ffffff';ctx.stroke();
    }else if(beam.pulse){
      const radius=beam.radius*(1-life);
      if(beam.kind===2){
        ctx.globalAlpha=.12*life;ctx.fillStyle='#a5edff';ctx.beginPath();ctx.arc(beam.x,beam.y,radius,0,Math.PI*2);ctx.fill();
        ctx.globalAlpha=life;ring(beam.x,beam.y,radius,'#BAE6FD',2);
        ctx.strokeStyle='#ffffff';ctx.lineWidth=1;ctx.globalAlpha=life*.7;ctx.beginPath();
        for(let i=0;i<10;i++){const a=i*Math.PI/5,x=beam.x+Math.cos(a)*radius,y=beam.y+Math.sin(a)*radius;ctx.moveTo(x-Math.cos(a)*3,y-Math.sin(a)*3);ctx.lineTo(x+Math.cos(a)*3,y+Math.sin(a)*3);}
        ctx.stroke();
      }else{ctx.globalAlpha=life;ring(beam.x,beam.y,radius,beam.color,beam.width);}
    }else{
      ctx.beginPath();ctx.moveTo(beam.x,beam.y);ctx.lineTo(beam.endX,beam.endY);
      if(foundry&&beam.kind===3){
        ctx.globalAlpha=life*.08;ctx.lineWidth=32*life;ctx.strokeStyle=beam.color;ctx.stroke();
        ctx.globalAlpha=life*.5;glows.draw(ctx,beam.x,beam.y,32*life,3);glows.draw(ctx,beam.endX,beam.endY,42*life,3);
      }
      ctx.globalAlpha=life*.2;ctx.lineWidth=(beam.width+6)*(beam.kind===3?life:1);ctx.strokeStyle=beam.color;ctx.stroke();
      ctx.globalAlpha=life*.7;ctx.lineWidth=beam.kind===3?Math.max(.5,5*life):beam.width;ctx.strokeStyle=beam.kind===3?'#ffe8b5':beam.color;ctx.stroke();
    }
  }
  if(!reducedMotion&&game.craft.railSerial!==lastRailFlash){
    for(const heat of game.craft.heat.items)if(heat.active&&heat.serial>lastRailFlash){
      ctx.globalAlpha=1;ctx.strokeStyle='#ffffff';ctx.lineWidth=14;
      ctx.beginPath();ctx.moveTo(heat.x,heat.y);ctx.lineTo(heat.endX,heat.endY);ctx.stroke();
    }
    lastRailFlash=game.craft.railSerial;
  }
  ctx.restore();
}
function drawGuide(): void {
  if (game.builtCount > 0) return;
  const p = game.pads[0], dx = p.x - player.x, dy = p.y - player.y, length = Math.hypot(dx, dy);
  if (length < 45) return;
  const sx = player.x + dx / length * 30, sy = player.y + dy / length * 30;
  const ex = p.x - dx / length * 38, ey = p.y - dy / length * 38;
  ctx.strokeStyle = '#d5fc73bb'; ctx.lineWidth = 3; ctx.setLineDash(GUIDE_DASH); ctx.lineDashOffset = reducedMotion ? 0 : -elapsed * 30;
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash(NO_DASH);
  ctx.save(); ctx.translate(ex, ey); ctx.rotate(Math.atan2(dy, dx));
  ctx.beginPath(); ctx.moveTo(-10, -7); ctx.lineTo(0, 0); ctx.lineTo(-10, 7); ctx.stroke(); ctx.restore();
}
function render(paused: boolean, presentationDt = 0): void {
  elapsed = game.elapsed; coreHp = game.coreHp;
  if(lastCraftRevision!==game.craft.revision){lastCraftRevision=game.craft.revision;lastRailFlash=0;defeatAge=0;}
  if(game.gameOver){
    defeatAge=Math.min(1.6,defeatAge+presentationDt);
    if(!reducedMotion)camera.update(presentationDt,half,half,5);
  }
  if (!paused) {
    trauma = Math.max(Math.max(0, trauma - presentationDt * 2.6), Math.max(game.craft.trauma,Math.min(1, game.shake / 9)));
    shakeClock += presentationDt;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = '#0a0d15'; ctx.fillRect(0, 0, width, height);
  ctx.save(); ctx.translate(width / 2, height / 2);
  if(!reducedMotion)ctx.translate(game.craft.kickX,game.craft.kickY);
  if (!reducedMotion && trauma > 0 && !paused) {
    const amplitude = trauma * trauma * 9;
    const along = Math.sin(shakeClock * 97) * amplitude, across = Math.sin(shakeClock * 151) * amplitude * .24;
    const cos = Math.cos(game.shakeAngle), sin = Math.sin(game.shakeAngle);
    ctx.translate(cos * along - sin * across, sin * along + cos * across);
  }
  ctx.scale(scale, scale); ctx.translate(-camera.x, -camera.y); ctx.imageSmoothingEnabled = !!foundry;
  if(foundry)ctx.imageSmoothingQuality='high';
  floor(); scars.sync(game);scars.draw(ctx);energyWires();drawCraftGround(ctx,game,scale);
  for (const decal of game.decals.items) {
    if (!decal.active) continue;
    ctx.save(); ctx.translate(decal.x, decal.y); ctx.rotate(decal.angle);
    ctx.globalAlpha = Math.min(.35, decal.life / (B.polish.decalSeconds - B.polish.decalHoldSeconds) * .35); ctx.fillStyle = '#04060c';
    ctx.beginPath(); ctx.ellipse(0, 0, decal.radius, decal.radius * 0.52, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#7198bb33'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-decal.radius, -3); ctx.lineTo(0, 6); ctx.lineTo(decal.radius, -7); ctx.stroke(); ctx.restore();
  }
  groundMicro(); if(foundry)drawFoundryImpacts(ctx,game,glows,reducedMotion); drawFields(); telegraphs(); drawEmpTelegraphs(ctx,game,scale);
  ring(player.x, player.y, B.player.range, '#b8d56b09');
  drawPads();
  drawScrap();
  core();
  for (const e of enemies.items) {
    if (!e.active) continue;
    if(e.arrival>0){
      const progress=Math.max(0,Math.min(1,1-(e.arrival-B.boss.dropSeconds)/B.boss.arrivalSeconds));
      ring(e.x,e.y,55+(1-progress)*90,'#F43F5E',2/scale);
      ctx.fillStyle='#f43f5e12';ctx.beginPath();ctx.arc(e.x,e.y,55,0,Math.PI*2);ctx.fill();
      if(e.arrival>B.boss.dropSeconds)continue;
    }
    const units=e.radius/B.enemy.radius;
    contactShadow(e.x,e.y+e.radius*.65,e.radius*1.25,e.radius*.52);
    ctx.save();ctx.translate(Math.round(e.x),Math.round(e.y));ctx.scale(units,units);
    if(e.arrival>0&&!reducedMotion)ctx.translate(0,-180*(e.arrival/B.boss.dropSeconds)**2/units);
    const kind=e.kind==='normal'?0:e.kind==='runner'?1:e.kind==='tank'?2:3;
    if(e.kind==='shielded'||e.kind==='disruptor'||e.kind==='splitter'){
      drawStrategicHull(ctx,e,art,elapsed,reducedMotion);
    } else if(kind===3){
      if(!reducedMotion)ctx.rotate(Math.sin(e.gait)*.003);
      art.draw(ctx,28,0,0,78);
      ctx.save();ctx.translate(reducedMotion?0:e.joltX/units,reducedMotion?0:e.joltY/units);
      if(!reducedMotion)ctx.rotate(e.joltX*.004);
      art.draw(ctx,29,0,0,78);
      if(e.hp<=e.maxHp*.5)art.draw(ctx,33,0,0,78);
      if(e.flash>0){ctx.globalAlpha=.55;art.draw(ctx,30,0,0,78);ctx.globalAlpha=1;}
      ctx.restore();
    } else {
      ctx.save();ctx.translate(reducedMotion?0:e.joltX/units,reducedMotion?0:e.joltY/units);
      if(!reducedMotion){ctx.rotate(Math.sin(e.gait)*(kind===2?.007:.023));ctx.translate(0,-Math.abs(Math.sin(e.gait))*1.2/units);}
      art.draw(ctx,2+kind,0,0,76);
      if(kind===2&&e.hp<=e.maxHp*.5)art.draw(ctx,33,0,0,76);
      if(e.flash>0){ctx.globalAlpha=.76;art.draw(ctx,24+kind,0,0,76);ctx.globalAlpha=1;}
      ctx.restore();
    }
    if(e.stun>0){ctx.fillStyle='#ffe097';for(let i=0;i<3;i++){const a=elapsed*4+i*Math.PI*2/3;ctx.fillRect(Math.cos(a)*15,-32+Math.sin(a)*4,3,3);}}
    if(e.hp<e.maxHp){rect(-15,-29,30,3,'#1c2229');rect(-15,-29,30*e.hp/e.maxHp,3,'#e69c63');}
    if(e.slow>0||e.freeze>0)art.draw(ctx,35,0,0,76);
    if(e.shock>0){ctx.globalAlpha=e.shock/B.caliber.teslaSparkSeconds;art.draw(ctx,e.shockGold?46:36,0,0,76);ctx.globalAlpha=1;}
    if(e.kind==='boss'){ctx.fillStyle='#f9d097';ctx.font=`bold ${Math.max(10,12/(scale*units))}px ${FONT_INFO}`;ctx.textAlign='center';ctx.fillText(t('boss'),0,-38,100);}
    ctx.restore();
  }
  drawTrails();
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const b of bullets.items) {
    if (!b.active) continue;
    const radius = b.splash ? 22 : 13;
    ctx.globalAlpha = .65; glows.draw(ctx, b.x, b.y, radius, 3); ctx.globalAlpha = 1;
    ctx.strokeStyle = b.color; ctx.lineWidth = b.splash ? 5 : 3;
    ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.previousX, b.previousY); ctx.stroke();
    rect(b.x - 1.5, b.y - 1.5, 3, 3, '#ffffff');
  }
  ctx.restore();
  drawBeams(); if(foundry)foundry.explosions(ctx,game,reducedMotion);
  for(const pad of game.pads)if(pad.isTurret&&pad.disabled>0){ctx.save();ctx.translate(pad.x,pad.y);drawDisabledTurret(ctx,elapsed,pad.disabled,reducedMotion);ctx.restore();}
  drawDrones();
  drawGuide();
  mech(); foregroundMicro();
  chargeArc(ctx,player.x,player.y,1-Math.max(0,player.cooldown)/B.player.cooldown,23,'#EAB308');
  for(const pad of game.pads)if(pad.isTurret&&pad.level>0&&pad.disabled<=0&&pad.unlockStage<=game.expansionStage)
    chargeArc(ctx,pad.x,pad.y,pad.charging?1-pad.charge/B.micro.chargeSeconds:1-Math.max(0,pad.cooldown)/(B.turret[pad.turretKind].cooldown/game.modifiers.turretRate),35,pad.charging?'#FB923C':'#c7ad73');
  for (const c of game.casings.items) {
    if (!c.active) continue;
    ctx.save();ctx.globalAlpha=.35;rect(c.x-2,c.y+2,5,2,'#090c12');ctx.translate(c.x,c.y-c.z);ctx.rotate(c.angle);ctx.globalAlpha=Math.min(.85,Math.max(0,(12+B.caliber.casingFadeSeconds-c.settledAge)/B.caliber.casingFadeSeconds));
    rect(-2,-1,5,2,'#aa813f');rect(-2,-1,3,1,'#e2c57e');ctx.restore();
  }
  drawCraftBits(ctx,game);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const p of particles.items) {
    if (!p.active) continue;
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    if (p.size > 3 && p.color !== '#c084fc') glows.draw(ctx, p.x, p.y, p.size * 4, 3);
    rect(p.x, p.y, p.size, p.size, p.color);
  }
  ctx.restore();
  for (const n of game.numbers.items) {
    if (!n.active) continue;
    const age = B.fx.numberLife - n.life;
    const pop = reducedMotion ? 1 : 1 + (n.pop - 1) * Math.cos(age * 30) * Math.exp(-age * 12);
    ctx.save(); ctx.translate(n.x, n.y); ctx.scale(pop, pop);
    ctx.globalAlpha = Math.min(1, n.life / .2); ctx.textAlign = 'center';
    const font = n.damage ? Math.max(12, 12 / scale) : Math.max(15, 14 / scale);
    ctx.font = `650 ${font}px ${FONT_EMPHASIS}`;
    ctx.letterSpacing='0px';
    ctx.textBaseline = 'alphabetic';
    ctx.strokeStyle = '#060a13'; ctx.lineWidth = 2 / scale; ctx.lineJoin = 'round'; ctx.strokeText(eventText(n.text), 0, 0);
    ctx.fillStyle = n.color; ctx.fillText(eventText(n.text), 0, 0); ctx.restore();
  }
  if (game.fever > 0) {
    ring(player.x, player.y, B.fever.auraRadius + Math.sin(elapsed * 16) * 7, '#9df5edbb', 3);
    ring(player.x, player.y, 70, '#9df5ed33', 9);
  }
  // An edge marker keeps the objective locatable when exploring the outer arena.
  if(game.gameOver)drawCoreRupture(ctx,half,half,defeatAge,reducedMotion);
  const coreScreenX = (half - camera.x) * scale + width / 2, coreScreenY = (half - camera.y) * scale + height / 2;
  ctx.restore();
  ctx.fillStyle = vignette; ctx.fillRect(0, 0, width, height);
  if (game.coreDanger > 0 && !game.gameOver) {
    ctx.save(); ctx.globalAlpha = game.coreDanger / B.polish.coreDangerSeconds * (reducedMotion ? .3 : .85);
    ctx.fillStyle = dangerVignette; ctx.fillRect(0, 0, width, height); ctx.restore();
  }
  if (coreScreenX < 40 || coreScreenX > width - 40 || coreScreenY < 70 || coreScreenY > height - 60) {
    const x = Math.max(35, Math.min(width - 35, coreScreenX)), y = Math.max(80, Math.min(height - 70, coreScreenY));
    ctx.fillStyle = '#d5fc73'; ctx.textAlign = 'center'; ctx.font = `750 14px ${FONT_INFO}`; ctx.fillText(`◆ ${t('core')}`, x, y,160);
  }
  edges.draw(game,ctx,camera.x,camera.y,scale,width,height);
  drawRushWarnings(ctx,game,width,height);
  if(!paused)drawCraftBanner(ctx,game,width,height,reducedMotion);
  if(game.gameOver){
    ctx.save();
    ctx.fillStyle='#0b141b';ctx.globalAlpha=Math.min(.48,defeatAge*.42);ctx.fillRect(0,0,width,height);
    if(!reducedMotion&&defeatAge<.13){ctx.fillStyle='#ffd29c';ctx.globalAlpha=(1-defeatAge/.13)*.32;ctx.fillRect(0,0,width,height);}
    ctx.restore();
  }
  if (input.pointerId !== null && !paused) {
    ring(input.originX, input.originY, input.radius, '#e6f5c833', 2);
    const dx = input.pointerX - input.originX, dy = input.pointerY - input.originY, length = Math.hypot(dx, dy);
    const factor = length > input.radius ? input.radius / length : 1;
    ring(input.originX + dx * factor, input.originY + dy * factor, 19, '#d5fc73', 3);
  }
}

return { resize, render, updateCamera, resetCamera };
}
