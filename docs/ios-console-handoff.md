> 2026-12-04 업데이트: 최신 코드는 iOS 테스트 광고·광고 제거 구매/복원 UI를 포함합니다. 아래 콘솔 등록 당시의 SDK 미구현 기록보다 [최신 Mac 빌드 인계](mac-build-handoff.md)와 [네이티브 수익화](native-monetization.md)를 우선하세요. 새 SDK의 Mac 빌드·실기기 검증은 남아 있습니다.

# iOS 콘솔 등록과 Mac 인계

2026-12-03 등록 기록. 브랜치: `codex/ios-app`. 콘솔 등록 단계이며 앱 출시·심사 제출·네이티브 SDK 실행 검증은 수행하지 않았습니다.

## 생성한 리소스

| 항목 | 확정 값 |
|---|---|
| 앱 이름 / 번들 ID | VOLT OUTPOST / `com.interest.voltoutpost` |
| Apple Team | INTEREST LLC. / `79978S7426` |
| App Store Connect ID / SKU | `6842262364` / `volt-outpost-ios` |
| 언어 / 버전 / 출시 | 한국어 / 1.0 (1) / 수동 |
| 장르 | 게임 → 전략 / 액션 |
| Firebase 프로젝트 / 번호 | `volt-outpost` / `845437199801` |
| Firebase iOS 앱 | `1:845437199801:ios:869eb367fcd4da2b0c4268` |
| Analytics 계정 | Default Account for Firebase / `192123763` |
| GA4 속성 / iOS 스트림 | `566987095` / `16467808434` |
| AdMob 앱 | `ca-app-pub-6762072012517736~3197999546` |
| 보상형 광고 | `ios_rewarded` / `ca-app-pub-6762072012517736/5576750878` |
| 전면 광고 | `ios_interstitial` / `ca-app-pub-6762072012517736/2783066577` |

식별자는 `ios/services.json`에도 모았습니다. 이 파일만으로 SDK가 실행되거나 광고/구매가 활성화되지는 않습니다.

