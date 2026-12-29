# Studio 통합: Core 새 기능을 편집 경험에 연결 (W16), 2026-12-30

근거: Core `docs/adr/v2-0009`(content/structure 입력), `v2-0010`(checkCompose 사전 점검과 allowed 대안), `v2-0012/13/14`(표 쪽 나눔, 카드, dateline, fold), `docs/intelligence-v2/evidence/harmony-r2-2026-12-29.md`(`./harmony`), 레지스트리 W16·W24. 환경: Apple M5 Max, Chrome for Testing 156(Playwright), `next start` 운영 빌드, 127.0.0.1:3641. 시각 승인 판정은 하지 않는다.

## 1. Core 교체와 출력 변화
- Core main `b36099d`(패키지 2.1.0, 테스트 615)에서 `npm pack` → `vendor/core.tgz`(git 무시 파일). sha256 `dc76b974599e219a1b372db0c4ab455a759b0b5e897829689ca7c106d143a5ee`. `MIGRATION-RECEIPT.json`(`coreSha256`, `coreUpgrade`)과 `package-lock.json` integrity 갱신, `npm ci`.
- `node scripts/verify-build-inputs.mjs`: `{"coreSha256":"dc76b974…","prepared":32,"additional":11,"verified":true}`.
- 기존 Studio 출력이 바뀌는가:
  - 템플릿 85개를 `resetDocument` → `compileBlueprint(html)`로 컴파일해 sha256을 전후 비교: **변경 0**(`studio-digest-before/after.json`). 문서 편집 경로의 출력은 같다.
  - 프리셋은 revision이 0.2.0 → 0.4.0으로 바뀌고 데모 출력 digest도 바뀐다(operational-workspace `7de1f02c…` → `dbc2bfec…`, editorial-brand `ef8d3cf6…` → `d48262bd…`). e2e가 `@0.2.0`을 하드코딩해 2건 실패했고, Core 목록에서 revision을 읽도록 고쳤다.
  - 차트 단독 렌더 기본(accurate) 변경: Studio에는 차트 단독 렌더 경로가 없어 영향 없음(코드 검색으로 확인, 직접 렌더 비교는 하지 않음).
  - `studio.spec.mjs:137`(WB-08, 이전 기준선에서 실패)은 이번 실행에서 통과했다. 원인은 확인 못함(Core 교체의 영향으로 추정하나 조사하지 않았다).

