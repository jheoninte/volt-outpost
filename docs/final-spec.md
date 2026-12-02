**3택 1 로그라이트 카드**와 **포탑 3단계 외형 진화**를 완전히 통합한 **`VOLT OUTPOST` 최종 설계 스펙**, **통합 `AGENTS.md**`, 그리고 **Codex 실행 프롬프트**입니다.

---

## 1. 추가 시스템 상세 스펙

### A. 포탑 3단계 외형·성능 진화 (Canvas 도형 기반)

별도 스프라이트 이미지 없이 **레벨 3(Tier 2)과 레벨 6(Tier 3)** 도달 시 캔버스 렌더링 구조와 공격 패턴 자체가 진화합니다. 진화 순간 짧은 슬로우 모션(0.15초)과 황금색 링 파동 이펙트를 넣어 시각적 보상을 극대화합니다.

| 포탑 | Tier 1 (Lv.1~2) 기본형 | Tier 2 (Lv.3~5) 네온 강화형 | Tier 3 (Lv.6+) 오버드라이브 최종형 |
| --- | --- | --- | --- |
| **개틀링 (Gatling)** | 단일 포신, 그레이 기단 | **트윈 포신(2연발)**, 시안 네온 라인 | **쿼드 회전 포신**, 골드 기단 + 5발마다 **소형 폭발탄** |
| **테슬라 (Tesla)** | 단일 구리 코일, 2체인 | **이중 링 코일**, 4체인 + 굵은 전격 | **회전 플라즈마 오브**, 6체인 + 감속 적 **2.5배 치명타** |
| **크라이오 (Cryo)** | 좁은 냉기 파동 (감속 35%) | **3방향 노즐**, 넓은 파동 (감속 50%) | **육각 냉각 코어**, 범위 지속 장판 + 적 **빙결(0.5초 스턴)** |
| **레일건 (Railgun)** | 얇은 단일 관통 빔 | **이중 레일 가속기**, 굵은 빔 + 넉백 | **초대형 프리즘 캐논**, 관통 시 잔류 **플라즈마 화상 라인** |

### B. 웨이브 클리어 3택 1 로그라이트 카드

매 웨이브 종료 시 게임이 일시정지되며, 희귀도(Common 회색 / Rare 파랑 / Epic 보라)가 적용된 **카드 3장**이 화면 중앙에 팝업됩니다.

* **핵심 카드 풀 (12종 중 중복/조건 필터링 후 3장 추첨):**
* **시너지(Epic):** `볼트 폭풍`(처치 시 15% 확률로 주변 2마리 연쇄 번개), `냉각 파열`(빙결/감속 적 사망 시 얼음 폭발), `관통 사격`(플레이어 탄환 +1 관통)
* **포탑(Rare):** `전 포탑 공속 +20%`, `전 포탑 사거리 +15%`, `테슬라 체인 +1`, `포탑 치명타 확률 +15%`
* **플레이어·경제(Common~Rare):** `스크랩 획득량 +25%`, `자석 반경 +40%`, `이동속도 +15%`, `플레이어 멀티샷(+1발)`, `코어 즉시 40% 수리 + 최대 HP +20%`


* **Poki 리워드 광고 연계:**
* 일반 웨이브 카드 하단: **`[Reroll (Ad)]`** (새 카드 3장 다시 뽑기)
* 보스 웨이브(5, 10, 15...) 클리어 시: **`[Take All 3 (Ad)]`** (3장 모두 한 번에 획득 — 가장 높은 광고 클릭률 유도)



---

## 2. Codex용 통합 `AGENTS.md` (복사해서 저장)

프로젝트 루트에 아래 내용을 `AGENTS.md`로 저장하세요.

