# Mac 빌드 인계 · 2026-12-04

GitHub 저장소: https://github.com/jheoninte/volt-outpost · 브랜치: `codex/ios-app`.

## 이번에 받을 내용

타이틀·홈·6개 작전/3구간 진행, 제공 타이틀 이미지·음악, 로컬 폰트와 언어 데이터, 저장 복구, iOS 네이티브 광고·광고 제거 구매/복원, Xcode 프로젝트·아이콘·테스트/문서를 포함한다. 이전 Mac Archive 성공 기록은 새 광고·구매 SDK가 추가되기 전 빌드의 결과다. 이번 소스의 Xcode 빌드 성공으로 해석하지 않는다.

앱 아이콘은 사용자가 제공한 `未来派六連装タレットの輝き (1).zip` 안의 iOS PNG **16개 전부와 바이트 단위로 일치**한다. 1024×1024 아이콘 SHA-256은 `38b7ba74221f683dc7a24a128d0fb0c9fb3772ce14c0b6ed00305b1c1fd52a59`이며 RGB/투명도 없음이다. Debug/Release의 `ASSETCATALOG_COMPILER_APPICON_NAME`은 모두 `AppIcon`이다. 원본 대조 기록은 `ios-app-icon-provenance.json`; `npm run ios:check`가 모든 파일을 대조한다. `ios:art`는 아이콘을 교체하지 않고 시작 화면만 생성한다. 아이콘 ZIP 전체를 다시 풀 필요는 없다.

## 새로 받는 경우

Node.js 22 이상, 해당 Mac에서 지원하는 Xcode 및 iOS SDK, 위 개발자 팀 접근 권한을 준비한다.

```sh
git clone --branch codex/ios-app https://github.com/jheoninte/volt-outpost.git
cd volt-outpost
npm ci
npm test
npm run ios:sync
npm run ios:check
npm run ios:open
```

## 기존 Mac 체크아웃에서 갱신

Mac에 로컬 수정이 있다면 먼저 커밋 등으로 보존하고 다음을 실행한다. fast-forward가 안 되면 강제로 덮어쓰지 말고 Mac 변경을 통합한다.

```sh
git fetch origin
git switch codex/ios-app
git pull --ff-only origin codex/ios-app
npm ci
npm test
npm run ios:sync
npm run ios:check
npm run ios:open
```

`npm ci`의 postinstall은 고정 AdMob 플러그인에 취소 호출 완료/동의 폼 presenter 수정을 적용한다. `--ignore-scripts`로 설치했다면 `node scripts/patch-admob.mjs`를 별도 실행해야 한다. 그 후 sync한다. SPM 패키지와 Capacitor 의존성은 Mac에서 내려받고 해석하므로 처음에는 인터넷 연결이 필요하다.

## Xcode에서 확인

- 프로젝트 `ios/App/App.xcodeproj`, scheme `App`. 번들 ID `com.interest.voltoutpost`, Team `79978S7426`, App Store 앱 `6842262364`.
- 먼저 Simulator에서 SPM resolve/build를 확인하고 실제 iPhone에서 실행한다. 필요하면 File → Packages → Resolve Package Versions를 사용한다.
- 현재 Version/Build는 `1.0 (1)`이다. 같은 번호의 이전 빌드가 App Store Connect에 업로드된 기록이 있으므로 **빌드 1·2는 이미 업로드됐고 빌드 3은 2026-12-04에 TestFlight로 업로드했다(Firebase Analytics·App Privacy 반영). 다음 업로드는 4 이상을 쓴다.** 현재 프로젝트 값은 `1.0 (3)`이다. 단순 로컬 빌드는 기존 번호로 가능하다.
- 기본 광고는 Google 공식 테스트 단위다. 실제 광고 계정 ID를 포함하더라도 `VITE_NATIVE_ADS_LIVE=true`가 없으면 라이브 광고 단위를 사용하지 않는다. 지금은 테스트 상태로 빌드한다.
- 광고 제거 구매는 App Store의 현지가격/현재 권한으로 처리한다. Sandbox/TestFlight에서 구매·취소·Ask to Buy·구매 복원·환불을 검증한다. 테스트 포트의 성공 결과가 실제 Apple 거래를 검증한 것은 아니다.
- UMP 동의 필수/거절/변경, 보상 광고 완료·중단, 전면 광고 실패·복귀, 음소거/백그라운드, 실제 폰 메모리·발열을 확인한다. 최신 범위는 `native-monetization.md`, `commercial-readiness.md` 참조.

## Git에 넣지 않는 파일

`node_modules`, `dist*`, 네이티브 `public` 복사본·생성 Capacitor 설정, Chromium, QA 캡처·캐시, Pods/DerivedData/Archive/IPA는 재생성한다. 인증서·프로비저닝·개인 키는 업로드하지 않는다. Firebase의 `GoogleService-Info.plist`도 제외했으며 **Firebase Analytics 플러그인은 연결됐으나 plist가 없으면 아무것도 전송하지 않는다(빌드는 가능).** 이벤트를 받으려면 콘솔에서 받은 파일을 Xcode `App` 타깃에 추가한다. 수집은 동의 후에만 켜진다.

선택적인 브라우저 QA는 `npm run qa:visual:install` 뒤 `npm run qa:ios`로 실행한다. 실제 iOS 인증이나 서명을 대체하지 않는다. 개인정보처리방침/App Privacy는 새 SDK의 실제 수집 항목에 맞춰 검토 후 제출한다.
