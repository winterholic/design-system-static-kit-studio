# MPP Wave C Studio (2027-01-02)

브랜치 `mpp/wave-c-2027-01-02`, worktree `studio-wc`, 기준 main `f50dda1`(Core 2.2.5 고정). 앱 포트 4640. 스크린샷은 `docs/evidence/mpp-wc-studio/{before,after}/`(Playwright headless, 1440·768·390, 운영 빌드, 형제 origin 환경값을 준 빌드).

## 1. 총괄이 본 결함과 고친 것
| # | 결함 | 원인 | 고침 |
|---|---|---|---|
| 1 | 안내 띠가 x≈0에 붙음 | `app/studio/page.tsx`가 `.note` 문단을 Studio 컨테이너 밖에 둠(여백 없음) | 같은 문구를 `StudioApp`의 `notice`로 넘겨 컨테이너 안(`.storageNote`, gutter 여백)에 렌더. 글자 시작 x가 본문 제목 x와 같음을 e2e가 1440·768·390에서 잼 |
| 2 | 페이지 유형 카드 4개가 글자뿐 | `StartScreen`이 라벨·문장만 출력 | 조립 1단계(`/studio/assemble`)가 쓰는 Core 조립 결과의 정적 미리보기(`site/previews/*.svg`)를 720×450 webp 4장(합 62 KB, 기존 SVG 316 KB)으로 줄여 카드 위에 보임. lazy, `Cache-Control: immutable`, 원본 1280×800 비율(16:10), 확대 없음. 새 HTML 없음 |
| 3 | 도구 막대 단추 10개 한 줄 | 문서 유무와 상관없이 전부 출력 | 문서 없음: 도구 막대 자체를 뺌(본문 시작 단추와 중복, 눌러도 할 일 없음). 문서 있음: 채워진 주 행동은 `HTML 내보내기` 하나, 실행 취소·다시 실행, `문서 관리` 메뉴(템플릿 바꾸기·프리셋·내용으로 시작·JSON 가져오기·초기화), 링크 복사·JSON 내보내기. 390px은 `더보기` 한 메뉴. Esc·바깥 클릭으로 닫힘, 포커스 복귀. 기능은 그대로 |
| 4 | 교차 앱 링크 "연결 미설정" | 배포 env | 코드 수정 없음. 로컬 빌드에 `STATIC_KIT_<APP>_ORIGIN`(운영 주소)을 줘서 링크가 열림을 after 스크린샷 머리글에서 확인(표준 빌드에서 env 없이 찍으면 "연결 미설정"이 보임: 같은 폴더에 남기지 않음) |

### 작업 중 찾아 고친 회귀 (내가 만든 것)
카드 그림으로 시작 화면이 길어지자 `.studio`의 고정 높이(100dvh−헤더, ≥900px) 상자를 내용이 넘쳐 **시작 버튼이 사이트 바닥글 밑에 깔렸다**(`studio-compose` e2e가 버튼 클릭에서 3분 시간 초과로 발견: `<div class=inner> from <footer> subtree intercepts pointer events`). 시작 단계만 `height:auto`로 바꿨다(`880d96f`). 1280×720에서 시작 단추가 가려지지 않는지 보는 e2e를 추가했다.

### 전후 (1440 / 768 / 390)
| 화면 | before | after |
|---|---|---|
| 시작 | `before/start-*.png`(안내 띠 x=0, 글자 카드, 단추 10개 줄) | `after/start-*.png`(안내 정렬, 유형 4개 실제 결과 그림, 도구 막대 없음) |
| 문서 편집 | `before/doc-*.png` | `after/doc-*.png`, 메뉴 연 모습 `after/doc-menu-*.png` |
| 조립 1단계(변경 없음, 카드 그림 출처 확인용) | `before/assemble-step1-*.png` | `after/assemble-step1-*.png` |
눈으로 본 것: 1440 카드 4개가 같은 비율로 나란히 잘리지 않음. 768은 2×2, 390은 2×2(폭 150px대, 그림은 윤곽 수준으로만 읽힘). 도구 막대는 1440에서 한 줄, 768·390에서 제목/배치 칩/동작 줄로 접힘. 미감 판정은 하지 않는다: **`visual-review 대기`**.

## 2. 지표
| 항목 | before | after |
|---|---|---|
| 시작 화면 그림 전송 | 0(그림 없음) | webp 4장 62,000 B (20,610+9,496+16,960+15,964), 목록에 iframe·/previews·/platform/render 요청 0 |
| 카드 그림 원천 대비 | SVG 4장 약 316 KB(조립 1단계가 받는 것) | 약 20% |
| 도구 막대 바로 보이는 동작 단추(문서 있음, 1440) | 10 | 6(+배치 칩 3) |

