# Studio에서 AI 없이 쓰는 프리셋 경로와 정확한 재료 선택 (B8 / DI2-07 / CV2-A05 일부), 2026-12-29

계약: Core `docs/intelligence-v2/CURATED-PRESETS.md` §4·§5, `docs/performance-v2/STUDIO-RUNTIME.md`. 환경은 `docs/perf/runtime-2026-12-29.md`와 같다(Apple M5 Max, Chrome for Testing 156, `next start` 운영 빌드, 컨텍스트마다 콜드 캐시, 3회 중앙값).

## 1. 감사(변경 전)
- 시작 흐름: 시작 화면(문서 없음)은 Core를 받지 않는다. "기본 템플릿으로 시작 / 템플릿 고르기 / JSON 가져오기"가 `withCore`로 Core(`./service`+`./edit` 동적 import)를 받은 뒤 `start` 의도를 낸다. 저장·열기는 `storage.ts`(localStorage 한 키, 스키마 1), 내보내기는 `export.ts`(미리보기와 같은 compile 호출·캐시).
- Blueprint 문서는 Core `importBlueprint`가 검증한다. Studio는 출처(origin)로 템플릿만 알고 있어 프리셋 출처를 담을 자리가 없었다.
- 기준선(Core 교체 전): e2e 34건 중 32 pass, 2 fail(`studio.spec.mjs:137` WB-08, `studio-ux.spec.mjs:42` 부품 추가). `/studio` First Load 648.7KB raw / 203.0KB gzip.

## 2. Core 교체
- Core main(12d03cc, 패키지 2.1.0)에서 `npm pack` → `vendor/core.tgz`. sha256 `7238bdefaed1a25b74b5ef583d879fb1c8e9ee729827dffa7d1d6d62632dbe99`.
- `MIGRATION-RECEIPT.json`의 `coreSha256` 갱신과 `coreUpgrade` 항목 추가, `package-lock.json`의 integrity 갱신, `npm ci`.
- `node scripts/verify-build-inputs.mjs` 출력: `{"coreSha256":"7238bdef...","prepared":32,"additional":11,"verified":true}`.
- 새 exports: `./presets ./discovery ./resolve ./harmony ./compose ./discovery-build`(Studio는 앞 세 개와 `./discovery-build`만 쓴다. `./harmony`는 연결하지 않았다, 아래 미완료).

## 3. 프리셋으로 시작 (구현)
진입: 시작 화면 "프리셋으로 시작", 문서가 열린 뒤에는 도구 줄의 같은 이름 버튼. 패널 코드는 대화상자가 열릴 때만 받는다(`Dialogs.tsx`의 `React.lazy`).
1. browse: `listPresets()`가 낸 목록을 그대로 보인다. 상태는 "기술 검증 통과(technical-pass)", "사람의 시각 검수 대기(pending-human)"로 적고 "승인됨"은 어디에도 쓰지 않는다(e2e가 목록 텍스트에 `승인됨`이 없음을 확인).
2. inspect: `inspectPreset(ref,{fields:['summary']})`로 고정값(theme·palette·colorPalette·pageType·shell), 과업, 적합하지 않은 곳, 콘텐츠 범위, 지원 상태, 허용 override를 보인다.
3. 입력: manifest `constraints`로 폼을 만든다(text·enum·number·boolean·array·object 재귀). 입력 칸에 길이 제한을 걸지 않고 값을 `preparePreset`에 그대로 넘겨 Core 진단(`PRESET_INPUT_REQUIRED`, `PRESET_INPUT_INVALID`, `MV_BINDING_LOCKED`)을 칸 아래와 목록에 그대로 보인다. 빈 칸을 샘플로 채우지 않는다.
4. 데모: "데모 데이터 사용" 버튼을 눌러야만 `demo:true`가 된다. 켜면 패널에 데모 표시가 나오고 결과와 Studio 안내에도 "데모 데이터 · production-ready가 아닙니다"가 남는다.
5. assemble: `assemblePreset`이 낸 `html`을 iframe(`sandbox=""`)에 넣는다. 정적 이미지가 아니다. 입력을 바꾸면 결과를 "오래된 결과"로 표시하고 열기를 막는다.
6. 열기: Core `importBlueprint`로 다시 검증한 뒤 새 의도 `startPreset`으로 Studio 프로젝트를 연다. 작업 중인 문서가 있으면 한 번 더 확인한다. 출처(`presetRef`, `inputDigest`, `outputDigest`, 상태, demo 여부, Core·카탈로그 버전)는 세션과 저장 기록에 `preset`으로 남는다(`storage.ts`, 새로고침 후 복원 확인).
7. 편집 규칙(§5): 안내 상자가 세 상태를 보인다. `unchanged`(프리셋으로 연 문서), `content-only`(콘텐츠만 수정함: 선택 재료는 그대로이나 입력 제약 재검증과 시각 검수는 하지 않았다고 명시), `outside`(프리셋 범위를 벗어남). 판정은 "골격 서명": 문서 이름·chrome 문구·글 내용을 뺀 최상위 선택 재료와, 노드 type·카탈로그 enum 속성·자식 구조의 서명이다. 허용 override 축(예: mode, density)의 허용값 변경은 범위 안이다.

