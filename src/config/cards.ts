import type { RunModifiers } from './balance';

export type Rarity = 'common' | 'rare' | 'epic';
export type CardCondition = 'any' | 'turret' | 'tesla' | 'cryo';
export interface CardDefinition {
  id: string; metric: string; name: string; description: string; icon: string; rarity: Rarity;
  maxStacks: number; condition: CardCondition; modifier: keyof RunModifiers; amount: number;
}
export const RARITIES = {
  common: { name: 'COMMON', color: '#94a3b8', weight: 6 },
  rare: { name: 'RARE', color: '#38bdf8', weight: 3 },
  epic: { name: 'EPIC', color: '#f59e0b', weight: 1 },
} as const;
export const CARDS: readonly CardDefinition[] = [
  { id: 'storm', metric: '15% · ϟ ×2', name: '볼트 폭풍', description: '처치 시 15% 확률로 주변 적 2기에게 연쇄 번개', icon: 'ϟ', rarity: 'epic', maxStacks: 1, condition: 'any', modifier: 'stormChance', amount: 0.15 },
  { id: 'shatter', metric: '❄ KO → BLAST', name: '냉각 파열', description: '감속·빙결된 적이 쓰러지면 주변에 얼음 폭발', icon: '❄', rarity: 'epic', maxStacks: 1, condition: 'cryo', modifier: 'iceExplosion', amount: 1 },
  { id: 'pierce', metric: '+1 PIERCE', name: '관통 사격', description: '플레이어 탄환이 적을 1기 더 관통', icon: '➜', rarity: 'epic', maxStacks: 3, condition: 'any', modifier: 'pierce', amount: 1 },
  { id: 'haste', metric: '+20% ATK SPD', name: '고속 회로', description: '모든 포탑 공격속도 +20%', icon: '»', rarity: 'rare', maxStacks: 5, condition: 'turret', modifier: 'turretRate', amount: 0.2 },
  { id: 'range', metric: '+15% RANGE', name: '원거리 관제', description: '모든 포탑 사거리 +15%', icon: '◎', rarity: 'rare', maxStacks: Infinity, condition: 'turret', modifier: 'turretRange', amount: 0.15 },
  { id: 'chain', metric: '+1 CHAIN', name: '전도성 코일', description: '테슬라 연쇄 대상 +1', icon: '⌁', rarity: 'rare', maxStacks: 4, condition: 'tesla', modifier: 'teslaChains', amount: 1 },
  { id: 'crit', metric: '+15% CRIT', name: '정밀 조준', description: '포탑 치명타 확률 +15%', icon: '✦', rarity: 'rare', maxStacks: 5, condition: 'turret', modifier: 'turretCrit', amount: 0.15 },
  { id: 'scrap', metric: '+25% SCRAP', name: '고효율 회수', description: '처치·드론·채굴·클리어 스크랩 획득량 +25%', icon: '◇', rarity: 'common', maxStacks: Infinity, condition: 'any', modifier: 'scrapGain', amount: 0.25 },
  { id: 'magnet', metric: '+40% MAGNET', name: '자력 증폭', description: '플레이어 자석 반경 +40%', icon: '⊕', rarity: 'common', maxStacks: Infinity, condition: 'any', modifier: 'magnetRange', amount: 0.4 },
  { id: 'speed', metric: '+15% MOVE', name: '경량 프레임', description: '이동속도 +15%', icon: '↗', rarity: 'common', maxStacks: 3, condition: 'any', modifier: 'moveSpeed', amount: 0.15 },
  { id: 'multi', metric: '+1 SHOT', name: '분산 사격', description: '플레이어 동시 발사 탄환 +1', icon: '⋔', rarity: 'rare', maxStacks: 3, condition: 'any', modifier: 'multishot', amount: 1 },
  { id: 'core', metric: '+20% HP · +40% REPAIR', name: '리액터 재건', description: '코어 최대 체력 +20% · 즉시 40% 수리', icon: '✚', rarity: 'common', maxStacks: Infinity, condition: 'any', modifier: 'coreHealth', amount: 0.2 },
];
