// Studio 통합 e2e: 다른 앱이 소유한 경로(Components 상세, Typography 비교)에서 출발하는 시험을 실제 형제 앱으로 돌린다.
// Studio 단독 origin 으로는 이 경로가 없어 실패하므로, 형제 두 앱(Components·Typography)을 각 저장소 main 커밋으로 로컬 빌드해
// loopback 에 띄우고, 한 주소(gateway) 뒤에서 경로 소유자대로 나눠 준다. 나머지 형제 origin 은 운영 주소를 그대로 준다.
// 시험 기대값은 손대지 않는다. 형제 앱 저장소는 읽기만 한다(git archive 로 임시 폴더에 풀어 빌드).
//
//   DSK_CHROMIUM_EXECUTABLE=<chromium 실행 파일> node scripts/e2e-integration.mjs [옵션] [-- playwright 인자...]
//   옵션: --studio-port 4838 --components-port 4842 --typography-port 4846 --gateway-port 4640
//         --ref components=main --ref typography=main   (형제 저장소에서 쓸 커밋·브랜치)
//         --reuse-studio-build                           (같은 origin 설정으로 이미 빌드했으면 다시 빌드하지 않음)
//         --serve                                        (시험을 돌리지 않고 네 서버만 띄워 둔다. Ctrl-C 로 종료. 화면 확인·시험 작성용)
//   기본으로 @standalone(형제 origin 미설정 확인) 시험은 뺀다. 단독 실행은 `--grep-invert @integration` 으로 돌린다.
//   예) node scripts/e2e-integration.mjs -- e2e/studio-domain-context.spec.mjs e2e/studio-type-scenario-handoff.spec.mjs
import {spawn, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {cpSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync, openSync} from 'node:fs';
import {createServer, request as httpRequest} from 'node:http';
import {createServer as netServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {routeOwner} from '../apps/web/lib/app-route.mjs';

const repo = resolve(import.meta.dirname, '..');
const web = join(repo, 'apps/web');
const root = resolve(repo, process.env.DSSK_SIBLING_ROOT ?? '..');
const argv = process.argv.slice(2);
const dash = argv.indexOf('--');
const opts = dash < 0 ? argv : argv.slice(0, dash);
const pwArgs = dash < 0 ? [] : argv.slice(dash + 1);
const opt = (name, dflt) => { const i = opts.indexOf(name); return i < 0 ? dflt : opts[i + 1]; };
const refs = {components: 'main', typography: 'main'};
opts.forEach((o, i) => { if (o === '--ref') { const [k, v] = opts[i + 1].split('='); refs[k] = v; } });
const ports = {studio: +opt('--studio-port', 4838), components: +opt('--components-port', 4842), typography: +opt('--typography-port', 4846), gateway: +opt('--gateway-port', 4640)};
const gateway = `http://127.0.0.1:${ports.gateway}`;

// 로컬에서 직접 띄우는 세 앱은 gateway 로, 나머지는 운영 origin 으로 연다(`foundations` 만 주소가 `-foundation` 단수).
const PROD = {COLOR: 'color', TYPOGRAPHY: 'typography', FOUNDATIONS: 'foundation', COMPONENTS: 'components', DATA_VIZ: 'data-viz', LAYOUT: 'layout', STUDIO: 'studio', EXPLORE: 'explore', DEVELOPER: 'developer'};
const LOCAL = new Set(['STUDIO', 'COMPONENTS', 'TYPOGRAPHY']);
const origins = Object.fromEntries(Object.entries(PROD).map(([k, slug]) => [`STATIC_KIT_${k}_ORIGIN`, LOCAL.has(k) ? gateway : `https://design-system-static-kit-${slug}.vercel.app`]));
const originsKey = createHash('sha256').update(JSON.stringify(origins)).digest('hex').slice(0, 10);
const env = {...process.env, ...origins};
delete env.DSK_TEST_BASE_URL;

const log = (...a) => console.log('[integration]', ...a);
const die = msg => { console.error('[integration] 중단:', msg); cleanup(); process.exit(2); };
const run = (cmd, args, o = {}) => { const r = spawnSync(cmd, args, {stdio: 'inherit', env, ...o}); if (r.status !== 0) die(`${cmd} ${args.join(' ')} 실패(${r.status})`); };
const children = [];
function cleanup() { for (const c of children) { try { c.kill('SIGTERM'); } catch {} } gw?.close(); }
let gw;
process.on('SIGINT', () => { cleanup(); process.exit(130); });
process.on('SIGTERM', () => { cleanup(); process.exit(143); });

const free = port => new Promise(ok => { const s = netServer(); s.once('error', () => ok(false)); s.listen(port, '127.0.0.1', () => s.close(() => ok(true))); });
for (const [name, port] of Object.entries(ports)) if (!(await free(port))) die(`포트 ${port}(${name})를 다른 프로세스가 쓰고 있습니다. --${name}-port 로 빈 포트를 주세요.`);
if (!process.env.DSK_CHROMIUM_EXECUTABLE) die('DSK_CHROMIUM_EXECUTABLE 이 필요합니다(로컬 Chromium 실행 파일 경로).');

// ---- 1. 형제 앱 준비: 저장소는 읽기만, 임시 폴더에 풀어 빌드한다.
const work = join(realpathSync(tmpdir()), 'dssk-studio-integration');
mkdirSync(work, {recursive: true});
function prepare(app) {
  const src = join(root, app);
  if (!existsSync(join(src, '.git'))) die(`${src} 저장소가 없습니다.`);
  const sha = spawnSync('git', ['-C', src, 'rev-parse', `${refs[app]}^{commit}`], {encoding: 'utf8'}).stdout.trim();
  if (!sha) die(`${app} 의 ${refs[app]} 를 찾지 못했습니다.`);
  const dir = join(work, `${app}-${sha.slice(0, 12)}-${originsKey}`);
  if (existsSync(join(dir, '.integration-built'))) { log(`${app} ${sha.slice(0, 7)} 빌드 재사용`); return {dir, sha}; }
  rmSync(dir, {recursive: true, force: true});
  mkdirSync(dir, {recursive: true});
  log(`${app} ${sha.slice(0, 7)} 를 ${dir} 에 풀어 빌드`);
  run('sh', ['-c', `git -C "${src}" archive ${sha} | tar -x -C "${dir}"`]);
  // git 에 없는 입력: Core 릴리스 tarball(CORE-PIN 의 sha256 과 대조)과 비공개 site/ 폴더.
  const pin = JSON.parse(readFileSync(join(dir, 'CORE-PIN.json'), 'utf8'));
  const tgz = join(root, 'core/release', `core-${pin.version}.tgz`);
  if (!existsSync(tgz)) die(`${tgz} 가 없습니다(${app} 는 Core ${pin.version} 고정).`);
  mkdirSync(join(dir, 'vendor'), {recursive: true});
  cpSync(tgz, join(dir, 'vendor/core.tgz'));
  const got = createHash('sha256').update(readFileSync(join(dir, 'vendor/core.tgz'))).digest('hex');
  if (got !== pin.sha256) die(`${app} Core tarball sha256 불일치: ${got} ≠ ${pin.sha256}`);
  if (!existsSync(join(src, 'site'))) die(`${join(src, 'site')} (비공개 입력)가 없습니다.`);
  cpSync(join(src, 'site'), join(dir, 'site'), {recursive: true});
  run('npm', ['ci', '--no-audit', '--no-fund'], {cwd: dir});
  run('npm', ['run', 'build'], {cwd: dir});
  writeFileSync(join(dir, '.integration-built'), sha + '\n');
  return {dir, sha};
}
const sib = {components: prepare('components'), typography: prepare('typography')};

// ---- 2. Studio 빌드(origin 설정이 정적 페이지에 들어가므로 같은 설정으로 빌드한다).
const stamp = join(repo, 'apps/web/.next/.integration-origins');
if (opts.includes('--reuse-studio-build') && existsSync(stamp) && readFileSync(stamp, 'utf8').trim() === originsKey) log('Studio 빌드 재사용');
else { run('npm', ['run', 'build'], {cwd: repo}); writeFileSync(stamp, originsKey + '\n'); }

// ---- 3. 서버 기동
const logs = join(work, 'logs');
mkdirSync(logs, {recursive: true});
function start(name, cwd, port) {
  const out = openSync(join(logs, `${name}-${port}.log`), 'w');
  const c = spawn('npx', ['next', 'start', '-p', String(port), '-H', '127.0.0.1'], {cwd, env, stdio: ['ignore', out, out]});
  children.push(c);
  c.on('exit', code => { if (code) console.error(`[integration] ${name} 서버가 종료됨(${code}) — ${join(logs, `${name}-${port}.log`)}`); });
}
start('studio', web, ports.studio);
start('components', join(sib.components.dir, 'apps/web'), ports.components);
start('typography', join(sib.typography.dir, 'apps/web'), ports.typography);
async function ready(port, path) {
  for (let i = 0; i < 90; i++) {
    const ok = await new Promise(r => { const q = httpRequest({host: '127.0.0.1', port, path, timeout: 2000}, res => { res.resume(); r(res.statusCode < 500); }); q.on('error', () => r(false)); q.on('timeout', () => { q.destroy(); r(false); }); q.end(); });
    if (ok) return;
    await new Promise(r => setTimeout(r, 1000));
  }
  die(`포트 ${port} 서버가 뜨지 않았습니다. 로그: ${logs}`);
}
await ready(ports.studio, '/studio');
await ready(ports.components, '/components');
await ready(ports.typography, '/materials/typography');

// ---- 4. gateway: 한 origin 에서 경로 소유자에게 나눠 준다.
// 페이지는 Studio 의 routeOwner(주소 소유표)대로, 정적 자산(/_next·/fonts·/previews 등)과 /platform·/api 는 요청을 낸 페이지(Referer)의 소유자를 먼저 본다.
const upstream = {studio: ports.studio, components: ports.components, typography: ports.typography};
const SHARED = /^\/(_next\/|fonts\/|previews\/|specimens\/|chart-catalog-previews\/|platform\/|api\/|favicon)/;
const assetOwner = new Map();
const refererOwner = req => { try { const u = new URL(req.headers.referer ?? ''); return routeOwner(u.pathname + u.search); } catch { return null; } };
function candidates(req) {
  const u = new URL(req.url, gateway);
  const order = [];
  if (SHARED.test(u.pathname)) order.push(assetOwner.get(u.pathname + u.search), refererOwner(req), 'studio', 'components', 'typography');
  else { const o = routeOwner(u.pathname + u.search); order.push(o, refererOwner(req), 'studio', 'components', 'typography'); }
  return [...new Set(order.filter(o => upstream[o]))];
}
// 소유표에 없는 경로(예: Components 상세의 /availability 같은 자기 앱 보조 요청)는 요청을 낸 페이지의 소유자부터 차례로 물어본다.
const probing = req => SHARED.test(new URL(req.url, gateway).pathname) || routeOwner(req.url) === null;
const fix = (h, port) => Object.fromEntries(Object.entries(h).map(([k, v]) => [k, k === 'location' && typeof v === 'string' ? v.replace(`http://127.0.0.1:${port}`, gateway) : v]));
// 운영에서는 앱마다 origin 이 달라 앱을 넘는 링크가 항상 전체 페이지 이동이다. 여기서는 origin 이 같아 Next 링크가 RSC 조각만 받아 가려 하는데,
// 다른 앱의 조각은 이쪽 클라이언트가 해석하지 못한다. 페이지 소유자가 요청을 낸 페이지의 소유자와 다르면 RSC 요청을 일반 HTML 로 바꿔
// Next 가 "조각이 아님"으로 보고 전체 페이지 이동으로 돌리게 한다(운영과 같은 동작).
function crossApp(req, owner) {
  const from = refererOwner(req);
  return !!req.headers.rsc && !!from && from !== owner && !SHARED.test(new URL(req.url, gateway).pathname);
}
function forward(req, body, list, res) {
  const [owner, ...rest] = list;
  const port = upstream[owner];
  const headers = {...req.headers, host: `127.0.0.1:${port}`};
  let path = req.url;
  if (crossApp(req, owner)) {
    for (const k of Object.keys(headers)) if (k === 'rsc' || k.startsWith('next-router-') || k === 'next-url') delete headers[k];
    const u = new URL(path, gateway); u.searchParams.delete('_rsc'); path = u.pathname + u.search;
  }
  const up = httpRequest({host: '127.0.0.1', port, method: req.method, path, headers}, ur => {
    // 정적 자산·공용·소유 미상 경로만 다음 소유자에게 넘긴다. 소유자가 정해진 페이지의 404 는 그대로 돌려줘야 시험이 진짜 404 를 본다.
    if (ur.statusCode === 404 && rest.length && probing(req)) { ur.resume(); return forward(req, body, rest, res); }
    if (ur.statusCode < 400 && SHARED.test(new URL(req.url, gateway).pathname)) assetOwner.set(new URL(req.url, gateway).pathname + new URL(req.url, gateway).search, owner);
    res.writeHead(ur.statusCode, fix(ur.headers, port));
    ur.pipe(res);
  });
  up.on('error', e => { res.writeHead(502); res.end(`gateway: ${owner} ${e.message}`); });
  up.end(body);
}
gw = createServer((req, res) => {
  const chunks = [];
  req.on('data', c => chunks.push(c)).on('end', () => { const list = candidates(req); if (!list.length) { res.writeHead(404); return res.end(); } forward(req, Buffer.concat(chunks), list, res); });
}).listen(ports.gateway, '127.0.0.1');
log(`gateway ${gateway}  studio:${ports.studio} components:${ports.components}(${sib.components.sha.slice(0, 7)}) typography:${ports.typography}(${sib.typography.sha.slice(0, 7)})`);

// ---- 5. 시험 실행
if (opts.includes('--serve')) { log('--serve: Ctrl-C 로 종료합니다.'); await new Promise(() => {}); }
// gateway 가 이 프로세스 안에서 돌므로 동기 실행(spawnSync)을 쓰면 요청을 받지 못한다.
// 형제 origin 이 설정돼 있다는 전제와 어긋나는 @standalone 시험(설정 없음을 확인하는 시험)은 단독 실행의 몫이다.
const grep = pwArgs.some(a => a === '-g' || a.startsWith('--grep')) ? [] : ['--grep-invert', '@standalone'];
const pw = spawn('npx', ['playwright', 'test', ...pwArgs, ...grep], {cwd: web, stdio: 'inherit', env: {...env, DSK_TEST_BASE_URL: gateway}});
children.push(pw);
pw.on('exit', code => { cleanup(); process.exit(code ?? 1); });
