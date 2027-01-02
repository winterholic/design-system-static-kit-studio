# Static Kit Studio

재료를 조립하고 Blueprint를 검증·내보내는 작업대

Studio는 템플릿과 재료를 한 문서로 조립하는 작업대입니다. 부품을 넣고 빼고, 테마와 팔레트와 모드를 바꾸고, 결과 Blueprint를 Core로 검증해 HTML과 JSON으로 내보냅니다.

**사이트:** <https://design-system-static-kit-studio.vercel.app>

![Static Kit Studio 화면](docs/screenshots/studio-1440.png)

## 안에 있는 것

- 템플릿 85개, 작업 공간 견본 45개, 레시피 3개(Core 2.0.0 기준).
- 조립, 가져오기와 내보내기, 실행 취소, 공유 링크를 지원하는 작업대 화면 17종.
- 라우트: `/studio`와 그 아래의 작업대 화면, 같은 origin 안의 렌더와 편집 엔드포인트(`/api/studio/native-study` 포함).
- 작업 내용은 브라우저에 저장되며 현재 origin에 한정됩니다. 다른 주소에 저장된 문서는 JSON으로 내려받아 가져오거나 공유 링크로 옮겨야 합니다. 작업대는 JavaScript가 필요합니다.

이 앱은 [Core](https://github.com/winterholic/design-system-static-kit-core)의 공개 진입점(`@winterholic/design-system-static-kit/service`, `/edit`)만 사용합니다. 컴파일, 검증, 조립 로직을 앱 안에 다시 구현하지 않습니다.

## 관련 저장소

| 저장소 | 역할 | 사이트 |
|---|---|---|
| [core](https://github.com/winterholic/design-system-static-kit-core) | 컴파일러, 검증기, 카탈로그. 모든 앱이 쓰는 공용 엔진 | 없음 |
| [hub](https://github.com/winterholic/design-system-static-kit-hub) | 정문. 앱 소개, 시작 경로, AI로 쓰는 법 | [열기](https://design-system-static-kit-hub.vercel.app) |
| [color](https://github.com/winterholic/design-system-static-kit-color) | 색상 팔레트 탐색과 색 토큰 | [열기](https://design-system-static-kit-color.vercel.app) |
| [typography](https://github.com/winterholic/design-system-static-kit-typography) | 서체 시스템과 역할별 견본 | [열기](https://design-system-static-kit-typography.vercel.app) |
| [foundations](https://github.com/winterholic/design-system-static-kit-foundations) | 간격, 모서리, 깊이, 움직임, 아이콘 같은 기초 재료 | [열기](https://design-system-static-kit-foundation.vercel.app) |
| [components](https://github.com/winterholic/design-system-static-kit-components) | 컴포넌트 카탈로그와 시각 패밀리 | [열기](https://design-system-static-kit-components.vercel.app) |
| [data-viz](https://github.com/winterholic/design-system-static-kit-data-viz) | 차트 프리셋과 차트 데이터 작업대 | [열기](https://design-system-static-kit-data-viz.vercel.app) |
| [layout](https://github.com/winterholic/design-system-static-kit-layout) | 레이아웃 재료와 페이지 조립 | [열기](https://design-system-static-kit-layout.vercel.app) |
| **studio** (이 저장소) | 재료를 조립하고 Blueprint를 검증·내보내는 작업대 | [열기](https://design-system-static-kit-studio.vercel.app) |
| [explore](https://github.com/winterholic/design-system-static-kit-explore) | 완성된 디자인 탐색 | [열기](https://design-system-static-kit-explore.vercel.app) |
| [developer](https://github.com/winterholic/design-system-static-kit-developer) | REST API, MCP 서버, CLI와 규약 문서 | [열기](https://design-system-static-kit-developer.vercel.app) |
| qa (비공개) | 조합 검증과 진단 도구. 비공개, 로컬 전용 | [열기](https://design-system-static-kit-qa.vercel.app) |

처음이라면 [Hub](https://design-system-static-kit-hub.vercel.app)에서 시작하세요.

## 로컬 개발

Node 22.x가 필요합니다. **이 저장소만 clone해서는 빌드되지 않습니다.** 빌드에 필요한 두 입력이 Git에 포함되어 있지 않기 때문입니다.

| 입력 | 내용 | 확인 방법 |
|---|---|---|
| `vendor/core.tgz` | Core 2.0.0을 `npm pack`한 tarball | `MIGRATION-RECEIPT.json`의 `coreSha256` |
| `site/` | 미리 생성한 미리보기와 카탈로그 산출물 | `ARTIFACT-REQUIREMENTS.json`의 파일별 크기와 SHA-256 |

Core는 아직 npm에 게시되지 않았고, `site/`를 만드는 생성기도 공개 저장소에 없습니다. 이 점이 외부 기여자에게 가장 큰 제약이며, 해결 방법(Core 게시, 입력 재생성 도구 공개)은 아직 정해지지 않았습니다.

메인테이너가 입력을 붙이는 순서는 다음과 같습니다.

1. [Core 저장소](https://github.com/winterholic/design-system-static-kit-core)를 2.0.0 커밋으로 checkout하고 `npm pack`을 실행해 나온 tarball을 `vendor/core.tgz`로 복사합니다. 같은 바이트가 나오는지 `shasum -a 256`으로 확인합니다.
2. 비공개로 보관한 입력 묶음(`build-inputs.tar.gz`)을 저장소 루트에 풉니다. `site/`만 생기며 Git에는 올라가지 않습니다(`.gitignore`).
3. 아래 명령을 실행합니다.

```sh
npm run verify:inputs
npm ci
npm run test:owner
npm --workspace apps/web run typecheck
npm run build
npm run start
```

`npm run verify:inputs`는 두 입력이 기대한 바이트와 같은지 먼저 검사하고, 다르면 첫 불일치 파일을 알려 주며 멈춥니다.

HTTP 스모크는 `node scripts/studio-http-smoke.mjs <base-url>`, 브라우저 테스트는 `npm --workspace apps/web run test:e2e`입니다. 단독 주소(`DSK_TEST_BASE_URL`)로는 다른 앱이 소유한 경로(Components 상세, Typography 비교)에서 출발하는 `@integration` 시험이 실패합니다. 그 시험까지 포함한 전체는 아래 통합 실행으로 돌립니다.

### 통합 e2e (형제 앱 포함)
`DSK_CHROMIUM_EXECUTABLE=<Chromium 경로> npm run test:integration -- [--옵션] [-- playwright 인자]`

Components·Typography를 각 저장소 `main` 커밋에서 `git archive`로 임시 폴더에 풀어(저장소는 읽기만) 로컬 빌드하고, Studio와 함께 loopback에 띄운 뒤 한 주소(기본 `http://127.0.0.1:4640`) 뒤에서 경로 소유자별로 나눠 줍니다. 나머지 형제 origin은 운영 주소를 그대로 씁니다. 시험 기대값은 바꾸지 않습니다. 기본 포트는 Studio 4838, Components 4842, Typography 4846(Explore의 형제 고정 표와 같은 번호)이고 `--studio-port`·`--components-port`·`--typography-port`·`--gateway-port`로 바꿉니다. 형제 빌드는 커밋·origin별로 재사용하고, `--reuse-studio-build`는 같은 origin 설정의 Studio 빌드를 재사용하며, `--serve`는 시험 없이 서버만 띄웁니다. 형제 저장소 `site/`(비공개 입력)와 `core/release/`가 같은 작업 디렉터리 아래 있어야 합니다.

다른 앱으로 이동하는 링크는 빌드와 실행 환경의 `STATIC_KIT_<APP>_ORIGIN` 변수(예: `STATIC_KIT_STUDIO_ORIGIN`)로 켭니다. 값은 HTTPS origin이어야 하고(로컬 테스트에서는 loopback HTTP), 설정하지 않으면 그 링크는 비활성으로 표시됩니다.

## 기여

[CONTRIBUTING.md](CONTRIBUTING.md)를 먼저 읽어 주세요. 이 프로젝트는 카탈로그 밖의 값을 허용하지 않는 것(anti-slop)과 모든 재료를 Core 카탈로그에 두는 것(catalog-only)을 원칙으로 합니다.

## 라이선스

[MIT License](LICENSE)입니다.

## Material V2 (설계)
[Material System V2](https://github.com/winterholic/design-system-static-kit-core/blob/main/docs/MATERIAL-SYSTEM-V2.md)의 다면 검색, 점진적 상세 조회, 영역별 레시피/재료 교체, 실제 편집 지원 범위 표기를 연계한다. Strict/Flexible/Creative 별 source/Blueprint 경계를 준수하고 기존 편집 계약을 보존한다. 신규 구현/배포 미완료.

## Curated Assembly Presets (설계)
[Curated Presets](https://github.com/winterholic/design-system-static-kit-core/blob/main/docs/intelligence-v2/CURATED-PRESETS.md) 및 [Design Intelligence V2](https://github.com/winterholic/design-system-static-kit-core/blob/main/docs/DESIGN-INTELLIGENCE-V2.md): 소수 검수된 exact preset 선택 → 명시적 콘텐츠 입력 → 실제 preview/검증 → 기존 export/편집으로 이어지는 AI 없는 경로. Manual과 guided 경로 유지. 고정 선택, 허용 변경, 입력/품질 범위, fork/rollback을 명확히 표시한다. 현재 구현/운영 승인 미완료.

## Performance V2 연계 (2026-12-29, 설계)
[Performance Architecture V2](https://github.com/winterholic/design-system-static-kit-core/blob/main/docs/PERFORMANCE-ARCHITECTURE-V2.md) · [Studio Runtime](https://github.com/winterholic/design-system-static-kit-core/blob/main/docs/performance-v2/STUDIO-RUNTIME.md). PF2-05–08: profile existing debounce/cache first; lazy exact dependency loading, optional Worker, latest revision, cleanup, incremental/full compile parity and local backup. No separate backend/DB. 기존 기능과 실제 품질 유지, static-first/local-first, 별도 backend/DB 기본 도입 금지. 제품 구현 및 성능 검증/배포 미완료.

## Material-first Presentation 연계 (2027-01-01)

[Material-first Presentation 공통 실행 규약](https://github.com/winterholic/design-system-static-kit-core/blob/main/docs/MATERIAL-SYSTEM-V2.md)의 해당 owner 실행 범위 및 MPP-00~06을 적용한다. 재료 선택기·검색·교체에서는 P1 단독 실물, 상세에서 P2 상태/변형과 P3 맥락, 편집 결과에서는 P4 전체 화면을 구분한다. 선택기에서 전체 페이지를 작게 축소해 부품을 대신하지 않는다. 각 owner의 승인된 artifact와 동일 exact ref/fixture/digest를 사용하며 선택→비교→조립→실제 preview→export를 검증한다. 신규 Core release를 받는 것에 그치지 않고 UI에서 실제 선택 가능해야 한다. legacy 주소·기존 문서 재현을 유지한다.

사용자 승인 방향에 따른 P0 공개 게이트이며, 구현·실측·시각 승인·배포 완료를 의미하지 않는다.

### 재료 선택기의 P1 견본 (MPP-03, 2027-01-02)
부품 추가(`component:<type>`)와 조립 4단계의 컴포넌트·컴포넌트 패밀리(`base-component:*`, `family:*`) 선택 목록은 같은 ref의 독립 실물(P1) 견본을 보입니다. 견본은 고정한 Core의 `./specimens` 정본 렌더를 개발 기계에서 찍어 `apps/web/specimens/`에 커밋한 WebP이고, 빌드(`sync-static`)는 manifest 검사와 복사만 합니다. 견본이 없는 재료(색·서체·레이아웃·표면 등)는 이름만 보이고 목록 위에 "실물 견본 준비 중"이라고 밝히며, 전체 페이지 그림으로 대신하지 않습니다.

- 다시 만들기: `npm --workspace apps/web run produce-specimens`(Playwright 기본 Chromium 필요, 약 7초). Core를 바꾼 뒤에는 이 명령을 다시 돌려야 `specimen-index.unit.mjs`(입력 digest 대조)가 통과합니다.
- 기록: [docs/evidence/mpp-03-studio-2027-01-02.md](docs/evidence/mpp-03-studio-2027-01-02.md)

### 시작 화면 페이지 유형 카드 (MPP Wave C)
"새 디자인 조립"의 페이지 유형 4개 카드는 조립 1단계와 같은 Core 조립 결과(P4)의 정적 미리보기를 720×450 webp로 줄여 보입니다(`apps/web/specimens/purposes/`). 새 HTML은 만들지 않습니다. 원본 SVG가 바뀌면 `purpose-specimens.unit.mjs`가 실패하며, `npm --workspace apps/web run produce-purpose-thumbs`로 다시 만듭니다.