## 2. 추가한 기능: "내용으로 시작(조화 대안)"
진입: 시작 화면과 도구 줄의 같은 이름 버튼. 패널 코드는 대화상자가 열릴 때만 받는다(`compose/ComposeDialog.tsx`).
1. 입력: 목적(5종) · 분위기(말, 칩 9개, 라이트·다크) · 내용(이름, 제목, 설명, 바닥글, 표 제목, 표 데이터 붙여넣기, 고급 JSON으로 works·articles 등) · 구조(화면 구조 pattern, 표 쪽 나눔 paging, 대표 항목 featured, 상단 띠 dateline). 입력 칸에 길이 제한을 걸지 않고 값은 Core에 그대로 넘긴다. 표는 첫 줄이 열 이름인 탭·쉼표 텍스트를 `{columns, rows}`로 바꾸는 것까지만 한다.
2. 사전 점검: `checkCompose({selection:'harmonious', alt, discovery, content, structure})`의 오류·경고를 문장으로 보인다. 칸 이름(어디), Core 메시지, 고치는 법(hint), 가능한 값(allowed, 8개까지와 "외 n개"), 코드를 함께 보이고, 입력 칸으로 되돌릴 수 있는 것은 고침 버튼이 된다(허용 pattern, 허용 paging, 허용 featured, `patternsAccepting`, 기본 바닥글). 허용 목록과 검증은 Core 값이며 Studio가 만든 목록이 없다. `unit` `compose.unit.mjs`가 목적 목록·분위기 이름표가 Core와 같은지 확인한다.
3. 조화 대안: `selectHarmonious`(`./harmony`, 브라우저에서는 빌드 때 만든 정적 색인을 fetch로 읽는 discovery)의 1순위와 대안 3개를 카드로 보인다. 카드마다 방향 이름, 분위기, Core가 낸 이유와 `difference.why`, 고른 재료(팔레트·서체·표면·배경·움직임·미디어), "지금 고른 방향과 다른 축"을 적는다. "이 방향 적용"은 `alt`를 바꿔 점검과 미리보기를 다시 돌린다. 점수는 관련도이며 어울림의 증명이 아니라고 화면에 적는다.
4. 미리보기: 점검이 통과해야 `selectAndApply`로 Blueprint를 만들고 Studio와 같은 `compileBlueprint`로 HTML을 만든다(iframe `sandbox=""`). 막히면 **마지막 정상 미리보기를 그대로 두고** "마지막 정상 미리보기 · 지금 입력은 반영되지 않았습니다"를 적는다. 정상 미리보기가 한 번도 없으면 빈 칸 대신 안내 문장을 낸다. 지금 입력의 결과가 아니면 "Studio에서 열기"가 꺼진다.
5. 열기: `importBlueprint`로 다시 검증한 뒤 새 의도 `startCompose`로 연다(실행 취소 가능, 작업 중이면 한 번 더 확인). 입력 초안은 localStorage 별도 키에 남아 문서를 연 뒤 패널을 다시 열면 같은 입력에서 다른 대안을 비교한다("이전에 연 방향" 표시).
6. 이전 관찰 결함 수정: 프리셋 패널에서 입력 오류가 나면 마지막 정상 결과를 지우던 것을 유지하도록 고쳤다(`preset-result-label`: "마지막 정상 결과(지금 입력은 오류라 반영되지 않았습니다)", 열기는 꺼짐). 정상 결과가 없을 때는 안내 문장(`preset-preview-empty`).
7. 정적 데모: 앱 소스에 "정적 데모" 문구는 없다(검색). 시작 화면 본문에도 없다(브라우저 확인). 결과물의 상단 띠는 폼이 항상 `content.dateline`을 명시한다: 기본 `false`(띠 없음), "문구 넣기"를 고르면 그 문구. 에디토리얼 목적에서 조화 대안 중 masthead 셸이 나오는 방향으로 확인했고(e2e), 기본에서는 `<p class="kit-dateline">`이 없고 입력 문구만 나온다. 한계: 이름을 넣지 않거나 바닥글을 비우면 템플릿 기본 바닥글("워크스페이스 · 정적 데모")이 결과에 남고, 이 경우 Core 경고 `W_FOOTER_DEFAULT`가 그 문구를 인용해 패널에 나온다. 이름과 바닥글을 넣으면(고침 버튼) 사라진다. 기본 문구를 앱이 대신 채우지는 않는다.

## 3. 구조 옵션 중 넣지 않은 것
- 미완료: nav anchor 지정. Core도 content로 anchor를 만들 수 없다고 밝혀 둔 한도다(ADR v2-0009 §5, 같은 페이지 anchor만 허용). `anchors`는 입력 칸이 없다.
- 미완료: shell·width·density 직접 선택, rowDetails·hiddenColumns fold·priorityColumns, 갤러리 크레딧. 고급 JSON의 `content.table` 병합으로는 `hiddenColumns` 등을 넣을 수 있으나 전용 칸과 e2e는 없다.
- 미완료: 이미 열린 일반 템플릿 문서에 조화 대안 적용. Core가 palette·type-system 등을 편집 연산이 아니라 새 조립 요청으로만 받는다(`resolveSelection`의 assemble 경로). 그래서 조화 대안은 "내용으로 시작"에서 새 문서를 만드는 경로에서만 적용된다. 프리셋은 재료를 잠그므로(MV_BINDING_LOCKED) 같은 이유로 대안 대상이 아니다.
- 한계: 열린 문서의 상태줄은 "가져온 문서"로 표시된다(프리셋 외 출처 표기 없음).

