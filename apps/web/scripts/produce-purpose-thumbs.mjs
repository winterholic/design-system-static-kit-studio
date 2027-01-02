// 시작 화면 "새 디자인 조립"의 페이지 유형 카드 그림(P4: 유형별 완성 결과)을 만든다.
// 새 HTML 을 쓰지 않는다. 조립 1단계(/studio/assemble)가 이미 쓰는 Core 조립 결과의 정적 미리보기(site/previews/*.svg)를
// 그 화면과 같은 방식(<img>)으로 찍어 작은 webp 로 줄일 뿐이다. 원본 SVG 의 digest 를 색인에 남겨 원본이 바뀌면 단위 시험이 실패하게 한다.
// 브라우저가 필요해서 개발 기계에서 돌리고 결과(specimens/purposes/)를 커밋한다. 빌드는 복사만 한다.
//
//   node apps/web/scripts/produce-purpose-thumbs.mjs          # 원본 digest 가 같으면 다시 찍지 않는다
//   node apps/web/scripts/produce-purpose-thumbs.mjs --all    # 전부 다시
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, copyFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {PURPOSES} from '../features/platform/labels.mjs';
import {previewKeyOf} from '../lib/api/preview-keys.mjs';

const web = resolve(import.meta.dirname, '..');
const site = resolve(web, '../../site/previews');
const outDir = join(web, 'specimens/purposes');
const indexPath = join(outDir, 'index.json');
const W = 1280, H = 800, OUT_W = 720, OUT_H = 450;
const rebuild = process.argv.includes('--all');
const data = JSON.parse(readFileSync(join(site, 'previews-data.json'), 'utf8'));
const previous = existsSync(indexPath) ? JSON.parse(readFileSync(indexPath, 'utf8')) : {items: {}};

const sharp = (await import('sharp')).default;
const {chromium} = await import('@playwright/test');
mkdirSync(outDir, {recursive: true});
const work = mkdtempSync(join(tmpdir(), 'studio-purpose-'));
const browser = await chromium.launch(process.env.DSK_CHROMIUM_EXECUTABLE ? {executablePath: process.env.DSK_CHROMIUM_EXECUTABLE} : {});
const page = await browser.newPage({viewport: {width: W, height: H}, deviceScaleFactor: 1});
const items = {};
for (const p of PURPOSES) {
  const key = previewKeyOf({kind: 'assemble', request: {purpose: p.id, candidates: 1}, width: W});
  const path = data.items[key]?.path;
  if (!path) throw new Error(`정적 미리보기가 없습니다: ${p.id} (조립 1단계와 같은 요청이어야 합니다)`);
  const svg = readFileSync(join(site, path.split('/').pop()));
  const svgSha256 = createHash('sha256').update(svg).digest('hex');
  const old = previous.items[p.id];
  if (!rebuild && old?.svgSha256 === svgSha256 && existsSync(join(outDir, old.src.split('/').pop()))) { items[p.id] = old; continue; }
  copyFileSync(join(site, path.split('/').pop()), join(work, 'in.svg'));
  writeFileSync(join(work, 'page.html'), `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#fff}img{display:block;width:${W}px;height:${H}px}</style><img src="in.svg" width="${W}" height="${H}">`);
  await page.goto(pathToFileURL(join(work, 'page.html')).href, {waitUntil: 'load'});
  await page.evaluate(() => document.querySelector('img').decode());
  await page.waitForTimeout(300);
  const png = await page.screenshot({clip: {x: 0, y: 0, width: W, height: H}, animations: 'disabled'});
  const webp = await sharp(png).resize(OUT_W, OUT_H, {kernel: 'lanczos3'}).webp({quality: 84, effort: 5}).toBuffer();
  const sha = createHash('sha256').update(webp).digest('hex');
  const file = `${sha.slice(0, 20)}.webp`;
  writeFileSync(join(outDir, file), webp);
  items[p.id] = {src: `/specimens/purposes/${file}`, w: OUT_W, h: OUT_H, assetSha256: sha, previewKey: key, svgSha256};
}
await browser.close();
rmSync(work, {recursive: true, force: true});
writeFileSync(indexPath, JSON.stringify({schemaVersion: '1.0.0', role: 'P4-purpose', items}, null, 1) + '\n');
const used = new Set(Object.values(items).map(it => it.src.split('/').pop()));
for (const f of readdirSync(outDir)) if (f.endsWith('.webp') && !used.has(f)) rmSync(join(outDir, f));
console.log('produce-purpose-thumbs:', Object.entries(items).map(([id, it]) => `${id} ${it.src.split('/').pop()}`).join(', '));
