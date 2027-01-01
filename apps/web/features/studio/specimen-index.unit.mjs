import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import * as sp from '@winterholic/design-system-static-kit/specimens';
import {baseComponentRef, buildSpecimenIndex, familyRef, P1_STATUS, partRef, specimenState} from './specimen-index.mjs';
import {partTypes, specimenJobs} from './specimen-jobs.mjs';
import {specimenSize, SPECIMEN_MAX} from '../../ui/select-layout.mjs';

const web = join(import.meta.dirname, '../..');
const manifest = JSON.parse(readFileSync(join(web, 'specimens/manifest.json'), 'utf8'));
const committedIndex = JSON.parse(readFileSync(join(web, 'specimens/index.json'), 'utf8'));
const jobs = specimenJobs();

test('선택기가 고르는 모든 재료는 같은 ref 의 독립 견본이 있거나 맥락 전용 이유가 있다(P3/P4 대체 없음)', () => {
  assert.ok(jobs.length >= 80, `재료 ${jobs.length}개`);
  const by = {ready: 0, contextual: 0};
  for (const {ref} of jobs) {
    const st = specimenState(committedIndex, ref);
    assert.notEqual(st.state, 'missing', `${ref} 견본 없음 — node apps/web/scripts/produce-specimens.mjs`);
    by[st.state]++;
  }
  assert.equal(by.ready + by.contextual, jobs.length);
  assert.equal(by.contextual, 13, '맥락 전용은 Core 가 밝힌 13개');
});

test('manifest 는 Core 검사를 통과하고, 노출 ref 가 전부 들어 있으며, 실패 항목이 없다', () => {
  assert.deepEqual(sp.validateSpecimenManifest(manifest, {refs: jobs.map(j => j.ref)}), []);
  assert.equal(manifest.rulesRevision, sp.SPECIMEN_RULES_REVISION);
  assert.equal(manifest.items.filter(i => i.status === 'failed').length, 0);
});

test('커밋된 색인은 manifest 에서 그대로 만든 것이다(표시에 쓰는 값이 자산과 어긋나지 않는다)', () => {
  assert.deepEqual(buildSpecimenIndex(manifest), committedIndex);
});

test('견본의 입력 digest 는 지금 고정된 Core 2.2.0 의 정본 렌더와 같다(Core 가 바뀌면 다시 생산하라고 실패한다)', () => {
  for (const it of manifest.items.filter(i => i.status === 'generated')) {
    const src = sp.specimenSource(it.ref);
    assert.equal(src.ok, true, it.ref);
    assert.equal(src.value.inputDigest, it.inputDigest, `${it.ref}: 입력이 바뀌었습니다`);
    assert.equal(src.value.plan.role, 'P1');
  }
});

test('맥락 전용 표시는 Core 정본 렌더가 CONTEXTUAL_ONLY 로 거부한 재료와 정확히 일치한다', () => {
  for (const {ref} of jobs) {
    const src = sp.specimenSource(ref);
    const st = specimenState(committedIndex, ref);
    assert.equal(st.state === 'contextual', !src.ok && src.errors[0].code === 'CONTEXTUAL_ONLY', ref);
    if (!src.ok) assert.equal(st.state, 'contextual', `${ref}: ${src.errors[0].message}`);
  }
});

test('ref 규칙: 부품은 component:<type>, 기반 컴포넌트·패밀리는 Core 재료 id 그대로', () => {
  assert.equal(partRef('hero'), 'component:hero');
  assert.equal(baseComponentRef('button-control'), 'base-component:button-control');
  assert.equal(familyRef('soft'), 'family:soft');
  assert.equal(partTypes().includes('page'), false, '루트 page 는 추가 대상이 아니다');
  assert.ok(jobs.some(j => j.ref === 'base-component:button-control') && jobs.some(j => j.ref === 'family:soft'));
});

test('아직 P1 이 없는 종류는 준비 중으로 표시되고 Components 소유 종류만 준비됨으로 표시된다', () => {
  for (const kind of ['component', 'base-component', 'family']) assert.equal(P1_STATUS[kind].ready, true, kind);
  for (const kind of ['palette', 'type-system', 'layout', 'style-context', 'surface', 'icon']) assert.equal(P1_STATUS[kind].ready, false, kind);
  assert.equal(specimenState(committedIndex, 'palette:static-kit').state, 'missing', '다른 도메인 재료를 Components 견본으로 대신하지 않는다');
});

test('표시 크기는 비례를 유지하고 상한 안에서만 줄인다', () => {
  for (const [ref, it] of Object.entries(committedIndex.items)) {
    const {width, aspect} = specimenSize(it.w, it.h);
    assert.ok(width <= Math.max(it.w, 1) && width <= SPECIMEN_MAX.w + 1, ref);
    const h = width * it.h / it.w;
    assert.ok(h <= SPECIMEN_MAX.h + 1, `${ref} 높이 ${h}`);
    assert.equal(aspect, `${it.w} / ${it.h}`);
    if (it.w <= SPECIMEN_MAX.w && it.h <= SPECIMEN_MAX.h) assert.equal(width, it.w, `${ref}: 작은 재료는 실제 크기`);
  }
});