## 4. 검증
| 항목 | 전 | 후 |
|---|---|---|
| unit(`npm run test:unit`) | 44 pass | 51 pass(신규 `compose.unit.mjs` 7) |
| `tsc --noEmit` | 통과 | 통과 |
| e2e(studio 6파일 34 + presets 5 + 신규 compose 4) | 38/39 pass(WB-08 실패) | 43/43 pass(WB-08 포함). 프리셋 revision 문구 수정 뒤 presets 재실행 5/5, compose 4/4, 최종 빌드 뒤 compose+presets 9/9 |
| `/studio` First Load JS raw / gzip | 653.3 / 204.8KB | 653.6 / 204.9KB(+0.1KB gzip) |
| 패널 전용 청크 | - | 63.4KB raw / 22.8KB gzip(열 때만 로드) |
| 클린 빌드 | - | 성공(`rm -rf apps/web/.next` 뒤) |
측정 한계: 전 값은 W24 문서(`presets-in-studio-2026-12-29.md`)의 기록이며 이번에 같은 Core로 재측정하지 않았다. 패널 첫 열림(Core compose·색인 shard 로드 포함)은 약 2.1초였다(브라우저 1회, 반복 측정 아님). 입력 뒤 점검·미리보기 갱신은 약 0.8초(1회 관찰).
e2e 신규(`apps/web/e2e/studio-compose.spec.mjs`): ① 입력 → 24행 표가 자동 구조에서 막힘(P_ATTR_CONTEXT, 고치는 법, 가능한 값, 고침 버튼) → 미리보기 유지 → 고침 → 20행 초과·바닥글 경고 → 고침 → 조화 대안 3~4개(방향 서로 다름, 이유, 다른 축) → 대안 적용 → 열기 → HTML 내보내기(내용 있음, "정적 데모" 없음), ② 상단 띠 기본·문구, ③ 표·JSON 모양 오류가 해당 칸에서 알려지고 고치면 이어짐, ④ 프리셋 오류에서 마지막 정상 미리보기 유지.

## 5. 실제 브라우저 관찰 (1440 · 390, 스크린샷 scratchpad `v2/studio2-shots/`)
흐름: 프리셋으로 시작(P01 데모) → 입력 오류에서 마지막 정상 결과 유지 → 열기 → 도구 줄 "내용으로 시작" → 조화 대안 → 표 24행 입력 → 오류 → 수정 → 대안 적용 → 열기(작업 중 확인) → HTML 내보내기. 두 폭 모두 문서 scrollWidth == 뷰포트(가로 스크롤 없음), 페이지 오류 0.
- 1440: 조화 카드 4개가 한 줄로 나란하고 각 카드에 이유와 다른 축이 있다. 오류 상태에서도 오른쪽 미리보기 칸에 직전 정상 화면과 "마지막 정상 미리보기" 문구가 남는다. 열린 문서에 입력한 이름·제목·표가 들어가 있다.
- 390: 한 열로 쌓이고 오류 문장·고침 버튼이 줄바꿈되어 읽힌다. 미리보기 폭 기본이 390이라 글자가 읽힌다. 대화상자가 길어 조화 카드에서 점검 결과까지 스크롤이 길다(고치지 않음).
- 관찰되는 불편: 질의 "차분한 업무 화면"의 조화 카드 4개 중 3개가 "차분한" 분위기를 공유하고, 1순위와 다른 축은 대안 1이 방향·팔레트·표면, 대안 2가 방향·팔레트뿐이며 서체·배경·움직임은 같다. 대안 3(정밀한)만 서체·표면·배경까지 달랐다. 획일화를 막는 보장은 Core의 분위기 집합 구분(방향마다 분위기 집합이 다름)이 전부이고 unit은 "다른 축 2개 이상"까지만 확인한다.
- 관찰: 같은 입력에서 어떤 대안은 점검에서 막힌다(예: 질의 없이 업무 대시보드 대안 2는 밝은 바탕에서 glow 금지 `AXIS_BAN`). 패널은 막힌 이유를 Core 문장 그대로 보이고 미리보기는 직전 정상 화면을 유지한다. 라이트·다크 칩을 바꾸는 방법은 안내하지 않는다.
- 시각 승인 판정은 하지 않았다.

## 6. 남은 일
- 미완료: 열린 일반 문서에 조화 대안을 편집 연산으로 적용(Core에 연산 없음).
- 미완료: 입력 초안과 문서의 연결(공유 링크·실행 취소 기록에 구성 출처 없음), 문서 상태줄의 "내용으로 시작한 문서" 표기.
- 미완료: anchors·shell·width·density·fold 전용 입력과 e2e.
- 미완료: 이름·바닥글을 비웠을 때 남는 템플릿 기본 바닥글을 앱이 채우는 선택(지금은 경고와 고침 버튼만).
- 확인 못함: 위 First Load 전 값의 같은 조건 재측정, WB-08 통과 원인.