## 4. 정확한 재료 선택 (일부 구현)
- 디자인 탭에 "재료 검색". 정적 색인은 빌드 때 `scripts/build-discovery.mjs`가 Core `./discovery-build`의 `projectCatalog`와 `./discovery`의 `buildIndex`로 `public/discovery`에 쓴다(7.6MB, 레코드 1344, 사이트 시작 때 받지 않고 질의가 읽는 shard만 받는다).
- 브라우저에서 `createDiscovery`(fetch loader)로 질의하고, 고른 exact ref를 `resolveSelection({target:'check', onUnsupported:'report'})`로 확인한다. 편집 연산(`edit.*`)으로 지금 문서에 넣을 수 있는 것(theme, axis-value, type-preset)만 "문서에 적용"이 켜지고, 그 밖(palette, type-system 등 assembleDesign 요청 키)은 "지금 문서에는 반영할 수 없습니다"와 Core가 준 이유를 보인다. 적용은 기존 `setTheme`/`setMode`/`setAxis` 의도를 거치므로 undo·검증을 그대로 쓴다.
- 검색을 열 때 받은 양(실측): JS 9개 청크 69.6KB gzip, 색인 파일 7개 36.9KB.

## 5. 성능
| 항목 | 기준(old Core) | Core만 교체 | 최종 |
|---|---|---|---|
| `/studio` First Load JS raw / gzip | 648.7 / 203.0KB | 648.7 / 203.0KB | 653.3 / 204.8KB (+1.8KB gzip) |
| S0 시작 화면 JS | 174.1KB | 174.1KB | 176.2KB |
| S1 첫 미리보기 | 188.2ms | 192.9ms | 197.4ms |
| S2 저장 프로젝트 첫 미리보기 | 186.5ms | 195.3ms | 199.4ms |
| S1 문서 열기 총 JS | 991.3KB | 1055.0KB | 1079.4KB |
- 시작 번들 증가는 목표(≤5KB gzip) 안이다(+1.8KB). 프리셋 목록 코드와 `preset.operational-workspace` 등은 S1에서 받는 어떤 청크에도 없음을 확인했다.
- 첫 미리보기는 악화가 없다고 말할 수 없다: 기준선 대비 S1 +9ms(+5%), S2 +13ms(+7%). Core만 교체한 빌드가 이미 +5ms/+9ms라서 대부분은 Core 2.1.0 자체가 커진 몫(문서 열기 JS +64KB gzip)이고, Studio 변경분은 S1 +4.5ms, S2 +4.1ms로 3회 중앙값의 잡음 범위다(확인 못함: 잡음과 구분하는 반복 측정은 하지 않았다).
- S1 총 JS가 Core만 교체 대비 +24KB gzip 더 큰 이유는 확인하지 못했다. 로드된 청크에 프리셋 코드는 없고, 빌드마다 Turbopack의 공유 청크 분할이 달라진 것으로 보이나 원인은 조사하지 않았다.
- 쓰로틀(왕복 40ms, 1.5MB/s, CPU 4배): S1 1451ms, S2 1457ms. 이 세션에서 기준선을 같은 조건으로 재지 않아 전후 비교는 하지 않았다.
- 패널을 처음 열 때 받는 양: 프리셋 패널(시작 화면에서) 약 926KB gzip, 로컬에서 약 0.86초(Core service·edit·presets를 이때 받는다). 문서가 이미 열려 있으면 Core는 받은 상태다.

