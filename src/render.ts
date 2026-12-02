import { BALANCE as B, evolutionTier } from './config/balance';
import type { Input } from './core/input';
import { Game, CENTER as half } from './systems/game';
import { drawTurret } from './entities/turret';
import { BackgroundCache, GlowAtlas } from './rendering/background';

const TRAIL_COLORS = ['#d9ff95', '#87eaff', '#ffba6b'];
const NO_DASH: number[] = [];
const PAD_DASH = [7, 5];
const REPAIR_DASH = [3, 4];
const GUIDE_DASH = [5, 8];

export function createRenderer(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, game: Game, input: Input) {
const { player, enemies, bullets, particles } = game;
const background = new BackgroundCache();
const glows = new GlowAtlas();
canvas.dataset.backgroundPaints = String(background.paintCount);
canvas.dataset.backgroundMode = typeof OffscreenCanvas !== 'undefined' ? 'offscreen' : 'detached-canvas';
let vignette: CanvasGradient, dangerVignette: CanvasGradient;
const camera = { x: half, y: half + 40 };
let width = 0, height = 0, scale = 1, dpr = 1, elapsed = 0, coreHp: number = B.core.hp, shake = 0;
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
  const follow = 1 - Math.exp(-B.camera.follow * dt);
  const viewHalfW = Math.min(half, width / scale / 2), viewHalfH = Math.min(half, height / scale / 2);
  let targetX = Math.max(viewHalfW, Math.min(B.worldSize - viewHalfW, player.x * 0.75 + half * 0.25));
  if (game.expansionStage === 0 && viewHalfW > B.expansion.initialHalfWidth + 20) {
    targetX = Math.max(game.rightBound - viewHalfW + 20, Math.min(game.leftBound + viewHalfW - 20, targetX));
  }
  const targetY = Math.max(viewHalfH, Math.min(B.worldSize - viewHalfH, player.y * 0.75 + half * 0.25));
  camera.x += (targetX - camera.x) * follow; camera.y += (targetY - camera.y) * follow;
}
function resetCamera(): void { camera.x = half; camera.y = half + 40; }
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
    ctx.fillStyle = '#a6d9ce'; ctx.textAlign = 'center'; ctx.font = `${Math.max(9, 8 / scale)}px Consolas, monospace`;
    ctx.fillText(`WAVE ${B.expansion.waves[stage - 1]}`, x - side * 30, half - halfH + 25);
  }
  for (const drill of game.drills) {
    if (drill.stage > game.expansionStage) continue;
    rect(drill.x - 25, drill.y - 21, 50, 43, '#41594b');
    rect(drill.x - 18, drill.y - 16, 36, 32, '#172d26');
    ctx.save(); ctx.translate(drill.x, drill.y); ctx.rotate(reducedMotion ? 0 : elapsed * 2);
    rect(-16, -3, 32, 6, '#94d9b8'); rect(-3, -16, 6, 32, '#94d9b8'); ctx.restore();
    ctx.font = `${Math.max(10, 9 / scale)}px Consolas, monospace`; ctx.fillStyle = '#b6eecb'; ctx.textAlign = 'center';
    ctx.fillText(`DRILL ◇ ${Math.floor(drill.stored)}/${B.expansion.drillCapacity}`, drill.x, drill.y + 27 + 12 / scale);
  }
}
function core(): void {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = coreGlow; ctx.fillRect(half - 185, half - 185, 370, 370); ctx.restore();
  if (game.shield > 0) ring(half, half, 95, '#8af4f1', 5);
  const pulse = (Math.sin(elapsed * 3) + 1) / 2;
  ring(half, half, 78, '#bce78012', 15); ring(half, half, 65 + pulse * 4, '#badb6133');
  rect(half - 47, half - 39, 94, 91, '#091815');
  rect(half - 46, half - 46, 92, 86, '#56654a');
  rect(half - 39, half - 39, 78, 71, '#273f33');
  rect(half - 30, half - 31, 60, 57, '#0c231c');
  rect(half - 23, half - 27, 46, 49, '#91b857');
  rect(half - 17, half - 23, 34, 40, '#c6ec79');
  rect(half - 9, half - 18, 18, 31, '#e9ffac');
  rect(half - 46, half - 7, 17, 14, '#74805b'); rect(half + 29, half - 7, 17, 14, '#74805b');
  for (let i = 0; i < 3; i++) { rect(half - 30 + i * 24, half + 31, 12, 5, '#b2cc6a'); }
  rect(half - 39, half - 67, 78, 5, '#0a1712'); rect(half - 39, half - 67, 78 * coreHp / game.coreMax, 5, coreHp < 90 ? '#fa8064' : '#c6ec79');
  ctx.fillStyle = '#b8c89d'; ctx.font = '8px Consolas, monospace'; ctx.textAlign = 'center'; ctx.fillText('POWER CORE', half, half - 79);
}
function mech(): void {
  ctx.save(); ctx.translate(Math.round(player.x), Math.round(player.y));
  ctx.fillStyle = '#06131088'; ctx.beginPath(); ctx.ellipse(0, 16, 22, 10, 0, 0, Math.PI * 2); ctx.fill();
  const walk = Math.sin(player.stride) * 3;
  rect(-15, 5 + walk, 11, 17, '#526258'); rect(4, 5 - walk, 11, 17, '#526258');
  rect(-15, 17 + walk, 11, 5, '#a4b28c'); rect(4, 17 - walk, 11, 5, '#a4b28c');
  ctx.rotate(player.angle + Math.PI / 2);
  rect(-17, -11, 34, 26, '#0a1717'); rect(-15, -14, 30, 25, '#afbc91');
  rect(-11, -12, 22, 22, '#657e69'); rect(-7, -13, 14, 12, '#d3e7ae');
  rect(-5, -12, 10, 5, '#183c3b'); rect(-4, -12, 8, 2, '#91f8dd');
  rect(-22, -8, 8, 16, '#83967a'); rect(14, -8, 8, 16, '#83967a');
  rect(10, -28 + player.recoil, 9, 24, '#273a38'); rect(11, -28 + player.recoil, 7, 11, '#bbcea0');
  // Barrel originates on the firing axis despite the offset shoulder housing.
  rect(-4, -30 + player.recoil, 8, 18, '#718b7b'); rect(-3, -31 + player.recoil, 6, 5, '#e0e8b3');
  if (player.muzzle > 0) { rect(-6, -41, 12, 10, '#e7ffa0'); rect(-2, -47, 4, 18, '#ffffff'); }
  ctx.restore();
  ring(player.x, player.y + 3, 28, '#d5fc7338');
  ctx.fillStyle = '#d8e8ae'; ctx.font = '8px Consolas, monospace'; ctx.textAlign = 'center'; ctx.fillText('YOU', player.x, player.y + 41);
}
function drawPads(): void {
  for (const pad of game.pads) {
    if (pad.unlockStage > game.expansionStage) continue;
    const maxed = pad.level >= pad.limit && !(pad.kind === 'core' && game.coreHp < game.coreMax);
    const first = pad === game.pads[0] && game.builtCount === 0;
    const tier = evolutionTier(pad.level);
    const color = pad.level > 0 && pad.isTurret && tier > 0 ? tier === 2 ? '#ffd980' : '#8de9ff' : pad.color;
    ctx.save(); ctx.translate(pad.x, pad.y);
    rect(-35, -35, 70, 70, pad.occupied ? '#354d37' : '#10241e');
    ctx.strokeStyle = pad.occupied || first ? color : '#4b6150'; ctx.lineWidth = pad.occupied ? 2 : 1;
    if (first) { ctx.setLineDash(PAD_DASH); ctx.lineDashOffset = reducedMotion ? 0 : -elapsed * 18; }
    ctx.strokeRect(-35, -35, 70, 70); ctx.setLineDash(NO_DASH);
    rect(-36, -36, 9, 3, color); rect(27, 33, 9, 3, color);
    if (pad.level > 0 && pad.isTurret) {
      drawTurret(ctx, pad, elapsed, reducedMotion);
    } else {
      ctx.fillStyle = color; ctx.font = 'bold 24px Consolas, monospace'; ctx.textAlign = 'center';
      ctx.fillText(pad.symbol, 0, 9);
    }
    if (pad.upgradeFx > 0) {
      ctx.globalAlpha = pad.upgradeFx / B.fx.upgradeLife;
      ring(0, 0, 40 + (1 - pad.upgradeFx / B.fx.upgradeLife) * 65, color, 3); ctx.globalAlpha = 1;
    }
    ctx.font = `${Math.max(10, 9 / scale)}px "Malgun Gothic", monospace`; ctx.textAlign = 'center';
    ctx.fillStyle = '#d7e3c7'; ctx.fillText(pad.label, 0, 35 + 14 / scale);
    ctx.fillStyle = pad.occupied && game.wallet === 0 && !maxed ? '#f4ab7d' : color;
    ctx.font = `${Math.max(9, 8 / scale)}px Consolas, monospace`;
    ctx.fillText(maxed ? `Lv.${pad.level} · MAX` : `Lv.${pad.level}  ◇ ${pad.paid}/${pad.cost}`, 0, 35 + 26 / scale);
    if (pad.paid > 0 || pad.occupied) {
      rect(-32, 35 + 32 / scale, 64, 4, '#35493b'); rect(-32, 35 + 32 / scale, 64 * pad.paid / pad.cost, 4, color);
    }
    if (pad.occupied && !maxed) {
      ctx.fillStyle = '#e2efc7'; ctx.font = `${Math.max(9, 8 / scale)}px "Malgun Gothic", monospace`;
      ctx.fillText(pad.lockedUntilExit ? '나갔다 다시 밟기' : game.wallet === 0 ? '스크랩이 필요해요' : '▼ 입금 중', 0, -49);
    }
    ctx.restore();
  }
}
function drawScrap(): void {
  for (const s of game.scraps.items) if (s.active) rect(s.x - 4, s.y + 4, 8, 3, '#080b1488');
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const s of game.scraps.items) {
    if (!s.active) continue;
    const bounce = s.age < B.scrap.settleTime ? Math.sin(s.age / B.scrap.settleTime * Math.PI) * 14 : Math.sin(elapsed * 3 + s.x) * 1.5;
    ctx.globalAlpha = .7; glows.draw(ctx, s.x, s.y - bounce, 17, 0); ctx.globalAlpha = 1;
    rect(s.x - 4, s.y - 5 - bounce, 8, 10, '#8ace65');
    rect(s.x - 2, s.y - 4 - bounce, 4, 7, '#e5ffb6');
    rect(s.x - 1, s.y - 4 - bounce, 2, 2, '#ffffff');
    if (s.speed > 0) {
      ctx.strokeStyle = '#c4f68166'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - (player.x - s.x) * .04, s.y - (player.y - s.y) * .04); ctx.stroke();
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
    } else for (let i = 0; i < d.pieces; i++) rect(-10 + i * 4, 5 + bob, 3, 4, '#d5fc73');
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
      ctx.lineWidth = field.radius * 2; ctx.strokeStyle = '#e19bff'; ctx.beginPath(); ctx.moveTo(field.x, field.y); ctx.lineTo(field.endX, field.endY); ctx.stroke();
      ctx.globalAlpha = 0.6; ctx.lineWidth = 3; ctx.strokeStyle = '#ffc8f0'; ctx.stroke();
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
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const beam of game.beams.items) {
    if (!beam.active) continue;
    const life = beam.life / beam.maxLife;
    ctx.globalAlpha = life;
    if (beam.pulse) ring(beam.x, beam.y, beam.radius * (1 - life), beam.color, beam.width);
    else {
      ctx.strokeStyle = beam.color; ctx.lineWidth = beam.width + 5; ctx.globalAlpha = life * 0.2;
      ctx.beginPath(); ctx.moveTo(beam.x, beam.y); ctx.lineTo(beam.endX, beam.endY); ctx.stroke();
      ctx.lineWidth = beam.width; ctx.globalAlpha = life; ctx.beginPath(); ctx.moveTo(beam.x, beam.y);
      const dx = beam.endX - beam.x, dy = beam.endY - beam.y, length = Math.hypot(dx, dy) || 1;
      for (let i = 1; i < 5; i++) {
        const jag = beam.width < 5 ? Math.sin(i * 13 + elapsed * 40) * 10 : 0;
        ctx.lineTo(beam.x + dx * i / 5 - dy / length * jag, beam.y + dy * i / 5 + dx / length * jag);
      }
      ctx.lineTo(beam.endX, beam.endY); ctx.stroke();
    }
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
function render(paused: boolean): void {
  elapsed = game.elapsed; coreHp = game.coreHp; shake = game.shake;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = '#0a0d15'; ctx.fillRect(0, 0, width, height);
  ctx.save(); ctx.translate(width / 2, height / 2);
  if (!reducedMotion && shake > 0 && !paused) {
    const along = Math.sin(elapsed * 97) * shake, across = Math.sin(elapsed * 151) * shake * .24;
    const cos = Math.cos(game.shakeAngle), sin = Math.sin(game.shakeAngle);
    ctx.translate(cos * along - sin * across, sin * along + cos * across);
  }
  ctx.scale(scale, scale); ctx.translate(-camera.x, -camera.y); ctx.imageSmoothingEnabled = false;
  floor();
  for (const decal of game.decals.items) {
    if (!decal.active) continue;
    ctx.save(); ctx.translate(decal.x, decal.y); ctx.rotate(decal.angle);
    ctx.globalAlpha = Math.min(.7, decal.life / (B.polish.decalSeconds - B.polish.decalHoldSeconds) * .7); ctx.fillStyle = '#04060c';
    ctx.beginPath(); ctx.ellipse(0, 0, decal.radius, decal.radius * 0.52, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#7198bb33'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-decal.radius, -3); ctx.lineTo(0, 6); ctx.lineTo(decal.radius, -7); ctx.stroke(); ctx.restore();
  }
  drawFields();
  ring(player.x, player.y, B.player.range, '#b8d56b09');
  drawPads();
  drawScrap();
  core();
  for (const e of enemies.items) {
    if (!e.active) continue;
    ctx.save(); ctx.translate(Math.round(e.x), Math.round(e.y));
    const phase = 1 - e.squash / B.polish.squashSeconds;
    const squash = reducedMotion || e.squash <= 0 ? 0 : Math.cos(phase * Math.PI * 1.6) * Math.exp(-phase * 3) * .22;
    ctx.scale(e.radius / B.enemy.radius, e.radius / B.enemy.radius);
    ctx.rotate(e.hitAngle); ctx.scale(1 - squash, 1 + squash); ctx.rotate(-e.hitAngle);
    const wobble = Math.sin(elapsed * 10 + e.phase) * 2;
    rect(-16, 7, 32, 14, '#07151277');
    rect(-20, -9 + wobble, 7, 22, e.flash > 0 ? '#ffffff' : '#5e4540');
    rect(13, -9 - wobble, 7, 22, e.flash > 0 ? '#ffffff' : '#5e4540');
    rect(-13, -15, 26, 31, e.flash > 0 ? '#ffffff' : B.enemyTypes[e.kind].color);
    rect(-9, -11, 18, 22, e.flash > 0 ? '#ffffff' : e.slow > 0 ? '#4a969c' : '#8b4a36');
    rect(-7, -5, 14, 5, e.flash > 0 ? '#ffffff' : '#ffcf89'); rect(-3, -5, 6, 4, e.flash > 0 ? '#ffffff' : '#fff6c0');
    if (e.hp < e.maxHp) { rect(-15, -24, 30, 3, '#332c25'); rect(-15, -24, 30 * e.hp / e.maxHp, 3, '#f5ad77'); }
    if (e.freeze > 0) { ctx.strokeStyle = '#b4f7ff'; ctx.lineWidth = 3; ctx.strokeRect(-20, -21, 40, 44); }
    if (e.kind === 'boss') { ctx.fillStyle = '#ffe6a8'; ctx.font = 'bold 8px Consolas, monospace'; ctx.textAlign = 'center'; ctx.fillText('BOSS', 0, -31); }
    ctx.restore();
  }
  drawTrails();
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const b of bullets.items) {
    if (!b.active) continue;
    const radius = b.splash ? 22 : 13;
    ctx.globalAlpha = .65; glows.draw(ctx, b.x, b.y, radius, b.splash ? 3 : 1); ctx.globalAlpha = 1;
    ctx.strokeStyle = b.color; ctx.lineWidth = b.splash ? 5 : 3;
    ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.previousX, b.previousY); ctx.stroke();
    rect(b.x - 1.5, b.y - 1.5, 3, 3, '#ffffff');
  }
  ctx.restore();
  drawBeams();
  drawDrones();
  drawGuide();
  mech();
  for (const c of game.casings.items) {
    if (!c.active) continue;
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.angle); ctx.globalAlpha = Math.min(1, c.life / .15);
    rect(-3, -1, 6, 3, '#c69f58'); rect(-2, -1, 3, 1, '#ffe4a0'); ctx.restore();
  }
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const p of particles.items) {
    if (!p.active) continue;
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    if (p.size > 3) glows.draw(ctx, p.x, p.y, p.size * 4, 3);
    rect(p.x, p.y, p.size, p.size, p.color);
  }
  ctx.restore();
  for (const n of game.numbers.items) {
    if (!n.active) continue;
    const age = B.fx.numberLife - n.life;
    const pop = reducedMotion ? 1 : 1 + (n.pop - 1) * Math.cos(age * 30) * Math.exp(-age * 12);
    ctx.save(); ctx.translate(n.x, n.y); ctx.scale(pop, pop);
    ctx.globalAlpha = Math.min(1, n.life / .2); ctx.textAlign = 'center';
    const font = n.damage ? Math.max(10, 9 / scale) : Math.max(12, 10 / scale);
    ctx.font = `${n.pop > 1 ? 'bold ' : ''}${font}px Consolas, monospace`;
    ctx.strokeStyle = '#060a13'; ctx.lineWidth = 2 / scale; ctx.lineJoin = 'round'; ctx.strokeText(n.text, 0, 0);
    ctx.fillStyle = n.color; ctx.fillText(n.text, 0, 0); ctx.restore();
  }
  if (game.fever > 0) {
    ring(player.x, player.y, B.fever.auraRadius + Math.sin(elapsed * 16) * 7, '#9df5edbb', 3);
    ring(player.x, player.y, 70, '#9df5ed33', 9);
  }
  // An edge marker keeps the objective locatable when exploring the outer arena.
  const coreScreenX = (half - camera.x) * scale + width / 2, coreScreenY = (half - camera.y) * scale + height / 2;
  ctx.restore();
  ctx.fillStyle = vignette; ctx.fillRect(0, 0, width, height);
  if (game.coreDanger > 0) {
    ctx.save(); ctx.globalAlpha = game.coreDanger / B.polish.coreDangerSeconds * (reducedMotion ? .3 : .85);
    ctx.fillStyle = dangerVignette; ctx.fillRect(0, 0, width, height); ctx.restore();
  }
  if (coreScreenX < 40 || coreScreenX > width - 40 || coreScreenY < 70 || coreScreenY > height - 60) {
    const x = Math.max(35, Math.min(width - 35, coreScreenX)), y = Math.max(80, Math.min(height - 70, coreScreenY));
    ctx.fillStyle = '#d5fc73'; ctx.textAlign = 'center'; ctx.font = '10px Consolas, monospace'; ctx.fillText('◆ CORE', x, y);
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
