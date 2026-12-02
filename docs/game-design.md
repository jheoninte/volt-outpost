기존 **VOLTARC**의 레트로 픽셀·전격 슈팅 감성과 **Chronicle Squad**의 성장·경제 루프를 결합한 2D 탑다운 기지 방어 타이쿤(가칭: `VOLT OUTPOST`)의 상세 기획과, **OpenAI Codex**에서 바로 작업을 시작할 수 있는 `AGENTS.md` 및 단계별 프롬프트 지침서입니다.

---

## 1. 상세 게임 기획 (GDD): *VOLT OUTPOST*

### 핵심 게임 루프 (3초 훅 → 30분 몰입)

1. **이동 & 자동 사격 (0~3초):** 플레이어는 중앙 코어(발전기)를 지키는 전투 엔지니어 메카를 조종합니다. 이동만 하면 사거리 내 가장 가까운 적을 자동으로 조준·사격하므로 튜토리얼 없이 즉각적인 타격감을 줍니다.
2. **스크랩 수집 (자석 흡입):** 적을 처치하면 바닥에 빛나는 볼트/에너지 코어(Scrap)가 드롭되며, 가까이 가면 경쾌한 효과음과 함께 캐릭터에게 빨려 들어옵니다.
3. **바닥 발판(Pad) 건설 & 업그레이드:** 기지 주변 바닥에 그려진 발판 위에 서 있으면, 보유한 스크랩이 발판으로 쏟아져 들어가며 게이지가 차오르고 **즉시 포탑 건설·업그레이드·장벽 수리·구역 확장**이 실행됩니다.
4. **웨이브 방어 & 구역 확장:** 웨이브가 진행될수록 적의 물량과 보스가 강해지며, 외곽의 레이저 장벽을 해금해 기지 영토를 넓히면 새로운 포탑 슬롯과 자동 자원 채굴기(Drill)가 열립니다.

### AI 양산형 게임과 차별화되는 3가지 깊이

* **포탑 4종과 상태이상 시너지:** 단순 데미지 증가가 아니라 조합의 재미를 줍니다.
| 포탑 종류 | 공격 방식 | 핵심 역할 및 시너지 |
| --- | --- | --- |
| **개틀링 터렛 (Gatling)** | 초고속 연사 탄환 | 단일 적 및 보스 집중 화력 |
| **테슬라 코일 (Tesla)** | 최대 4마리 연쇄 전격 | 뭉친 잡몹 처리 (**감속 상태 적에게 치명타 2배**) |
| **크라이오 이미터 (Cryo)** | 범위 냉기 파동 | 적 이동속도 40% 감소 (테슬라 코일과 시너지) |
| **레일건 타워 (Railgun)** | 일직선 관통 레이저 | 일렬로 몰려오는 엘리트 웨이브 일소 |


* **수동 자원 채굴기 & 위험-보상:** 기지 외곽에 스크랩을 자동 생산하는 드릴이 있지만 주기적으로 가서 수거해야 합니다. 웨이브 도중 외곽까지 달려가 자원을 회수할지, 중앙에서 포탑과 함께 버틸지 끊임없이 판단하게 만듭니다.
* **확실한 타격감(Juice):** 피격 시 적 스프라이트 흰색 플래시(Hit Flash), 치명타 시 미세 화면 흔들림, 포탑 건설 완료 시 바운스 애니메이션과 파티클을 넣어 조작하는 맛을 극대화합니다.

### Poki 수익화(IAA) 배치 설계

* **리워드 광고 (`rewardedBreak`) — 자발적 클릭 유도:**
* **스크랩 2배 부스트 (3분):** 화면 좌측 상단 상시 아이콘 (타이쿤 장르 최고 효율 버튼).
* **초대형 자석 + 공속 오버드라이브 (60초):** 화면에 스크랩이 많이 쌓였을 때 팝업 제안.
* **긴급 코어 실드 & 전체 수리:** 중앙 코어 HP가 25% 이하로 떨어졌을 때 1회 노출.
* **무료 즉시 업그레이드:** 비싼 발판 위에서 자원이 20% 이내로 부족할 때 발판 옆에 미니 아이콘 표시.


* **전면 광고 (`commercialBreak`):**
* 5웨이브마다 등장하는 **보스 웨이브 클리어 직후** 또는 **기지 파괴(게임오버) 시** 호출 (최소 120초 쿨다운 적용으로 플레이 흐름 방해 금지).



---

## 2. Codex 개발용 `AGENTS.md` 지침서

