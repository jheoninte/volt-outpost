import { BALANCE as B, PAD_DEFINITIONS, evolutionTier, turretPower, bossHp, SCRAP_GRADES, SCRAP_DROPS, scrapGrade, createRunModifiers, type EnemyKind } from '../config/balance';
import { ObjectPool } from '../core/pool';
import { Pad } from '../entities/pad';
import { turretRange, gatlingBarrelIndex } from '../entities/turret';
import { CARDS, type CardCondition } from '../config/cards';
import { CardDraft } from './cardDraft';
import { WaveDirector } from './waveDirector';
import { shortestAngle } from '../core/microJuice';
import { Craft, CombatSound } from './craft';

export const CENTER = B.worldSize / 2;
const CHECKPOINT_VALUES = ['coreHp', 'coreMax', 'wallet', 'earned', 'spent', 'overflowScrap', 'expiredScrap', 'kills', 'elapsed', 'weaponLevel', 'expansionStage', 'builtCount', 'purchases', 'lastPurchaseAt', 'rewardRemainder', 'scrapBoost', 'shield', 'combo', 'comboTimer', 'fever', 'feverActivations'] as const;
export class Game {
  readonly craft = new Craft();
  readonly enemies = new ObjectPool(B.enemy.capacity, () => ({ active: false, x: 0, y: 0, hp: 0, flash: 0, squash: 0, hitAngle: 0, damageTextClock: 0, knockX: 0, knockY: 0, joltX: 0, joltY: 0, joltVX: 0, joltVY: 0, arrival: 0, facing: 0, stun: 0, empTarget: -1, empCooldown: 0, generation: 0, gait: 0, shock: 0, shockGold: false as boolean, leakClock: 0, charging: false, charge: 0, aimX: 0, aimY: 0, attack: 0, phase: 0, slow: 0, slowFactor: 1, freeze: 0, hitMark: 0, kind: 'normal' as EnemyKind, maxHp: B.enemy.hp as number, radius: B.enemy.radius as number, speed: B.enemy.speed as number, contactDamage: B.enemy.contactDamage as number }));
  readonly bullets = new ObjectPool(B.bullet.capacity, () => ({ active: false, x: 0, y: 0, previousX: 0, previousY: 0, vx: 0, vy: 0, life: 0, damage: 0, splash: false, critical: false, engineer: false, color: '', pierce: 0, hitMask: new Uint8Array(B.enemy.capacity) }));
  readonly particles = new ObjectPool(B.particle.capacity, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, color: '', size: 0 }));
  readonly scraps = new ObjectPool(B.scrap.capacity, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, age: 0, value: 0, grade: 0, speed: 0, magnetAge: 0, claimedBy: -1, generation: 0 }));
  readonly numbers = new ObjectPool(B.fx.numberCapacity, () => ({ active: false, x: 0, y: 0, life: 0, text: '', color: '', pop: 1, damage: false }));
  readonly beams = new ObjectPool(B.fx.beamCapacity, () => ({ active: false, x: 0, y: 0, endX: 0, endY: 0, life: 0, maxLife: 0, color: '', width: 0, pulse: false, radius: 0, kind: 0 }));
  readonly drones = new ObjectPool(B.drone.capacityPerKind * 2, () => ({ active: false, x: CENTER, y: CENTER, repair: false, target: -1, targetGeneration: 0, cargo: 0, pieces: 0, phase: 0 }));
  readonly pads = PAD_DEFINITIONS.map(definition => new Pad(definition));
  readonly player = { x: CENTER, y: CENTER + 140, angle: -Math.PI / 2, cooldown: 0, recoil: 0, muzzle: 0, stride: 0, vx: 0, vy: 0, lowerAngle: -Math.PI / 2, leanX: 0, leanY: 0, intake: 0, dustClock: 0, interceptTarget: -1 };
  coreHp: number = B.core.hp;
  coreMax: number = B.core.hp;
  wallet: number = B.economy.startingScrap;
  earned = 0;
  spent = 0;
  overflowScrap = 0;
  expiredScrap = 0;
  kills = 0;
  elapsed = 0;
  readonly wave: WaveDirector;
  readonly draft: CardDraft;
  readonly fields = new ObjectPool(B.evolution.fieldCapacity, () => ({ active: false, x: 0, y: 0, endX: 0, endY: 0, radius: 0, life: 0, tick: 0, damage: 0, cryo: false }));
  readonly decals = new ObjectPool(B.polish.decalCapacity, () => ({ active: false, x: 0, y: 0, life: 0, radius: 0, angle: 0 }));
  readonly trails = new ObjectPool(B.polish.trailCapacity, () => ({ active: false, x: 0, y: 0, endX: 0, endY: 0, life: 0, color: '', width: 0, tint: 0 }));
  readonly casings = new ObjectPool(B.polish.casingCapacity, () => ({ active: false as boolean, x: 0, y: 0, vx: 0, vy: 0, angle: 0, spin: 0, z: 0, vz: 0, bounces: 0, settledAge: 0, life: 0 }));
  readonly microFx = new ObjectPool(B.micro.capacity, () => ({ active: false, fresh: true, kind: 0, x: 0, y: 0, startX: 0, startY: 0, endX: 0, endY: 0, life: 0, maxLife: 0, size: 0, angle: 0 }));
  depositSerial = 0;
  depositProgress = 0;
  private warningClock = 0;
  private readonly killTimes = new Float64Array(B.micro.multiCount).fill(-Infinity);
  private killCursor = 0;
  private lastMulti = -Infinity;
  coreDanger = 0;
  shakeAngle = 0;
  hitStop = 0;
  scrapBoost = 0;
  shield = 0;
  shieldUsed = false;
  bossSerial = 0;
  readonly drills = [
    { x: CENTER - 480, y: CENTER + 290, stage: 1, stored: 0 },
    { x: CENTER + 480, y: CENTER + 290, stage: 2, stored: 0 },
  ];
  expansionStage = 0;
  evolutionSlow = 0;
  evolutionSerial = 0;
  shotSerial = 0;
  teslaSerial = 0;
  pickupSerial = 0;
  pickupPitch = 0;
  waveSerial = 0;
  private rewardRemainder = 0;
  private deathCount = 0;
  private readonly deathX = new Float64Array(B.enemy.capacity);
  private readonly deathY = new Float64Array(B.enemy.capacity);
  private readonly deathSlow = new Uint8Array(B.enemy.capacity);
  private readonly deathSplit = new Uint8Array(B.enemy.capacity);
  shake = 0;
  gameOver = false;
  lastCoreThreat: EnemyKind | null = null;
  weaponLevel = 0;
  combo = 0;
  comboTimer = 0;
  fever = 0;
  feverActivations = 0;
  builtCount = 0;
  purchases = 0;
  lastPurchaseAt = 0;
  banner = '';
  bannerTime = 0;
  private hitSequence = 0;
  private moving = false;
  private _campaignStage = -1;
  get campaignStage(): number { return this._campaignStage; }
  set campaignStage(stage: number) { this._campaignStage = stage; this.wave.campaignStage = stage; }
  // Inject RNG to reproduce economy/combat failures without a browser.
  constructor(private readonly random: () => number = Math.random, readonly wavesEnabled = true) { this.draft = new CardDraft(random); this.wave = new WaveDirector(random); }
  get modifiers() { return this.draft.modifiers; }
  get magnetRadius(): number { return B.scrap.magnetRadius * this.modifiers.magnetRange; }
  get unlockedHalfWidth(): number { return B.expansion.initialHalfWidth + this.expansionStage * B.expansion.halfWidthPerStage; }
  get leftBound(): number { return CENTER - B.expansion.initialHalfWidth - (this.expansionStage >= 1 ? B.expansion.halfWidthPerStage : 0); }
  get rightBound(): number { return CENTER + B.expansion.initialHalfWidth + (this.expansionStage >= 2 ? B.expansion.halfWidthPerStage : 0); }
  private readonly spawnWaveEnemy = (kind: EnemyKind, side: number, offset?: number): boolean => this.spawn(kind, side, NaN, NaN, NaN, offset);
  private readonly cardAllowed = (condition: CardCondition): boolean => {
    if (condition === 'any') return true;
    for (const p of this.pads) if (p.level > 0 && (condition === 'turret' ? p.isTurret : p.kind === condition)) return true;
    return false;
  };

  reset(): void {
    this.craft.reset();
    this.enemies.clear(); this.bullets.clear(); this.particles.clear(); this.scraps.clear();
    this.numbers.clear(); this.beams.clear(); this.drones.clear(); this.fields.clear(); this.decals.clear(); this.trails.clear(); this.casings.clear(); this.microFx.clear(); this.coreDanger = this.shakeAngle = 0; this.wave.reset(); this.draft.reset();
    this.hitStop = this.scrapBoost = this.shield = this.bossSerial = 0; this.shieldUsed = false;
    for (const pad of this.pads) pad.reset();
    Object.assign(this.player, { x: CENTER, y: CENTER + 140, angle: -Math.PI / 2, cooldown: 0, recoil: 0, muzzle: 0, stride: 0, vx: 0, vy: 0, lowerAngle: -Math.PI / 2, leanX: 0, leanY: 0, intake: 0, dustClock: 0, interceptTarget: -1 });
    this.coreHp = this.coreMax = B.core.hp; this.wallet = B.economy.startingScrap;
    this.earned = this.spent = this.overflowScrap = this.expiredScrap = this.kills = this.elapsed = this.shake = this.weaponLevel = 0;
    this.combo = this.comboTimer = this.fever = this.feverActivations = this.builtCount = this.bannerTime = this.hitSequence = 0;
    this.banner = ''; this.gameOver = false; this.lastCoreThreat = null; this.purchases = this.lastPurchaseAt = 0;
    this.expansionStage = this.evolutionSlow = this.evolutionSerial = this.shotSerial = this.teslaSerial = this.pickupSerial = this.pickupPitch = this.waveSerial = this.rewardRemainder = this.deathCount = 0;
    this.depositSerial = this.depositProgress = this.warningClock = this.killCursor = 0;
    this.killTimes.fill(-Infinity); this.lastMulti = -Infinity;
    for (const drill of this.drills) drill.stored = 0;
  }

  /** Canonical checkpoint: only at a cleared boundary, after the card is applied.
   * Combat clocks/particles are not replayed; persistent frost/plasma and loot are. */
  checkpoint() {
    const values = {} as Record<typeof CHECKPOINT_VALUES[number], number>;
    for (const key of CHECKPOINT_VALUES) values[key] = this[key];
    return {
      wave: this.wave.number, values, shieldUsed: this.shieldUsed,
      player: { x: this.player.x, y: this.player.y },
      pads: this.pads.map(p => ({ level: p.level, paid: p.paid, shots: p.shots, cooldown: p.cooldown, disabled: p.disabled })),
      drills: this.drills.map(d => d.stored),
      stacks: Array.from(this.draft.stacks), modifiers: { ...this.modifiers },
      scraps: this.scraps.items.filter(s => s.active).map(s => ({ ...s, claimedBy: -1 })),
      drones: this.drones.items.filter(d => d.active).map(d => ({ ...d, target: -1, targetGeneration: 0 })),
      fields: this.fields.items.filter(f => f.active).map(f => ({ ...f })),
    };
  }

  restoreCheckpoint(state: GameCheckpoint): void {
    this.reset();
    for (const key of CHECKPOINT_VALUES) this[key] = state.values[key];
    this.shieldUsed = state.shieldUsed;
    Object.assign(this.player, state.player);
    for (let i = 0; i < this.pads.length; i++) Object.assign(this.pads[i], state.pads[i]);
    for (let i = 0; i < this.drills.length; i++) this.drills[i].stored = state.drills[i];
    this.draft.stacks.set(state.stacks); Object.assign(this.modifiers, state.modifiers);
    for (const item of state.scraps) Object.assign(this.scraps.acquire()!, item);
    for (const item of state.drones) Object.assign(this.drones.acquire()!, item);
    for (const item of state.fields) Object.assign(this.fields.acquire()!, item);
    this.wave.number = state.wave;
    this.wave.countdown = B.wave.countdown;
    this.wave.powerMultiplier = this.campaignStage < 0 ? 1 : 1 + this.campaignStage * B.campaign.stagePowerStep;
  }

  burst(x: number, y: number, color: string, count: number, speed = 160): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles.acquire(); if (!p) break;
      const a = this.random() * Math.PI * 2, v = speed * (0.25 + this.random() * 0.75);
      p.x = x; p.y = y; p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v;
      p.life = p.maxLife = B.particle.life * (0.5 + this.random()); p.color = color; p.size = 2 + this.random() * 3;
    }
  }

  text(x: number, y: number, text: string, color = '#d5fc73', critical = false, damage = false): void {
    let n = this.numbers.acquire();
    if (!n && critical) {
      // Preserve critical readability when the fixed pool is saturated by normal hits.
      for (const candidate of this.numbers.items) {
        if (candidate.active && candidate.damage && candidate.pop === 1 && (!n || candidate.life < n.life)) n = candidate;
      }
    }
    if (!n) return;
    n.x = x; n.y = y; n.text = text; n.life = B.fx.numberLife; n.color = color; n.pop = critical ? B.polish.criticalPop : 1; n.damage = damage;
  }

  notify(message: string): void { this.banner = message; this.bannerTime = 2.5; }

  spawn(kind: EnemyKind = 'normal', spawnSide = -1, spawnX = NaN, spawnY = NaN, popAngle = NaN, plannedOffset?: number): boolean {
    const e = this.enemies.acquire(); if (!e) return false;
    const side = spawnSide >= 0 ? spawnSide : Math.floor(this.random() * 4), offset = plannedOffset ?? this.random();
    const margin = B.wave.spawnRadius - B.expansion.halfHeight;
    // Choose a rectangular perimeter so corner spawns never occur inside the base.
    e.x = side === 0 ? this.leftBound - margin : side === 1 ? this.rightBound + margin : this.leftBound + (this.rightBound - this.leftBound) * offset;
    e.y = side === 2 ? CENTER - B.wave.spawnRadius : side === 3 ? CENTER + B.wave.spawnRadius : CENTER - B.expansion.halfHeight + B.expansion.halfHeight * 2 * offset;
    if (this.wavesEnabled && this.wave.number === 1 && this.wave.spawned < B.wave.openingBurst) {
      e.x = CENTER - 160 + this.wave.spawned * 160; e.y = CENTER + 300;
    }
    if (Number.isFinite(spawnX)) { e.x = spawnX; e.y = spawnY; }
    e.facing = Math.atan2(CENTER - e.y, CENTER - e.x); e.stun = e.empCooldown = 0; e.empTarget = -1; e.generation++;
    const stats = B.enemyTypes[kind];
    e.kind = kind; e.hp = e.maxHp = kind === 'boss' ? bossHp(this.wave.number) * this.wave.powerMultiplier : (this.wavesEnabled ? this.wave.hp : B.enemy.hp) * stats.hp;
    e.radius = stats.radius; e.speed = B.enemy.speed * stats.speed; e.contactDamage = B.enemy.contactDamage * stats.damage;
    e.joltX = e.joltY = e.joltVX = e.joltVY = e.charge = 0; e.charging = false; e.aimX = e.aimY = CENTER;
    e.arrival = kind === 'boss' ? B.boss.arrivalSeconds+B.boss.dropSeconds : 0; e.shock = e.leakClock = e.gait = 0; e.shockGold=false;
    e.damageTextClock = e.hitAngle = e.flash = e.squash = e.knockX = e.knockY = e.attack = e.slow = e.freeze = e.hitMark = 0; e.slowFactor = 1; e.phase = this.random() * 6.28;
    if (Number.isFinite(popAngle)) { e.knockX=Math.cos(popAngle)*B.archetypes.splitterPopSpeed; e.knockY=Math.sin(popAngle)*B.archetypes.splitterPopSpeed; }
    // A reused enemy slot is a new target for every still-flying piercing bullet.
    const index = this.enemies.items.indexOf(e);
    for (const bullet of this.bullets.items) if (bullet.active) bullet.hitMask[index] = 0;
    return true;
  }

  grantScrap(baseValue: number): number {
    const value = baseValue * this.modifiers.scrapGain * (this.scrapBoost > 0 ? 2 : 1) + this.rewardRemainder;
    const credit = Math.floor(value + 1e-9); this.rewardRemainder = Math.max(0, value - credit);
    this.wallet += credit; this.earned += credit; return credit;
  }

  chooseCard(slot: number): boolean {
    const index = this.draft.choose(slot); if (index < 0) return false;
    const card = CARDS[index];
    if (card.modifier === 'coreHealth') {
      this.coreMax = Math.round(this.coreMax * (1 + card.amount));
      this.coreHp = Math.min(this.coreMax, this.coreHp + this.coreMax * 0.4);
    }
    this.notify(`${card.icon} ${card.name}`); this.wave.next(); return true;
  }

  rerollCards(): boolean {
    if (!this.draft.active || this.draft.rerolls >= 1) return false;
    this.draft.rerolls++; this.draft.open(this.cardAllowed); return true;
  }
  takeAllCards(): boolean {
    if (!this.draft.active || !this.wave.isBoss) return false;
    const a = this.draft.choices[0], b = this.draft.choices[1], c = this.draft.choices[2];
    this.chooseCard(0);
    this.draft.active = true; this.draft.choices[0] = b; this.chooseCard(0);
    this.draft.active = true; this.draft.choices[0] = c; this.chooseCard(0);
    this.draft.choices[0] = a;
    return true;
  }
  rewardShield(): boolean {
    if (this.gameOver || this.shieldUsed || this.coreHp / this.coreMax > B.ads.shieldThreshold) return false;
    this.shieldUsed = true; this.coreHp = this.coreMax; this.shield = B.ads.shieldSeconds; return true;
  }

  private finishWave(): void {
    for (const pad of this.pads) { pad.charging = false; pad.charge = 0; pad.volleyRemaining=0; }
    this.coreHp = Math.min(this.coreMax, this.coreHp + this.coreMax * B.core.waveClearHealRatio);
    this.grantScrap(B.wave.clearScrap + this.wave.number * B.wave.clearScrapPerWave);
    const stage = this.wave.number >= B.expansion.waves[1] ? 2 : this.wave.number >= B.expansion.waves[0] ? 1 : 0;
    if (stage > this.expansionStage) {
      this.expansionStage = stage; this.notify(`SECTOR ${stage + 1} · 구역 확장 / 채굴기 가동`);
      this.burst(CENTER, CENTER, '#9af5d0', 60, 380);
    }
    this.waveSerial++; this.draft.rerolls = 0; this.draft.open(this.cardAllowed);
  }

  dropScrap(x: number, y: number, pieces: number = B.scrap.piecesPerEnemy, boss = false): void {
    for (let i = 0; i < pieces; i++) {
      const grade = scrapGrade(this.wave.number, this.wave.number >= SCRAP_DROPS.goldStarts ? this.random() : 1, boss);
      const value = B.scrap.value * SCRAP_GRADES[grade].multiplier;
      const s = this.scraps.acquire();
      if (!s) {
        // Preserve currency under sustained load even if the visual pool fills up.
        this.overflowScrap += value; this.grantScrap(value);
        continue;
      }
      const a = this.random() * Math.PI * 2, speed = B.scrap.scatterSpeed * (0.4 + this.random() * 0.6);
      s.x = x; s.y = y; s.vx = Math.cos(a) * speed; s.vy = Math.sin(a) * speed;
      s.age = s.speed = s.magnetAge = 0; s.value = value; s.grade = grade; s.claimedBy = -1; s.generation++;
    }
  }

  damageEnemy(e: (typeof this.enemies.items)[number], damage: number, critical = false, sourceX = e.x, sourceY = e.y, impactX = NaN, impactY = NaN, ballistic = false): void {
    if (!e.active || e.arrival > 0) return;
    if (ballistic && e.kind === 'shielded' && (sourceX !== e.x || sourceY !== e.y)) {
      const incoming = Math.atan2(sourceY - e.y, sourceX - e.x);
      if (Math.abs(shortestAngle(e.facing, incoming)) <= B.archetypes.shieldedArcRad / 2) {
        damage *= 1 - B.archetypes.shieldedReduction;
        this.burst(Number.isFinite(impactX) ? impactX : e.x, Number.isFinite(impactY) ? impactY : e.y, '#bdefff', 3, 95);
        this.craft.sound(6);
      }
    }
    if(damage>0)this.craft.impact(e.kind==='boss'
      ?ballistic?CombatSound.bossBulletHit:CombatSound.bossEnergyHit
      :ballistic?CombatSound.bulletHit:CombatSound.energyHit);
    e.hp -= damage; e.flash = B.polish.hitFlashSeconds; e.squash = 0;
    if (sourceX !== e.x || sourceY !== e.y) e.hitAngle = Math.atan2(e.y - sourceY, e.x - sourceX);
    const impulse = e.kind === 'boss' ? 55 : e.kind === 'tank' ? 70 : 90;
    e.joltVX = Math.max(-120, Math.min(120, e.joltVX + Math.cos(e.hitAngle) * impulse));
    e.joltVY = Math.max(-120, Math.min(120, e.joltVY + Math.sin(e.hitAngle) * impulse));
    const hit = this.microFx.acquire();
    if (hit) {
      hit.fresh = true; hit.kind = 0;
      hit.x = Number.isFinite(impactX) ? impactX : e.x - Math.cos(e.hitAngle) * e.radius;
      hit.y = Number.isFinite(impactY) ? impactY : e.y - Math.sin(e.hitAngle) * e.radius;
      hit.angle = e.hitAngle; hit.life = hit.maxLife = B.micro.impactSeconds; hit.size = critical ? 8 : 5;
    }
    if (e.damageTextClock <= 0 || critical) {
      this.text(e.x + Math.sin(e.phase + this.elapsed * 17) * 10, e.y - e.radius - 5, String(Math.ceil(damage)), critical ? '#ffc369' : '#ffffff', critical, true);
      e.damageTextClock = B.polish.damageTextCooldown;
    }
    if (e.hp <= 0) {
      this.craft.impact(e.kind==='boss'?CombatSound.bossExplosion:CombatSound.explosion);
      e.active = false; this.kills++; this.dropScrap(e.x, e.y, e.kind === 'boss' ? SCRAP_DROPS.bossPieces : B.enemyTypes[e.kind].scrap, e.kind === 'boss');
      this.scorch(e.x, e.y, e.radius + 6);
      if (e.kind === 'boss') {
        this.bossSerial++;
        this.beam(e.x, e.y, e.x, e.y, '#ffda8a', 7, true, 270);
      }
      if (this.deathCount < B.enemy.capacity) {
        this.deathSplit[this.deathCount] = Number(e.kind === 'splitter'); this.deathX[this.deathCount] = e.x; this.deathY[this.deathCount] = e.y; this.deathSlow[this.deathCount++] = Number(e.slow > 0 || e.freeze > 0);
      }
      if (e.slow > 0 || e.freeze > 0) this.craft.shatter(e.x,e.y);
      else this.directionalDebris(e.x, e.y, e.hitAngle);
      this.recordKill(e.x, e.y);
    }
  }

  scorch(x: number, y: number, radius: number): void {
    this.craft.scar(x,y,radius,this.kills%3===0?1:0);
    const decal = this.decals.acquire();
    if (!decal) return;
    decal.x = x; decal.y = y; decal.radius = radius; decal.life = B.polish.decalSeconds; decal.angle = this.random() * 6.28;
  }

  private shakeFrom(x: number, y: number, strength: number): void {
    if (strength < this.shake) return;
    this.shake = strength; this.shakeAngle = Math.atan2(this.player.y - y, this.player.x - x);
  }

  private ejectCasing(x: number, y: number, angle: number): void {
    const casing = this.casings.items[this.craft.nextCasing()]; casing.active=true;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    casing.x = x - sin * 10; casing.y = y + cos * 10;
    const direction=angle+Math.PI/2+(this.craft.random()-.5)*40*Math.PI/180,speed=85+this.craft.random()*35;
    casing.vx=Math.cos(direction)*speed;casing.vy=Math.sin(direction)*speed;
    casing.angle = angle; casing.spin = 10+this.craft.random()*10; casing.life = B.polish.casingSeconds;
    casing.z = 9; casing.vz = 65+this.craft.random()*25; casing.bounces = 0; casing.settledAge=0;
  }

  collect(s: (typeof this.scraps.items)[number], byPlayer: boolean): void {
    if (!s.active) return;
    const credit = this.grantScrap(s.value); s.active = false; s.claimedBy = -1;
    if (byPlayer) {
      this.text(this.player.x + (this.random() - 0.5) * 30, this.player.y - 30, `+${credit}`, SCRAP_GRADES[s.grade].palette.pickup, s.grade === 2);
      // Cosmetic sparkles use deterministic angles and existing pooled particles.
      for (let i = 0; i < 3; i++) {
        const particle = this.particles.acquire(); if (!particle) break;
        const angle = this.elapsed * 7 + i * Math.PI * 2 / 3;
        particle.x = this.player.x; particle.y = this.player.y;
        particle.vx = Math.cos(angle) * 80; particle.vy = Math.sin(angle) * 80;
        particle.life = particle.maxLife = .22; particle.size = 2;
        particle.color = i === 0 ? SCRAP_GRADES[s.grade].palette.core : SCRAP_GRADES[s.grade].palette.trail;
      }
      this.player.intake = B.micro.intakeSeconds;
      this.recordPickup(); this.pickupSerial++; this.pickupPitch = Math.min(12, this.combo);
    }
  }

  recordPickup(): void {
    if (this.fever > 0) return; // Fever pickups never retrigger themselves indefinitely.
    this.combo = this.comboTimer > 0 ? this.combo + 1 : 1;
    this.comboTimer = B.fever.comboWindow;
    if (this.combo >= B.fever.comboCount) {
      this.fever = B.fever.duration; this.feverActivations++; this.combo = this.comboTimer = 0;
      this.craft.stamp(this.player.x,this.player.y+25,0);
      this.notify('ϟ MAGNET FEVER · 전장 전체 흡수'); this.burst(this.player.x, this.player.y, '#a8f5f0', 30, 260);
    }
  }

  update(dt: number, inputX: number, inputY: number): void {
    if (this.gameOver || this.draft.active) return;
    this.elapsed += dt; this.coreDanger = Math.max(0, this.coreDanger - dt);
    this.craft.update(dt);
    this.moving = Math.hypot(inputX, inputY) > .15;
    this.scrapBoost = Math.max(0, this.scrapBoost - dt); this.shield = Math.max(0, this.shield - dt);
    const oldX = this.player.x, oldY = this.player.y;
    this.player.x = Math.max(24, Math.min(B.worldSize - 24, this.player.x + inputX * B.player.speed * this.modifiers.moveSpeed * dt));
    this.player.y = Math.max(24, Math.min(B.worldSize - 24, this.player.y + inputY * B.player.speed * this.modifiers.moveSpeed * dt));
    this.player.x = Math.max(this.leftBound + B.player.radius, Math.min(this.rightBound - B.player.radius, this.player.x));
    this.player.y = Math.max(CENTER - B.expansion.halfHeight + B.player.radius, Math.min(CENTER + B.expansion.halfHeight - B.player.radius, this.player.y));
    const dx = this.player.x - CENTER, dy = this.player.y - CENTER, distance = Math.hypot(dx, dy);
    if (distance < 67) { this.player.x = CENTER + (distance ? dx / distance : 1) * 67; this.player.y = CENTER + (distance ? dy / distance : 0) * 67; }
    this.updateMech(dt, oldX, oldY);
    this.player.stride += Math.hypot(inputX, inputY) * dt * 14;
    this.player.recoil = Math.max(0, this.player.recoil - dt * 38); this.player.muzzle = Math.max(0, this.player.muzzle - dt);
    this.player.cooldown -= dt; this.shake = Math.max(0, this.shake - dt * 22);
    this.comboTimer = Math.max(0, this.comboTimer - dt); if (this.comboTimer === 0) this.combo = 0;
    this.fever = Math.max(0, this.fever - dt); this.bannerTime = Math.max(0, this.bannerTime - dt);
    if (this.wavesEnabled) {
      const wasCounting = this.wave.phase === 'countdown';
      let alive = 0; for (const e of this.enemies.items) if (e.active) alive++;
      if (this.wave.update(dt, alive, this.spawnWaveEnemy)) { this.finishWave(); return; }
      if(wasCounting && this.wave.phase==='combat')this.craft.announce(this.wave.number,this.wave.isBoss);
    }
    this.updateEnemies(dt);
    // Finish core destruction before repair/construction can hide a lethal hit.
    if (this.coreHp <= 0) { this.coreHp = 0; this.gameOver = true; return; }
    this.updateWeapon(inputX, inputY);
    this.updatePads(dt);
    this.updateTurrets(dt);
    this.updateTrails(dt);
    this.updateBullets(dt);
    this.updateFields(dt);
    this.resolveDeaths();
    this.updateScrap(dt);
    this.updateDrones(dt);
    this.updateDrills(dt);
    this.updatePowerWarning(dt);
    this.updateFx(dt);
  }

  private updateEnemies(dt: number): void {
    for (const e of this.enemies.items) {
      if (!e.active) continue;
      e.shock=Math.max(0,e.shock-dt);
      if(e.arrival>0){
        e.arrival=Math.max(0,e.arrival-dt);
        if(e.arrival<=1e-9){e.arrival=0;this.microRing(e.x,e.y,155);this.burst(e.x,e.y,'#b7a786',26,200);this.shakeFrom(e.x,e.y,9);this.hitStop=.05;this.craft.scar(e.x,e.y,64);}
        continue;
      }
      if(e.hp<=e.maxHp*.5&&(e.kind==='tank'||e.kind==='boss')){
        e.leakClock-=dt;if(e.leakClock<=0){e.leakClock=.32;this.craft.leak(e.x+e.radius*.35,e.y-e.radius*.3);}
      }
      e.flash = Math.max(0, e.flash - dt); e.attack = Math.max(0, e.attack - dt); e.slow = Math.max(0, e.slow - dt); e.freeze = Math.max(0, e.freeze - dt);
      e.damageTextClock = Math.max(0, e.damageTextClock - dt);
      e.squash = Math.max(0, e.squash - dt);
      e.joltVX += (-400 * e.joltX - 32 * e.joltVX) * dt;
      e.joltVY += (-400 * e.joltY - 32 * e.joltVY) * dt;
      const limit = e.kind === 'boss' ? 2.2 : 3.5;
      e.joltX = Math.max(-limit, Math.min(limit, e.joltX + e.joltVX * dt));
      e.joltY = Math.max(-limit, Math.min(limit, e.joltY + e.joltVY * dt));
      e.x = Math.max(e.radius, Math.min(B.worldSize - e.radius, e.x + e.knockX * dt));
      e.y = Math.max(e.radius, Math.min(B.worldSize - e.radius, e.y + e.knockY * dt));
      e.knockX *= Math.exp(-12 * dt); e.knockY *= Math.exp(-12 * dt);
      if (e.slow === 0) e.slowFactor = 1;
      e.stun = Math.max(0, e.stun - dt);
      if (e.freeze > 0 || e.stun > 0) { if (e.kind === 'disruptor') { e.charging = false; e.charge = 0; e.empTarget = -1; } continue; }
      if (e.kind === 'disruptor' && this.updateDisruptor(e, dt)) continue;
      if (e.charging) {
        e.charge = Math.max(0, e.charge - dt);
        if (e.charge > 1e-9) continue;
        e.charging = false;
        this.hitCore(e);
        continue;
      }
      const dx = CENTER - e.x, dy = CENTER - e.y, distance = Math.hypot(dx, dy);
      if (distance > B.core.radius + e.radius - 6) {
        e.facing = Math.atan2(dy, dx);
        const speed = e.speed * (e.slow > 0 ? e.slowFactor : 1);
        e.x += dx / distance * speed * dt; e.y += dy / distance * speed * dt;
        e.gait += speed * dt / (e.kind==='boss'?28:12);
      } else if (e.attack <= 0) {
        if (e.kind === 'boss') {
          e.charging = true; e.charge = B.micro.chargeSeconds; e.aimX = CENTER; e.aimY = CENTER;
        } else this.hitCore(e);
      }
    }
  }

  private updateDisruptor(e: (typeof this.enemies.items)[number], dt: number): boolean {
    e.empCooldown = Math.max(0, e.empCooldown - dt);
    let nearest = -1, best = Infinity;
    for (let i = 0; i < this.pads.length; i++) {
      const pad = this.pads[i];
      if (!pad.isTurret || !pad.level || pad.unlockStage > this.expansionStage || pad.disabled > 0) continue;
      const distance = Math.hypot(pad.x - e.x, pad.y - e.y);
      if (distance < best) { best = distance; nearest = i; }
    }
    if (e.charging) {
      const target = this.pads[e.empTarget];
      if (!target || !target.level || target.disabled > 0 || Math.hypot(target.x-e.x,target.y-e.y) > B.archetypes.disruptorRange + 8) {
        e.charging = false; e.charge = 0; e.empTarget = -1;
        return false;
      }
      e.charge = Math.max(0, e.charge - dt);
      if (e.charge <= 1e-9) {
        target.disabled = B.archetypes.disruptorDisableSeconds;
        target.charging = false; target.charge = 0; target.volleyRemaining = 0;
        target.barrelFlash.fill(0); target.flash = 0;
        this.beam(e.x,e.y,target.x,target.y,'#c084fc',3);
        this.burst(target.x,target.y,'#c084fc',5,100); this.craft.sound(7);
        e.charging = false; e.empTarget = -1; e.empCooldown = B.archetypes.disruptorCooldownSeconds;
      }
      return true;
    }
    if (nearest < 0) return false;
    const target = this.pads[nearest], dx = target.x-e.x, dy = target.y-e.y;
    e.facing = Math.atan2(dy,dx);
    if (best <= B.archetypes.disruptorRange) {
      if (e.empCooldown <= 0) { e.empTarget=nearest; e.charging=true; e.charge=B.archetypes.disruptorChargeSeconds; }
      return true;
    }
    const step = Math.min(best-B.archetypes.disruptorRange,e.speed*e.slowFactor*dt);
    e.x += dx/best*step; e.y += dy/best*step; e.gait += step/12;
    return true;
  }

  private constructionPush(x: number, y: number, level: number): void {
    const evolved = level > 1;
    const radius = level >= 6 ? B.evolution.tier3PushRadius : evolved ? B.evolution.tier2PushRadius : B.evolution.buildPushRadius;
    this.beam(x,y,x,y,evolved ? B.evolution.color : '#d6c3a0',evolved ? 5 : 2,true,radius);
    for (const e of this.enemies.items) {
      if (!e.active || e.arrival > 0) continue;
      const dx=e.x-x,dy=e.y-y,distance=Math.hypot(dx,dy);
      if (distance > radius) continue;
      const angle = distance > 0 ? Math.atan2(dy,dx) : e.phase;
      e.knockX += Math.cos(angle)*B.evolution.pushForce*(evolved?1:.45);
      e.knockY += Math.sin(angle)*B.evolution.pushForce*(evolved?1:.45);
      if (evolved) {
        e.stun = Math.max(e.stun,B.evolution.pushStunSeconds); e.charging=false; e.charge=0;
        this.damageEnemy(e,B.evolution.pushDamage,false,x,y);
      }
    }
  }

  private hitCore(enemy: (typeof this.enemies.items)[number]): void {
    if (this.shield <= 0) {
      this.lastCoreThreat = enemy.kind;
      this.coreHp = Math.max(0, this.coreHp - enemy.contactDamage);
      this.coreDanger = B.polish.coreDangerSeconds;
    }
    enemy.attack = B.enemy.contactInterval - (enemy.kind === 'boss' ? B.micro.chargeSeconds : 0);
    this.burst(enemy.x, enemy.y, '#ff9875', 5);
    if (enemy.kind === 'boss') {
      this.microRing(enemy.aimX, enemy.aimY, B.micro.bossSlamRadius);
      const dx = this.player.x - enemy.aimX, dy = this.player.y - enemy.aimY, distance = Math.hypot(dx, dy);
      // The engineer has no health bar; the readable slam pushes nearby engineers off station.
      if (distance < B.micro.bossSlamRadius && distance > 0) {
        this.player.x = Math.max(this.leftBound + B.player.radius, Math.min(this.rightBound - B.player.radius, this.player.x + dx / distance * 24));
        this.player.y = Math.max(CENTER - B.expansion.halfHeight + B.player.radius, Math.min(CENTER + B.expansion.halfHeight - B.player.radius, this.player.y + dy / distance * 24));
      }
    }
  }

  microRing(x: number, y: number, radius: number): void {
    const ring = this.microFx.acquire(); if (!ring) return;
    ring.fresh = true; ring.kind = 2; ring.x = x; ring.y = y;
    ring.life = ring.maxLife = .38; ring.size = radius; ring.angle = 0;
  }

  private recordKill(x: number, y: number): void {
    this.killTimes[this.killCursor] = this.elapsed;
    this.killCursor = (this.killCursor + 1) % B.micro.multiCount;
    if (this.elapsed - this.killTimes[this.killCursor] <= B.micro.multiWindow && this.elapsed - this.lastMulti >= B.micro.multiWindow) {
      this.lastMulti = this.elapsed; this.microRing(x, y, 95);
      this.text(x, y - 30, 'MULTI x5!', '#ffe1a1', true);
      this.craft.stamp(this.player.x,this.player.y+28,1);
    }
  }

  private directionalDebris(x: number, y: number, direction: number): void {
    for (let i = 0; i < 10; i++) {
      const p = this.particles.acquire(); if (!p) break;
      const angle = direction + (this.random() - .5) * 1.25, speed = 190 * (.25 + this.random() * .75);
      p.x = x; p.y = y; p.vx = Math.cos(angle) * speed; p.vy = Math.sin(angle) * speed;
      p.life = p.maxLife = B.particle.life * (.5 + this.random()); p.size = 2 + this.random() * 3;
      p.color = i % 3 ? '#c68d67' : '#fff0bf';
    }
  }

  private updateMech(dt: number, oldX: number, oldY: number): void {
    const p = this.player, speed = B.player.speed * this.modifiers.moveSpeed;
    const vx = Math.max(-speed, Math.min(speed, (p.x - oldX) / dt));
    const vy = Math.max(-speed, Math.min(speed, (p.y - oldY) / dt));
    const change = Math.hypot(vx - p.vx, vy - p.vy);
    const blend = 1 - Math.exp(-16 * dt);
    p.vx += (vx - p.vx) * blend; p.vy += (vy - p.vy) * blend;
    p.leanX += (p.vx / speed * 3 - p.leanX) * blend;
    p.leanY += (p.vy / speed * 3 - p.leanY) * blend;
    if (Math.hypot(p.vx, p.vy) > 12) p.lowerAngle += shortestAngle(p.lowerAngle, Math.atan2(p.vy, p.vx)) * (1 - Math.exp(-18 * dt));
    p.intake = Math.max(0, p.intake - dt); p.dustClock = Math.max(0, p.dustClock - dt);
    if (change > 40 && Math.hypot(vx, vy) > 20 && p.dustClock <= 0) {
      p.dustClock = .07;
      for (let i = -1; i <= 1; i += 2) {
        const dust = this.particles.acquire(); if (!dust) break;
        dust.x = p.x - Math.cos(p.lowerAngle) * 18 + Math.sin(p.lowerAngle) * i * 7;
        dust.y = p.y - Math.sin(p.lowerAngle) * 18 - Math.cos(p.lowerAngle) * i * 7;
        dust.vx = -p.vx * .15 + Math.sin(p.lowerAngle) * i * 22; dust.vy = -p.vy * .15 - Math.cos(p.lowerAngle) * i * 22;
        dust.life = dust.maxLife = .2; dust.size = 2.5; dust.color = i < 0 ? '#7bbec3' : '#b5ad8e';
      }
    }
  }

  private updatePowerWarning(dt: number): void {
    if(this.coreHp<=this.coreMax*.5 && Math.floor(this.elapsed/.32)!==Math.floor((this.elapsed-dt)/.32))this.craft.leak(CENTER+20,CENTER-20);
    if (this.coreHp / this.coreMax > B.micro.warningHp) { this.warningClock = 0; return; }
    this.warningClock -= dt; if (this.warningClock > 0) return; this.warningClock = .28;
    const angle = this.elapsed * 2.3;
    for (let i = 0; i < 2; i++) {
      const spark = this.particles.acquire(); if (!spark) break;
      const a = angle + i * Math.PI;
      spark.x = CENTER + Math.cos(a) * 55; spark.y = CENTER + Math.sin(a) * 55;
      spark.vx = Math.cos(a) * 80; spark.vy = Math.sin(a) * 80;
      spark.life = spark.maxLife = .18; spark.size = 3; spark.color = '#ff8368';
    }
    // One deterministic conduit spark, on the same Manhattan route as the cached wire.
    const pad = this.pads[Math.floor(this.elapsed / .28) % this.pads.length];
    if (pad.isTurret && pad.level && pad.unlockStage <= this.expansionStage) {
      const spark = this.particles.acquire();
      if (spark) {
        const dx = pad.x - CENTER, dy = pad.y - CENTER;
        const distance = (this.elapsed * 137) % Math.max(1, Math.abs(dx) + Math.abs(dy));
        spark.x = distance < Math.abs(dx) ? CENTER + Math.sign(dx) * distance : pad.x;
        spark.y = distance < Math.abs(dx) ? CENTER : CENTER + Math.sign(dy) * (distance - Math.abs(dx));
        spark.vx = Math.cos(angle) * 45; spark.vy = -65;
        spark.life = spark.maxLife = .18; spark.size = 2; spark.color = '#ff8368';
      }
    }
  }

  private nearest(x: number, y: number, range: number): (typeof this.enemies.items)[number] | undefined {
    let result: (typeof this.enemies.items)[number] | undefined, nearestSq = range * range;
    for (const e of this.enemies.items) {
      if (!e.active || e.arrival > 0) continue;
      const d = (e.x - x) ** 2 + (e.y - y) ** 2;
      if (d < nearestSq) { result = e; nearestSq = d; }
    }
    return result;
  }

  private shoot(x: number, y: number, angle: number, damage: number, splash: boolean, color: string, offset = 0, pierce = 0, critical = false, engineer = false): void {
    const b = this.bullets.acquire(); if (!b) return;
    angle += (this.craft.random()*2-1)*B.caliber.gatlingSpread;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    b.x = b.previousX = x + cos * 28 - sin * offset; b.y = b.previousY = y + sin * 28 + cos * offset;
    b.vx = cos * B.bullet.speed; b.vy = sin * B.bullet.speed; b.life = B.bullet.life;
    b.damage = damage; b.splash = splash; b.color = color; b.pierce = pierce; b.critical = critical; b.engineer = engineer; b.hitMask.fill(0);
    this.ejectCasing(x, y, angle);
  }

  private updateWeapon(inputX: number, inputY: number): void {
    let e = this.nearest(this.player.x, this.player.y, B.player.range);
    this.player.interceptTarget = -1;
    if (this.campaignStage >= 0) {
      let best: number = B.campaign.interceptRadius;
      for (let i = 0; i < this.enemies.items.length; i++) {
        const candidate = this.enemies.items[i];
        if (!candidate.active || candidate.arrival > 0 || candidate.kind !== 'disruptor' || !candidate.charging) continue;
        const distance = Math.hypot(candidate.x - this.player.x, candidate.y - this.player.y);
        if (distance < best) { best = distance; e = candidate; this.player.interceptTarget = i; }
      }
    }
    if (e) {
      this.player.angle = Math.atan2(e.y - this.player.y, e.x - this.player.x);
      if (this.player.cooldown <= 0) {
        const shots = 1 + this.modifiers.multishot;
        for (let i = 0; i < shots; i++) this.shoot(this.player.x, this.player.y, this.player.angle + (i - (shots - 1) / 2) * B.combat.multishotSpread, B.player.damage * (1 + this.weaponLevel * B.combat.weaponDamagePerLevel), false, '#ffe3a6', 0, this.modifiers.pierce, false, true);
        this.shotSerial++;
        this.player.recoil = 4; this.player.muzzle = 0.055; this.player.cooldown = B.player.cooldown;
      }
    } else if (inputX || inputY) this.player.angle = Math.atan2(inputY, inputX);
  }

  private updatePads(dt: number): void {
    for (const p of this.pads) {
      p.disabled = Math.max(0, p.disabled - dt);
      p.depositing = false;
      if (p.unlockStage > this.expansionStage) { p.occupied = false; continue; }
      p.flash = Math.max(0, p.flash - dt); p.upgradeFx = Math.max(0, p.upgradeFx - dt); p.recoil = Math.max(0, p.recoil - dt); p.popTime = Math.max(0, p.popTime - dt);
      for(let i=0;i<4;i++){p.barrelRecoil[i]=Math.max(0,p.barrelRecoil[i]-dt);p.barrelFlash[i]=p.barrelFlash[i]<=dt+1e-8?0:p.barrelFlash[i]-dt;}
      const distance = Math.hypot(this.player.x - p.x, this.player.y - p.y);
      p.occupied = distance <= B.economy.padRadius;
      if (distance > B.economy.exitRadius) p.lockedUntilExit = false;
      const canRepair = p.kind === 'core' && this.coreHp < this.coreMax;
      if (!p.occupied || this.moving || p.lockedUntilExit || (p.level >= p.limit && !canRepair)) { p.depositClock = 0; continue; }
      p.depositing = this.wallet > 0;
      p.depositClock += dt;
      while (p.depositClock + 1e-9 >= B.economy.depositInterval) {
        p.depositClock -= B.economy.depositInterval;
        if (this.wallet <= 0) { p.depositClock = 0; break; }
        this.wallet--; this.spent++; p.paid++;
        this.depositSerial++; this.depositProgress = p.paid / p.cost;
        const transfer = this.microFx.acquire();
        if (transfer) {
          transfer.fresh = true; transfer.kind = 1; transfer.startX = transfer.x = this.player.x; transfer.startY = transfer.y = this.player.y - 10;
          transfer.endX = p.x; transfer.endY = p.y - 8;
          transfer.life = transfer.maxLife = .24; transfer.size = 3; transfer.angle = 0;
        }
        if (p.paid < p.cost) continue;
        const upgrading = p.level < p.limit;
        if (upgrading) p.level++;
        p.paid = 0; p.depositClock = 0; p.lockedUntilExit = true; p.upgradeFx = B.fx.upgradeLife;
        if (p.kind === 'core') {
          if (upgrading) this.coreMax += B.core.hpPerLevel * this.modifiers.coreHealth;
          this.coreHp = Math.min(this.coreMax, this.coreHp + B.core.repairAmount);
        } else if (p.kind === 'weapon') this.weaponLevel = p.level;
        else if (p.kind === 'collector' || p.kind === 'repair') this.hireDrone(p.kind === 'repair', p.x, p.y);
        if (p.isTurret && (p.level === 1 || p.level === 3 || p.level === 6)) {
          p.popTime = B.micro.buildSeconds; this.microRing(p.x, p.y, 70); this.constructionPush(p.x,p.y,p.level);
        }
        this.purchases++; this.lastPurchaseAt = this.elapsed;
        if (p.isTurret && p.level === 1) this.builtCount++;
        this.burst(p.x, p.y, p.color, 30, 220);
        if (p.isTurret && (p.level === B.evolution.thresholds[0] || p.level === B.evolution.thresholds[1])) {
          this.evolutionSerial++; this.evolutionSlow = B.evolution.slowMotionSeconds;
          this.hitStop = B.polish.evolutionHitStop; this.shakeFrom(p.x, p.y, 8);

          this.burst(p.x, p.y, B.evolution.color, 45, 280); this.text(p.x, p.y - 50, 'EVOLVED!', B.evolution.color);
        }
        this.notify(`${p.label} ${upgrading ? `Lv.${p.level}` : '수리 완료'}${p.isTurret && (p.level === 3 || p.level === 6) ? ' · EVOLUTION!' : ''}`);
        break;
      }
    }
  }

  private hireDrone(repair: boolean, x: number, y: number): void {
    const drone = this.drones.acquire(); if (!drone) return;
    drone.x = x; drone.y = y; drone.repair = repair; drone.target = -1;
    drone.targetGeneration = drone.cargo = drone.pieces = 0; drone.phase = this.random() * Math.PI * 2;
  }

  private beam(x: number, y: number, endX: number, endY: number, color: string, width: number, pulse = false, radius = 0, kind = 0): void {
    const beam = this.beams.acquire(); if (!beam) return;
    beam.x = x; beam.y = y; beam.endX = endX; beam.endY = endY; beam.color = color; beam.width = width;
    beam.life = beam.maxLife = kind===1?B.caliber.teslaSeconds:kind===3?B.caliber.railBeamSeconds:pulse ? 0.45 : 0.18; beam.pulse = pulse; beam.radius = radius;beam.kind=kind;
  }

  private fireGatlingBarrel(pad: Pad): void {
    const barrel=gatlingBarrelIndex(pad.volleyOrdinal++,pad.volleyBarrels);
    pad.volleyRemaining--;pad.shots++;
    pad.barrelRecoil[barrel]=B.caliber.barrelSeconds;pad.barrelFlash[barrel]=2/60;
    pad.flash=2/60;pad.muzzleAngle=(this.craft.random()-.5)*.7;pad.muzzleSize=.8+this.craft.random()*.45;
    const splash=pad.volleyTier===2 && pad.shots%B.evolution.explosiveEvery===0;
    this.shoot(pad.x,pad.y,pad.volleyAngle,pad.volleyDamage,splash,pad.volleyTier?'#ffe2a1':B.turret.gatling.color,
      (barrel-(pad.volleyBarrels-1)/2)*5,0,pad.volleyCritical);
    this.craft.sound(0);
  }

  private updateTurrets(dt: number): void {
    for (const pad of this.pads) {
      if (!pad.isTurret || pad.level === 0 || pad.unlockStage > this.expansionStage) continue;
      if (pad.disabled > 0) continue;
      pad.cooldown -= dt;
      if(pad.kind==='gatling'&&pad.volleyRemaining>0){
        pad.volleyClock-=dt;
        while(pad.volleyRemaining>0&&pad.volleyClock<=1e-9){this.fireGatlingBarrel(pad);pad.volleyClock+=pad.volleyGap;}
        if(pad.volleyRemaining>0)continue;
      }
      const stats = B.turret[pad.turretKind], tier = evolutionTier(pad.level), range = turretRange(pad, this.modifiers);
      const target = this.nearest(pad.x, pad.y, range);
      if (pad.charging) {
        pad.charge = Math.max(0, pad.charge - dt);
        if (pad.charge > 1e-9) continue;
        pad.charging = false;
      } else {
        if (!target) { pad.angle += Math.sin(this.elapsed * .7 + pad.x * .013) * dt * .24; continue; }
        pad.angle = Math.atan2(target.y - pad.y, target.x - pad.x);
        if (pad.cooldown > 0) continue;
        if (pad.kind === 'railgun') { pad.charging = true; pad.charge = B.micro.chargeSeconds; this.craft.sound(4); continue; }
      }
      const critical = this.random() < this.modifiers.turretCrit;
      const damage = stats.damage * turretPower(pad.level) * (critical ? B.combat.criticalMultiplier : 1);
      pad.cooldown = Math.max(.05, stats.cooldown / this.modifiers.turretRate - (pad.kind === 'railgun' ? B.micro.chargeSeconds : 0)); pad.flash = 0.08;
      pad.recoil = B.polish.recoilSeconds;
      if (pad.kind === 'gatling') {
        const barrels = B.evolution.gatlingBarrels[tier];
        pad.volleyRemaining=pad.volleyBarrels=barrels;pad.volleyOrdinal=0;pad.volleyTier=tier;
        pad.volleyAngle=pad.angle;pad.volleyDamage=damage/barrels;pad.volleyCritical=critical;
        pad.volleyClock=pad.volleyGap=Math.min(B.caliber.barrelGap,pad.cooldown/(barrels*2));
        this.fireGatlingBarrel(pad);
      } else if (pad.kind === 'cryo') {
        this.craft.sound(2);
        this.beam(pad.x, pad.y, pad.x, pad.y, '#BAE6FD', 2, true, range,2);
        this.chillArea(pad.x, pad.y, range, damage, tier, true, critical);
        if (tier === 2) this.addField(pad.x, pad.y, pad.x, pad.y, range, damage * B.evolution.fieldTick, true);
      } else if (pad.kind === 'railgun') {
        this.craft.sound(5);
        const cos = Math.cos(pad.angle), sin = Math.sin(pad.angle), endX = pad.x + cos * range, endY = pad.y + sin * range;
        this.beam(pad.x, pad.y, endX, endY, stats.color, 24 + tier * 3,false,0,3);
        this.craft.rail(pad.x,pad.y,endX,endY,pad.angle);
        let pierced=0,heavy=false;
        for (const e of this.enemies.items) {
          if (!e.active || e.arrival > 0) continue;
          const dx = e.x - pad.x, dy = e.y - pad.y, along = dx * cos + dy * sin, across = Math.abs(dx * sin - dy * cos);
          if (along > 0 && along <= range && across <= B.evolution.railWidths[tier]) {
            pierced++;if(e.kind==='tank'||e.kind==='boss')heavy=true;
            this.craft.streak(e.x,e.y,pad.angle);
            this.damageEnemy(e, damage, critical, pad.x, pad.y);
            if (tier >= 1 && e.kind !== 'boss') {
              e.x = Math.max(e.radius, Math.min(B.worldSize - e.radius, e.x + cos * B.evolution.knockback));
              e.y = Math.max(e.radius, Math.min(B.worldSize - e.radius, e.y + sin * B.evolution.knockback));
            }
          }
        }
        if(heavy||pierced>=3)this.hitStop=Math.max(this.hitStop,B.caliber.railHitStop);
        if (tier === 2) this.addField(pad.x, pad.y, endX, endY, B.evolution.railWidths[tier], B.evolution.plasmaDps * B.evolution.fieldTick, false);
      } else if (target) {
        this.teslaSerial++;
        this.chain(pad.x, pad.y, target, damage, B.evolution.teslaChains[tier] + this.modifiers.teslaChains, B.evolution.teslaSlowCrit[tier], 2 + tier, critical);
      }
    }
  }

  private chain(x: number, y: number, target: (typeof this.enemies.items)[number], damage: number, count: number, slowMultiplier: number, width: number, critical = false): void {
    const mark = ++this.hitSequence;
    let current: typeof target | undefined = target,last: typeof target | undefined;let actual=0;
    for (let hop = 0; hop < count && current; hop++) {
      current.hitMark = mark;
      const slowed = current.slow > 0 || current.freeze > 0;
      const synergy=slowed&&slowMultiplier>1, gold=critical||synergy;
      this.beam(x, y, current.x, current.y, gold?'#FBBF24':'#38BDF8', width,false,0,1);
      if(synergy){
        this.craft.addTrauma(.08);const star=this.microFx.acquire();
        if(star){star.fresh=true;star.kind=3;star.x=current.x;star.y=current.y;star.life=star.maxLife=3/60;star.size=18;star.angle=0;}
      }
      last=current;actual++;
      this.damageEnemy(current, damage * (slowed ? slowMultiplier : 1), critical || (slowed && slowMultiplier > 1), x, y);
      x = current.x; y = current.y;
      let next: (typeof this.enemies.items)[number] | undefined = undefined, distanceSq = B.combat.chainRange ** 2;
      for (const e of this.enemies.items) {
        if (!e.active || e.arrival > 0 || e.hitMark === mark) continue;
        const d = (e.x - x) ** 2 + (e.y - y) ** 2;
        if (d < distanceSq) { next = e; distanceSq = d; }
      }
      current = next;
    }
    if(last){
      last.shock=B.caliber.teslaSparkSeconds;last.shockGold=critical||((last.slow>0||last.freeze>0)&&slowMultiplier>1);
      if(!last.active){const arc=this.microFx.acquire();if(arc){arc.fresh=true;arc.kind=4;arc.x=last.x;arc.y=last.y;arc.size=76*last.radius/B.enemy.radius;arc.angle=last.shockGold?1:0;arc.life=arc.maxLife=B.caliber.teslaSparkSeconds;}}
    }
    this.craft.sound(1,actual);
  }

  private chillArea(x: number, y: number, radius: number, damage: number, tier: number, freeze = true, critical = false): void {
    for (const e of this.enemies.items) if (e.active && e.arrival<=0 && Math.hypot(e.x - x, e.y - y) <= radius) {
      e.slow = B.combat.slowDuration; e.slowFactor = Math.min(e.slowFactor, B.evolution.cryoSlow[tier]);
      if (tier === 2 && freeze) e.freeze = Math.max(e.freeze, B.evolution.freezeSeconds);
      this.damageEnemy(e, damage, critical, x, y);
    }
  }

  private addField(x: number, y: number, endX: number, endY: number, radius: number, damage: number, cryo: boolean): void {
    // Refresh an existing field from the same source instead of stacking unbounded zones.
    let field: (typeof this.fields.items)[number] | undefined;
    for (const f of this.fields.items) if (f.active && f.cryo === cryo && f.x === x && f.y === y && (cryo || Math.hypot(f.endX - endX, f.endY - endY) < 20)) { field = f; break; }
    const refreshing = !!field;
    field ??= this.fields.acquire(); if (!field) return;
    field.x = x; field.y = y; field.endX = endX; field.endY = endY; field.radius = radius; field.damage = damage; field.cryo = cryo;
    field.life = cryo ? B.evolution.frostSeconds : B.evolution.plasmaSeconds;
    if (!refreshing) field.tick = B.evolution.fieldTick;
  }

  private updateFields(dt: number): void {
    for (const f of this.fields.items) {
      if (!f.active) continue;
      f.life -= dt; if (f.life <= 0) { f.active = false; continue; }
      f.tick -= dt; if (f.tick > 0) continue; f.tick += B.evolution.fieldTick;
      if (f.cryo) { this.chillArea(f.x, f.y, f.radius, f.damage, 2, false); continue; }
      const dx = f.endX - f.x, dy = f.endY - f.y, sq = dx * dx + dy * dy;
      for (const e of this.enemies.items) if (e.active) {
        const t = Math.max(0, Math.min(1, ((e.x - f.x) * dx + (e.y - f.y) * dy) / (sq || 1)));
        if (Math.hypot(e.x - f.x - dx * t, e.y - f.y - dy * t) <= f.radius) this.damageEnemy(e, f.damage);
      }
    }
  }

  private resolveDeaths(): void {
    // Bounded iterative queue makes proc chains safe without recursive damage calls.
    for (let i = 0; i < this.deathCount; i++) {
      const x = this.deathX[i], y = this.deathY[i];
      if (this.modifiers.iceExplosion && this.deathSlow[i]) {
        this.beam(x, y, x, y, '#a2f1ff', 4, true, B.combat.iceExplosionRadius);
        for (const e of this.enemies.items) if (e.active && Math.hypot(e.x - x, e.y - y) < B.combat.iceExplosionRadius) this.damageEnemy(e, B.combat.iceExplosionDamage);
      }
      if (this.modifiers.stormChance > 0 && this.random() < this.modifiers.stormChance) {
        const target = this.nearest(x, y, B.combat.stormRange);
        if (target) { this.chain(x, y, target, B.combat.stormDamage, B.combat.stormTargets, 1, 2); this.teslaSerial++; }
      }
    }
    // Defer children until every death/proc has finished using the parent slots.
    for (let i=0;i<this.deathCount;i++) if (this.deathSplit[i]) {
      for (let child=0;child<B.archetypes.splitterCount;child++) {
        const angle=child*Math.PI*2/B.archetypes.splitterCount;
        if (!this.spawn(B.archetypes.splitterChildKind,-1,this.deathX[i],this.deathY[i],angle)) break;
      }
    }
    this.deathCount = 0;
  }

  private updateDrills(dt: number): void {
    for (const drill of this.drills) {
      if (drill.stage > this.expansionStage) continue;
      drill.stored = Math.min(B.expansion.drillCapacity, drill.stored + B.expansion.drillPerSecond * dt);
      if (drill.stored >= 1 && Math.hypot(this.player.x - drill.x, this.player.y - drill.y) <= B.expansion.drillCollectRadius) {
        const amount = Math.floor(drill.stored); drill.stored -= amount;
        const credit = this.grantScrap(amount); this.text(drill.x, drill.y - 25, `+${credit}`, B.scrap.palette.pickup); this.pickupSerial++;
      }
    }
  }

  private updateBullets(dt: number): void {
    for (const b of this.bullets.items) {
      if (!b.active) continue;
      b.previousX = b.x; b.previousY = b.y; b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.life <= 0) { b.active = false; continue; }
      const trail = this.trails.acquire();
      if (trail) {
        trail.x = b.previousX; trail.y = b.previousY; trail.endX = b.x; trail.endY = b.y;
        trail.tint = b.splash ? 2 : b.color === '#94ebff' ? 1 : 0;
        trail.life = B.polish.trailFrames * B.fixedDt; trail.color = b.color; trail.width = b.splash ? 4 : 2;
      }
      for (let index = 0; index < this.enemies.items.length; index++) {
        const e = this.enemies.items[index];
        if (!e.active || e.arrival > 0 || b.hitMask[index]) continue;
        const sx = b.x - b.previousX, sy = b.y - b.previousY;
        const t = Math.max(0, Math.min(1, ((e.x - b.previousX) * sx + (e.y - b.previousY) * sy) / (sx * sx + sy * sy || 1)));
        const dx = e.x - (b.previousX + sx * t), dy = e.y - (b.previousY + sy * t);
        if (dx * dx + dy * dy < (e.radius + B.bullet.radius) ** 2) {
          b.hitMask[index] = 1;
          if (b.pierce > 0) b.pierce--; else b.active = false;
          const a = sx * sx + sy * sy;
          const fx = b.previousX - e.x, fy = b.previousY - e.y;
          const projection = fx * sx + fy * sy;
          const discriminant = Math.max(0, projection * projection - a * (fx * fx + fy * fy - e.radius * e.radius));
          const hitT = a > 0 ? Math.max(0, Math.min(1, (-projection - Math.sqrt(discriminant)) / a)) : 0;
          this.damageEnemy(e, b.damage, b.critical, b.previousX, b.previousY, b.previousX + sx * hitT, b.previousY + sy * hitT, true);
          if (this.campaignStage >= 0 && b.engineer && e.active && e.kind === 'disruptor' && e.charging) {
            // A nearby engineer can stop the charge; turret bullets alone cannot stun-lock EMPs.
            e.charging = false; e.charge = 0; e.empTarget = -1;
            e.stun = Math.max(e.stun, B.campaign.interceptStunSeconds);
            e.empCooldown = B.campaign.interceptCooldownSeconds;
            this.text(e.x, e.y - 30, 'EMP STOP', '#ffda88', true);
            this.craft.sound(7);
          }
          const length = Math.hypot(b.vx, b.vy) || 1, force = B.polish.bulletKnockbackSpeed * (e.kind === 'boss' ? 0.04 : 1);
          e.knockX += b.vx / length * force; e.knockY += b.vy / length * force;
          if (b.splash) {
            this.craft.addTrauma(.12);
            this.beam(b.x, b.y, b.x, b.y, '#FB923C', 2, true, 32);
            this.scorch(b.x, b.y, B.combat.explosiveRadius * 0.6);
            for (const other of this.enemies.items) {
              if (other !== e && other.active && Math.hypot(other.x - b.x, other.y - b.y) <= B.combat.explosiveRadius) this.damageEnemy(other, b.damage * B.combat.explosiveDamageFraction, b.critical, b.x, b.y);
            }
          }
          if (!b.active) break;
        }
      }
    }
  }

  private updateScrap(dt: number): void {
    const magnetSq = (this.fever > 0 ? B.worldSize * 2 : this.magnetRadius) ** 2;
    for (const s of this.scraps.items) {
      if (!s.active) continue;
      s.age += dt;
      if (s.age < B.scrap.settleTime) {
        s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.9; s.vy *= 0.9;
        s.x = Math.max(10, Math.min(B.worldSize - 10, s.x)); s.y = Math.max(10, Math.min(B.worldSize - 10, s.y));
        continue;
      }
      const dx = this.player.x - s.x, dy = this.player.y - s.y, sq = dx * dx + dy * dy;
      if (sq > magnetSq && s.magnetAge <= 0) {
        if (s.age >= B.scrap.lifespanSeconds) { s.active=false; s.claimedBy=-1; this.expiredScrap += s.value; }
        s.speed = 0; continue;
      }
      // Player magnet takes priority; stale drone claims are validated before use.
      s.claimedBy = -1;
      if (sq <= B.scrap.collectRadius ** 2) { this.collect(s, true); continue; }
      const length = Math.sqrt(sq);
      s.magnetAge += dt;
      if (s.magnetAge <= B.micro.magnetAnticipation + 1e-9) {
        s.x -= dx / length * B.micro.magnetPopSpeed * dt;
        s.y -= dy / length * B.micro.magnetPopSpeed * dt;
        continue;
      }
      s.speed = Math.max(B.scrap.magnetSpeed, s.speed + B.scrap.acceleration * dt);
      const step = Math.min(length, s.speed * dt);
      const curve = length > 35 ? .28 * Math.exp(-(s.magnetAge - B.micro.magnetAnticipation) * 5) * (s.generation % 2 ? 1 : -1) : 0;
      const cos = Math.cos(curve), sin = Math.sin(curve);
      s.x += (dx * cos - dy * sin) / length * step; s.y += (dy * cos + dx * sin) / length * step;
    }
  }

  private updateDrones(dt: number): void {
    for (let i = 0; i < this.drones.items.length; i++) {
      const drone = this.drones.items[i]; if (!drone.active) continue;
      let targetX = CENTER + Math.cos(this.elapsed + drone.phase) * 58;
      let targetY = CENTER + Math.sin(this.elapsed + drone.phase) * 58;
      if (drone.repair) {
        if (Math.hypot(drone.x - CENTER, drone.y - CENTER) <= B.drone.homeRadius) this.coreHp = Math.min(this.coreMax, this.coreHp + B.drone.repairPerSecond * dt);
      } else {
        if (drone.target >= 0) {
          const s = this.scraps.items[drone.target];
          if (!s.active || s.generation !== drone.targetGeneration || s.claimedBy !== i) drone.target = -1;
        }
        if (drone.pieces < B.drone.cargoPieces && drone.target < 0) {
          let best = Infinity;
          for (let j = 0; j < this.scraps.items.length; j++) {
            const s = this.scraps.items[j];
            if (!s.active || s.claimedBy !== -1 || s.magnetAge > 0 || s.age < B.scrap.settleTime || Math.hypot(s.x - this.player.x, s.y - this.player.y) <= this.magnetRadius || this.fever > 0) continue;
            const d = (s.x - drone.x) ** 2 + (s.y - drone.y) ** 2;
            if (d < best) { best = d; drone.target = j; }
          }
          if (drone.target >= 0) { const s = this.scraps.items[drone.target]; s.claimedBy = i; drone.targetGeneration = s.generation; }
        }
        if (drone.target >= 0) {
          const s = this.scraps.items[drone.target]; targetX = s.x; targetY = s.y;
          if (Math.hypot(drone.x - s.x, drone.y - s.y) <= B.drone.collectRadius) {
            drone.cargo += s.value; drone.pieces++; s.active = false; s.claimedBy = -1; drone.target = -1;
          }
        } else if (drone.cargo > 0 && Math.hypot(drone.x - CENTER, drone.y - CENTER) <= B.drone.homeRadius) {
          const credit = this.grantScrap(drone.cargo); this.text(drone.x, drone.y - 15, `+${credit}`, B.scrap.palette.pickup);
          drone.cargo = drone.pieces = 0;
        }
      }
      const dx = targetX - drone.x, dy = targetY - drone.y, length = Math.hypot(dx, dy), step = Math.min(length, B.drone.speed * dt);
      if (length > 0) { drone.x += dx / length * step; drone.y += dy / length * step; }
    }
  }

  private updateTrails(dt: number): void {
    for (const trail of this.trails.items) if (trail.active) { trail.life -= dt; if (trail.life <= 1e-9) trail.active = false; }
  }

  private updateFx(dt: number): void {
    for (const fx of this.microFx.items) {
      if (!fx.active) continue;
      if (fx.fresh) { fx.fresh = false; continue; }
      fx.life -= dt;
      if (fx.life <= 1e-9) { fx.active = false; continue; }
      if (fx.kind === 1) {
        const t = 1 - fx.life / fx.maxLife;
        fx.x = fx.startX + (fx.endX - fx.startX) * t;
        fx.y = fx.startY + (fx.endY - fx.startY) * t - Math.sin(t * Math.PI) * 25;
      }
    }
    for (const casing of this.casings.items) {
      if (!casing.active) continue;
      casing.life -= dt; if (casing.life <= 0) { casing.active = false; continue; }
      if(casing.bounces<2){
        casing.x += casing.vx * dt; casing.y += casing.vy * dt; casing.vx *= .95; casing.vy *= .95;
        casing.vz-=360*dt;casing.z+=casing.vz*dt;casing.angle+=casing.spin*dt;
        if(casing.z<=0){casing.z=0;casing.vz=Math.abs(casing.vz)*.3;casing.bounces++;casing.spin*=.35;}
      }else{casing.settledAge+=dt;if(casing.settledAge>=12+B.caliber.casingFadeSeconds)casing.active=false;}
    }
    for (const decal of this.decals.items) if (decal.active) { decal.life -= dt; if (decal.life <= 0) decal.active = false; }
    for (const p of this.particles.items) {
      if (!p.active) continue;
      p.life -= dt; if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy *= 0.94;
    }
    for (const n of this.numbers.items) { if (n.active) { n.life -= dt; n.y -= 38 * dt; if (n.life <= 0) n.active = false; } }
    for (const beam of this.beams.items) { if (beam.active) { beam.life -= dt; if (beam.life <= 0) beam.active = false; } }
  }
}

