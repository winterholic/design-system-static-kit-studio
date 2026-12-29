// Studio 런타임 실측(PF2-05). 사용: node scripts/perf/measure.mjs <baseURL> <label> [runs]
// 시나리오마다 새 브라우저 컨텍스트(콜드 캐시)로 N회 돌리고 중앙값을 낸다. 결과 JSON은 stdout 마지막 줄.
import {chromium} from '../../node_modules/@playwright/test/index.mjs';
const [base, label = 'run', runsArg = '3'] = process.argv.slice(2);
const RUNS = Number(runsArg);
const exe = process.env.DSK_CHROMIUM_EXECUTABLE;
const median = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

async function scenario(browser, name, {url, setup, afterReady, edit, burst}) {
  let storageState;
  if (setup) { // 저장된 프로젝트가 있는 상태를 별도 컨텍스트에서 만들어 두고, 측정 컨텍스트는 HTTP 캐시 없이 시작한다
    const seed = await browser.newContext(); const sp = await seed.newPage();
    await sp.goto(base + '/studio'); await setup(sp); await sp.waitForTimeout(800);
    storageState = await seed.storageState(); await seed.close();
  }
  const ctx = await browser.newContext({viewport: {width: 1440, height: 900}, ...(storageState ? {storageState} : {})});
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    window.__lt = [];
    new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt.push(e.duration); }).observe({type: 'longtask', buffered: true});
    // 미리보기 iframe srcdoc 갱신 시각(입력→화면 변화 측정)
    window.__srcdocAt = [];
    let last = null;
    const poll = () => { const v = document.querySelector('[data-testid="preview-frame"]')?.getAttribute('srcdoc'); if (v && v !== last) { last = v; window.__srcdocAt.push(performance.now()); } requestAnimationFrame(poll); };
    window.__treeAt = null;
    const pt = () => { if (window.__treeAt === null && document.querySelector('[role="treeitem"]')) window.__treeAt = performance.now(); else if (window.__treeAt === null) requestAnimationFrame(pt); };
    requestAnimationFrame(pt);
    requestAnimationFrame(poll);
  });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Performance.enable');
  if (process.env.THROTTLE) { const [lat, kbps, cpu] = process.env.THROTTLE.split(',').map(Number); await cdp.send('Network.emulateNetworkConditions', {offline: false, latency: lat, downloadThroughput: kbps * 1024, uploadThroughput: kbps * 1024}); await cdp.send('Emulation.setCPUThrottlingRate', {rate: cpu}); }
  const reqs = new Map(); const sizes = new Map();
  const ts = new Map(); cdp.on('Network.requestWillBeSent', e => ts.set(e.requestId, {start: e.timestamp})); cdp.on('Network.loadingFinished', e => { const t = ts.get(e.requestId); if (t) t.end = e.timestamp; });
  cdp.on('Network.responseReceived', e => reqs.set(e.requestId, {url: e.response.url, type: e.type, mime: e.response.mimeType}));
  cdp.on('Network.loadingFinished', e => sizes.set(e.requestId, e.encodedDataLength));
  const out = {};
  await page.goto(base + url, {waitUntil: 'load'});
  if (afterReady) await afterReady(page);
  out.firstPreviewMs = await page.evaluate(() => window.__srcdocAt[0] ?? null);
  out.firstTreeMs = await page.evaluate(() => window.__treeAt);
  await page.waitForTimeout(500);
  const bytes = {js: 0, json: 0, font: 0, image: 0, css: 0, html: 0, other: 0}, counts = {js: 0};
  for (const [id, r] of reqs) {
    const n = sizes.get(id) ?? 0; const u = r.url;
    const k = /\.js(\?|$)/.test(u) || r.mime.includes('javascript') ? 'js' : r.mime.includes('json') ? 'json' : r.type === 'Font' ? 'font' : r.type === 'Image' ? 'image' : r.type === 'Stylesheet' ? 'css' : r.type === 'Document' ? 'html' : 'other';
    bytes[k] += n; if (k === 'js') counts.js++;
  }
  if (process.env.DUMP) for (const [id, r] of reqs) if (/\.js/.test(r.url)) { const t = ts.get(id); console.error('T', ((t.start - [...ts.values()][0].start) * 1000).toFixed(0).padStart(5), '->', ((t.end - [...ts.values()][0].start) * 1000).toFixed(0).padStart(5), ((sizes.get(id) ?? 0) / 1024).toFixed(1) + 'KB', r.url.split('/').pop()); }
  out.bytes = bytes; out.jsRequests = counts.js; out.totalBytes = Object.values(bytes).reduce((a, b) => a + b, 0);
  out.longTaskSumMs = await page.evaluate(() => window.__lt.reduce((a, b) => a + b, 0));
  out.longTaskCount = await page.evaluate(() => window.__lt.length);
  await cdp.send('HeapProfiler.collectGarbage');
  const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
  out.heapUsedMB = +(m.JSHeapUsedSize / 1048576).toFixed(1);
  out.scriptDurationMs = +(m.ScriptDuration * 1000).toFixed(0);
  out.taskDurationMs = +(m.TaskDuration * 1000).toFixed(0);
  if (edit) {
    out.edit = {};
    for (const [k, fn] of Object.entries(edit)) {
      const before = await page.evaluate(() => window.__srcdocAt.length);
      const act = await fn.prep(page); // UI 준비(시간 제외). 이후 act 만 잰다.
      const t = await page.evaluate(() => performance.now());
      await act();
      await page.waitForFunction(n => window.__srcdocAt.length > n, before, {timeout: 15000});
      out.edit[k] = await page.evaluate(([t, n]) => +(window.__srcdocAt[n] - t).toFixed(0), [t, before]);
    }
  }
  if (burst) {
    const f = page.locator('#f-title'); await page.getByRole('tab', {name: '구조·내용'}).click(); await page.getByRole('treeitem', {name: /페이지 제목/}).click();
    await f.waitFor();
    const before = await page.evaluate(() => window.__srcdocAt.length);
    const t = await page.evaluate(() => performance.now());
    await f.fill(''); await f.pressSequentially('가나다라마바사아자차'.repeat(5), {delay: 0});
    await f.press('Tab');
    let n = before, lastChange = t;
    for (let i = 0; i < 40; i++) { await page.waitForTimeout(50); const c = await page.evaluate(() => window.__srcdocAt.length); if (c !== n) { n = c; lastChange = await page.evaluate(c => window.__srcdocAt[c - 1], c); i = 0; } }
    out.burst = {updates: n - before, settleMs: +(lastChange - t).toFixed(0)};
  }
  await ctx.close();
  return out;
}