Codex는 프로젝트 루트의 `AGENTS.md` 파일을 자동으로 읽고 규칙을 따릅니다. 새 폴더를 만든 뒤 아래 내용을 **`AGENTS.md`** 파일로 저장하세요.

```markdown
# Project: VOLT OUTPOST (2D Top-Down Base Defense Tycoon)

## Overview
A high-juice 2D pixel-style top-down arcade base defense tycoon built for Poki (HTML5 Web).
The player controls an engineer mech defending a central Power Core, auto-shooting enemies, collecting magnetic scrap drops, and standing on floor pads to construct/upgrade turrets and expand the base.

## Tech Stack & Strict Constraints
- **Stack**: Vite + TypeScript + Vanilla HTML5 Canvas (No external game engines, no external CDN fonts/scripts).
- **Target Bundle Size**: < 3MB total.
- **Audio**: Procedural Web Audio API synthesizer (`src/audio/sfx.ts`) for shooting, hit ticks, magnetic scrap pickup (pitch-escalating), pad filling ticks, turret build thud, and wave alarms. Zero external audio file dependencies.
- **Storage**: Wrap all `localStorage` calls in `try/catch` for Incognito/private browsing safety.
- **Responsive Viewport**: Logical base view scaled cleanly to any aspect ratio (Desktop 16:9 & Mobile Portrait/Landscape) with dynamic camera zoom so the base is always readable.

## Performance & Architecture Rules (CRITICAL)
1. **Object Pooling**: Enemies, projectiles, scrap drops, floating damage numbers, and particles MUST use pre-allocated Object Pools (`src/core/pool.ts`). Never allocate or `.filter()` arrays every frame inside the 60fps loop.
2. **Fixed Timestep**: Simulation runs at a fixed 60Hz (`dt = 1/60`) decoupled from `requestAnimationFrame` rendering.
3. **Data-Driven Balance**: All wave formulas, turret stats, and pad upgrade costs must live in `src/config/balance.ts`—never hardcoded inside entity classes.
4. **Controls**:
   - Desktop: `WASD` or `Arrow Keys` to move (auto-aim & auto-fire).
   - Mobile/Touch: Dynamic virtual joystick appearing wherever the user touches and drags on screen.

## Economy & Balance Formulas (`src/config/balance.ts`)
- **Pad Upgrade Cost**: `Math.floor(baseCost * Math.pow(1.38, level))`
- **Wave Enemy Count**: `Math.floor(8 + wave * 3.5)`
- **Wave Enemy HP**: `Math.floor(20 * Math.pow(1.16, wave - 1))`
- **Boss Wave**: Every 5th wave spawns a high-HP Boss that drops a massive burst of scrap.

## Poki SDK Integration (`src/sdk/poki.ts`)
- Provide a clean wrapper around `window.PokiSDK` with a local development mock fallback.
- Call `gameplayStart()` when active wave play begins, and `gameplayStop()` on pause, game over, or ad breaks.
- Pause game loop, mute Web Audio master gain, and block input during `commercialBreak()` and `rewardedBreak()`.

```

---

## 3. Codex 단계별 실행 프롬프트 (순서대로 입력)

한 번에 전체를 지시하지 말고, 아래 **4단계 프롬프트**를 순서대로 입력해 각 단계의 결과물을 직접 플레이하며 검증하세요.

### Step 1. 프로젝트 뼈대 + 오브젝트 풀 + 플레이어 이동/자동사격

```text
AGENTS.md를 읽고 Step 1을 구현해 줘.

1. Vite + TypeScript + HTML5 Canvas 프로젝트 초기 세팅.
2. `src/core/pool.ts`에 제네릭 ObjectPool 클래스를 만들고, `src/config/balance.ts`에 기본 수치 상수를 분리해 줘.
3. 탑다운 아레나(1600x1600 월드, 카메라는 플레이어를 부드럽게 추적)와 중앙의 Power Core(HP 바 포함)를 렌더링해 줘.
4. 플레이어 메카 구현:
   - PC(WASD/방향키) 및 모바일(화면 터치 드래그 가상 조이스틱) 이동 지원.
   - 이동 사거리 내 가장 가까운 적을 자동 조준하여 총알 발사 + 총구 화염(Muzzle Flash) + 미세 반동 연출.
5. 테스트용 더미 적 스포너를 넣어 60fps로 부드럽게 사격과 이동이 동작하는지 확인할 수 있게 해 줘.

```

