// 프리셋으로 시작 경로(B8). Core 프리셋 API 의 실제 데모 fixture 를 "사용자가 직접 입력한 값"으로 쓰되, 앱의 데모 버튼은 쓰지 않는다.
import {expect, test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {inspectPreset, listPresets} from '@winterholic/design-system-static-kit/presets';
import {pick} from './helpers/select.mjs';

const STORAGE_KEY = 'winterholic-static-kit.studio.v1';

// revision 은 Core 가 정한다(Core 교체로 0.2.0 → 0.4.0). 기대값을 적어 두지 않고 Core 목록에서 읽는다.
const presetLabel = id => { const r = listPresets().value.presets.find(p => p.ref.id === id).ref; return `${r.id}@${r.revision}`; };

function demoInputs(id) {
  const ref = listPresets().value.presets.find(p => p.ref.id === id).ref;
  return inspectPreset(ref, {fields: ['manifest']}).value.manifest.fixtures.demo;
}

/** 값을 폼 칸(data-field 경로)에 채운다. 배열은 "추가"로 칸을 늘린다. enum 은 라디오 묶음이라 클릭한다. */
async function fill(page, path, value) {
  if (typeof value === 'string') {
    const el = page.locator(`[data-field="${path}"]`);
    if (await el.evaluate(n => n.tagName === 'DIV')) { await el.getByRole('radio', {name: value, exact: true}).click(); return; }
    await el.fill(value);
    return;
  }
  if (Array.isArray(value)) {
    const group = page.locator(`fieldset[data-field="${path}"]`);
    for (let i = 0; i < value.length; i++) {
      await group.locator(':scope > button').click();
      await fill(page, `${path}[${i}]`, value[i]);
    }
    return;
  }
  for (const [k, v] of Object.entries(value)) { await fill(page, `${path}.${k}`, v); }
}

async function openPanel(page) {
  await page.goto('/studio');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('section[aria-labelledby="document-start-title"]').getByRole('button', {name: '프리셋으로 시작'}).click();
  await expect(page.getByTestId('preset-list')).toBeVisible();
}

test('프리셋 목록은 승인 상태를 Core 그대로 보이고 승인됨으로 표기하지 않는다', async ({page}) => {
  await openPanel(page);
  const cards = page.locator('[data-preset]');
  await expect(cards).toHaveCount(2);
  await expect(page.getByTestId('preset-status')).toHaveText(['기술 검증 통과(technical-pass)', '기술 검증 통과(technical-pass)']);
  const text = await page.getByTestId('preset-list').innerText();
  expect(text).toContain('사람의 시각 검수 대기(pending-human)');
  expect(text).not.toContain('승인됨');
  await expect(page.getByTestId('preset-review-note')).toContainText('승인된 프리셋이 아닙니다');
});

test('P01: inspect → 누락 오류 → 길이 오류 → 올바른 입력 → assemble → 열기 → 저장·복원 → 범위 판정 → export', async ({page}) => {
  const demo = demoInputs('preset.operational-workspace');
  await openPanel(page);
  await page.locator('[data-preset="preset.operational-workspace"]').getByRole('button', {name: '입력 계약 보기'}).click();
  await expect(page.getByTestId('preset-title')).toContainText('Operational Workspace');
  await expect(page.getByTestId('preset-fixed')).toContainText('ledger');
  await expect(page.getByTestId('preset-scope')).toContainText('항목 2~8개');
  // 빈 입력: Core 진단이 그대로 나오고 샘플로 채워지지 않는다.
  await page.getByTestId('preset-assemble').click();
  await expect(page.getByTestId('preset-errors')).toContainText('PRESET_INPUT_REQUIRED');
  await expect(page.getByTestId('preset-errors')).toContainText('필수 입력 "appName"');
  await expect(page.getByTestId('preset-result')).toHaveCount(0);
  await expect(page.getByTestId('preset-open')).toBeDisabled();
  // 일부만 입력: 21자 이름은 거부(자르지 않음), 다른 필수 입력 누락도 계속 보인다.
  await page.locator('[data-field="appName"]').fill('가'.repeat(21));
  await expect(page.getByTestId('preset-errors')).toContainText('PRESET_INPUT_INVALID');
  await expect(page.getByTestId('preset-errors')).toContainText('21자로 최대 20자를 넘습니다');
  await expect(page.getByTestId('preset-errors')).toContainText('PRESET_INPUT_REQUIRED');
  // 올바른 입력
  const mine = {...demo, appName: '골목길 허브'};
  for (const [k, v] of Object.entries(mine)) await fill(page, k, v);
  await page.getByTestId('preset-assemble').click();
  await expect(page.getByTestId('preset-errors')).toHaveCount(0);
  await expect(page.getByTestId('preset-result')).toBeVisible();
  const previewHtml = await page.getByTestId('preset-preview-frame').getAttribute('srcdoc');
  expect(previewHtml).toContain('골목길 허브');
  expect(previewHtml).not.toContain('데모 데이터');
  await expect(page.getByTestId('preset-review')).toContainText('pending-human');
  await page.getByTestId('preset-open').click();
  // Studio 로 열림: 같은 문서, 프리셋 표시
  await expect(page.locator('[data-phase="ready"]')).toBeVisible();
  const notice = page.getByTestId('preset-notice');
  await expect(notice).toHaveAttribute('data-scope', 'unchanged');
  await expect(notice).toContainText(presetLabel('preset.operational-workspace'));
  await expect(notice).toContainText('technical-pass');
  await expect(notice).not.toContainText('승인됨');
  await expect.poll(async () => (await page.getByTestId('preview-frame').getAttribute('srcdoc')) ?? '').toContain('골목길 허브');
  // 저장 → 새로고침 후 복원(출처 포함)
  await expect(page.getByText('브라우저에 저장됨')).toBeVisible();
  const saved = JSON.parse(await page.evaluate(k => localStorage.getItem(k), STORAGE_KEY));
  expect(saved.preset.presetRef.id).toBe('preset.operational-workspace');
  expect(saved.preset.inputDigest).toMatch(/^[0-9a-f]{64}$/);
  await page.reload();
  await expect(page.locator('[data-phase="ready"]')).toBeVisible();
  await expect(page.getByTestId('preset-notice')).toHaveAttribute('data-scope', 'unchanged');
  await expect.poll(async () => (await page.getByTestId('preview-frame').getAttribute('srcdoc')) ?? '').toContain('골목길 허브');
  // 콘텐츠만 수정 → 범위 안, 재검증 안 함을 알림
  await page.getByRole('treeitem', {name: /페이지 제목/}).click();
  await page.locator('#f-title').fill('오늘 들어온 문의');
  await page.locator('#f-title').press('Tab');
  await expect(page.getByTestId('preset-notice')).toHaveAttribute('data-scope', 'content-only');
  await expect(page.getByTestId('preset-notice')).toContainText('다시 검증하지 않았고');
  // 테마 변경 → 범위를 벗어남
  await page.getByRole('tab', {name: '디자인'}).click();
  await pick(page, page.locator('#d-theme-select'), 'console');
  await expect(page.getByTestId('preset-notice')).toHaveAttribute('data-scope', 'outside');
  await expect(page.getByTestId('preset-notice')).toContainText('프리셋 범위를 벗어남');
  // HTML export 가 파일로 생성된다
  const pending = page.waitForEvent('download');
  await page.getByRole('button', {name: 'HTML 내보내기'}).click();
  const download = await pending;
  const html = (await readFile(await download.path())).toString('utf8');
  expect(html.startsWith('<!doctype html>') || html.toLowerCase().startsWith('<!doctype html>')).toBe(true);
  expect(html).toContain('오늘 들어온 문의');
});

test('P01 데모는 명시적 버튼으로만 켜지고 결과에 데모로 남는다', async ({page}) => {
  await openPanel(page);
  await page.locator('[data-preset="preset.operational-workspace"]').getByRole('button', {name: '입력 계약 보기'}).click();
  await page.getByTestId('preset-assemble').click();
  await expect(page.getByTestId('preset-errors')).toContainText('PRESET_INPUT_REQUIRED');
  await page.getByTestId('preset-demo-toggle').click();
  await expect(page.getByTestId('preset-demo-on')).toBeVisible();
  await page.getByTestId('preset-assemble').click();
  await expect(page.getByTestId('preset-result')).toContainText('데모 데이터');
  await page.getByTestId('preset-open').click();
  await expect(page.getByTestId('preset-notice')).toContainText('데모 데이터');
  await expect(page.getByTestId('preset-notice')).toContainText('production-ready가 아닙니다');
});

test('P02: 입력 → assemble → 열기 → export', async ({page}) => {
  const demo = demoInputs('preset.editorial-brand');
  await openPanel(page);
  await page.locator('[data-preset="preset.editorial-brand"]').getByRole('button', {name: '입력 계약 보기'}).click();
  await page.getByTestId('preset-assemble').click();
  await expect(page.getByTestId('preset-errors')).toContainText('PRESET_INPUT_REQUIRED');
  const mine = {...demo, siteName: '봄바람 매거진'};
  for (const [k, v] of Object.entries(mine)) { if (typeof v === 'object' && !Array.isArray(v) && k !== 'sections') continue; await fill(page, k, v); }
  await page.getByTestId('preset-assemble').click();
  await expect(page.getByTestId('preset-errors')).toHaveCount(0);
  await expect(page.getByTestId('preset-result')).toBeVisible();
  expect(await page.getByTestId('preset-preview-frame').getAttribute('srcdoc')).toContain('봄바람 매거진');
  await page.getByTestId('preset-open').click();
  await expect(page.getByTestId('preset-notice')).toContainText(presetLabel('preset.editorial-brand'));
  const pending = page.waitForEvent('download');
  await page.getByRole('button', {name: 'HTML 내보내기'}).click();
  const html = (await readFile(await (await pending).path())).toString('utf8');
  expect(html).toContain('봄바람 매거진');
});

test('재료 검색: exact ref 를 고르고 반영 가능 여부를 확인한 뒤 적용, 반영 불가 kind 는 이유를 보인다', async ({page}) => {
  await page.goto('/studio?template=dashboard-overview');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/studio?template=dashboard-overview');
  await expect(page.locator('[data-phase="ready"]')).toBeVisible();
  await page.getByRole('tab', {name: '디자인'}).click();
  await page.getByTestId('open-discover').click();
  await page.locator('#discover-q').fill('ledger');
  await page.getByTestId('discover-search').click();
  const row = page.locator('[data-testid="discover-results"] [data-ref="theme:ledger"]');
  await expect(row).toBeVisible();
  await row.getByRole('button', {name: '이 ref 고르기'}).click();
  await expect(page.getByTestId('discover-applicable')).toContainText('theme=ledger');
  await page.getByTestId('discover-apply').click();
  await expect(page.getByTestId('discover-applied')).toBeVisible();
  await page.getByRole('button', {name: '닫기'}).last().click();
  await expect(page.locator('#d-theme-select')).toContainText(/레저|ledger/i);
  // 반영할 길이 없는 kind
  await page.getByTestId('open-discover').click();
  await page.locator('#discover-q').fill('dark');
  await page.getByRole('radio', {name: '팔레트'}).click();
  await page.getByTestId('discover-search').click();
  await page.locator('[data-testid="discover-results"] li').first().getByRole('button', {name: '이 ref 고르기'}).click();
  await expect(page.getByTestId('discover-assemble-only')).toContainText('반영할 수 없습니다');
  await expect(page.getByTestId('discover-apply')).toBeDisabled();
});