export type GameCheckpoint = ReturnType<Game['checkpoint']>;
/** Reject damaged/incompatible local saves before touching pooled simulation state. */
export function validCheckpoint(value: unknown): value is GameCheckpoint {
  if (!value || typeof value !== 'object') return false;
  const s = value as GameCheckpoint;
  const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1e9;
  const numeric = (v: unknown, keys: readonly string[]) => !!v && typeof v === 'object' && keys.every(key => finite((v as Record<string, unknown>)[key]));
  const pool = (items: unknown, limit: number, keys: readonly string[]) => Array.isArray(items) && items.length <= limit && items.every(item =>
    item && typeof item === 'object' && item.active === true && keys.every(key => typeof item[key] === 'number' && Number.isFinite(item[key]) && Math.abs(item[key]) <= 1e9) &&
    Object.values(item).every(v => typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e9)));
  if (![1, 4, 7].includes(s.wave) || !numeric(s.values, CHECKPOINT_VALUES) || s.values.coreHp <= 0 || s.values.coreHp > s.values.coreMax ||
    !Number.isInteger(s.values.expansionStage) || s.values.expansionStage > 2 || typeof s.shieldUsed !== 'boolean' || !numeric(s.player, ['x','y'])) return false;
  if (!Array.isArray(s.pads) || s.pads.length !== PAD_DEFINITIONS.length || s.pads.some(p =>
    !numeric(p, ['level','paid','shots','cooldown','disabled']) || !Number.isInteger(p.level) || p.level > B.economy.maxLevel)) return false;
  if (!Array.isArray(s.drills) || s.drills.length !== 2 || !s.drills.every(n => finite(n) && n <= B.expansion.drillCapacity)) return false;
  if (!Array.isArray(s.stacks) || s.stacks.length !== CARDS.length || s.stacks.some((n,i) => !Number.isInteger(n) || n < 0 || n > Math.min(65535, CARDS[i].maxStacks))) return false;
  const defaults = createRunModifiers();
  if (!s.modifiers || Object.keys(defaults).some(key => key === 'iceExplosion' ? typeof s.modifiers.iceExplosion !== 'boolean' : !finite(s.modifiers[key as keyof typeof defaults]))) return false;
  return pool(s.scraps, B.scrap.capacity, ['x','y','vx','vy','age','value','grade','speed','magnetAge','claimedBy','generation']) &&
    pool(s.drones, B.drone.capacityPerKind * 2, ['x','y','target','targetGeneration','cargo','pieces','phase']) && s.drones.every(d => typeof d.repair === 'boolean') &&
    pool(s.fields, B.evolution.fieldCapacity, ['x','y','endX','endY','radius','life','tick','damage']) && s.fields.every(f => typeof f.cryo === 'boolean');
}