### Step 2. 스크랩 자석 수집 + 바닥 발판(Pad) 건설/업그레이드 시스템

```text
Step 1 코드 위에 Step 2(타이쿤 핵심 루프: 스크랩 수집 및 발판 건설)를 구현해 줘.

1. 스크랩 드롭 (`ScrapDrop` 풀링):
   - 적 사망 시 스크랩이 사방으로 통통 튀며 드롭되고, 플레이어가 자석 반경 내에 들어가면 가속하며 흡수됨.
   - 흡수 시 플레이어 상단에 `+1` 플로팅 텍스트 표시.
2. 바닥 발판 시스템 (`src/entities/pad.ts`):
   - 중앙 코어 주변에 초기 발판 배치: [코어 수리/업그레이드], [플레이어 무기 업그레이드], [개틀링 터렛 슬롯 2개], [테슬라 코일 슬롯 1개], [크라이오 이미터 슬롯 1개].
   - 플레이어가 발판 위에 서 있으면 0.05초 간격으로 보유 스크랩이 발판으로 이동하며 원형/사각형 게이지가 차오르고, 목표 금액에 도달하면 즉시 건설 또는 레벨업 실행.
3. 포탑 4종(`Gatling`, `Tesla`, `Cryo`, `Railgun`)의 고유 공격 로직과 시각 이펙트(테슬라 연쇄 번개 라인, 크라이오 얼음 파동, 레일건 빔)를 구현해 줘.

```

### Step 3. 웨이브 디렉터 + 영토 확장 + Web Audio 타격음

```text
Step 2 위에 Step 3(웨이브 진행, 기지 확장, 절차적 효과음)을 구현해 줘.

1. 웨이브 시스템 (`src/systems/waveDirector.ts`):
   - 웨이브 카운트다운(3초) → 적 스폰(일반 잡몹, 고속 돌격형, 탱커형, 5웨이브마다 보스) → 웨이브 클리어 보상.
   - Wave 3, Wave 6 클리어 시 외곽 레이저 장벽이 해제되면서 새로운 포탑 슬롯과 자동 스크랩 채굴기(Drill) 구역이 열리는 영토 확장 기능 추가.
2. Web Audio API 신디사이저 (`src/audio/sfx.ts`):
   - 외부 파일 없이 오실레이터와 노이즈 버퍼로 총소리, 테슬라 지지직 소리, 스크랩 흡수 시 연속으로 음정이 올라가는(Pitch-up) 맑은 띵동 소리, 건설 완료 묵직한 효과음을 생성해 줘.
   - 우측 상단에 음소거(Mute) 토글 버튼 추가.

```

### Step 4. Poki SDK 연동 + 리워드 부스터 UI + 최종 빌드 점검

```text
Step 3 위에 Step 4(Poki SDK 연동 및 수익화 부스터 UI)를 구현해 줘.

1. `src/sdk/poki.ts`에 Poki SDK v2 래퍼 구현 (init, gameLoadingFinished, gameplayStart/Stop, commercialBreak, rewardedBreak). 로컬에서는 콘솔 로그와 1초 딜레이 Mock으로 테스트 가능하게 작성.
2. 리워드 광고 버튼 3종을 깔끔한 픽셀 HUD로 추가:
   - 좌측 상단: [2x SCRAP (3:00)] 상시 부스터 버튼
   - 우측 하단: [OVERDRIVE + MAGNET (60s)] 버튼
   - 코어 HP 30% 이하 시 중앙 하단 팝업: [EMERGENCY SHIELD & REPAIR] 버튼
3. 보스 웨이브(5, 10, 15...) 클리어 직후 및 게임오버 시 `commercialBreak()` 호출 (최소 120초 쿨다운 적용).
4. `npm run build`를 실행해 타입 에러가 없는지, 외부 네트워크 요청이 0건인지, 번들 크기가 3MB 이하인지 검증해 줘.

```

---

### 개발 진행 시 팁

Step 2와 Step 3이 완성되면 **직접 10웨이브까지 플레이해 보면서** `src/config/balance.ts`의 숫자만 조절해 보세요. *"조금만 더 모으면 저 테슬라 포탑을 3레벨로 올릴 수 있는데!"*라는 감각이 30초마다 찾아오도록 비용 곡선(`1.38` 배수)과 스크랩 드롭량만 다듬어 주면, Poki의 Player Fit Test(초반 3분 리텐션)와 긴 플레이 타임을 동시에 잡을 수 있습니다.