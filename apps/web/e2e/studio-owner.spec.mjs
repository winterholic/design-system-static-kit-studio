import {test,expect} from '@playwright/test';
test('Studio standalone selected owner routes and missing sibling configuration',async({page})=>{
 await page.goto('/studio/workspaces?scenario=success&mode=dark');
 await expect(page.getByTestId('workspace-result')).toBeVisible();
 await expect(page.locator('[data-handoff-unavailable]').filter({hasText:'레이아웃 작업대 · 등록 배치 재료 비교'})).toHaveCount(1);
 await expect(page.getByRole('link',{name:'레이아웃 작업대 · 등록 배치 재료 비교'})).toHaveCount(0);
 expect((await page.goto('/studio/layouts')).status()).toBe(404);
 expect((await page.goto('/studio/charts')).status()).toBe(404);
 await page.goto('/studio');
 expect(await page.evaluate(async()=>{
  const font=await new FontFace('StudioScopeFont','url(/fonts/PretendardGOVVariable.woff2)').load();document.fonts.add(font);
  let denied=false;try{await new FontFace('StudioFailureFont','url(/fonts/PretendardGOVVariable.woff2?fail=1)').load();}catch{denied=true;}
  return font.status==='loaded'&&denied;
 })).toBe(true);
});
