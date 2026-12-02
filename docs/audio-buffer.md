# 버퍼 BGM·공용 오디오 엔진

2026-12-03 후속 요청. 이 문서는 `audio.md`의 HTMLAudioElement/AAC 스트리밍·350ms 전환·일시정지 음소거 규칙을 대체합니다.

## 파일과 라우팅

제공한 Suno 원본 전체 길이를 유지해 `scripts/prepare-bgm.ps1`로 LAME MP3(56kbps, 22.05kHz 스테레오, Xing delay/padding 메타데이터)로 변환했습니다. 원본 Downloads 파일은 수정하지 않았습니다. 중복 AAC 배포본은 제거했습니다.

| 역할 | 패키지 파일 | 길이 | 파일 크기 |
|---|---|---:|---:|
| 일반 | `public/audio/bgm-main.mp3` | 199.4935초 | 1,397,071B |
| 보스 | `public/audio/bgm-boss.mp3` | 186.7735초 | 1,308,020B |

`bgm.ts`는 `./audio/bgm-main.mp3`, `./audio/bgm-boss.mp3`를 fetch/decodeAudioData로 한 번씩 읽습니다. 선행 `/`나 호스트 고정 경로가 없어 Pages/Poki 서브디렉터리에서 동작합니다. HTMLAudioElement는 사용하지 않습니다. 디코딩한 AudioBuffer 두 개를 캐싱하고 AudioBufferSourceNode의 loop로 오디오 클록에서 반복합니다. 버퍼 경계에 JS 타이머 지연을 삽입하지 않습니다. 제공 곡의 음악적 인트로·아웃트로를 재작곡하거나 박자에 맞춰 절단하지 않았습니다.

`audioEngine.ts`가 첫 pointerdown/keydown에서 AudioContext를 생성·resume하며 이후 인터럽트 시 사용자 입력에서 재시도합니다. SFX와 BGM은 이 한 컨텍스트를 공유합니다.

```
BGM track gains -> BGM bus 0.35 -> lowpass -> compressor -> master 0.70 -> destination
SFX envelopes   -> SFX bus 0.80 ---------> compressor --^
```

압축기는 threshold -16dB, knee 6dB, ratio 12:1, attack 3ms, release 180ms입니다. SFX 24보이스 제한, 사격/수집 50ms·테슬라 60ms 제한을 보존합니다. `createAudioGraph`를 실제 출력과 OfflineAudioContext 검사가 공유합니다.

두 트랙 소스는 출력 활성 상태에서 루프를 유지하고 일반↔보스 gain을 선형 1.5초로 교차 전환합니다. 중간에 전환이 뒤집히면 cancelAndHoldAtTime으로 현재 값부터 이어갑니다. 광고·음소거 등 출력 차단 시 소스를 중지하고 오프셋을 저장하며, 복귀 시 같은 버퍼로 소스만 재생성합니다. 매 프레임 디코딩/노드 생성은 없습니다. 한 트랙이 실패하면 남은 트랙을 사용하고, 모두 실패해도 경고만 남기며 게임/SFX는 계속 동작합니다. 실패한 파일을 프레임마다 요청하지 않습니다.

## 필터와 음소거

카드 모달 또는 수동 일시정지는 게임 시뮬레이션을 멈추고 BGM만 250ms exponential ramp로 600Hz까지 닫습니다. 전투 복귀 시 200ms에 20kHz로 엽니다. SFX는 이 필터를 우회합니다. 카드 선택 확정 시 기존 상승 신스 코드를 실행합니다. 150ms 카드 선택 시각 연출을 마친 실제 커밋 시점에 소리가 연결됩니다.

- `userMuted`: HUD 또는 M 키. `volt-outpost.userMuted`에 try/catch로 저장하고 시작 시 복원합니다. M 연타의 repeat와 입력 필드/수정 키 조합은 무시합니다.
- `systemMuted`: 광고, window.blur, document.hidden, 초기화, 게임오버. 시스템 복귀가 userMuted를 수정하지 않습니다.
- 최종 마스터는 둘 중 하나라도 true이면 즉시 0. 광고가 끝나거나 탭이 돌아와도 사용자가 켠 Mute는 유지됩니다. 수동 pause 자체는 systemMuted가 아니므로 필터된 BGM을 들을 수 있습니다. 비활성으로 정지한 게임은 자동으로 전투를 재개하지 않습니다.

## 검증

- `npm test`: 65/65. 버스 연결 순서·gain, 필터 250/200ms, 크로스페이드 1.5초, 중지 후 오프셋 복원, 디코딩 중 차단, 누락 트랙 폴백, 저장소 거부, 사용자/시스템 음소거 OR, 효과음 제한을 검사했습니다.
- `QA_URL=http://127.0.0.1:5176/ npm run qa:audio`: 실제 Chromium fetch/MP3 decode 성공. AudioContext 1개·HTML audio 0개·loop 소스 2개·압축기 1개를 확인했습니다. 수동 pause/복귀, 개발용 W5 이동, 카드 필터/선택, 사용자 음소거를 켠 채 commercial/rewarded 모의 광고, blur/focus, 재접속을 확인했습니다. 손상된 MP3를 응답해도 런타임 오류 없이 카드/게임이 진행됐습니다. 결과는 ignored `.qa/audio-report.json`입니다.
- 실제 배포 믹서 그래프에 두 BGM과 최대 gain 0.5의 정렬된 사각파 SFX 24개를 동시에 넣은 2초 OfflineAudioContext 검사: peak **0.51828**, 1.0 미만. 이 조건의 클리핑 검증이며 모든 가능한 음원/기기의 주관적 청감 보장은 아닙니다.
- `npm run build` 타입/번들 성공. dist 전체 **2,827,836 bytes** (<3,000,000B), 원격 음악/에셋 없음.

버퍼 재생은 압축 파일 크기와 별개로 PCM 메모리가 필요합니다. 실제 44.1kHz 디코드에서 두 곡 합계 136,275,008 bytes(약 130MiB)를 사용했습니다. 게임 진입은 이 로딩을 기다리지 않으며 첫 입력 후 비동기로 준비합니다. 실제 iOS Safari/Android 기기와 Poki 실광고 검증은 별도이며, headless Chromium 결과를 실기기 인증으로 표현하지 않습니다.
