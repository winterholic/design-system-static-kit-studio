import {expect, test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {PURPOSES} from '../features/platform/labels.mjs';
import {clickToolbar, toolbarButton} from './helpers/toolbar.mjs';

// MPP Wave C: 시작 화면의 정렬·페이지 유형 카드 그림(P4 완성 결과)·문서 상태별 도구 모음 위계.
const STORAGE_KEY = 'winterholic-static-kit.studio.v1';
const purposeIndex = JSON.parse(await readFile(new URL('../specimens/purposes/index.json', import.meta.url), 'utf8'));

test.beforeEach(async ({page}) => {
  await page.goto('/studio');
  await page.evaluate(() => localStorage.clear());
});

for (const width of [1440, 768, 390]) {
  test(`시작 화면 ${width}px: 저장 안내가 본문 여백에 맞고 카드는 유형별 실제 완성 결과 그림을 lazy 로 보인다`, async ({page}) => {
    const images = [];
    const requests = [];
    page.on('response', r => { const u = new URL(r.url()); if (u.pathname.startsWith('/specimens/purposes/')) images.push({path: u.pathname, type: r.headers()['content-type'], cache: r.headers()['cache-control']}); });
    page.on('request', r => { const u = new URL(r.url()); if (u.pathname.startsWith('/previews/') || u.pathname.startsWith('/platform/render')) requests.push(u.pathname); });
    await page.setViewportSize({width, height: 900});
    // beforeEach 가 연 이전 문서의 늦은 이미지 응답을 세지 않도록 비우고 새로 연다.
    await page.goto('about:blank');
    images.length = 0; requests.length = 0;
    await page.goto('/studio');
    await expect(page.getByTestId('start-purposes')).toBeVisible();

    // 안내 띠: 화면 왼쪽 끝에 붙지 않고 본문 컨테이너와 같은 왼쪽 여백에서 시작한다.
    // 상자가 아니라 글자가 시작하는 자리(왼쪽 안쪽 여백 뒤)를 잰다.
    const noteBox = page.getByTestId('storage-origin-notice');
    const noteText = await noteBox.evaluate(n => { const r = n.getBoundingClientRect(); return {x: r.x + parseFloat(getComputedStyle(n).paddingLeft), right: r.right}; });
    const title = await page.getByRole('heading', {name: '무엇을 만들까요?'}).boundingBox();
    expect(noteText.x).toBeGreaterThanOrEqual(8);
    expect(Math.abs(noteText.x - title.x)).toBeLessThanOrEqual(1);
    expect(noteText.right).toBeLessThanOrEqual(width);

    // 카드: 유형 4개 모두 그림이 있고, 원본 비율(1280x800)을 지키며, 카드 안에서 잘리거나 넘치지 않는다.
    const cards = page.getByTestId('start-purposes').locator('li');
    await expect(cards).toHaveCount(PURPOSES.length);
    const pics = page.getByTestId('purpose-specimen').locator('img');
    await expect(pics).toHaveCount(PURPOSES.length);
    for (const [i, p] of PURPOSES.entries()) {
      const img = pics.nth(i);
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => img.evaluate(n => n.complete && n.naturalWidth > 0)).toBe(true);
      expect(await img.getAttribute('loading')).toBe('lazy');
      expect(await img.getAttribute('src')).toBe(purposeIndex.items[p.id].src);
      const box = await img.boundingBox();
      expect(Math.abs(box.width / box.height - 1.6)).toBeLessThan(0.02);
      const card = await cards.nth(i).boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(card.x - 1);
      expect(box.x + box.width).toBeLessThanOrEqual(card.x + card.width + 1);
      // 확대하지 않는다: 자연 크기(720)를 넘겨 그리지 않는다.
      expect(box.width).toBeLessThanOrEqual(720);
      await expect(cards.nth(i).getByRole('link')).toHaveAttribute('href', `/studio/assemble?purpose=${p.id}&step=direction`);
    }
    expect(images.map(i => i.path).sort(), JSON.stringify(images)).toEqual(PURPOSES.map(p => purposeIndex.items[p.id].src).sort());
    for (const it of images) { expect(it.type).toBe('image/webp'); expect(it.cache).toContain('immutable'); }
    // 목록에 iframe·라이브 렌더가 없다. 이미지는 정적 webp 뿐이다.
    await expect(page.getByTestId('start-purposes').locator('iframe, svg, object')).toHaveCount(0);
    expect(requests).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  });
}

test('문서가 없을 때 도구 모음을 보이지 않아 눌러도 할 일 없는 단추가 없다', async ({page}) => {
  await page.setViewportSize({width: 1440, height: 900});
  await page.goto('/studio');
  await expect(page.getByTestId('start-purposes')).toBeVisible();
  await expect(page.getByRole('toolbar', {name: '문서 도구'})).toHaveCount(0);
  for (const name of ['실행 취소', '다시 실행', '링크 복사', '초기화', 'JSON 내보내기', 'HTML 내보내기']) await expect(page.getByRole('button', {name, exact: true})).toHaveCount(0);
  // 시작 경로는 본문에 그대로 있다.
  const start = page.locator('section[aria-labelledby="document-start-title"]');
  for (const name of ['기본 템플릿으로 시작', '템플릿 고르기', '프리셋으로 시작', '내용으로 시작(조화 대안)', 'JSON 가져오기']) await expect(start.getByRole('button', {name})).toBeVisible();
});

