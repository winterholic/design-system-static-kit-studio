import {expect, test} from '@playwright/test';
import {readdirSync, readFileSync, statSync} from 'node:fs';
import {join, relative} from 'node:path';

// 분리 전 Developer 보안 시험에서 옮겨 온 Studio 계약: 미리보기 iframe 은 필요한 만큼만 권한을 갖고,
// 어디에도 `allow-same-origin` 이 붙지 않는다(스크립트가 있는 문서가 Studio 의 저장소·쿠키·DOM 에 닿지 못한다).
// 원래 단언은 "편집기 미리보기 iframe 은 빈 sandbox" 였고 지금도 같다. 스크립트가 필요한 컴포넌트 런타임 미리보기만 allow-scripts 다.
const web = join(import.meta.dirname, '..');
const ROOTS = ['app', 'features', 'lib', 'shell', 'ui'];
const FORBIDDEN = ['allow-same-origin', 'allow-top-navigation', 'allow-top-navigation-by-user-activation', 'allow-popups', 'allow-popups-to-escape-sandbox', 'allow-forms', 'allow-modals', 'allow-pointer-lock', 'allow-presentation', 'allow-orientation-lock'];
// 소스에 있는 모든 <iframe> 의 정확한 sandbox 값. 새 iframe 이 생기면 이 표에 이유와 함께 넣어야 통과한다.
const EXPECTED = {
  'features/studio/components/PreviewPane.tsx': [''], // 문서 편집 미리보기: 렌더만
  'features/studio/presets/PreviewFrame.tsx': [''], // 프리셋·조화 대안 대화상자 미리보기: 렌더만
  'features/explore/LiveThumb.tsx': ['allow-scripts'], // 컴포넌트 런타임(상호작용) 미리보기
  'app/studio/study-compare/page.tsx': ['allow-scripts'], // 독립 재료 비교: 후보마다 별도 sandbox
  'features/platform/ExternalStudyEditor.tsx': ['allow-scripts'],
  'features/platform/WorkspaceBoardPreview.tsx': ['allow-scripts'],
  'features/platform/NativeStudyEditor.tsx': ['allow-scripts allow-downloads'], // 스스로 만든 파일 내려받기만 추가
};

function* sources(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (name === 'node_modules' || name === '.next') continue;
    if (statSync(p).isDirectory()) yield* sources(p);
    else if (/\.(tsx?|mjs|jsx?)$/.test(name) && !/\.(unit|test|spec)\./.test(name)) yield p;
  }
}

test('소스의 모든 <iframe> 은 표에 적힌 sandbox 만 갖고 위험한 토큰이 없다', () => {
  const found = {};
  for (const root of ROOTS) for (const file of sources(join(web, root))) {
    const text = readFileSync(file, 'utf8');
    expect(text, `${relative(web, file)}: DOM 으로 iframe 을 만들지 않는다`).not.toMatch(/createElement\(\s*['"]iframe['"]/);
    for (const [tag] of text.matchAll(/<iframe\b[\s\S]*?\/>/g)) {
      const m = /sandbox=(?:"([^"]*)"|\{['"]([^'"]*)['"]\})/.exec(tag);
      expect(m, `${relative(web, file)}: sandbox 속성이 없는 iframe`).not.toBeNull();
      (found[relative(web, file)] ??= []).push(m[1] ?? m[2]);
    }
  }
  expect(found).toEqual(EXPECTED);
  for (const [file, values] of Object.entries(found)) for (const v of values) {
    const tokens = v.split(/\s+/).filter(Boolean);
    for (const bad of FORBIDDEN) expect(tokens, `${file} sandbox="${v}"`).not.toContain(bad);
    // 스크립트 권한은 컴포넌트 런타임 파일에만: 편집 미리보기·대화상자 미리보기는 빈 sandbox 다.
    if (/PreviewPane|PreviewFrame/.test(file)) expect(v).toBe('');
  }
});

async function sandboxes(page) {
  return page.locator('iframe').evaluateAll(nodes => nodes.map(n => ({title: n.title, attr: n.getAttribute('sandbox'), tokens: [...n.sandbox]})));
}
function expectSafe(list) {
  for (const f of list) {
    expect(f.attr, `${f.title}: sandbox 속성`).not.toBeNull();
    for (const bad of FORBIDDEN) expect(f.tokens, `${f.title}`).not.toContain(bad);
  }
}

test('편집기 미리보기 iframe 은 빈 sandbox 라서 스크립트·같은 출처 권한이 없다', async ({page}) => {
  await page.goto('/studio?template=dashboard-overview');
  await expect(page.locator('[data-phase="ready"]')).toBeVisible();
  const frame = page.locator('[data-testid="preview-frame"]');
  await expect(frame).toHaveAttribute('sandbox', '');
  // 정확히 빈 값이어야 한다. 토큰이 하나라도 붙으면(allow-scripts, allow-same-origin 등) 권한이 열린다.
  expect(await frame.evaluate(el => el.sandbox.length)).toBe(0);
  const all = await sandboxes(page);
  expect(all.length).toBeGreaterThan(0);
  expectSafe(all);
});

test('프리셋 대화상자 미리보기도 빈 sandbox 다', async ({page}) => {
  await page.goto('/studio');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('section[aria-labelledby="document-start-title"]').getByRole('button', {name: '내용으로 시작(조화 대안)'}).click();
  await expect(page.getByTestId('compose-dialog-ready')).toBeAttached();
  await page.locator('#compose-query').fill('차분한 업무 화면');
  const frame = page.getByTestId('compose-preview-frame');
  await expect(frame).toBeAttached({timeout: 45000});
  await expect(frame).toHaveAttribute('sandbox', '');
  expectSafe(await sandboxes(page));
});

test('독립 재료 편집·보드 미리보기는 allow-scripts 만 갖고 same-origin 이 없다', async ({page}) => {
  await page.goto('/studio/native-study?preset=angle-slider');
  const frames = page.getByTestId('native-study-editor').locator('iframe');
  await expect(frames.first()).toBeAttached();
  const native = await sandboxes(page);
  expectSafe(native);
  for (const f of native) expect(f.tokens.every(t => ['allow-scripts', 'allow-downloads'].includes(t))).toBe(true);

  await page.setViewportSize({width: 1280, height: 900});
  await page.goto('/studio/library?version=2&item=timeline:project&item=trade:ledger');
  const review = page.getByTestId('workspace-board-review');
  await review.getByRole('button', {name: '보드 미리보기 열기'}).click();
  await expect(review.locator('iframe')).toHaveAttribute('sandbox', 'allow-scripts');
  expectSafe(await sandboxes(page));
});
