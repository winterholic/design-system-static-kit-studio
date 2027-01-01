import {expect, test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as edit from '@winterholic/design-system-static-kit/edit';
import * as service from '@winterholic/design-system-static-kit/service';
import {pick} from './helpers/select.mjs';

// MPP-03: 재료 선택기는 P1 단독 실물 견본을 보이고, 고른 exact ref 가 편집·저장·내보내기 결과와 같다.
const STORAGE_KEY = 'winterholic-static-kit.studio.v1';
const manifest = JSON.parse(await readFile(new URL('../specimens/manifest.json', import.meta.url), 'utf8'));
const byRef = new Map(manifest.items.filter(i => !i.family).map(i => [i.ref, i]));

const canon = v => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(key => [key, x[key]])) : x));
const sha = text => createHash('sha256').update(text).digest('hex');

async function openEditor(page) {
  await page.goto('/studio');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/studio?template=dashboard-overview');
  await expect(page.locator('[data-phase="ready"]')).toBeVisible();
}

/** 목록을 끝까지 훑어 지연 로딩 이미지를 모두 불러온다. */
async function scrollThrough(page) {
  const options = page.getByRole('listbox').getByRole('option');
  const n = await options.count();
  for (let i = 0; i < n; i++) await options.nth(i).evaluate(node => node.scrollIntoView({block: 'center'}));
}

async function expectSpecimens(page, refOf) {
  const list = page.getByRole('listbox');
  await expect(list).toBeVisible();
  await scrollThrough(page);
  const rows = await list.getByRole('option').evaluateAll(nodes => nodes.map(n => ({value: n.dataset.value, ready: !!n.querySelector('[data-specimen="ready"]'), empty: n.querySelector('[data-specimen="empty"]')?.textContent ?? null})));
  expect(rows.length).toBeGreaterThan(0);
  // 전체 페이지 그림·라이브 렌더는 목록에 없다.
  await expect(list.locator('iframe, svg, object, canvas')).toHaveCount(0);
  for (const row of rows) {
    const item = byRef.get(refOf(row.value));
    const option = list.locator(`[role="option"][data-value="${row.value}"]`);
    if (item?.status === 'generated') {
      expect(row.ready, `${row.value}: 견본 표시`).toBe(true);
      const img = option.locator('img');
      await expect(img).toHaveAttribute('src', item.asset);
      await expect(img).toHaveAttribute('loading', 'lazy');
      await expect(img).toHaveAttribute('decoding', 'async');
      await expect.poll(() => img.evaluate(n => n.complete && n.naturalWidth > 0), {message: `${row.value} 로딩`}).toBe(true);
      const {w, h, nw, nh} = await img.evaluate(n => { const r = n.getBoundingClientRect(); return {w: r.width, h: r.height, nw: n.naturalWidth, nh: n.naturalHeight}; });
      // 비례 유지(찌그러짐 없음), 실제 CSS 크기(파일은 2배)보다 키우지 않음, 파일 크기는 manifest 의 CSS 크기의 2배.
      expect(Math.abs(w / h - nw / nh), `${row.value} 비례`).toBeLessThan(0.02);
      expect(w, `${row.value} 확대 금지`).toBeLessThanOrEqual(item.intrinsic.width + 1);
      expect([nw, nh]).toEqual([item.intrinsic.width * 2, item.intrinsic.height * 2]);
    } else {
      expect(row.ready, `${row.value}: 견본 없는 재료에 그림이 붙으면 안 된다`).toBe(false);
      expect(row.empty, `${row.value}: 정직한 빈 상태`).toContain('맥락 전용');
    }
  }
  return rows;
}

test('부품 추가 선택기: 각 부품은 자기 P1 견본(같은 ref)을 실제 크기 기준 비례로 보이고, 맥락 전용은 이유를 보인다', async ({page}) => {
  test.setTimeout(120_000);
  await openEditor(page);
  await page.getByRole('treeitem', {name: /^그리드$/}).first().click();
  const inside = page.getByRole('group', {name: '선택한 노드 안에 추가'});
  await inside.getByRole('combobox').click();
  const rows = await expectSpecimens(page, type => `component:${type}`);
  expect(rows.filter(r => r.ready).length).toBeGreaterThanOrEqual(6);
  await page.keyboard.press('Escape');
  // 페이지 루트 안에는 Layout 소유 구조 재료(section·grid·tabs 등)도 받아들여진다. 단독 견본이 없으므로 그림 대신 이유를 보인다.
  await page.getByRole('treeitem', {name: /^페이지 워크스페이스$/}).click();
  await inside.getByRole('combobox').click();
  const root = await expectSpecimens(page, type => `component:${type}`);
  expect(root.filter(r => !r.ready).map(r => r.value)).toEqual(expect.arrayContaining(['section', 'grid', 'tabs']));
  await page.keyboard.press('Escape');
});

