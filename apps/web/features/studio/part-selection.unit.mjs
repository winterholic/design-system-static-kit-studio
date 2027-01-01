import test, {before} from 'node:test';
import assert from 'node:assert/strict';
import * as sp from '@winterholic/design-system-static-kit/specimens';
import {loadCore} from './core.ts';
import {perform, DEFAULT_TEMPLATE} from './model.ts';
import {canonicalJson, sha256Hex} from './compiler.ts';
import {htmlText, jsonText} from './export.ts';
import {parseSaved, SCHEMA_VERSION} from './storage.ts';
import {decodeShare, encodeShare} from './share.ts';
import {partRef, specimenState} from './specimen-index.mjs';
import index from '../../specimens/index.json' with {type: 'json'};

// 선택기에서 고른 재료의 exact ref(component:<type>)가 편집·컴파일·저장·내보내기·공유 결과까지 같은지,
// 그리고 사람(Studio 리듀서 경로)과 에이전트(Core 공개 연산 직접 호출)가 같은 재료를 고르면 같은 결과인지 확인한다.
let core;
before(async () => { core = await loadCore(); });

const start = () => {
  const r = core.edit.applyOp(null, 'resetDocument', {template: DEFAULT_TEMPLATE, discard: true});
  assert.equal(r.ok, true);
  return r.doc;
};
const childrenAt = (doc, path) => path.reduce((n, i) => n.children[i], doc.tree).children;

/** StructurePanel 의 AddNode 와 같은 질의: 선택 노드 안/뒤에 Core 가 받는 부품. */
function placements(doc) {
  const out = [];
  const seen = new Set();
  const paths = [[], [0], [1], [2]];
  for (const selection of paths) {
    let p; try { p = core.edit.addPlacements(doc, selection); } catch { continue; }
    for (const where of ['inside', 'after']) {
      if (where === 'after' && !selection.length) continue;
      for (const part of p[where].accepted) if (!seen.has(part.type)) { seen.add(part.type); out.push({type: part.type, where, selection}); }
    }
  }
  return out;
}

/** 사람 경로: StructurePanel.add → api.edit({kind:'insert'}) → model.perform. */
function human(doc, {type, where, selection}) {
  const node = core.edit.partExample(type, doc.catalogVersion);
  const parent = where === 'inside' ? selection : selection.slice(0, -1);
  const index = where === 'inside' ? undefined : selection.at(-1) + 1;
  const out = perform({doc, origin: null, picked: {}, selection}, {kind: 'insert', parent, node, ...(index === undefined ? {} : {index})});
  return {res: out.res, parent, node};
}
/** 에이전트 경로: Core 공개 API 만. partExample 로 예제 노드를 받아 insertNode 연산을 직접 부른다. */
function agent(doc, {type, where, selection}) {
  const node = core.edit.partExample(type, doc.catalogVersion);
  const parent = where === 'inside' ? selection : selection.slice(0, -1);
  const index = where === 'inside' ? childrenAt(doc, parent).length : selection.at(-1) + 1;
  return {res: core.edit.applyOp(doc, 'insertNode', {parent, node: structuredClone(node), index}), parent, index};
}

test('선택기가 노출하는 부품이 충분히 많고 모두 견본 상태(ready 또는 맥락 전용)를 가진다', () => {
  const list = placements(start());
  assert.ok(list.length >= 30, `후보 ${list.length}개`);
  for (const {type} of list) assert.notEqual(specimenState(index, partRef(type)).state, 'missing', type);
});

