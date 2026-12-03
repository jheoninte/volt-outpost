import { BALANCE as B, type EnemyKind } from '../config/balance';
import { Game, CENTER } from '../systems/game';

/** Explicit ?qa=juice development scene; tree-shaken out of production builds. */
const STRESS_KINDS: readonly EnemyKind[]=['normal','runner','tank','shielded','disruptor','splitter'];
export class JuiceStress {
  private sequence = 0;
  constructor(private readonly game: Game) {
    game.expansionStage = 2; game.wave.number = 15; game.wave.phase = 'combat';
    game.coreHp = game.coreMax = 1000000;
    game.modifiers.turretCrit = .3; game.modifiers.multishot = 2;
    for (const pad of game.pads) if (pad.isTurret) pad.level = 6;
    this.update();
  }
  update(): void {
    let enemies = 0, bullets = 0;
    for (const enemy of this.game.enemies.items) if (enemy.active) enemies++;
    while (enemies < 100) {
      const kind = STRESS_KINDS[enemies % STRESS_KINDS.length];
      if (!this.game.spawn(kind)) break;
      // Preserve high target density; this is unrelated to production wave balance.
      for (const enemy of this.game.enemies.items) if (enemy.active && enemy.maxHp < 1000) enemy.hp = enemy.maxHp = 1000;
      enemies++;
    }
    for (const bullet of this.game.bullets.items) if (bullet.active) bullets++;
    while (bullets < 320) {
      const bullet = this.game.bullets.acquire(); if (!bullet) break;
      const angle = this.sequence++ * 2.39996;
      bullet.x = bullet.previousX = CENTER + Math.cos(angle) * 20;
      bullet.y = bullet.previousY = CENTER + 80 + Math.sin(angle) * 20;
      bullet.vx = Math.cos(angle) * B.bullet.speed; bullet.vy = Math.sin(angle) * B.bullet.speed;
      bullet.life = B.bullet.life; bullet.damage = .25; bullet.pierce = 1; bullet.critical = false;
      bullet.splash = false; bullet.color = '#94ebff'; bullet.hitMask.fill(0); bullets++;
    }
  }
}