test('부품 추가 선택기: 목록을 열어도 전체 페이지 미리보기 요청이 없다', async ({page}) => {
  await openEditor(page);
  await page.getByRole('treeitem', {name: /^그리드$/}).first().click();
  const seen = [];
  page.on('request', r => seen.push(new URL(r.url()).pathname));
  await page.getByRole('group', {name: '선택한 노드 안에 추가'}).getByRole('combobox').click();
  await scrollThrough(page);
  await page.waitForTimeout(800);
  expect(seen.filter(p => p.startsWith('/previews/') || p.startsWith('/platform/render'))).toEqual([]);
  expect(seen.filter(p => p.startsWith('/specimens/')).length).toBeGreaterThan(0);
});

test('조립 재료 교체: 컴포넌트·패밀리는 P1 견본, 다른 종류는 이름만 보이고 준비 중임을 밝힌다', async ({page}) => {
  test.setTimeout(180_000);
  await page.goto('/studio/assemble?purpose=work-dashboard&step=swap');
  for (const [id, refOf] of [['#s-component', v => `base-component:${v}`], ['#s-family', v => `family:${v}`]]) {
    await page.locator(id).click();
    const rows = await expectSpecimens(page, refOf);
    expect(rows.every(r => r.ready)).toBe(true);
    await page.keyboard.press('Escape');
  }
  const seen = [];
  page.on('request', r => seen.push(new URL(r.url()).pathname));
  for (const id of ['#s-palette', '#s-type', '#s-surface', '#s-layout']) {
    await page.locator(id).click();
    await expect(page.getByRole('listbox')).toBeVisible();
    await expect(page.getByTestId('select-list-note')).toContainText('실물 견본 준비 중');
    await expect(page.getByRole('listbox').locator('img, iframe, svg')).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
  expect(seen.filter(p => p.startsWith('/previews/') || p.startsWith('/platform/render'))).toEqual([]);
});

test('조립 방향 선택: 전체 화면 그림은 방향의 실물 견본이 아니라 적용 예시라고 밝힌다', async ({page}) => {
  await page.goto('/studio/assemble?purpose=work-dashboard&step=direction');
  await expect(page.getByTestId('direction-example-note')).toContainText('적용한 전체 화면 예시');
  await expect(page.getByTestId('direction-example-note')).toContainText('실물 견본은 준비 중');
});

test('재료 검색(exact ref): 실물 견본이 없는 종류는 준비 중으로 표시하고 ref 는 그대로 보인다', async ({page}) => {
  await openEditor(page);
  await page.getByRole('tab', {name: '디자인'}).click();
  await page.getByTestId('open-discover').click();
  await page.locator('#discover-q').fill('ledger');
  await page.getByTestId('discover-search').click();
  const row = page.locator('[data-testid="discover-results"] [data-ref="theme:ledger"]');
  await expect(row).toBeVisible();
  await expect(row.getByTestId('discover-p1-pending')).toContainText('실물 견본 준비 중');
  await expect(row).toContainText('theme:ledger');
  await expect(row.locator('img, iframe')).toHaveCount(0);
});

test('선택기에서 고른 부품은 편집·저장·HTML 내보내기 결과가 에이전트(Core 직접 호출) 결과와 정확히 같다', async ({page}) => {
  await openEditor(page);
  const grid = page.getByRole('treeitem', {name: /^그리드$/}).first();
  await grid.click();
  const path = (await grid.getAttribute('data-path')).split('.').filter(Boolean).map(Number);
  const type = 'metric';
  // 에이전트 경로: 저장 전 문서를 Core 공개 API 로 같은 자리에 같은 재료를 넣는다.
  const savedDoc = () => page.evaluate(key => { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw).doc : null; }, STORAGE_KEY);
  await expect.poll(savedDoc).not.toBeNull();
  const before = await savedDoc();
  const parentNode = path.reduce((n, i) => n.children[i], before.tree);
  const agent = edit.applyOp(before, 'insertNode', {parent: path, node: structuredClone(edit.partExample(type, before.catalogVersion)), index: parentNode.children.length});
  expect(agent.ok).toBe(true);
  // 사람 경로: 선택기(견본 목록)에서 고르고 "안에 추가".
  const inside = page.getByRole('group', {name: '선택한 노드 안에 추가'});
  await pick(page, inside.getByRole('combobox'), type);
  await inside.getByRole('button').first().click();
  await expect(page.getByTestId('op-error')).toHaveCount(0);
  await expect.poll(async () => canon(await savedDoc())).toBe(canon(agent.doc));
  // 저장본을 새로고침으로 복원해도 같다.
  await page.reload();
  await expect(page.locator('[data-phase="ready"]')).toBeVisible();
  expect(canon(await savedDoc())).toBe(canon(agent.doc));
  // HTML 내보내기는 Core 컴파일 결과 그대로.
  const pending = page.waitForEvent('download');
  await page.getByRole('button', {name: 'HTML 내보내기'}).click();
  const html = await readFile(await (await pending).path(), 'utf8');
  const compiled = service.compileBlueprint(agent.doc, {include: ['html']});
  expect(compiled.ok).toBe(true);
  expect(sha(html)).toBe(sha(compiled.value.html));
});
