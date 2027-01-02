// 화면 전후 비교용 스크린샷(Playwright headless, 사용자 화면 포커스를 뺏지 않는다).
//   DSK_CHROMIUM_EXECUTABLE=... node apps/web/scripts/capture-screens.mjs <출력폴더> [baseURL]
import {mkdirSync} from 'node:fs';
import {chromium} from '@playwright/test';

const [outDir, base = 'http://127.0.0.1:4640'] = process.argv.slice(2);
if (!outDir) throw new Error('출력 폴더가 필요합니다');
mkdirSync(outDir, {recursive: true});
const browser = await chromium.launch(process.env.DSK_CHROMIUM_EXECUTABLE ? {executablePath: process.env.DSK_CHROMIUM_EXECUTABLE, args: ['--no-sandbox']} : {args: ['--no-sandbox']});
const shots = [
  ['start', '/studio'],
  ['doc', '/studio?template=dashboard-overview'],
  ['doc-menu', '/studio?template=dashboard-overview', async p => { const b = p.getByRole('button', {name: /문서 관리|더보기/}); await b.click(); await p.waitForTimeout(200); }],
  ['assemble-step1', '/studio/assemble'],
];
for (const w of [1440, 768, 390]) {
  const ctx = await browser.newContext({viewport: {width: w, height: w === 390 ? 844 : 900}});
  const page = await ctx.newPage();
  for (const [name, path, act] of shots) {
    await page.goto(base + path, {waitUntil: 'networkidle'});
    await page.waitForTimeout(700);
    if (act) await act(page);
    await page.screenshot({path: `${outDir}/${name}-${w}.png`});
    if (!act) await page.screenshot({path: `${outDir}/${name}-${w}-full.png`, fullPage: true});
  }
  await ctx.close();
}
await browser.close();