test('사람과 에이전트가 같은 부품을 고르면 문서·컴파일·저장·내보내기·공유가 모두 같다', async () => {
  const base = start();
  const list = placements(base);
  const tally = {checked: 0, contextual: 0};
  for (const pick of list) {
    const h = human(base, pick), a = agent(base, pick);
    assert.equal(h.res.ok, true, `${pick.type} human: ${JSON.stringify(h.res.errors)}`);
    assert.equal(a.res.ok, true, `${pick.type} agent: ${JSON.stringify(a.res.errors)}`);
    // 편집: 같은 문서, 고른 exact ref 의 노드가 기대한 자리에 그대로 들어갔다.
    assert.equal(canonicalJson(h.res.doc), canonicalJson(a.res.doc), `${pick.type}: 편집 결과 불일치`);
    const at = childrenAt(h.res.doc, h.parent);
    const inserted = at[pick.where === 'inside' ? at.length - 1 : pick.selection.at(-1) + 1];
    assert.equal(inserted.type, pick.type);
    assert.equal(partRef(inserted.type), partRef(pick.type));
    // 컴파일: 같은 HTML, 같은 digest.
    const ch = core.service.compileBlueprint(h.res.doc, {include: ['html']}), ca = core.service.compileBlueprint(a.res.doc, {include: ['html']});
    assert.equal(ch.ok, true, `${pick.type} compile`);
    assert.equal(sha256Hex(ch.value.html), sha256Hex(ca.value.html), `${pick.type}: 컴파일 불일치`);
    // 내보내기: JSON 은 문서 그대로, HTML 은 컴파일 결과 그대로.
    assert.deepEqual(JSON.parse(jsonText(h.res.doc)), h.res.doc);
    const exported = htmlText(core, h.res.doc);
    assert.equal(exported.ok, true);
    assert.equal(sha256Hex(exported.html), sha256Hex(ch.value.html), `${pick.type}: HTML 내보내기 != 컴파일`);
    // 저장: 직렬화 후 다시 읽어도 같은 문서, 선택 위치까지 같다.
    const saved = JSON.parse(JSON.stringify({schema: SCHEMA_VERSION, savedAt: '2027-01-02T00:00:00.000Z', doc: h.res.doc, origin: null, picked: {}, selection: [...h.parent, at.indexOf(inserted)], modified: true}));
    const parsed = parseSaved(saved);
    assert.equal('error' in parsed, false);
    assert.equal(canonicalJson(parsed.doc), canonicalJson(h.res.doc));
    // 다시 열면(importBlueprint) Core 가 같은 문서로 받아들인다.
    const reopened = core.edit.applyOp(null, 'importBlueprint', {blueprint: parsed.doc, discard: true});
    assert.equal(reopened.ok, true, `${pick.type}: 저장본 재검증 실패`);
    assert.equal(canonicalJson(reopened.doc), canonicalJson(h.res.doc));
    // 공유 링크 왕복.
    const token = await encodeShare({v: 1, doc: h.res.doc, origin: null, picked: {}, modified: true});
    assert.equal(token.ok, true);
    const back = await decodeShare(token.token);
    assert.equal(back.ok, true);
    assert.equal(canonicalJson(back.payload.doc), canonicalJson(h.res.doc));
    tally.checked++;
    if (specimenState(index, partRef(pick.type)).state === 'contextual') tally.contextual++;
  }
  assert.ok(tally.checked >= 30);
  console.log(`part-selection: ${tally.checked}개 부품 사람=에이전트 일치 (맥락 전용 ${tally.contextual})`);
});

test('견본이 보여 주는 노드와 삽입되는 노드: 같은 ref 이고, 내용이 다른 재료는 알려진 예외 목록과 정확히 같다', () => {
  const doc = start();
  const differs = [];
  for (const {type} of placements(doc)) {
    const src = sp.specimenSource(partRef(type));
    if (!src.ok) continue; // 맥락 전용은 단독 견본이 없다
    const bp = src.value.request.blueprint;
    if (!bp) { differs.push(`${type}:alias`); continue; } // -control 노드는 기반 컴포넌트 계약의 같은 재료(assembleComponentContext)로 그린다
    const shown = type === 'page-header' ? bp.tree.children[0] : bp.tree.children.at(-1);
    if (canonicalJson(shown) !== canonicalJson(core.edit.partExample(type, bp.catalogVersion))) differs.push(`${type}:content`);
  }
  // 새 차이가 생기면 여기서 멈춘다. actions: Core 견본만 3버튼 보강 예제(NODE_FIXTURES)를 쓰고 partExample 은 1버튼이다(Core 요청으로 기록).
  console.log('part-selection: 견본 내용 ≠ 삽입 예제 =', JSON.stringify(differs));
  assert.deepEqual(differs.filter(d => d.endsWith(':content')).sort(), ['actions:content']);
});
