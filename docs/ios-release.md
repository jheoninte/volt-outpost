# iOS 앱 출시 준비 브랜치

최신 인계(2026-12-04): 먼저 [Mac 빌드 안내](mac-build-handoff.md)를 따른다. 현재 브랜치에는 홈·캠페인·새 iOS 광고/구매 SDK가 포함되어 있다. 아래 2026-12-03 Archive/업로드 결과는 이전 빌드 기록이다. 첨부 ZIP의 아이콘 16개 전부 일치 및 Xcode 연결은 2026-12-04 다시 확인했다.

최신 인계(2026-12-03): 사용자 제공 iOS 아이콘 16개, iPhone/iPad 세로 고정, 노치·홈바 안쪽 추가 여백, 확대된 HUD 글자와 52px 버튼, SVG 일시정지/재개 아이콘, 일반/희귀/영웅 카드의 회색/하늘색/금색 배경과 확대된 효과 그림을 포함합니다. 작은 화면의 카드는 고정 헤더 아래에서 스크롤합니다. `npm run qa:portrait`는 320×568, 375×667, 390×844, 768×1024와 합성 안전영역을 확인합니다. 실제 기기의 회전 잠금과 WKWebView 안전영역 확인은 Mac/iPhone에서 진행합니다. 아래 과거 가로 화면 검증 기록은 현재 iOS 지원 방향을 의미하지 않습니다.

2026-12-03: iOS 전용 금속 HUD·고해상도 기계 아트·조명·폭발/레이저 연출을 추가했습니다. `npm run qa:foundry`로 화면을 검증하며, 구현·엔진 유지 판단·실기기 검증 범위는 [iOS 아트 개선 기록](ios-foundry.md)을 참고하세요.

브랜치: `codex/ios-app`. 기존 웹 공개판은 `codex/initial-game` 및 `gh-pages`에 유지됩니다. 이 브랜치는 Capacitor 8 + Swift Package Manager로 게임을 WKWebView 안에서 실행하는 iPhone/iPad 앱 프로젝트를 포함합니다. 원격 웹사이트를 띄우는 방식이 아니라, 음악·스크립트·스타일을 앱에 패키징합니다.

## 포함된 리소스

| 리소스 | GitHub에 저장된 원본 |
|---|---|
| 게임 전체 소스·Canvas 아틀라스·카드 그림 생성 코드 | `src/` |
| 일반/보스 음악 | `public/audio/bgm-main.mp3`, `public/audio/bgm-boss.mp3` |
| 효과음 합성 | `src/audio/sfx.ts` |
| iOS Xcode 프로젝트·Swift 부트스트랩·공유 App 스킴 | `ios/App/` |
| 크기별 iOS 앱 아이콘·시작 화면 PNG | `ios/App/App/Assets.xcassets/` |
| 시작 화면 재생성 도구 | `scripts/generate-ios-art.mjs` |
| 웹→앱 빌드/복사 설정 | `capacitor.config.ts`, `package.json`, `package-lock.json` |
| 앱 개인정보 매니페스트 | `ios/App/App/PrivacyInfo.xcprivacy` |

아틀라스와 카드 그림은 기존 게임처럼 시작 시 코드로 생성하므로 별도의 누락된 외부 이미지 파일이 없습니다. `node_modules`, Chromium, QA 캡처, 중복 배포 산출물은 저장하지 않습니다. 의존성은 `npm ci`, 앱 안의 웹 리소스는 `npm run ios:sync`로 복원합니다. 인증서·프로비저닝 프로파일·Apple 계정 정보는 Git에 올리지 않습니다.

## Mac에서 실행

Node.js 22 이상, Capacitor 8을 지원하는 Xcode 26 이상과 iOS SDK를 준비합니다. iOS 배포 대상은 생성된 프로젝트 기준 15.0 이상이며, App Store 제출 당일 Apple의 SDK/Xcode 최소 요구사항을 다시 확인합니다.

```sh
git clone --branch codex/ios-app https://github.com/jheoninte/volt-outpost.git
cd volt-outpost
npm ci
npm run ios:sync
npm run ios:open
```

현재 번들 ID는 사용자 지정 `com.interest.voltoutpost`, Team은 INTEREST LLC.의 `79978S7426`으로 등록·설정했습니다. App Store Connect Apple ID는 `6842262364`입니다. Xcode에서 해당 팀의 계정으로 로그인하고 서명을 확인합니다. `npm run ios:sync`는 기존 Xcode 번들 ID를 자동으로 바꾸지 않습니다. 콘솔 등록·IAP·AdMob·Firebase/Analytics의 상태와 Mac 인계는 [콘솔 인계 기록](ios-console-handoff.md)을 먼저 확인하세요.

