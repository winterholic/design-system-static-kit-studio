import {test,expect} from '@playwright/test';
import {RENDER_REVISIONS,assembleDesign,compileBlueprint} from '@winterholic/design-system-static-kit/service';

// 분리 전 Developer e2e(8c0e98e)에서 옮겨 온 Studio 계약. 원본은 개정판 1~4를 라벨로 골랐지만 Core 가 개정판을 11개로 늘리면서
// 4번 이후 라벨이 같아졌다("KPI 추세선 개선판" 8개). 같은 단언을 유지하되 고르는 방법만 라벨에서 주소(renderRevision=)로 바꾸고 Core 의 개정판 전부를 돈다.

for(const revision of RENDER_REVISIONS) test('Studio explicitly selects and replays '+revision+' without changing legacy defaults',async({page,request})=>{
  await page.setViewportSize({width:1280,height:900});
  await page.goto('/studio/assemble?purpose=saas-landing&step=swap');
  const read=async id=>JSON.parse(await page.getByTestId(id).getAttribute('data-request'));
  const initial=await read('swap-preview');
  expect(initial).not.toHaveProperty('renderRevision');
  await page.locator(`a[href*="renderRevision=${revision}&"]`).click();
  await expect(page).toHaveURL(url=>url.searchParams.get('renderRevision')===revision);
  await expect.poll(()=>read('swap-preview')).toEqual({...initial,renderRevision:revision});
  await page.getByRole('link',{name:'5. 콘텐츠'}).click();
  await expect(page.getByTestId('content-preview')).toBeVisible();
  expect(await read('content-preview')).toEqual({...initial,renderRevision:revision});
  await page.getByLabel('제목',{exact:true}).fill('개정판 재현 검증');
  await page.getByRole('button',{name:'콘텐츠 적용'}).click();
  await expect.poll(async()=> (await read('content-preview')).content?.title).toBe('개정판 재현 검증');
  await page.getByRole('link',{name:'6. 내보내기'}).click();
  await expect(page.getByTestId('export-preview')).toBeVisible();
  const selected=await read('export-preview');
  expect(selected.renderRevision).toBe(revision);
  const expected=assembleDesign(selected,{include:['blueprint','standalone','css']});
  expect(expected.ok,JSON.stringify(expected.errors)).toBe(true);
  const candidate=expected.value.candidates[0].value;
  const download=page.getByTestId('downloads').locator('[data-part=blueprint]');
  const reply=await request.get(await download.getAttribute('href'));
  expect(reply.ok()).toBe(true);
  const blueprint=await reply.json();
  expect(blueprint).toEqual(candidate.blueprint);
  expect(blueprint.materials.renderRevision).toBe(revision);
  expect(compileBlueprint(blueprint,{include:['html','css']}).value.html).toBe(candidate.standalone);
  await page.reload();
  expect(await read('export-preview')).toEqual(selected);
  await page.getByRole('link',{name:'재료 다시 바꾸기'}).click();
  await page.getByRole('link',{name:'기존 렌더링',exact:true}).click();
  await expect.poll(()=>read('swap-preview')).toEqual({...selected,renderRevision:undefined});
  await page.goto('/studio/assemble?purpose=saas-landing&step=swap&renderRevision=unregistered');
  await expect(page.getByTestId('swap-error')).toContainText('renderRevision');
  await expect(page.getByTestId('swap-preview')).toHaveCount(0);
});
