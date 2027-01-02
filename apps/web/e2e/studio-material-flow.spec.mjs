import {expect, test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as service from '@winterholic/design-system-static-kit/service';
import {clickToolbar} from './helpers/toolbar.mjs';
import {partRef, specimenState} from '../features/studio/specimen-index.mjs';

// 재료 하나가 찾기부터 내보내기까지 같은 exact ref 로 이어지는지 한 번에 본다.
//   검색 → 재료 선택 → 변형 비교 → 상세(Playground) → Studio 조립 → 저장·새로고침 → HTML 내보내기
// 앞 절반은 Components 앱 소유 화면이라 형제 앱이 같은 주소 뒤에 있어야 한다: npm run test:integration -- e2e/studio-material-flow.spec.mjs
const specimenIndex = JSON.parse(await readFile(new URL('../specimens/index.json', import.meta.url), 'utf8'));
const STORAGE_KEY = 'winterholic-static-kit.studio.v1';
const sha = text => createHash('sha256').update(text).digest('hex');
const REF = 'component:select-control';
const TYPE = 'select-control';
const nodes = tree => [tree, ...(tree.children ?? []).flatMap(nodes)];
const savedDoc = page => page.evaluate(key => { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; }, STORAGE_KEY);

test('검색한 재료의 exact ref 가 비교·상세·Studio 조립·저장·HTML 내보내기까지 바뀌지 않는다 @integration', async ({page}) => {
  // 1. 검색: 이름으로 찾으면 그 재료 하나가 남고 카드 주소가 exact ref 의 id 다.
  await page.goto('/components');
  await page.getByRole('searchbox', {name: '검색'}).fill('선택 상자');
  await page.getByRole('button', {name: '검색', exact: true}).click();
  const list = page.getByTestId('components-list');
  await expect(list.locator('li')).toHaveCount(1);
  const card = list.locator('li').first();
  await expect(card.getByRole('link').first()).toHaveAttribute('href', `/components/${TYPE}`);

  // 2. 재료 선택 → 상세.
  await card.getByRole('link').first().click();
  await expect(page).toHaveURL(new RegExp(`/components/${TYPE}(\\?|$)`));

  // 3. 변형 비교: 같은 재료·콘텐츠에서 mode 한 축만 바꾼 실제 렌더 둘을 나란히 본다. 고른 쪽(multiple)을 Playground 로 가져간다.
  await page.getByRole('tab', {name: 'Variants'}).click();
  await expect(page).toHaveURL(/tab=variants/);
  const variant = name => page.locator('article').filter({has: page.getByRole('heading', {name, exact: true})});
  await expect(variant('single')).toBeVisible();
  await expect(variant('multiple')).toBeVisible();
  await variant('multiple').getByRole('button', {name: 'Playground에서 사용'}).click();
  await expect(page.getByRole('tab', {name: 'Playground', selected: true})).toBeVisible();
  await expect(page.getByLabel('mode (부품 변형)', {exact: true})).toHaveValue('multiple');

  // 4. Studio 로 넘기는 링크가 같은 재료(component=)와 고른 변형을 싣는다.
  const studioLink = page.getByRole('link', {name: '선택한 부품을 Studio에서 열기'});
  const href = await studioLink.getAttribute('href');
  const handoff = new URL(href, page.url()).searchParams;
  expect(handoff.get('component')).toBe(TYPE);
  expect(handoff.get('componentAxes')).toContain('mode:multiple');
  await studioLink.click();

  // 5. Studio 조립: 미리보기와 구조 트리가 같은 재료이고, 변형이 같다.
  const preview = page.frameLocator('[data-testid="preview-frame"]');
  await expect(preview.locator('.kit-select')).toHaveAttribute('data-mode', 'multiple');
  await page.getByRole('treeitem').filter({hasText: '선택 상자'}).click();
  await page.locator('[data-field="id"]').fill('flow-region');

  // 6. 저장: 작업이 수정됨으로 저장되고, 저장본의 노드가 같은 재료·같은 변형이다.
  await expect.poll(async () => (await savedDoc(page))?.modified).toBe(true);
  const pick = doc => nodes(doc.tree).find(n => n.type === TYPE);
  const before = pick((await savedDoc(page)).doc);
  expect(before, 'Studio 문서에 같은 재료가 있다').toBeTruthy();
  expect(before.id).toBe('flow-region');
  expect(JSON.stringify(before)).toContain('multiple');

  // 7. 새로고침: 시작 인자는 주소에서 지워져 있으므로 새로고침은 저장본을 그대로 되살린다(다시 넘어온 재료로 덮어쓰지 않는다).
  await page.reload();
  await expect(page.locator('[data-phase="ready"]')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(preview.locator('.kit-select')).toHaveAttribute('data-mode', 'multiple');
  expect(pick((await savedDoc(page)).doc)).toEqual(before);

  // 8. HTML 내보내기는 저장된 문서를 Core 가 컴파일한 결과와 바이트가 같고 고른 변형이 그대로 들어 있다.
  const pending = page.waitForEvent('download');
  await clickToolbar(page, 'HTML 내보내기');
  const html = await readFile(await (await pending).path(), 'utf8');
  const compiled = service.compileBlueprint((await savedDoc(page)).doc, {include: ['html']});
  expect(compiled.ok).toBe(true);
  expect(sha(html)).toBe(sha(compiled.value.html));
  expect(html).toContain('data-mode="multiple"');
  expect(html).toContain('flow-region');
  // 카드 주소의 id 는 Core 가 아는 base-component 이고, 같은 이름이 Studio 선택기의 부품 ref(component:select-control)로 견본이 있다.
  expect(service.getPlatformMaterial({id: `base-component:${TYPE}`}).ok).toBe(true);
  expect(partRef(TYPE)).toBe(REF);
  expect(specimenState(specimenIndex, REF).state).toBe('ready');
});