Simulator 또는 연결한 iPhone을 선택하고 실행합니다. iPhone 진동은 네이티브 Haptics 플러그인을 사용하므로 Safari의 웹 진동 미지원과 무관합니다. iPad/Simulator처럼 진동 모터가 없는 환경에서는 피드백이 없을 수 있습니다. 앱을 떠나면 입력·음악·시뮬레이션이 정지하고 돌아와도 수동 재개를 유지합니다. iPhone/iPad는 정방향 세로 화면으로 고정합니다. 기기를 돌려도 게임 화면은 회전하지 않습니다. 현재 iOS 네이티브 빌드는 Google 테스트 광고와 광고 제거 구매/복원 코드를 포함합니다. 새 SDK의 Xcode 빌드·실기기 검증은 남아 있으며 웹 에뮬레이션만으로 확인되지 않습니다.

웹 소스를 수정한 뒤에는 매번 `npm run ios:sync`로 앱 리소스를 갱신합니다. 앱 아이콘은 사용자가 제공한 iOS 크기별 PNG 16개와 Contents.json으로 교체했습니다. 1024×1024 App Store 아이콘을 포함하며, 원본 크기를 그대로 사용합니다. `npm run ios:art`는 이 아이콘을 보존하고 시작 화면만 다시 생성합니다. 시작 화면을 다시 만들 때만 `npm run qa:visual:install`로 로컬 Chromium을 설치하고 `npm run ios:art`를 실행합니다.

## TestFlight / App Store

1. 생성한 App Store Connect 앱 레코드 `6842262364`를 사용합니다. Mac에서 표시 이름·번들 ID·팀과 서명을 확인합니다.
2. Xcode에서 Version(초기 1.0), Build(초기 1)를 설정합니다. 업로드할 때마다 Build를 올립니다.
3. 연결된 실제 iPhone에서 터치·회전·노치/홈바·앱 전환·음소거·오디오 메모리·진동을 확인합니다. 웹 브라우저 결과가 실제 iOS 앱의 인증을 대신하지 않습니다.
4. Xcode의 실행 대상을 `Any iOS Device (arm64)`로 바꾸고 Product → Archive → Distribute App → App Store Connect로 업로드합니다.
5. TestFlight에서 실기기 설치를 진행합니다. 이후 스토어 스크린샷·지원 URL·개인정보 처리방침 URL·앱 설명·연령 등급·App Privacy 응답을 채우고 심사를 제출합니다.

현재 구성에는 네이티브 AdMob/UMP 및 StoreKit 플러그인이 추가되었습니다. Firebase Analytics 플러그인은 연결됐고 동의 후에만 켜지며 `GoogleService-Info.plist` 추가와 실기기 DebugView 확인이 남아 있습니다. 이전의 수집·추적 없음 초안을 그대로 제출하지 말고, 새 SDK의 실제 동작과 최종 Archive의 매니페스트에 맞춰 개인정보처리방침·App Privacy 및 필요한 API 사유를 검토해야 합니다. 음악 버퍼는 런타임에 약 130MiB PCM을 사용할 수 있으므로 저사양 기기의 메모리 확인이 남아 있습니다.

## 수동 GitHub 빌드

`.github/workflows/ios-simulator.yml`은 **수동 실행 전용**입니다. GitHub Actions에서 이 브랜치를 선택해 실행하면 macOS에서 `npm test`, iOS 동기화, 패키지 검사와 Apple `plutil` 검사를 거쳐 서명 없는 Simulator용 `.app`를 아티팩트로 생성합니다. App Store 업로드는 실행하지 않습니다. 이 아티팩트는 실제 iPhone에 설치하는 서명된 IPA가 아닙니다. 이번 Windows 작업에서는 원격 워크플로를 실행하지 않았습니다.

## 현재 확인 범위

- Windows에서 `npm run ios:sync`의 TypeScript 검사·웹 빌드·iOS 프로젝트/플러그인 동기화 완료.
- Capacitor CLI 8은 Node 22와 맞추고, CLI가 사용하는 tar는 보안 수정이 반영된 8.1 이상으로 override했습니다.
- 초기 Windows 준비 단계에서는 네이티브 검증을 수행하지 않았으며, 이후 Mac 검증 결과는 아래에 기록합니다.

