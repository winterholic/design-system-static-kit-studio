import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {PURPOSES} from '../platform/labels.mjs';
import {previewKeyOf} from '../../lib/api/preview-keys.mjs';

const web = join(import.meta.dirname, '../..');
const index = JSON.parse(readFileSync(join(web, 'specimens/purposes/index.json'), 'utf8'));
const previews = join(web, '../../site/previews');
const data = JSON.parse(readFileSync(join(previews, 'previews-data.json'), 'utf8'));
const sha = b => createHash('sha256').update(b).digest('hex');

test('페이지 유형 4개 모두 완성 결과 그림이 있고 파일이 색인의 digest 와 같다', () => {
  assert.deepEqual(Object.keys(index.items).sort(), PURPOSES.map(p => p.id).sort());
  for (const [id, it] of Object.entries(index.items)) {
    const file = join(web, 'specimens/purposes', it.src.split('/').pop());
    assert.ok(existsSync(file), `${id} 자산 없음`);
    const bytes = readFileSync(file);
    assert.equal(sha(bytes), it.assetSha256, `${id} 자산이 색인과 다름`);
    assert.equal(it.src, `/specimens/purposes/${it.assetSha256.slice(0, 20)}.webp`);
    assert.equal(it.w / it.h, 1280 / 800, `${id} 비율을 유지한다(1280x800 조립 결과)`);
    assert.ok(bytes.length < 40_000, `${id} 목록용 그림이 ${bytes.length} B: 너무 크다`);
  }
});

test('그림의 출처는 조립 1단계가 쓰는 Core 조립 결과(같은 요청 키)의 정적 미리보기이고, 원본이 바뀌지 않았다', () => {
  for (const [id, it] of Object.entries(index.items)) {
    const key = previewKeyOf({kind: 'assemble', request: {purpose: id, candidates: 1}, width: 1280});
    assert.equal(it.previewKey, key, `${id} 요청 키가 조립 1단계와 다름`);
    const src = data.items[key];
    assert.ok(src, `${id} 정적 미리보기 없음`);
    assert.deepEqual([src.width, src.height], [1280, 800], `${id} 미리보기 크기`);
    const svg = readFileSync(join(previews, src.path.split('/').pop()));
    assert.equal(sha(svg), it.svgSha256, `${id} 원본 미리보기가 바뀌었다 — node apps/web/scripts/produce-purpose-thumbs.mjs`);
  }
});
