# iOS 앱 출시 준비 브랜치

브랜치: `codex/ios-app`. 기존 웹 공개판은 `codex/initial-game` 및 `gh-pages`에 유지됩니다. 이 브랜치는 Capacitor 8 + Swift Package Manager로 게임을 WKWebView 안에서 실행하는 iPhone/iPad 앱 프로젝트를 포함합니다. 원격 웹사이트를 띄우는 방식이 아니라, 음악·스크립트·스타일을 앱에 패키징합니다.

## 포함된 리소스

| 리소스 | GitHub에 저장된 원본 |
|---|---|
| 게임 전체 소스·Canvas 아틀라스·카드 그림 생성 코드 | `src/` |
| 일반/보스 음악 | `public/audio/bgm-main.mp3`, `public/audio/bgm-boss.mp3` |
| 효과음 합성 | `src/audio/sfx.ts` |
| iOS Xcode 프로젝트·Swift 부트스트랩·공유 App 스킴 | `ios/App/` |
| 1024×1024 앱 아이콘·시작 화면 PNG | `ios/App/App/Assets.xcassets/` |
| 아이콘/시작 화면 재생성 도구 | `scripts/generate-ios-art.mjs` |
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

Xcode에서 `App` 타깃의 Signing & Capabilities → Team에 자신의 Apple Developer 팀을 지정합니다. 번들 ID는 App Store Connect에 등록된 `com.interest.voltoutpost`입니다. Apple Developer 팀은 `79978S7426`이며 앱의 Apple ID는 `6842262364`입니다. 계정에서 사용 가능한지 확인하고 필요하면 **첫 등록 전에** `capacitor.config.ts`의 appId와 Xcode의 Debug/Release Bundle Identifier를 함께 변경합니다. `npm run ios:sync`는 기존 Xcode 번들 ID를 자동으로 바꾸지 않습니다.

Simulator 또는 연결한 iPhone을 선택하고 실행합니다. iPhone 진동은 네이티브 Haptics 플러그인을 사용하므로 Safari의 웹 진동 미지원과 무관합니다. iPad/Simulator처럼 진동 모터가 없는 환경에서는 피드백이 없을 수 있습니다. 앱을 떠나면 입력·음악·시뮬레이션이 정지하고 돌아와도 수동 재개를 유지합니다. 세로·가로 방향을 지원합니다. 현재 iOS 앱 빌드의 광고는 비활성화되어 있습니다.

웹 소스를 수정한 뒤에는 매번 `npm run ios:sync`로 앱 리소스를 갱신합니다. 앱 아이콘은 이미 저장되어 있습니다. 다시 만들 때만 `npm run qa:visual:install`로 로컬 Chromium을 설치하고 `npm run ios:art`를 실행합니다.

## TestFlight / App Store

1. Apple Developer 등록 및 App Store Connect에서 앱 레코드를 만듭니다. 표시 이름·번들 ID·팀과 서명을 확정합니다.
2. Xcode에서 Version(초기 1.0), Build(초기 1)를 설정합니다. 업로드할 때마다 Build를 올립니다.
3. 연결된 실제 iPhone에서 터치·회전·노치/홈바·앱 전환·음소거·오디오 메모리·진동을 확인합니다. 웹 브라우저 결과가 실제 iOS 앱의 인증을 대신하지 않습니다.
4. Xcode의 실행 대상을 `Any iOS Device (arm64)`로 바꾸고 Product → Archive → Distribute App → App Store Connect로 업로드합니다.
5. TestFlight에서 실기기 설치를 진행합니다. 이후 스토어 스크린샷·지원 URL·개인정보 처리방침 URL·앱 설명·연령 등급·App Privacy 응답을 채우고 심사를 제출합니다.

현재 구성은 자체 분석·광고·추적 SDK를 사용하지 않고, 음소거·진동 설정만 로컬에 보관합니다. 매니페스트는 수집·추적 없음으로 준비했으며, 향후 SDK를 추가하면 App Privacy 및 필요한 API 사유도 실제 동작에 맞춰 갱신해야 합니다. 음악 버퍼는 런타임에 약 130MiB PCM을 사용할 수 있으므로 저사양 기기의 메모리 확인이 남아 있습니다.

## 수동 GitHub 빌드

`.github/workflows/ios-simulator.yml`은 **수동 실행 전용**입니다. GitHub Actions에서 이 브랜치를 선택해 실행하면 macOS에서 서명 없는 Simulator용 `.app`를 아티팩트로 생성합니다. 자동 테스트나 App Store 업로드는 실행하지 않습니다. 이 아티팩트는 실제 iPhone에 설치하는 서명된 IPA가 아닙니다.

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