## 2026-12-03 Mac 빌드 확인

- GitHub `codex/ios-app`의 `9253147`을 동기화했으며 기본 브랜치의 최신 커밋 `caba873`을 포함합니다.
- `npm ci`: 의존성 설치, 감사 결과 취약점 0개.
- `npm test`: 100개 통과.
- `npm run ios:sync`: TypeScript 검사, 프로덕션 웹 빌드 및 네이티브 리소스 동기화 통과.
- Xcode 27.2 (27B52), iOS 27.2 SDK로 arm64 Release Archive 성공.
- 기존 App Store Connect 앱에 맞춰 번들 ID와 개발자 팀을 설정했습니다.
- 로컬 Archive: `.qa/release/VOLT-OUTPOST-TestFlight.xcarchive`. 배포 로그: `.qa/release/upload.log`.
- 실제 iPhone에서 플레이/오디오/진동을 확인하는 단계는 별도로 남아 있습니다.
- 2026-12-03 12:46 JST: Xcode `-exportArchive`의 App Store Connect 업로드 성공 (`EXPORT SUCCEEDED`). 버전 `1.0 (1)`, 번들 ID `com.interest.voltoutpost`. Apple 서버에서 후처리 중.

## 2026-12-03 출시 준비 1단계: 앱 빌드 격리와 회귀 검사

`build:ios`는 이제 전용 `ios` 모드와 `.env.ios`를 사용합니다. iOS 모드와 네이티브 런타임 모두 Poki SDK/개발용 모의 광고를 차단하고, 사용할 수 없는 광고 버튼과 개발용 배포 상태 문구를 숨깁니다. 네이티브 초기화는 전환 이벤트 구독 후 현재 앱 상태를 조회합니다. 조회 중 발생한 새 전환을 오래된 조회 응답으로 덮어쓰지 않으며, 백그라운드 상태의 재개 입력도 무시합니다. iOS 기기 요구 아키텍처는 `arm64`로 정리했습니다.

```sh
npm run qa:visual:install  # 최초 1회, workspace-local Chromium
npm run qa:ios           # 테스트 → iOS 빌드/동기화 → 패키지 검사 → 모바일 브라우저 검사
npm run ios:check        # 이미 동기화한 패키지만 재검사
```

`ios:check`는 동기화된 앱 설정, Debug/Release 번들 ID·버전 일치, 개인정보 매니페스트, 방향 지원, 1024px 아이콘 크기, npm/SPM 버전 일치, 음악 포함 여부를 확인합니다. `dist-ios`의 모든 파일과 Xcode에 복사된 파일의 SHA-256을 비교하고, 웹 리소스 3MB 한도 및 Poki SDK·개발 치트 코드 유입을 검사합니다. 서명·아이콘 전체 픽셀의 투명도·스토어 규정 준수 판정은 포함하지 않습니다.

로컬 결과: 테스트 **104/104 통과**, iOS 웹 리소스 **2,888,788 bytes**. Chromium DPR2의 390×844, 844×390, 768×1024에서 터치 취소, 일시정지 중 시간 고정, blur 후 자동 재개 방지, 수동 재개, 음소거 유지·재접속 저장, 화면 회전과 가로 넘침 없음, 광고 UI 숨김, QA 쿼리/개발 치트 비활성, 외부 요청 및 런타임 오류 없음 확인. iPhone 세로 크기에서는 치트 없이 첫 웨이브를 마치고 실제 카드 3장 중 한 장을 터치해 W2로 진행했습니다. 일시정지·회전·카드 캡처를 육안 확인했습니다. 실제 WKWebView·노치 safe area·네이티브 진동·실기기 메모리를 검증한 결과는 아닙니다.

ignored 결과: `.qa/ios-release-check.json`, `.qa/ios/report.json`, `.qa/ios/*.png`. 캡처는 개발 검사용이며 스토어 스크린샷으로 제출하지 않습니다.

스토어 문안은 [한국어 등록 문안](ios-store-listing.ko.md), [개인정보 처리방침 초안](ios-privacy-policy.ko.md)에 있습니다. 이후 수행한 콘솔 등록은 [콘솔 인계 기록](ios-console-handoff.md)이 최신이며, Mac/실기기/TestFlight 검증은 [기기 출시 점검표](ios-device-qa.md)를 사용합니다. 개인정보 URL 게시, SDK 구현·검증, 실제 기기 결과 및 음악 배포 권리 확인이 남아 있으므로 현재 상태를 App Store 출시 완료로 취급하지 않습니다.
