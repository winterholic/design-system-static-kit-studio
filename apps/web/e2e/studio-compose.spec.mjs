// 내용으로 시작(조화 대안) 경로(W16). 사용자가 입력한 내용·구조를 Core checkCompose 가 적용 전에 점검하고, ./harmony 대안을 적용한 뒤 Studio 로 연다.
import {expect, test} from '@playwright/test';
import {readFile} from 'node:fs/promises';

const ROWS = Array.from({length: 24}, (_, i) => `항목 ${i + 1},${100 + i},${i % 2 ? '+3%' : '-2%'}`).join('\n');

async function openCompose(page) {
  await page.goto('/studio');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('section[aria-labelledby="document-start-title"]').getByRole('button', {name: '내용으로 시작(조화 대안)'}).click();
  await expect(page.getByTestId('compose-dialog-ready')).toBeAttached();
}
const settle = page => page.waitForFunction(() => { const v = document.querySelector('[data-testid=compose-verdict]'); return !!v && v.getAttribute('data-state') !== 'checking'; }, null, {timeout: 45000});
const state = page => page.getByTestId('compose-verdict').getAttribute('data-state');
const srcdoc = page => page.getByTestId('compose-preview-frame').getAttribute('srcdoc');

test('내용 입력 → 오류 안내와 마지막 정상 미리보기 유지 → 수정 → 조화 대안 적용 → 열기 → 내보내기', async ({page}) => {
  test.setTimeout(180000);
  await openCompose(page);
  await page.locator('#compose-query').fill('차분한 업무 화면');
  await expect(page.getByTestId('harmony-list')).toBeVisible({timeout: 45000});
  await settle(page);
  expect(await state(page)).toBe('pass');
  const first = await srcdoc(page);
  expect(first.length).toBeGreaterThan(1000);
  await expect(page.getByTestId('compose-preview-label')).toHaveText('지금 입력의 미리보기');

  // 24행 표를 자동 구조로 두면 Core 가 막는다. 오류는 문장·고치는 법·가능한 값·고침 버튼으로 나오고 미리보기 칸은 비지 않는다.
  await page.locator('#compose-name').fill('한빛 상회');
  await page.locator('#compose-title').fill('월간 지출');
  await page.locator('#compose-table-title').fill('지출 내역');
  await page.locator('#compose-table').fill(`항목,금액,증감\n${ROWS}`);
  await settle(page);
  expect(await state(page)).toBe('blocked');
  const errors = page.getByTestId('compose-errors');
  await expect(errors).toContainText('P_ATTR_CONTEXT');
  await expect(errors).toContainText('listing');
  await expect(errors).toContainText('고치는 법');
  await expect(errors.getByTestId('issue-allowed')).toContainText('가능한 값');
  await expect(errors.getByTestId('issue-fix').filter({hasText: 'dashboard-grid'})).toBeVisible();
  await expect(page.getByTestId('compose-preview-label')).toContainText('마지막 정상 미리보기');
  expect(await srcdoc(page)).toBe(first);
  await expect(page.getByTestId('compose-open')).toBeDisabled();

  // 고침 버튼으로 통과. 20행 초과 경고와 기본 바닥글 경고가 남고 각각 고침 버튼이 있다.
  await errors.getByTestId('issue-fix').filter({hasText: 'dashboard-grid'}).click();
  await settle(page);
  expect(await state(page)).toBe('pass');
  const warnings = page.getByTestId('compose-warnings');
  await expect(warnings).toContainText('W_TABLE_PAGED');
  await expect(warnings).toContainText('W_FOOTER_DEFAULT');
  expect(await srcdoc(page)).toContain('정적 데모');
  await warnings.getByTestId('issue-fix').filter({hasText: '바닥글을'}).click();
  await settle(page);
  expect(await srcdoc(page)).not.toContain('정적 데모');
  await warnings.getByTestId('issue-fix').filter({hasText: '모든 행을 문서에 두기'}).click();
  await settle(page);
  // Core 2.2.0 부터 content.actions 를 주지 않으면 W_ACTION_DEFAULT 를 낸다(2.1.0 에는 없던 경고). 이 폼에는 행동 입력 칸이 없으므로 그 한 건만 남고, 고친 두 경고는 사라져야 한다.
  await expect(page.getByTestId('compose-warnings')).toContainText('W_ACTION_DEFAULT');
  await expect(page.getByTestId('compose-warnings')).not.toContainText('W_TABLE_PAGED');
  await expect(page.getByTestId('compose-warnings')).not.toContainText('W_FOOTER_DEFAULT');
  // 앱 자체 문구에는 제작 메타("정적 데모")가 없다(미리보기 iframe 안은 결과물이다).
  expect(await page.locator('dialog').innerText()).not.toContain('정적 데모');
  const before = await srcdoc(page);

  // 조화 대안: 3~4개, 모두 방향이 다르고 이유와 다른 축을 보인다. 하나를 적용하면 미리보기가 바뀐다.
  const cards = page.locator('[data-testid^="harmony-candidate-"]');
  const n = await cards.count();
  expect(n).toBeGreaterThanOrEqual(3);
  expect(n).toBeLessThanOrEqual(4);
  const dirs = await cards.evaluateAll(els => els.map(e => e.getAttribute('data-direction')));
  expect(new Set(dirs).size).toBe(n);
  await expect(page.getByTestId('harmony-why-1')).not.toBeEmpty();
  await expect(page.getByTestId('harmony-differs-1')).toContainText('다른 축');
  await page.getByTestId('harmony-apply-2').click();
  await settle(page);
  expect(await state(page)).toBe('pass');
  await expect(page.getByTestId('harmony-candidate-2')).toHaveAttribute('aria-current', 'true');
  const after = await srcdoc(page);
  expect(after).not.toBe(before);
  expect(after).toContain('월간 지출');

  // 열기 → 문서 이름이 입력한 이름, 내보내기 파일에 내용이 있고 제작 메타가 없다.
  await page.getByTestId('compose-open').click();
  await expect(page.getByTestId('preview-frame')).toBeVisible();
  await expect(page.locator('h2').filter({hasText: '한빛 상회'}).first()).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', {name: 'HTML 내보내기'}).click();
  const file = await readFile(await (await download).path(), 'utf8');
  expect(file).toContain('월간 지출');
  expect(file).not.toContain('정적 데모');
});