```markdown
# Project: VOLT OUTPOST (2D Top-Down Base Defense Tycoon + Roguelite)

## Overview
A high-juice 2D pixel-style top-down arcade base defense tycoon built for Poki (HTML5 Web).
Core loop: Control an engineer mech -> Auto-shoot enemies -> Magnetically collect scrap -> Stand on floor pads to build/upgrade visually evolving turrets -> Draft 1-of-3 roguelite perk cards after each wave.

## Tech Stack & Strict Constraints
- **Stack**: Vite + TypeScript + Vanilla HTML5 Canvas (No external game engines, no external CDN fonts/scripts).
- **Target Bundle Size**: < 3MB total.
- **Audio**: Procedural Web Audio API synthesizer (`src/audio/sfx.ts`) with pitch-escalating scrap pickup, turret fire, evolution fanfare, and card draft clicks. Zero external audio files.
- **Storage**: Wrap all `localStorage` calls in `try/catch` for Incognito mode safety.
- **Responsive Viewport**: Smooth dynamic camera tracking the player inside a 1600x1600 arena, cleanly scaled for Desktop (16:9) and Mobile (Portrait/Landscape).

## Performance & Architecture Rules (CRITICAL)
1. **Object Pooling**: Enemies, projectiles, scrap drops, floating damage numbers, and particles MUST use pre-allocated Object Pools (`src/core/pool.ts`). No per-frame array allocations or `.filter()` inside the 60fps loop.
2. **Fixed Timestep**: Simulation runs at 60Hz (`dt = 1/60`) decoupled from `requestAnimationFrame`.
3. **Data-Driven Balance**: All wave scaling, pad costs, turret evolution thresholds, and roguelite card definitions must live in `src/config/balance.ts` and `src/config/cards.ts`.
4. **Controls**:
   - Desktop: `WASD` or `Arrow Keys` to move (auto-aim & auto-fire). `1/2/3` keys can also pick roguelite cards.
   - Mobile/Touch: Dynamic virtual joystick on touch-drag + direct tap for roguelite cards.

## Turret Evolution System (`src/entities/turret.ts`)
Each turret type (`gatling`, `tesla`, `cryo`, `railgun`) evolves visually and mechanically at level thresholds:
- **Tier 1 (Lv.1-2)**: Base silhouette & primary attack.
- **Tier 2 (Lv.3-5)**: Upgraded multi-barrel/coil geometry, cyan neon accents, enhanced attack pattern (e.g., twin shot, 4-chain lightning, wider slow, knockback beam).
- **Tier 3 (Lv.6+)**: Overdrive geometry with rotating base/glowing core, gold/magenta accents, special passive (explosive 5th round, 2.5x crit vs slowed, freeze stun, lingering plasma trail).
- Trigger an evolution burst particle ring + distinct Web Audio synth fanfare whenever a turret crosses Lv.3 or Lv.6.

## Roguelite Card Draft System (`src/systems/cardDraft.ts`)
- Triggered automatically on every wave clear (pauses gameplay, calls `PokiSDK.gameplayStop()`).
- Draws 3 unique cards from `src/config/cards.ts` weighted by rarity (Common / Rare / Epic).
- Supports global modifiers stored in a central `RunModifiers` state object read by player, turrets, and economy systems.
- Includes Rewarded Ad buttons: `[Reroll (Ad)]` on every draft, and `[Take All 3 (Ad)]` on Boss waves (every 5th wave).
- Resumes wave countdown and calls `PokiSDK.gameplayStart()` after selection.

## Economy & Wave Formulas (`src/config/balance.ts`)
- **Pad Upgrade Cost**: `Math.floor(baseCost * Math.pow(1.38, level))`
- **Wave Enemy Count**: `Math.floor(8 + wave * 3.5)`
- **Wave Enemy HP**: `Math.floor(20 * Math.pow(1.16, wave - 1))`
- **Boss Wave**: Every 5th wave spawns a high-HP Boss dropping a massive scrap burst.

## Poki SDK Integration (`src/sdk/poki.ts`)
- Wrapper around `window.PokiSDK` with local dev mock fallback.
- Pause loop, mute Web Audio master gain, and block input during `commercialBreak()` and `rewardedBreak()`.

```

---

## 3. Codex 단계별 실행 프롬프트

아래 4단계를 순서대로 Codex에 입력하고, 각 단계가 끝날 때마다 `npm run dev`로 손맛과 밸런스를 직접 확인하세요.

### Step 1. 프로젝트 뼈대 + 오브젝트 풀 + 플레이어 이동/자동사격

```text
AGENTS.md를 읽고 Step 1을 구현해 줘.

1. Vite + TypeScript + HTML5 Canvas 프로젝트 초기 세팅 (외부 CDN·엔진 사용 금지).
2. `src/core/pool.ts`에 제네릭 ObjectPool 구현, `src/config/balance.ts`에 기본 수치와 `RunModifiers` 인터페이스 생성.
3. 1600x1600 탑다운 아레나, 중앙 Power Core(HP 바 포함), 플레이어를 부드럽게 추적하는 카메라 렌더링.
4. 플레이어 메카:
   - PC(WASD/방향키) + 모바일(화면 터치 드래그 가상 조이스틱) 이동.
   - 사거리 내 가장 가까운 적 자동 조준/발사, 총구 화염(Muzzle Flash), 피격 시 적 화이트 플래시(Hit Flash), 사망 파티클 구현.
5. 테스트용 더미 적 스포너를 붙여 60fps 이동·자동사격·타격감을 바로 확인할 수 있게 해 줘.

```

### Step 2. 스크랩 자석 + 발판 건설 + 포탑 4종 & 3단계 외형 진화

