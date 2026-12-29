import test from 'node:test';
import assert from 'node:assert/strict';
import {LRUCache, StudioCompileManager} from './compiler.ts';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = html => ({ok: true, html, warnings: []});
const make = (debounceMs = 30) => {
  const calls = [];
  const m = new StudioCompileManager(null, {debounceMs, engineVersion: 't', cache: new LRUCache(50), compile: (doc, scheme) => { calls.push(doc.n); return ok(`<p>${doc.n}</p>`); }});
  return {m, calls};
};

test('첫 예약은 디바운스를 기다리지 않고 바로 컴파일한다', async () => {
  const {m, calls} = make(200);
  const got = [];
  m.schedule({n: 1}, 'document', r => got.push(r));
  await sleep(20);
  assert.deepEqual(calls, [1]);
  assert.equal(got.length, 1);
});

test('첫 예약 이후의 편집은 디바운스되고, 연속 입력은 마지막 문서 한 번만 컴파일한다(50회)', async () => {
  const {m, calls} = make(30);
  const got = [];
  m.schedule({n: 0}, 'document', r => got.push(r)); // 첫 예약
  await sleep(10);
  for (let i = 1; i <= 50; i++) m.schedule({n: i}, 'document', r => got.push(r));
  await sleep(10);
  assert.deepEqual(calls, [0], '디바운스 시간 안에는 새 컴파일이 없다');
  await sleep(60);
  assert.deepEqual(calls, [0, 50]);
  assert.equal(got.length, 2);
  assert.equal(got.at(-1).html, '<p>50</p>');
});

test('cancel 한 요청의 응답은 전달하지 않고, 같은 입력은 캐시를 재사용한다', async () => {
  const {m, calls} = make(10);
  const got = [];
  m.schedule({n: 1}, 'document', r => got.push(['a', r]));
  m.cancel();
  await sleep(30);
  assert.equal(got.length, 0);
  m.schedule({n: 1}, 'document', (r, meta) => got.push(['b', meta.fromCache]));
  await sleep(40);
  assert.deepEqual(got, [['b', true]], '첫 예약이 컴파일해 둔 결과를 캐시에서 쓴다');
  assert.deepEqual(calls, [1]);
});
