import test from 'node:test';
import assert from 'node:assert/strict';
import {checkCompose, selectAndApply, defaultDiscovery} from '@winterholic/design-system-static-kit/compose';
import {selectHarmonious, MOOD_IDS} from '@winterholic/design-system-static-kit/harmony';
import * as service from '@winterholic/design-system-static-kit/service';
import {buildArgs, candidatesOf, COMPOSE_PURPOSES, describeIssue, EMPTY_FORM, MOOD_LABEL, parseTable, queryOf, whereOf} from './compose.ts';

const rows24 = Array.from({length: 24}, (_, i) => `항목 ${i + 1},${100 + i},${i % 2 ? '+3%' : '-2%'}`).join('\n');
const form = (patch = {}) => ({...EMPTY_FORM, name: '한빛', title: '월간 지출', tableTitle: '지출 내역', tableText: `항목,금액,증감\n${rows24}`, ...patch});
const label = id => COMPOSE_PURPOSES.find(p => p.id === id).label;
const run = async (f, alt = 0) => { const b = buildArgs(f, label(f.purpose)); assert.equal(b.ok, true); return {b, c: await checkCompose({...b.args, selection: 'harmonious', alt})}; };

test('purpose list and mood labels match Core', async () => {
  const c = await checkCompose({purpose: 'nope', query: 'x', content: {}});
  const allowed = c.errors.find(e => e.allowedFor === 'purpose')?.allowed;
  assert.deepEqual(COMPOSE_PURPOSES.map(p => p.id).sort(), [...allowed].sort());
  for (const m of MOOD_IDS) assert.ok(MOOD_LABEL[m], `no label for mood ${m}`);
});

test('parseTable: tab/comma, blank header, empty', () => {
  assert.deepEqual(parseTable('a\tb\n1\t2').table, {columns: ['a', 'b'], rows: [['1', '2']]});
  assert.deepEqual(parseTable('a,b\n1, 2\n\n', ' 제목 ').table, {title: '제목', columns: ['a', 'b'], rows: [['1', '2']]});
  assert.equal(parseTable('   \n').table, null);
  assert.equal(parseTable('a,,c\n1,2,3').ok, false);
});

test('buildArgs: query words, dateline default is explicit false, bad JSON is reported in place', () => {
  assert.equal(queryOf({query: '', moods: [], mode: 'any'}, '업무 대시보드'), '업무 대시보드');
  assert.equal(queryOf({query: '화면', moods: ['calm'], mode: 'dark'}, 'x'), '차분한 화면 다크');
  const b = buildArgs(form(), '업무 대시보드');
  assert.equal(b.ok, true);
  assert.equal(b.args.content.dateline, false);
  assert.equal(b.args.structure, undefined);
  assert.deepEqual(buildArgs(form({footer: '© 2026 한빛', datelineMode: 'text', dateline: '12월호', pattern: 'dashboard-grid', featured: 'first', paging: 'all'}), 'x').args.structure, {pattern: 'dashboard-grid', featured: 'first'});
  const bad = buildArgs(form({extraJson: '{oops'}), 'x');
  assert.equal(bad.ok, false);
  assert.equal(bad.problems[0].field, 'extraJson');
  assert.equal(buildArgs(form({extraJson: '[1]'}), 'x').ok, false);
});

test('blocked check becomes readable issues with one-click fixes that make it pass', async () => {
  const f = form();
  const first = await run(f);
  // 24행 표를 자동 구조로 두면 목록 맥락으로 정해져 조화 방향이 거부된다(Core 오류 그대로).
  assert.equal(first.c.verdict, 'blocked');
  const issues = first.c.errors.map(e => describeIssue(e, 'error', f));
  assert.ok(issues.every(i => i.sentence && i.where));
  const fix = issues.flatMap(i => i.fixes).find(x => x.patch.pattern);
  assert.ok(fix, 'pattern fix offered from allowed list: ' + JSON.stringify(issues.map(i => [i.where, i.allowed])));
  const fixed = form(fix.patch);
  const second = await run(fixed);
  assert.equal(second.c.verdict, 'pass', JSON.stringify(second.c.errors));
  // 20행 초과 경고에는 쪽 나눔 수정 버튼이 따른다.
  const warn = second.c.warnings.map(w => describeIssue(w, 'warning', fixed));
  const paged = warn.find(w => w.code === 'W_TABLE_PAGED');
  assert.ok(paged && paged.fixes.some(x => x.patch.paging === 'all'));
  const third = await run(form({...fix.patch, paging: 'all'}));
  assert.equal(third.c.warnings.some(w => w.code === 'W_TABLE_PAGED'), false);
  // 바닥글 기본 문구 경고 -> 바닥글 수정 버튼
  const foot = warn.find(w => w.code === 'W_FOOTER_DEFAULT');
  assert.deepEqual(foot.fixes[0].patch, {footer: '© 2026 한빛'});
});

test('where labels', () => {
  assert.equal(whereOf('$.content.table'), '표 데이터');
  assert.equal(whereOf('$structure.pattern'), '화면 구조(pattern)');
  assert.equal(whereOf('$.content.table.paging'), '표 쪽 나눔');
});

test('dateline: default band is a production meta line; the form always sends false or the user text', async () => {
  const base = {purpose: 'editorial-docs', query: '따뜻한 에디토리얼', selection: 'harmonious', structure: {pattern: 'editorial-article', shell: 'masthead'}};
  const html = async content => { const s = await selectAndApply({...base, content}); assert.equal(s.ok, true); const c = service.compileBlueprint(s.bp, {include: ['html']}); return c.value.html; };
  assert.match(await html({name: '봄호', title: '제목'}), /정적 데모 · Static Kit/);
  const mine = buildArgs({...EMPTY_FORM, purpose: 'editorial-docs', name: '봄호', title: '제목', footer: '© 2026 봄호'}, 'x').args.content;
  assert.doesNotMatch(await html(mine), /정적 데모/);
  const withText = buildArgs({...EMPTY_FORM, purpose: 'editorial-docs', name: '봄호', title: '제목', footer: '© 2026 봄호', datelineMode: 'text', dateline: '2026년 12월호'}, 'x').args.content;
  const h = await html(withText);
  assert.match(h, /2026년 12월호/);
  assert.doesNotMatch(h, /정적 데모/);
});

test('harmony candidates: 2~4 directions, each differs from the applied one in more than direction', async () => {
  const v = await selectHarmonious({discovery: defaultDiscovery(), query: '차분한 업무 대시보드', purpose: 'work-dashboard', alternatives: 3, fields: ['moods', 'reasons']});
  assert.equal(v.ok, true);
  const list = candidatesOf(v.value, 0);
  assert.ok(list.length >= 3 && list.length <= 4, `candidates ${list.length}`);
  assert.equal(new Set(list.map(c => c.direction)).size, list.length);
  assert.equal(new Set(list.map(c => [...c.moods].sort().join('|'))).size, list.length, 'mood signatures are distinct');
  for (const c of list.slice(1)) { assert.ok(c.differs.length >= 2, `${c.label} differs ${c.differs}`); assert.ok(c.why.length > 0); }
  // 기준을 다른 후보로 옮기면 그 후보는 차이가 없고 1순위가 차이로 보인다.
  const rebased = candidatesOf(v.value, 2);
  assert.deepEqual(rebased[2].differs, []);
  assert.ok(rebased[0].differs.length >= 2);
});