## 3. 검증 (최종 코드 = HEAD)
- `npx tsc --noEmit` → `TSC_OK`
- `npm run test:owner` → `ℹ tests 64 / ℹ pass 64 / ℹ fail 0` (기존 62 + 카드 그림 2)
- `npm run build` 성공(`✓ Compiled successfully`, sync-static `73 P1 specimens, 13 contextual-only`)
- e2e 전체는 두 모드로 돌린다(141개 = 단독 133 + `@integration` 8):
  - 단독(Studio 한 origin, 형제 origin 미설정): `npx playwright test --grep-invert @integration` → **133 passed (3.3m)**
  - 통합(아래 4절): `npm run test:integration -- --reuse-studio-build` → **140 passed (3.6m)**, 제외 1건은 `@standalone`(형제 origin이 설정되지 않았음을 확인하는 `studio-owner.spec`, 통합 설정과 전제가 반대라서 단독에서 통과: 위 133에 포함)
  - 직전 기록의 "111 통과 / 7 실패"는 이 두 모드로 나눠 전부 통과로 바뀌었다(지금은 제품 코드가 늘어 141개).
- QA 게이트 `npm run gate:mpp -- --dir studio=studio-wc` → Studio 위반 1건 `G5-rules: 목록 규칙 판 mpp-5 에 Core mpp-6 가 없음`. 원인은 Core **main**이 릴리스 2.2.5 표기를 유지한 채 규칙 판만 `mpp-6`으로 올라간 것(`20e40b5`). Studio가 고정한 릴리스 2.2.5 tgz의 `SPECIMEN_RULES_REVISION`은 `mpp-5`이고 단위 시험(`specimen-index.unit.mjs`)이 그 일치를 확인한다. 다른 앱 4곳도 같은 G5. Core 2.2.6 출시 뒤 견본을 다시 만들면 풀린다(`npm --workspace apps/web run produce-specimens`).

## 4. 통합 e2e 실행법 (`scripts/e2e-integration.mjs`)
`DSK_CHROMIUM_EXECUTABLE=<chromium> npm run test:integration -- [옵션] [-- playwright 인자]` (README에도 적음)
- Components·Typography를 각 저장소 `main` 커밋에서 `git archive`로 임시 폴더에 풀어 빌드(저장소는 읽기만). git에 없는 입력인 Core tgz는 `CORE-PIN.json`의 sha256과 대조, `site/`는 형제 저장소에서 복사. 이번 실행 커밋: components `b69cbdd`, typography `05fad7f`.
- Studio 4838, Components 4842, Typography 4846(Explore 고정 표 번호), gateway 4640. 다른 프로세스가 쓰면 시작 전에 이름을 대고 멈춤(`--*-port`로 변경). 이번엔 전부 비어 있었음.
- gateway가 한 origin에서 `routeOwner`(Studio의 주소 소유표)대로 페이지를 나누고, `/_next`·`/fonts`·`/previews`·`/platform`·`/api`·소유표에 없는 경로는 요청을 낸 페이지(Referer)의 소유자부터 차례로 물음. 나머지 형제 origin은 운영 주소. `STATIC_KIT_STUDIO/COMPONENTS/TYPOGRAPHY_ORIGIN`은 gateway 주소.
- 운영과 같은 동작을 위해 한 가지를 흉내 냄: 운영에선 앱마다 origin이 달라 앱 간 링크가 항상 전체 이동인데, 같은 origin에서는 Next가 RSC 조각만 받으려 한다. 소유자가 다른 RSC 요청은 일반 HTML로 바꿔 전체 이동이 되게 했다(이걸 빼면 Typography→Studio 4건이 "This page couldn't load").
- 시험 기대값은 그대로. 형제 경로에서 출발하는 시험 8개에 제목 태그 `@integration`만 붙였다(dense table 1, type-scenario 4, set-truncate 공용 controls 2, 새 material-flow 1).
- 처음 돌렸을 때 찾은 스크립트 결함 3개: gateway를 같은 프로세스에서 `spawnSync` 중에 돌려 연결 거부, 다른 앱 RSC 조각 문제(위), Components 상세의 `/availability`처럼 소유표에 없는 자기 앱 보조 요청이 Studio로 가서 404.

## 5. 흐름 검증: `e2e/studio-material-flow.spec.mjs` (@integration)
검색(Components `/components`, "선택 상자") → 카드 주소 `/components/select-control` → 상세 → Variants 비교(single/multiple 두 실제 렌더) → `multiple`을 Playground로 → "Studio에서 열기" 링크가 `component=select-control`·`componentAxes=mode:multiple…`을 실음 → Studio 미리보기 `.kit-select[data-mode=multiple]` → id 수정 → 저장본(localStorage)의 노드 type·변형 → 새로고침 후 같은 노드 → HTML 내보내기가 저장 문서의 Core `compileBlueprint` 결과와 sha256 동일하고 `data-mode="multiple"`·수정한 id 포함. exact ref: 카드 주소의 id는 Core `base-component:select-control`이고 Studio 선택기의 부품 ref `component:select-control`(`partRef`)은 견본 ready. 통과(3.8s). 참고: Studio 시작 인자는 문서가 열리면 주소에서 지워지므로 새로고침은 "이어서 작업" 대화상자 없이 저장본을 그대로 복원한다(기존 roundtrip 시험은 링크를 다시 열어 대화상자를 본다).

