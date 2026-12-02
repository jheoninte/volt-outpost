# 공개 플레이 배포

플레이 주소: https://jheoninte.github.io/volt-outpost/

GitHub 저장소: https://github.com/jheoninte/volt-outpost

소스는 `codex/initial-game`, 공개 정적 파일은 `gh-pages` 브랜치에 저장합니다. GitHub Pages는 `gh-pages`의 루트에서 게시하며 HTTPS를 사용합니다.

`npm ci` 후 `npm run build:pages`로 `dist-pages/`를 만듭니다. Vite base는 `/volt-outpost/`로 설정해 저장소 하위 경로에서도 JS/CSS를 찾도록 합니다. 음악 파일은 같은 사이트의 `audio/`에서 로드합니다. 공개 브랜치에는 빌드된 파일과 빈 `.nojekyll` 파일만 올립니다. 소스·스킬·테스트·로컬 QA 결과는 게임 배포 파일에 포함하지 않습니다.

일반 production 모드이므로 개발 오버레이·QA 씬·모의 광고가 제외됩니다. Poki SDK용 파일은 `npm run build:poki`로 별도 생성합니다. GitHub Pages의 광고 비활성 공개 버전은 Poki 플랫폼 검증을 대신하지 않습니다.

이 배포는 현재 버전의 수동 게시입니다. 소스를 수정해 업로드한 뒤에는 `build:pages`로 다시 빌드하고 `gh-pages`의 산출물을 갱신해야 공개 게임도 바뀝니다. GitHub Actions 자동 배포 워크플로는 추가하지 않았습니다.