- [App Store Connect 앱](https://appstoreconnect.apple.com/apps/6842262364/distribution/ios/version/inflight)
- [IAP 목록](https://appstoreconnect.apple.com/apps/6842262364/distribution/iaps)
- [Firebase 설정](https://console.firebase.google.com/project/volt-outpost/settings/general/ios:com.interest.voltoutpost)
- [Firebase–Analytics 연결](https://console.firebase.google.com/project/volt-outpost/settings/integrations/analytics)
- [GA4 속성](https://analytics.google.com/analytics/web/#/a192123763p566987095/admin)
- [AdMob 광고 단위](https://admob.google.com/v2/apps/3197999546/adunits/list)

## 스토어와 IAP

한국어 설명·홍보 문구·키워드, 부제 `스크랩을 모아 진화하는 방어 기지`, 지원 URL `https://www.comino.app/contactus`, 저작권 `2026 INTEREST LLC.`를 저장했습니다. 로그인 불필요·수동 출시를 설정했습니다. 심사 담당자 정보, 최종 개인정보 URL, 실제 스크린샷과 빌드는 아직 추가하지 않았습니다.

| 상품 | 제품 ID | Apple ID | 유형 | 미국 기준 가격 |
|---|---|---|---|---|
| 광고 제거 | `com.interest.voltoutpost.remove_ads` | `6842264618` | 비소모성 | US$2.99 |
| 스타터 팩 | `com.interest.voltoutpost.starter_pack` | `6842265300` | 비소모성 | US$4.99 |

두 상품의 한국어 표시명·기본 설명·가격표를 저장했습니다. 다른 국가 가격은 Apple의 기본 환산 표를 사용합니다. 판매 국가·심사 이미지·실제 구매 기능은 미완료이며 심사에 제출하지 않았습니다. 스타터 팩은 사용자가 승인한 **계정당 1회 구매 초안**입니다. 지급 혜택은 Mac에서 확정하며 임의의 스크랩이나 영구 능력치를 약속하지 않았습니다.

광고 제거의 계획된 효과는 자동 전면 광고 제거이며 선택형 보상 광고는 유지합니다. Mac에서 거래 검증·복원·중복 지급 방지를 구현한 뒤 구매 UI를 노출합니다. 표시는 StoreKit의 현지화 가격을 사용합니다.

## 연결 상태

Firebase–Google Analytics 연결과 iOS 스트림 생성을 콘솔에서 확인했습니다. Spark 무료 요금제이며 유료로 변경하지 않았습니다. Firebase 앱의 번들 ID·App Store ID·Team ID를 입력했습니다.

AdMob은 사용자가 지정한 기존 게시자 계정에서 iOS 미출시 앱으로 생성했습니다. 공개 후 실제 스토어 페이지를 연결하고 앱 확인·AdMob 심사를 마쳐야 합니다. AdSense 지급 정보 확인 경고가 표시되어 있으며 금융 설정은 변경하지 않았습니다.

**AdMob–Firebase 직접 연결은 계정 간 권한 확인 대기입니다.** Firebase/GA 소유 계정과 AdMob 계정이 달라 기존 Firebase 앱이 목록에 표시되지 않았습니다. Google의 [공식 연결 요건](https://support.google.com/admob/answer/6383165)은 AdMob 관리자, Firebase `firebase.links.create` 권한(예: 해당 프로젝트의 Firebase 관리자), 해당 GA4 속성 관리자 또는 편집자 권한을 요구합니다. 권한을 임의로 추가하지 않았습니다. 새 Firebase 앱을 중복 생성하거나 다른 기존 앱에 연결하지 않습니다.

## Mac에서 이어가기

최신 소스는 GitHub `codex/ios-app` 브랜치에서 받습니다. 기존 Mac 체크아웃에 로컬 수정이 있다면 먼저 커밋해 보관하고, 다음 순서로 동기화합니다. Windows `node_modules`, Chromium, 인증서·프로비저닝은 Git에 포함하지 않습니다. 이전 로컬 ZIP보다 GitHub 브랜치의 최신 커밋을 기준으로 작업합니다.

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

Xcode Debug/Release의 번들 ID와 Team은 위 값으로 설정했습니다. 해당 Apple 계정으로 Xcode에 로그인해 서명을 확인합니다. Firebase 구성 파일은 아래 안내에 따라 Mac에서 별도로 복원합니다.

`ios/config/GoogleService-Info.plist`는 Mac 연결용으로 준비했으며 Git에서는 제외합니다. Firebase SDK를 추가할 때 Xcode 타깃에 구성 파일과 `FirebaseApp.configure()`를 연결합니다. 콘솔 연결과 기기 이벤트 수집 성공은 별도입니다. 원본 구성 파일의 플래그를 바꿔 검증을 대신하지 않습니다.

남은 작업:

1. Firebase Analytics SDK와 게임 이벤트를 연결하고 iPhone DebugView에서 확인합니다.
2. Google Mobile Ads SDK와 필요한 동의 처리를 연결합니다. 개발 중에는 공식 테스트 광고를 사용합니다. 광고 중 시뮬레이션·입력·음악 차단, 복귀 후 수동 pause 유지, 120초 commercial 간격을 보존합니다. 보상은 완료 콜백에서만 지급합니다.
3. StoreKit 구매·복원·권한 저장을 구현합니다. 스타터 팩의 혜택을 확정합니다. 현재 빌드에는 구매 UI가 없습니다.
4. 실제 추가한 SDK의 수집 항목에 맞춰 개인정보 처리방침·App Privacy·매니페스트·연령 등급을 갱신합니다. 기존 '수집 없음' 초안을 그대로 제출하지 않습니다.
5. `docs/ios-device-qa.md`의 실기기 검사, Archive, TestFlight를 완료하고 심사에 제출합니다.

앞서 생성한 `com.jheoninte.voltoutpost` 식별자는 미사용 상태로 남겼습니다. 현재 앱과 프로젝트는 모두 `com.interest.voltoutpost`를 사용합니다.
