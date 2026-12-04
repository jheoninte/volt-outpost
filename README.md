# VOLT OUTPOST

Poki를 목표로 개발하는 Vite + TypeScript + Canvas 기지 방어 타이쿤/로그라이트. 이동·자동사격 → 스크랩 수집 → 발판 건설/강화 → 포탑 진화 → 웨이브 후 카드 선택으로 이어집니다.

**공개 플레이:** [jheoninte.github.io/volt-outpost](https://jheoninte.github.io/volt-outpost/)

**최신 Mac 인계(2026-12-04):** `codex/ios-app` 브랜치에 타이틀·홈·3구간 캠페인, 19개 언어 전투/폰트, 저장 복구, iOS 광고·광고 제거 구매/복원을 포함했습니다. 광고는 Google 테스트 단위가 기본이며, 새 SDK의 Xcode 컴파일·실기기 광고·Apple Sandbox 구매 검증은 Mac에서 진행합니다. Firebase Analytics 플러그인(`@capacitor-firebase/analytics`)은 코드에 연결됐고, `GoogleService-Info.plist`를 Mac의 Xcode 타깃에 추가하기 전에는 이벤트가 전송되지 않습니다(동의 후에만 수집, 기본 꺼짐). [최신 Mac 빌드 안내](docs/mac-build-handoff.md), [수익화 구현/검증 범위](docs/native-monetization.md)를 먼저 확인하세요.

**앱 아이콘:** 첨부 ZIP의 iOS PNG 16개와 현재 Xcode 아이콘이 바이트 단위로 일치함을 확인했습니다. 1024×1024 원본을 포함하며 Debug/Release 모두 `AppIcon`을 사용합니다. [원본 대조 기록](docs/ios-app-icon-provenance.json)을 패키지 검사에서도 확인합니다.

**iOS 앱 준비:** `codex/ios-app` 브랜치에 Xcode 프로젝트·앱 아이콘·음악과 네이티브 진동을 포함했습니다. Mac에서 `npm ci` → `npm run ios:sync` → `npm run ios:open`으로 이어집니다. `npm run qa:ios`로 테스트·앱 리소스 동기화·패키지·모바일 브라우저를 함께 검사합니다(최초 `npm run qa:visual:install`). [iOS 실행 및 TestFlight/App Store 제출 안내](docs/ios-release.md)를 참고하세요. Apple 서명·실기기 검증·스토어 제출은 별도 단계입니다.

휴대폰에서는 화면을 드래그해 이동합니다. 음악은 첫 터치 후 재생됩니다. 공개 플레이용 빌드는 개발 치트·모의 광고를 포함하지 않으며 실제 광고는 비활성화되어 있습니다.

진동 지원 터치 브라우저에서는 건설 완료·카드 선택·진화·보스 처치·코어 피격에 짧은 진동을 사용합니다. 연속 진동을 제한하고 일시정지·백그라운드·광고에서는 중지합니다. 일시정지 화면에서 켜고 끌 수 있으며 설정을 저장합니다. 동작 줄이기 사용자는 기본 꺼짐입니다. iPhone Safari처럼 Web Vibration API를 지원하지 않는 브라우저에서는 진동 없이 플레이됩니다.

## 실행과 빌드

```sh
npm install
npm run dev          # http://127.0.0.1:5173/ · 명시적 DEV MOCK 광고
npm test             # 자동 검사 132개
npm run qa:visual    # 개발 서버의 데스크톱/모바일 20종 결정적 캡처
npm run qa:micro     # 카드 전환/일시정지 + 움직이는 보스/부하 장면 검사
npm run qa:audio     # 실제 MP3 디코딩/믹서/필터/음소거 브라우저 검사
npm run qa:balance   # 광고·치트 없는 10웨이브 자동 구매 경로 측정
npm run qa:soak      # 자동 검사 + 합성 15웨이브 완주/풀/메모리 검사
npm run build        # dist/ · 외부 SDK 없이 광고 비활성
npm run build:poki   # dist-poki/ · Poki SDK 로더 포함, 실제 호스트 검사 필요
npm run build:pages  # dist-pages/ · GitHub Pages 경로, 일반 공개 플레이용
```

현재 iOS 웹 자산은 제공 음악·타이틀·로컬 폰트를 포함해 압축 전 약 3.51MB이며 기존 3MB 목표를 초과합니다. 네이티브 SDK와 최종 IPA 크기는 별도입니다. `release/`의 로컬 패키지는 GitHub에 포함하지 않으며, Mac에서 소스로 재생성합니다. BGM 두 곡은 로컬 MP3이고 효과음은 절차적으로 생성합니다. Poki 빌드는 공식 SDK를 외부에서 로드하며, iOS 네이티브 광고·결제는 별도 플러그인을 사용합니다.

## 플레이

- WASD/방향키 또는 마우스·터치 드래그로 이동. 가까운 적을 자동 사격합니다.
- 점선 발판으로 이동한 뒤 잠시 멈추면 첫 개틀링을 건설합니다. 발판에서 스크랩을 입금하며 완성 후 나갔다 다시 밟으면 다음 강화를 진행합니다.
- 개틀링·테슬라·냉각·레일건은 Lv.3/6에서 외형과 공격이 진화합니다. 드론은 수집/수리 각각 최대 5대입니다.
- 수집 20콤보는 3초간 전장 전체 자석 피버를 발동합니다.
- 웨이브 종료 시 카드 3장 중 클릭/터치/1·2·3으로 선택. 5웨이브마다 보스, 3/6웨이브 후 확장과 채굴기 해금.
- Esc/일시정지 버튼, M/음소거 버튼 지원. 음소거 설정은 재접속해도 유지합니다. 탭을 떠나면 정지·출력 차단합니다. 첫 키/터치 후 버퍼 BGM이 시작되고 일반/보스는 1.5초 크로스페이드합니다. 카드/수동 일시정지 중에는 BGM에만 600Hz 로우패스를 적용합니다.
- 카드 재추첨/보스 3장 모두/3분 스크랩 2배/긴급 수리·실드를 보상 광고에 연결했습니다. 개발 중에는 DEV MOCK을 표시하며 실제 광고나 수익이 발생하지 않습니다. 취소·실패·SDK 미연결 시 보상을 지급하지 않습니다.

## 폴리싱과 검증 상태

접지 그림자·강체 장갑 피격·잔흔·히트스톱·포신 반동·고해상도 캔버스, 제공 BGM/절차적 SFX와 압축기, 기계 도해 카드 UI를 반영했습니다. 최신 마이크로 폴리싱은 상하체 분리, 스프링 카메라, 스크랩 예고/흡수/입금 궤적, 건설 바운스, 실제 공격 예고, 배선 펄스, 화면 밖 화살표와 카드 전환을 포함합니다. [구현·검증 기록](docs/micro-juice.md)을 참고하세요.

최신 자동 구매 경로(seed 22, 무료 카드, 광고·치트 없음)에서 첫 건설 1.18초, 첫 카드 약 25초, Lv.3 진화 65.60초, Lv.6 진화 221.15초를 측정했습니다. 5웨이브 보스는 별도 기준 장비 검사에서 첫 명중 후 23.80초에 처치됩니다. 사람의 실제 플레이 또는 리텐션 측정이 아닙니다. 수치·웨이브별 결과·측정 조건은 [밸런스 문서](docs/balance.md)를 참고하세요.

개발 서버에서는 백틱(` / ~)으로 **BALANCE LAB**을 열 수 있습니다. 추정 DPS·최근 60초 스크랩/분·활성 풀 개수·FPS와 `+100 Scrap`, `Next Wave`, `Wave 5 Boss · T2×2`, `Force Card Draft`를 제공합니다. 치트를 쓰면 CHEATED가 표시되며, 배포 빌드에는 포함되지 않습니다.

**실제 스마트폰 터치/음향, Chrome Performance 장기 녹화, 최신 SDK 공식 문서 대조, Poki Inspector 실호스트 검증은 아직 남아 있습니다.** 자세한 조건과 수치는 `docs/polish-qa.md`를 참고하세요. 황금 보급·드럼통·영구 성장·기체 6종·광고 부활은 후속 작업입니다.

밸런스는 `src/config/balance.ts`, 카드는 `src/config/cards.ts`에서 조절합니다. 최신 수치 기준은 `docs/balance.md`이며 이전 기획의 수치보다 우선합니다.


최신 비주얼은 **네이비 금속 배경 오프스크린 캐시, 가산 네온 발광, 4프레임 탄환 잔상, 탄성 반동·탄피, 60ms 피격 플래시, 치명타 숫자, 방향성 흔들림, 코어 위험 비네팅**을 포함합니다. 개발 전용 `/?qa=juice`로 적 100기/탄환 320발 이상의 부하 장면을 실행할 수 있습니다. 로컬 브라우저의 해당 장면에서 약 60fps를 확인했습니다. 측정 조건과 기기 제한은 `docs/visual-juice.md`를 참고하세요.


사용자가 제공한 main.m4a / boss battle.m4a를 상대 경로 MP3로 변환해 연결했습니다. 원본 전체 길이, AudioBuffer 루프, 공유 컨텍스트/압축기, 필터·음소거·광고 복구와 PCM 메모리 조건은 [오디오 엔진 기록](docs/audio-buffer.md)을 참고하세요.

시각 폴리싱 스킬은 `.agents/skills/volt-outpost-visuals/SKILL.md`(Codex), `.claude/skills/volt-outpost-visuals/SKILL.md`(Claude Code)에 동일하게 저장했습니다. 최초 `npm run qa:visual:install` 후 개발 서버에서 `npm run qa:visual`을 실행하면 `.visual-qa/current/`에 스크린샷과 report.json이 생성됩니다. QA 씬 주소는 `/?qaScene=combat`, `/?qaScene=evolution`, `/?qaScene=cards`이며 개발 빌드에서만 동작합니다. 수정 전후 결함과 검사 조건은 [시각 QA 기록](docs/visual-qa.md)을 참고하세요.

최신 아트는 **폐철 조립소** 방향입니다. 노란 안전모의 정비사, 탄띠/절연체/압력통/분리 레일이 다른 포탑, 기계 도해 작업지시서 카드와 문맥형 건설 HUD를 적용했습니다. [아트 기준·설치 스킬·독립 리뷰·검증 조건](docs/art-direction.md)을 참고하세요.

최신 물성 폴리싱은 **슬레이트 철판/금속 베벨·파손 균열/검은 연기·보스 경고/낙하·120개 황동 탄피·톱니 번개·얼음 파쇄·레일 냉각 자국·누적 전장 흔적·인월드 계기와 스텐실 플레이트**입니다. 강한 흔들림은 레일 발사/진화/보스 착지로 제한합니다. [구현과 실제 검증 조건](docs/material-craft.md)을 참고하세요.

포탑 핀포인트 튜닝은 **개틀링 포신별 교대 사격/3px 반동, 골드 시너지 6분할 전격, 투명 냉기/유리 파쇄음, 레일 10px 킥/조건부 40ms 정지/280ms 빔과 충전·서브베이스**를 적용했습니다. [최신 무기별 수치·오디오·검증](docs/caliber-tuning.md)이 이전 무기 연출/탄피 수명/정지 조건을 갱신합니다.
