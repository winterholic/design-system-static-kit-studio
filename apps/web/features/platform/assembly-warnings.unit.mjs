import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assembleDesign} from '@winterholic/design-system-static-kit/service';
import {visibleWarnings} from './assembly-warnings.mjs';

test('blocked-combination notes and info entries are not raised as warnings', () => {
  const info = {code: 'P_PAGE_INVALID', path: '$blocked', message: '조합 palette:a: CHART_SHAPE', severity: 'info'};
  assert.deepEqual(visibleWarnings([{items: [info, {...info, severity: undefined}, {code: 'X', path: '$.a', message: 'm', severity: 'info'}]}]), []);
});

test('identical warnings collapse once and remember which candidates raised them', () => {
  const w = {code: 'SLOP_COPY', path: '$.tree.children[0]', message: '자리표시 문구가 남아 있습니다.', hint: '실제 문구로 바꾸세요.'};
  const out = visibleWarnings([{items: [w]}, {from: '후보 1', items: [w]}, {from: '후보 2', items: [w, {code: 'OTHER', message: '다른 경고', severity: 'warning'}]}]);
  assert.equal(out.length, 2);
  assert.deepEqual(out[0].from, ['후보 1', '후보 2']);
  assert.equal(out[0].hint, '실제 문구로 바꾸세요.');
  assert.equal(out[1].severity, 'warning');
});

test('missing or malformed warning lists are ignored', () => {
  assert.deepEqual(visibleWarnings([{items: undefined}, {items: null}, {items: [null, {code: 'NO_MESSAGE'}]}]), []);
});

test('a real Core assemble result without anti-slop findings raises nothing and one with blocked combinations stays quiet', () => {
  const ok = assembleDesign({purpose: 'saas-landing', candidates: 2});
  assert.equal(ok.ok, true);
  assert.deepEqual(visibleWarnings([{items: ok.warnings}, ...ok.value.candidates.map(c => ({items: c.warnings}))]), []);
  const blocked = assembleDesign({purpose: 'work-dashboard', candidates: 1, content: {charts: [{preset: 'chart-preset:erp-quarterly-revenue', title: 't', caption: 'c', unit: 'u', categories: ['a', 'b'], series: [{name: 's', values: [1, 2]}]}]}});
  assert.deepEqual(visibleWarnings([{items: blocked.warnings}]).filter(w => w.path === '$blocked'), []);
});