test('상단 띠: 기본은 띠 없음, 문구를 넣으면 그 문구만, 제작 메타 문구는 남지 않는다', async ({page}) => {
  test.setTimeout(180000);
  await openCompose(page);
  await page.getByRole('radio', {name: '에디토리얼·문서'}).click();
  await page.locator('#compose-query').fill('에디토리얼 신문');
  await page.locator('#compose-name').fill('봄호');
  await page.locator('#compose-title').fill('봄 기획');
  await page.locator('#compose-footer').fill('© 2026 봄호');
  await expect(page.getByTestId('harmony-list')).toBeVisible({timeout: 45000});
  const count = await page.locator('[data-testid^="harmony-candidate-"]').count();
  const seen = async text => {
    const out = [];
    for (let i = 0; i < count; i++) {
      const apply = page.getByTestId(`harmony-apply-${i}`);
      if (await apply.isEnabled()) await apply.click(); // 이미 적용 중인 후보는 비활성이다
      await settle(page);
      if ((await state(page)) !== 'pass') continue;
      const h = await srcdoc(page);
      out.push({masthead: h.includes('<p class="kit-dateline">'), meta: h.includes('정적 데모'), text: text ? h.includes(`>${text}</p>`) : false});
    }
    return out;
  };
  const none = await seen('');
  expect(none.length).toBeGreaterThan(0);
  expect(none.some(r => r.masthead)).toBe(false);
  expect(none.some(r => r.meta)).toBe(false);
  await page.getByRole('radio', {name: '문구 넣기'}).click();
  await page.locator('#compose-dateline').fill('2026년 봄호');
  const withText = await seen('2026년 봄호');
  expect(withText.some(r => r.text)).toBe(true);
  expect(withText.some(r => r.meta)).toBe(false);
});

test('입력 모양 오류는 그 칸에서 알리고 고치면 이어진다', async ({page}) => {
  await openCompose(page);
  await settle(page);
  await page.getByText('고급: 그 밖의 콘텐츠(JSON)').click();
  await page.locator('#compose-extra').fill('{oops');
  await settle(page);
  expect(await state(page)).toBe('invalid');
  await expect(page.locator('dialog')).toContainText('추가 콘텐츠 JSON을 읽지 못했습니다');
  await expect(page.getByTestId('compose-open')).toBeDisabled();
  await page.locator('#compose-extra').fill('');
  await page.locator('#compose-table').fill('항목,,증감\n1,2,3');
  await settle(page);
  expect(await state(page)).toBe('invalid');
  await expect(page.locator('dialog')).toContainText('(머리글)에 빈 칸');
  await page.locator('#compose-table').fill('');
  await settle(page);
  expect(await state(page)).toBe('pass');
});

test('프리셋 입력 오류에서도 마지막 정상 미리보기가 남는다', async ({page}) => {
  test.setTimeout(120000);
  await page.goto('/studio');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('section[aria-labelledby="document-start-title"]').getByRole('button', {name: '프리셋으로 시작'}).click();
  await page.locator('[data-preset="preset.operational-workspace"]').getByRole('button', {name: '입력 계약 보기'}).click();
  await page.getByTestId('preset-demo-toggle').click();
  await page.getByTestId('preset-assemble').click();
  await expect(page.getByTestId('preset-result')).toBeVisible();
  const good = await page.getByTestId('preset-preview-frame').getAttribute('srcdoc');
  await page.locator('[data-field="appName"]').fill('가'.repeat(21));
  await page.getByTestId('preset-assemble').click();
  await expect(page.getByTestId('preset-errors')).toContainText('PRESET_INPUT_INVALID');
  await expect(page.getByTestId('preset-result-label')).toContainText('마지막 정상 결과');
  expect(await page.getByTestId('preset-preview-frame').getAttribute('srcdoc')).toBe(good);
  await expect(page.getByTestId('preset-open')).toBeDisabled();
});