test('문서가 있으면 주 행동(HTML 내보내기) 하나가 분명하고 나머지는 묶여 있으며 기능은 모두 남는다', async ({page}) => {
  await page.setViewportSize({width: 1440, height: 900});
  await page.goto('/studio?template=dashboard-overview');
  await expect(page.locator('[data-phase="ready"]')).toBeVisible();
  const bar = page.getByRole('toolbar', {name: '문서 도구'});
  const primary = bar.getByRole('button', {name: 'HTML 내보내기', exact: true});
  await expect(primary).toBeEnabled();
  // 채워진 주 행동 단추는 도구 모음에서 이것 하나다(화면 배치 칩은 선택 표시 칩이다).
  const accent = await primary.evaluate(n => getComputedStyle(n).backgroundColor);
  const filled = await bar.getByRole('button').evaluateAll((nodes, color) => nodes.filter(n => !n.hasAttribute('aria-pressed') && getComputedStyle(n).backgroundColor === color).map(n => n.textContent.trim()), accent);
  expect(filled).toEqual(['HTML 내보내기']);
  // 바로 보이는 동작 단추는 여섯 개(전엔 열 개가 한 줄): 실행 취소·다시 실행 + 문서 관리 메뉴 + 링크 복사·JSON 내보내기 + 주 행동. 배치 칩은 선택 표시라 뺀다.
  const visible = await bar.getByRole('button').evaluateAll(nodes => nodes.filter(n => !n.hasAttribute('aria-pressed')).length);
  expect(visible).toBe(6);
  // 묶음 안의 기능은 메뉴를 열면 그대로 있다.
  for (const name of ['템플릿 바꾸기', '프리셋으로 시작', '내용으로 시작(조화 대안)', 'JSON 가져오기', '초기화']) await expect(bar.getByRole('button', {name, exact: true})).toHaveCount(0);
  await bar.getByRole('button', {name: /^문서 관리/}).click();
  for (const name of ['템플릿 바꾸기', '프리셋으로 시작', '내용으로 시작(조화 대안)', 'JSON 가져오기', '초기화']) await expect(bar.getByRole('button', {name, exact: true})).toBeVisible();
  // Esc 로 닫고 포커스가 메뉴 단추로 돌아온다. 바깥을 눌러도 닫힌다.
  await page.keyboard.press('Escape');
  await expect(bar.getByRole('button', {name: '초기화', exact: true})).toHaveCount(0);
  await expect(bar.getByRole('button', {name: /^문서 관리/})).toBeFocused();
  await bar.getByRole('button', {name: /^문서 관리/}).click();
  await page.getByRole('heading', {name: '문서 구조'}).click();
  await expect(bar.getByRole('button', {name: '초기화', exact: true})).toHaveCount(0);
  // 메뉴 안의 기능을 실제로 쓴다.
  await clickToolbar(page, 'JSON 가져오기');
  await expect(page.locator('#import-text')).toBeVisible();
});

test('좁은 화면(390px)에서도 주 행동은 늘 보이고 나머지는 더보기 하나에 모인다', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/studio?template=dashboard-overview');
  await expect(page.locator('[data-phase="ready"]')).toBeVisible();
  const bar = page.getByRole('toolbar', {name: '문서 도구'});
  await expect(bar.getByRole('button', {name: 'HTML 내보내기', exact: true})).toBeVisible();
  await expect(bar.getByRole('button', {name: '링크 복사', exact: true})).toHaveCount(0);
  await bar.getByRole('button', {name: /^더보기/}).click();
  for (const name of ['링크 복사', 'JSON 내보내기', '템플릿 바꾸기', '프리셋으로 시작', '내용으로 시작(조화 대안)', 'JSON 가져오기', '초기화']) await expect(bar.getByRole('button', {name, exact: true})).toBeVisible();
  const menu = await page.locator('#studio-more').boundingBox();
  expect(menu.x).toBeGreaterThanOrEqual(0);
  expect(menu.x + menu.width).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await expect(await toolbarButton(page, 'JSON 내보내기')).toBeVisible();
});

test('시작 화면 끝까지 스크롤하면 모든 시작 단추를 사이트 바닥글이 가리지 않는다(고정 높이에 가두지 않음)', async ({page}) => {
  // 카드 그림 때문에 시작 화면이 길어져도 내용이 바닥글 밑으로 넘치지 않는다. 1280x720 은 가장 흔한 낮은 노트북 화면이다.
  await page.setViewportSize({width: 1280, height: 720});
  await page.goto('/studio');
  const start = page.locator('section[aria-labelledby="document-start-title"]');
  for (const name of ['기본 템플릿으로 시작', 'JSON 가져오기']) {
    const button = start.getByRole('button', {name});
    await button.scrollIntoViewIfNeeded();
    const covered = await button.evaluate(n => { const r = n.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !(n === top || n.contains(top)); });
    expect(covered, `${name} 가 다른 요소에 가려짐`).toBe(false);
  }
  const box = await page.locator('[data-testid="studio-root"]').boundingBox();
  const content = await start.boundingBox();
  expect(content.y + content.height).toBeLessThanOrEqual(box.y + box.height + 1);
});