## 6. 분리 전 계약 이관 (총괄 추가 지시)
### 6.1 iframe sandbox (`e2e/studio-iframe-sandbox.spec.mjs`, 4건 통과)
원래 단언(Developer `security.spec`): 편집기 미리보기 `[data-testid="preview-frame"]`은 빈 sandbox. **지금도 그대로 `sandbox=""`다**(`features/studio/components/PreviewPane.tsx:78`). `study-compare`·`workspace-library` 시험이 기대하는 `allow-scripts`는 다른 iframe들이다. 소스 전수 조사(`<iframe` 7곳, DOM으로 만드는 iframe 0):
| 파일 | sandbox | 근거 |
|---|---|---|
| `features/studio/components/PreviewPane.tsx` | `""` | 문서 편집 미리보기, 렌더만 |
| `features/studio/presets/PreviewFrame.tsx` | `""` | 프리셋·조화 대안 대화상자 |
| `features/explore/LiveThumb.tsx` | `allow-scripts` | 컴포넌트 런타임(상호작용) |
| `app/studio/study-compare/page.tsx` | `allow-scripts` | 독립 재료 비교, 후보마다 별도 |
| `features/platform/ExternalStudyEditor.tsx` | `allow-scripts` | 외부 재료 런타임 |
| `features/platform/WorkspaceBoardPreview.tsx` | `allow-scripts` | 보드 실제 미리보기(opt-in) |
| `features/platform/NativeStudyEditor.tsx` | `allow-scripts allow-downloads` | 스스로 만든 파일 내려받기만 추가 |
시험: (a) 소스의 모든 `<iframe>`이 위 표와 정확히 같은 값을 갖고(새 iframe이 생기면 표에 이유와 함께 넣어야 통과) `allow-same-origin`·top-navigation·popups·forms·modals 등 위험 토큰이 없음, 편집·대화상자 미리보기는 `''`; (b) 실제 화면 네 곳(편집기, 조화 대안 대화상자, native-study, 보드 미리보기)에서 iframe의 `sandbox` 속성이 있고 위험 토큰이 없음. 권한을 넓히는 코드 변경은 하지 않았다. 확인 못함: `StudioDevicePreview`·`SpecialistWorkspacePreview` 등은 위 파일의 iframe을 재사용하므로 따로 화면을 열어 보지 않았다(소스 표로 덮임).

### 6.2 개정판 재생 (`e2e/renderer-revision.spec.mjs`, 11건 통과)
원본 `developer@8c0e98e`를 그대로 옮기고 단언은 한 줄도 바꾸지 않았다. 바꾼 것은 두 가지뿐이다: 개정판을 **라벨이 아니라 주소(`a[href*="renderRevision=<id>&"]`)로 고른다**(Core가 개정판을 4개→11개로 늘리면서 4번 이후 라벨이 전부 "KPI 추세선 개선판"이 되어 옛 라벨 방식은 strict mode 위반), 그리고 Core `RENDER_REVISIONS` 전부(11개)를 돈다(원본은 4개). 명시 선택→미리보기 요청에 `renderRevision` 반영→콘텐츠·내보내기 재생(blueprint·standalone이 Core 직접 호출과 같음)→새로고침 재현→"기존 렌더링"으로 되돌리면 기본값 복귀, 미등록 개정판은 거부.

## 7. Core 요청
없음(새 요청 없음). 참고만: 
- Core main `e1a9e55`의 `specimenProvenance(ref)`는 고정판 2.2.5에 없어 쓰지 않았다. Studio가 쓸 곳이 있다면 선택기 견본 옆의 "이 견본은 어느 ref·digest·규칙 판" 표시(지금은 manifest의 `inputDigest`로 단위 시험만 검증).
- Core main이 릴리스 표기 2.2.5인 채 규칙 판만 mpp-6이라 게이트 G5가 모든 앱에서 빨갛다. 2.2.6 출시 때 표기가 올라가야 게이트가 "Core가 더 새 판"을 판정할 수 있다.

## 8. 확인 못함
- 운영 배포 후 캐시·전송량(배포 금지). 카드 그림의 `immutable` 헤더는 로컬 `next start` 응답으로만 확인.
- Node 22.x: 로컬은 26.9.0, 통합 빌드는 `engines` 경고(EBADENGINE)를 무시하고 돌렸다.
- 390px 카드는 2×2로 폭이 좁아 그림이 윤곽 수준이다. 더 크게 보여야 하는지는 사람이 판단할 일이다(`visual-review 대기`).
- 통합 실행은 형제의 로컬 `main`(origin과 같음을 `git status -sb`로 확인)을 쓴다. 두 형제 저장소의 다른 세션이 main을 옮기면 커밋이 달라진다(실행 로그에 커밋을 찍는다).

## 9. 커밋
`e5bccfc` 시작 화면(카드 그림·안내·도구 막대) → `880d96f` 시작 화면 높이 회귀 수정 + sandbox·renderer-revision 이관 → `fe3c614` 통합 e2e·흐름 시험 → (`@standalone` 분류·증거).
