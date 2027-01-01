// 견본 생산 대상: Studio 선택기가 보여 주는 Components 소유 재료. Core 서비스를 불러오므로 브라우저 번들에 넣지 않는다(빌드·생산 스크립트 전용).
import * as service from '@winterholic/design-system-static-kit/service';
import {partRef} from './specimen-index.mjs';

const all = kind => { const out = []; let cursor; do { const r = service.listPlatformMaterials({kind, limit: 200, ...(cursor ? {cursor} : {})}).value; out.push(...r.items.map(x => x.id)); cursor = r.nextCursor; } while (cursor); return out; };

/** 부품 추가 선택기가 다루는 노드 종류. Studio catalog.ts 와 같은 조회(2.6.0 components)에서 루트 `page`(추가 불가)를 뺀다. */
export function partTypes() {
  const out = []; let cursor;
  do {
    const r = service.listCatalog({kind: 'components', filter: {catalogVersion: '2.6.0'}, fields: ['type'], limit: 200, ...(cursor ? {cursor} : {})});
    if (!r.ok) throw new Error('listCatalog 실패: ' + r.errors.map(e => e.message).join(' '));
    out.push(...r.value.items.map(x => x.type)); cursor = r.value.nextCursor;
  } while (cursor);
  return out.filter(t => t !== 'page');
}

export function specimenJobs() {
  return [
    ...partTypes().map(t => ({ref: partRef(t), family: null})),
    ...all('base-component').map(id => ({ref: id, family: null})),
    ...all('family').map(id => ({ref: id, family: null})),
  ];
}
