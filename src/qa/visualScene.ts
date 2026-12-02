import { BALANCE as B, type EnemyKind } from '../config/balance';
import { Game, CENTER as C } from '../systems/game';
import { forceDraft } from './balanceTools';
import { CARDS } from '../config/cards';

export type VisualScene = 'entry' | 'combat' | 'evolution' | 'cards';
export function visualSceneName(search: string): VisualScene | null {
  const name = new URLSearchParams(search).get('qaScene');
  return name === 'entry' || name === 'combat' || name === 'evolution' || name === 'cards' ? name : null;
}
export function visualRandom(): () => number {
  let seed = 1297;
  return () => { seed = Math.imul(seed, 1664525) + 1013904223 | 0; return (seed >>> 0) / 4294967296; };
}

/** Seeded simulation snapshot, frozen by main.ts; never changes ordinary runs. */
export function prepareVisualScene(game: Game, scene: VisualScene): void {
  if (scene === 'entry') {
    for (let i = 0; i < 3; i++) { game.spawn(); game.enemies.items[i].x = C - 160 + i * 160; game.enemies.items[i].y = C + 300; }
    game.wave.phase = 'combat'; game.wave.spawned = 3;
    return;
  }
  const evolved = scene === 'evolution' || scene === 'cards';
  game.wave.number = evolved ? 5 : 3; game.wave.phase = 'combat';
  game.player.x = C + 20; game.player.y = C + 170;
  for (let i = 0; i < 5; i++) {
    const pad = game.pads[i]; pad.level = evolved ? (i % 2 ? 3 : 6) : 1;
  }
  game.builtCount = 5;
  const kinds: EnemyKind[] = ['normal', 'runner', 'tank'];
  for (let i = 0; i < 22; i++) {
    game.spawn(kinds[i % 3]);
    const enemy = game.enemies.items[i], angle = i * 2.39996;
    enemy.x = C + Math.cos(angle) * (210 + i % 4 * 33);
    enemy.y = C + Math.sin(angle) * (180 + i % 5 * 28);
    enemy.hp = enemy.maxHp = 800; enemy.attack = 999;
  }
  if (evolved) {
    game.spawn('boss');
    const boss = game.enemies.items[22]; boss.x = C + 84; boss.y = C - 175; boss.attack = 999;
  }
  game.wave.spawned = game.wave.count;
  // Warm up through the real combat pipeline to capture genuine trails/recoil/beams.
  for (let i = 0; i < 60; i++) game.update(B.fixedDt, 0, 0);
  for (let i = 0; i < 32; i++) {
    const scrap = game.scraps.acquire()!, angle = i * 2.39996;
    scrap.x = C + Math.cos(angle) * (100 + i % 5 * 39);
    scrap.y = C + 80 + Math.sin(angle) * (120 + i % 4 * 35);
    scrap.age = .6; scrap.grade = evolved && i % 11 === 0 ? 2 : i % 4 === 0 ? 1 : 0;
    scrap.value = scrap.grade === 2 ? 40 : scrap.grade === 1 ? 10 : 2;
  }
  game.wallet = 148; game.kills = 37; game.elapsed = evolved ? 142.5 : 62.5;
  game.text(C + 156, C - 52, '64', '#fbbf24', true, true);
  game.text(C - 160, C + 54, '24', '#ffffff', false, true);
  game.bannerTime = 0; game.shake = game.hitStop = game.evolutionSlow = 0;
  if (scene === 'cards') {
    forceDraft(game);
    // One valid card per rarity makes the visual comparison cover all treatments.
    game.draft.choices[0] = CARDS.findIndex(card => card.id === 'scrap');
    game.draft.choices[1] = CARDS.findIndex(card => card.id === 'haste');
    game.draft.choices[2] = CARDS.findIndex(card => card.id === 'storm');
  }
}