const readyProject = async page => { await page.locator('[data-phase="ready"]').waitFor(); await page.waitForFunction(() => document.querySelector('[data-testid="preview-frame"]')?.getAttribute('srcdoc')); };
const editTitle = {prep: async page => {
  await page.getByRole('treeitem', {name: /페이지 제목/}).click();
  const f = page.locator('#f-title'); await f.waitFor();
  return async () => { await f.fill('성능 측정 ' + Math.random().toString(36).slice(2, 6)); await f.press('Tab'); };
}};
const editTheme = {prep: async page => {
  await page.getByRole('tab', {name: '디자인'}).click();
  const sel = page.locator('#d-theme-select'); await sel.click();
  const opts = page.getByRole('option'); const n = await opts.count();
  for (let i = 0; i < n; i++) { const o = opts.nth(i); if ((await o.getAttribute('aria-selected')) !== 'true' && (await o.getAttribute('aria-disabled')) !== 'true') return () => o.click(); }
  throw Error('no option');
}};

const SCENARIOS = {
  'S0 /studio 시작 화면(문서 없음)': {url: '/studio', afterReady: p => p.getByRole('heading', {name: /Studio/}).first().waitFor({state: 'attached'})},
  'S1 /studio?template=dashboard-overview 첫 사용 가능 미리보기': {url: '/studio?template=dashboard-overview', afterReady: readyProject, edit: {titleEdit: editTitle, themeEdit: editTheme}, burst: true},
  'S2 저장된 프로젝트 다시 열기(/studio)': {url: '/studio', setup: async p => { await p.goto(base + '/studio?template=dashboard-overview'); await readyProject(p); }, afterReady: readyProject},
};
const result = {label, runs: RUNS, scenarios: {}};
const browser = await chromium.launch({executablePath: exe, headless: true, args: ['--no-sandbox', '--disable-gpu', '--enable-precise-memory-info']});
result.browser = browser.version();
for (const [name, def] of Object.entries(SCENARIOS)) {
  const rs = [];
  for (let i = 0; i < RUNS; i++) rs.push(await scenario(browser, name, def));
  const agg = {};
  const flat = r => ({firstPreviewMs: r.firstPreviewMs, firstTreeMs: r.firstTreeMs, totalKB: r.totalBytes / 1024, jsKB: r.bytes.js / 1024, jsonKB: r.bytes.json / 1024, fontKB: r.bytes.font / 1024, imageKB: r.bytes.image / 1024, cssKB: r.bytes.css / 1024, jsReq: r.jsRequests, longTaskSumMs: r.longTaskSumMs, longTaskCount: r.longTaskCount, heapUsedMB: r.heapUsedMB, ...(r.burst ? {burstUpdates: r.burst.updates, burstSettleMs: r.burst.settleMs} : {}), scriptMs: r.scriptDurationMs, ...Object.fromEntries(Object.entries(r.edit ?? {}).map(([k, v]) => ['edit_' + k + 'Ms', v]))});
  const fl = rs.map(flat);
  for (const k of Object.keys(fl[0])) { const v = fl.map(x => x[k]).filter(v => v != null); agg[k] = v.length ? +median(v).toFixed(1) : null; }
  result.scenarios[name] = {median: agg, all: fl};
}
await browser.close();
console.log(JSON.stringify(result));