```text
Step 1 위에 Step 2(스크랩 수집, 바닥 발판, 포탑 4종 및 3단계 외형 진화)를 구현해 줘.

1. 스크랩 드롭(`ScrapDrop` 풀링): 적 사망 시 사방으로 튀었다가 플레이어 자석 반경에 들어오면 가속 흡입, `+1` 플로팅 텍스트 표시.
2. 바닥 발판(`src/entities/pad.ts`):
   - 중앙 코어 주변 초기 발판 배치: [코어 업그레이드/수리], [플레이어 무기 강화], [개틀링 2슬롯], [테슬라 1슬롯], [크라이오 1슬롯], [레일건 1슬롯].
   - 발판 위에 서 있으면 0.05초마다 보유 스크랩이 빨려 들어가며 게이지가 차고, 목표치 도달 시 즉시 건설/레벨업.
   - 첫 시작 시 플레이어 발밑에서 가장 가까운 개틀링 발판으로 향하는 움직이는 점선 유도 화살표 표시(첫 건설 후 사라짐).
3. 포탑 4종(`src/entities/turret.ts`)의 **3단계 외형 및 스킬 진화** 구현:
   - Lv.1~2(Tier 1), Lv.3~5(Tier 2: 네온 악센트+포신/코일 추가+스킬 강화), Lv.6+(Tier 3: 골드/마젠타 회전 기단+최종 패시브).
   - Lv.3 및 Lv.6 도달 순간 화면에 황금색 링 파동 파티클과 "EVOLVED!" 플로팅 텍스트 연출 추가.

```

### Step 3. 웨이브 디렉터 + 3택 1 로그라이트 카드 + 영토 확장 + Web Audio

```text
Step 2 위에 Step 3(웨이브, 3택 1 로그라이트 카드, 영토 확장, 절차적 효과음)을 구현해 줘.

1. 웨이브 시스템(`src/systems/waveDirector.ts`):
   - 3초 카운트다운 → 적 스폰(일반, 고속 돌격, 탱커, 5웨이브마다 대형 보스) → 전멸 시 웨이브 클리어.
   - Wave 3, Wave 6 클리어 시 외곽 레이저 장벽이 열리며 추가 포탑 슬롯과 자동 스크랩 채굴기(Drill) 구역 해금.
2. 3택 1 로그라이트 카드(`src/config/cards.ts`, `src/systems/cardDraft.ts`):
   - 12종의 시너지·포탑·플레이어·경제 카드를 Common/Rare/Epic 희귀도로 정의.
   - 웨이브 클리어 시 게임을 일시정지하고 카드 3장을 픽셀 스타일 모달로 표시(클릭 또는 키보드 1/2/3 선택 가능).
   - 선택한 카드 효과가 `RunModifiers`에 즉시 반영되고, 화면 상단에 현재 보유 중인 카드 아이콘 목록 표시.
   - 카드 모달 하단에 `[Reroll (Ad)]` 버튼과, 보스 웨이브(5, 10, 15...) 한정 `[Take All 3 (Ad)]` 버튼 배치.
3. Web Audio 신디사이저(`src/audio/sfx.ts`):
   - 사격음, 테슬라 지지직 소리, 스크랩 연속 흡수 시 음정이 올라가는 띵동 소리, 포탑 진화 팡파르, 카드 선택 효과음 생성 + 우측 상단 Mute 토글.

```

### Step 4. Poki SDK 연동 + 리워드 부스터 HUD + 최종 빌드 검증

```text
Step 3 위에 Step 4(Poki SDK 정식 연동 및 최종 검증)를 구현해 줘.

1. `src/sdk/poki.ts`에 Poki SDK v2 래퍼 완성 (`init`, `gameLoadingFinished`, `gameplayStart`, `gameplayStop`, `commercialBreak`, `rewardedBreak`). 로컬 환경에서는 1초 Mock 동작.
2. 광고 연동:
   - 카드 모달의 `[Reroll (Ad)]`, `[Take All 3 (Ad)]` 버튼을 `rewardedBreak()`에 연결.
   - 상시 HUD 리워드 버튼 2종 추가: 좌측 상단 `[2x SCRAP (3:00)]`, 코어 HP 30% 이하 시 `[EMERGENCY SHIELD & REPAIR]`.
   - 보스 웨이브 클리어 후 카드 선택 완료 시 및 게임오버 시 `commercialBreak()` 호출 (최소 120초 쿨다운).
   - 모든 광고 실행 중 게임 일시정지 + Web Audio 음소거 + 입력 차단 후 복구 검증.
3. `npm run build`를 실행해 TypeScript 에러가 없고, 번들 크기가 3MB 이하이며, 외부 네트워크 요청이 0건인지 점검해 줘.

```

---

Step 2를 테스트할 때 **포탑을 Lv.3과 Lv.6으로 올리는 데 걸리는 시간**을 직접 재보시는 것이 중요합니다. 초반 2분 안에 첫 번째 포탑이 Tier 2(Lv.3)로 진화하고, 첫 번째 **3택 1 로그라이트 카드**를 뽑는 경험이 나오도록 `baseCost`를 낮게 잡아주면 Poki의 Player Fit Test(초반 3분 리텐션) 통과 확률이 크게 올라갑니다.