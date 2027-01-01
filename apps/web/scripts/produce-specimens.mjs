// Studio 재료 선택기용 P1 견본 생산(MATERIAL-SYSTEM-V2 §10.4, Core ADR v2-0023).
// Components 와 같은 Core 릴리스의 정본 렌더(specimenSource)를 같은 방법으로 찍는다. 다른 앱 운영 자산을 런타임에 참조하지 않기 위해 Studio 가 필요한 재료만 직접 생산한다.
// 브라우저가 필요해서 Vercel 빌드가 아니라 개발 기계에서 돌리고, 결과(specimens/)를 커밋한다. 빌드는 복사·검사만 한다.
// 같은 입력 digest 의 자산은 다시 찍지 않는다(증분). 실패는 숨기지 않고 manifest 에 status 로 남긴다.
//
//   node apps/web/scripts/produce-specimens.mjs          # 바뀐 것만
//   node apps/web/scripts/produce-specimens.mjs --all    # 전부 다시
//   node apps/web/scripts/produce-specimens.mjs --check  # 생산하지 않고 필요한 ref 와 manifest 만 대조
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync} from 'node:fs';
import {join, resolve} from 'node:path';
import * as sp from '@winterholic/design-system-static-kit/specimens';
import {specimenJobs} from '../features/studio/specimen-jobs.mjs';
import {buildSpecimenIndex} from '../features/studio/specimen-index.mjs';

const web = resolve(import.meta.dirname, '..');
const outDir = join(web, 'specimens');
const manifestPath = join(outDir, 'manifest.json');
const args = process.argv.slice(2);
const rebuild = args.includes('--all');
const list = specimenJobs();
const keyOf = j => `${j.ref}|${j.family ?? ''}|light|`;
const previous = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {items: []};

if (args.includes('--check')) {
  const have = new Set(previous.items.map(it => it.ref));
  const missing = list.filter(j => !have.has(j.ref)).map(j => j.ref);
  console.log(`produce-specimens --check: ${list.length} refs, missing ${missing.length}`, missing.slice(0, 10).join(', '));
  process.exit(missing.length ? 1 : 0);
}

let sharp, chromium;
try { sharp = (await import('sharp')).default; } catch { throw new Error('sharp 가 없습니다(next 의 선택 의존성). npm ci 후 다시 실행하세요.'); }
({chromium} = await import('@playwright/test'));

const reuse = new Map(previous.items.map(it => [`${it.ref}|${it.family ?? ''}|${it.mode ?? ''}|${it.state ?? ''}`, it]));
mkdirSync(outDir, {recursive: true});
const browser = await chromium.launch(process.env.DSK_CHROMIUM_EXECUTABLE ? {executablePath: process.env.DSK_CHROMIUM_EXECUTABLE} : {});
const page = await browser.newPage({deviceScaleFactor: 2});
const items = [];
const counts = {generated: 0, reused: 0, unsupported: 0, failed: 0};

for (const [i, job] of list.entries()) {
  const src = sp.specimenSource(job.ref, job.family ? {family: job.family} : {});
  if (!src.ok) {
    // 맥락 전용 노드(부모 안에서만 뜻이 있는 자식, Layout 소유 구조)는 결함이 아니라 미지원이다. 그 밖의 거부는 실패로 남긴다.
    const status = ['CONTEXTUAL_ONLY', 'UNSUPPORTED'].includes(src.errors[0].code) ? 'unsupported' : 'failed';
    counts[status]++;
    items.push({ref: job.ref, role: 'P1', family: job.family, mode: 'light', status, rulesRevision: sp.SPECIMEN_RULES_REVISION, reason: src.errors[0].message});
    continue;
  }
  const {plan, html, inputDigest} = src.value;
  const old = reuse.get(keyOf(job));
  if (!rebuild && old?.status === 'generated' && old.rulesRevision === sp.SPECIMEN_RULES_REVISION && old.inputDigest === inputDigest && existsSync(join(outDir, old.asset.split('/').pop()))) { items.push(old); counts.reused++; continue; }
  try {
    await page.setViewportSize({width: plan.viewportWidth, height: plan.minHeight || 900});
    await page.setContent(html, {waitUntil: 'load'});
    const m = await page.evaluate(`(${sp.SPECIMEN_ISOLATE_SOURCE})(${JSON.stringify(plan)})`);
    if (!m.ok) throw new Error(m.reason);
    if (m.capture !== 'viewport') await page.setViewportSize({width: Math.max(m.page.width, plan.viewportWidth), height: Math.max(900, m.page.height, m.bounds.y + m.bounds.height)});
    const png = await page.screenshot({clip: m.bounds, animations: 'disabled'});
    const webp = await sharp(png).webp({quality: 86, effort: 5}).toBuffer();
    const sha = createHash('sha256').update(webp).digest('hex');
    const file = `${sha.slice(0, 20)}.webp`;
    writeFileSync(join(outDir, file), webp);
    items.push({ref: job.ref, role: 'P1', sizingPolicy: plan.sizingPolicy, display: plan.display, family: job.family, mode: 'light', state: undefined,
      subjectBounds: {width: m.subject.width, height: m.subject.height}, intrinsic: {width: m.bounds.width, height: m.bounds.height}, safeInset: plan.safeInset,
      asset: `/specimens/${file}`, assetSha256: sha, inputDigest, rulesRevision: sp.SPECIMEN_RULES_REVISION, status: 'generated'});
    counts.generated++;
  } catch (error) {
    counts.failed++;
    items.push({ref: job.ref, role: 'P1', family: job.family, mode: 'light', status: 'failed', rulesRevision: sp.SPECIMEN_RULES_REVISION, reason: String(error.message ?? error).slice(0, 300)});
  }
  if ((i + 1) % 20 === 0) console.log(`produce-specimens: ${i + 1}/${list.length}`, JSON.stringify(counts));
}
await browser.close();

const clean = it => Object.fromEntries(Object.entries(it).filter(([, v]) => v !== undefined && v !== null));
const merged = items.map(clean).sort((a, b) => keyOf(a).localeCompare(keyOf(b)));
const manifest = {schemaVersion: sp.SPECIMEN_SCHEMA_VERSION, rulesRevision: sp.SPECIMEN_RULES_REVISION, items: merged};
writeFileSync(manifestPath, JSON.stringify(manifest, null, 1) + '\n');
// 선택기가 브라우저로 받는 작은 색인. manifest 전체(경계·digest)는 빌드가 검사하고 화면은 표시에 필요한 것만 받는다.
writeFileSync(join(outDir, 'index.json'), JSON.stringify(buildSpecimenIndex(manifest)) + '\n');
// 더 이상 어느 항목도 가리키지 않는 자산은 지운다(커밋 크기 유지).
const used = new Set(merged.filter(it => it.asset).map(it => it.asset.split('/').pop()));
for (const f of readdirSync(outDir)) if (f.endsWith('.webp') && !used.has(f)) rmSync(join(outDir, f));
console.log('produce-specimens: done', JSON.stringify(counts));
if (counts.failed) process.exitCode = 1;
