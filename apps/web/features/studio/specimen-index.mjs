// 선택기가 쓰는 P1 견본 색인. 순수 함수만 둔다(브라우저·빌드·시험이 같은 구현을 쓴다. Core 를 불러오지 않는다).
// 견본 파일과 manifest 는 scripts/produce-specimens.mjs 가 만들고 커밋한다(Core 2.2.0 ./specimens 정본 렌더).

export const partRef = type => `component:${type}`;
export const baseComponentRef = value => `base-component:${value}`;
export const familyRef = value => `family:${value}`;

/** manifest 전체에서 화면이 쓰는 것만 남긴다: 표시 크기(CSS px), 파일, 맥락 전용 이유. */
export function buildSpecimenIndex(manifest) {
  const items = {}, unsupported = {};
  for (const it of manifest.items) {
    if (it.family) continue; // 패밀리별 목적 견본은 Studio 선택기에 쓰이지 않는다.
    if (it.status === 'generated') items[it.ref] = {src: it.asset, w: it.intrinsic.width, h: it.intrinsic.height, display: it.display};
    else unsupported[it.ref] = {status: it.status, reason: it.reason ?? ''};
  }
  return {schemaVersion: manifest.schemaVersion, rulesRevision: manifest.rulesRevision, items, unsupported};
}

/**
 * ref 하나의 표시 상태.
 *  - ready: 독립 실물 견본이 있다.
 *  - contextual: Core 가 단독 선택 단위가 아니라고 밝힌 재료(부모 안에서만 뜻이 있다). 이유를 그대로 보인다.
 *  - missing: 색인에 없다. 빌드가 막아야 하는 상태이므로 화면은 P3/P4 그림으로 대신하지 않고 이름만 둔다.
 */
export function specimenState(index, ref) {
  const hit = index?.items?.[ref];
  if (hit) return {state: 'ready', ...hit};
  const no = index?.unsupported?.[ref];
  if (no && /맥락\(P3\) 전용/.test(no.reason)) return {state: 'contextual', reason: no.reason.split(': ').pop()};
  return {state: 'missing'};
}

/** 선택기 kind 별로 P1 을 누가 만드는지. 아직 만들지 않은 종류는 정직한 빈 상태(이름·역할 + 준비 중)로 둔다. */
export const P1_STATUS = Object.freeze({
  'component': {ready: true, owner: 'Components'},
  'base-component': {ready: true, owner: 'Components'},
  'family': {ready: true, owner: 'Components'},
  'palette': {ready: false, owner: 'Color'},
  'subtoken-set': {ready: false, owner: 'Color'},
  'type-system': {ready: false, owner: 'Typography'},
  'type-preset': {ready: false, owner: 'Typography'},
  'layout': {ready: false, owner: 'Layout'},
  'style-context': {ready: false, owner: 'Explore'},
  'theme': {ready: false, owner: 'Explore'},
  'axis-value': {ready: false, owner: 'Explore'},
  'surface': {ready: false, owner: 'Foundations'},
  'motion': {ready: false, owner: 'Foundations'},
  'background': {ready: false, owner: 'Foundations'},
  'media': {ready: false, owner: 'Foundations'},
  'state-pattern': {ready: false, owner: 'Components'},
  'spacing': {ready: false, owner: 'Foundations'},
  'icon': {ready: false, owner: 'Foundations'},
});