## 6. 검증
실제 브라우저(Playwright, Chrome for Testing)에서 운영 빌드로 실행했다.
- 새 e2e `apps/web/e2e/studio-presets.spec.mjs` 5건 통과: 목록 상태 표기 / P01 전체 흐름(목록 → inspect → 빈 입력 오류 → 21자 이름 오류 → 올바른 입력 → assemble → 열림 → 저장 → 새로고침 후 복원 → 콘텐츠 수정(content-only) → 테마 변경(outside) → HTML export 파일 생성) / 데모 버튼 / P02 흐름 / 재료 검색(적용 가능 ref 적용, palette는 반영 불가 이유 표시).
- 기존 e2e(studio 계열 6개 파일 34건) + 새 5건 = 39건: 38 pass, 1 fail. 실패는 기준선에서도 실패한 `studio.spec.mjs:137` WB-08(JSON 내보내기 download 타임아웃)이다. 기준선의 다른 실패였던 부품 추가(`studio-ux.spec.mjs:42`)는 이번에는 통과했다(원인은 확인 못함: Core 교체의 영향으로 추정하나 조사하지 않았다). 새 실패는 0건.
- unit: `npm run test:owner` 44 pass(기존 39 + 출처·범위 판정 5), `tsc --noEmit` 통과.
- 스크린샷은 1440·390 각 10장(목록, 오류, 미리보기, 열린 문서, content-only, 재료 검색, outside, P02). 관찰: 두 폭 모두 가로 스크롤 없음(문서 scrollWidth == 뷰포트). 390에서 대화상자는 폭 372px로 맞고 폼 한 열로 쌓인다. 빈 필수 입력은 굵은 테두리와 문구로 표시된다. 미리보기는 큰 서체(P02)를 받는 동안 비어 보여 안내 문구를 넣었다. 큰 대화상자를 아래로 스크롤하면 왼쪽(입력 계약 설명) 열이 비어 보이는 것은 고치지 않았다.

## 7. 미완료와 한계
- 미완료: Core `./harmony`(조화 기반 선택)는 연결하지 않았다. 재료 검색은 discover + resolveSelection까지다.
- 미완료: 이전 revision(0.1.0)을 정확한 ref로 여는 UI. Core API는 지원하지만 `listPresets()`는 현재 revision만 내므로 Studio는 현재 revision만 보인다.
- 미완료: 반영할 수 없는 kind(palette, type-system 등)를 문서에 적용하는 경로. Studio 문서 편집 연산이 없어 이유만 표시한다.
- 한계: 프리셋 출처는 세션 상태와 저장 기록에 있고 공유 링크(`#d=`)와 실행 취소 기록에는 실리지 않는다. 링크를 다른 브라우저에서 열면 "가져온 문서"로 열리고, 프리셋 시작 이전으로 되돌리면 이전 문서가 "프리셋 범위를 벗어남"으로 표시된다.
- 한계: content-only 판정은 콘텐츠가 프리셋 입력 제약(길이·개수) 안인지 다시 검증하지 않는다. 안내 문구에 그렇게 적었다.
- 한계: 공용 `Select`의 팝업이 모달 `<dialog>` 뒤에 깔려 눌리지 않는다(e2e에서 확인). 이번 패널은 라디오 묶음(`Segmented`)을 써서 피했고 `Select` 자체는 고치지 않았다.
- 한계: 검색 색인은 빌드 때 만들어지므로 Core를 바꾸면 Studio를 다시 빌드해야 색인과 정본이 맞는다(`resolveSelection`이 ref digest가 현재 정본과 다르면 오래된 색인으로 거부한다).
