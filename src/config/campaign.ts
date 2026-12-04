// Campaign tuning is independent from the existing endless/QA wave profiles.
export const CAMPAIGN = {
  segmentEnds: [3, 6, 10] as readonly number[],
  stages: [
    { name: '첫 번째 점화', area: '폐쇄된 정비 기지', brief: '전력을 복구하고 첫 방어선을 완성하세요.' },
    { name: '고철 회랑', area: '서부 자원 회수 구역', brief: '외곽 자원을 회수하며 양쪽 전선을 지키세요.' },
    { name: '끊어진 신호', area: '통신 중계 기지', brief: 'EMP 충전을 저지하고 포탑의 사각을 보완하세요.' },
    { name: '균열 전선', area: '북부 방어 구역', brief: '분열 후의 침투조를 감속과 범위 공격으로 막으세요.' },
    { name: '철의 파도', area: '중장갑 접근로', brief: '방패의 측면과 에너지 무기를 활용하세요.' },
    { name: '마지막 전초기지', area: '중앙 발전 시설', brief: '기지를 끝까지 확장하고 최종 공세를 버티세요.' },
  ],
} as const;

export function segmentForWave(wave: number): number {
  return wave <= CAMPAIGN.segmentEnds[0] ? 0 : wave <= CAMPAIGN.segmentEnds[1] ? 1 : 2;
}

const THREATS_KO = ['일반 적 · 첫 포탑을 확보하세요', '러너 · 빠른 측면 침투에 대비', '방패병 · 측후면·에너지 공격 활용', 'EMP · 가까이 접근해 메카 사격으로 충전 중단', '중간 보스 · 집중 화력과 측면 방어', '분열체 · 처치 뒤의 러너에 대비', 'EMP와 방패병 · 한 포탑에만 의존하지 마세요', '다방향 침투 · 사거리와 감속 활용', '혼합 공세 · 진화 타이밍을 활용', '최종 보스 · 잡몹 침투도 주의하세요'];
const THREATS_EN = ['Normal units · Build your first turret', 'Runners · Prepare for fast flanks', 'Shields · Use side shots or energy', 'EMP · Move close; mech shots interrupt charging', 'Mid boss · Focus fire and cover flanks', 'Splitters · Expect runners after destruction', 'EMP and shields · Diversify your defenses', 'Multiple fronts · Use range and slow', 'Mixed assault · Time your evolution', 'Final boss · Watch for runner leaks'];
export function campaignWaveHint(wave: number, english = false): string {
  return (english ? THREATS_EN : THREATS_KO)[Math.max(0, Math.min(9, wave - 1))];
}
