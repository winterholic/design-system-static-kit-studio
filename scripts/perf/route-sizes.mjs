// 라우트별 First Load JS(raw/gzip)와 청크 상위 N개. 사용: node scripts/perf/route-sizes.mjs [web 디렉터리] [상위 N]
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {join, resolve} from 'node:path';
const web = resolve(process.argv[2] ?? 'apps/web'), N = Number(process.argv[3] ?? 10), next = join(web, '.next');
const sz = f => { const b = readFileSync(join(next, f)); return {raw: b.length, gz: gzipSync(b).length}; };
const build = JSON.parse(readFileSync(join(next, 'build-manifest.json'), 'utf8'));
const common = [...new Set([...build.polyfillFiles, ...build.rootMainFiles])];
const sum = files => files.reduce((a, f) => { const s = sz(f); return {raw: a.raw + s.raw, gz: a.gz + s.gz}; }, {raw: 0, gz: 0});
const kb = n => (n / 1024).toFixed(1) + 'KB';
const rows = [];
(function walk(dir, rel) {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e), r = rel + '/' + e;
    if (statSync(p).isDirectory()) walk(p, r);
    else if (e === 'page_client-reference-manifest.js') {
      const text = readFileSync(p, 'utf8'); const m = text.match(/__RSC_MANIFEST\["([^"]+)"\]\s*=\s*(\{.*\})\s*;?\s*$/s);
      const man = JSON.parse(m[2]); const entry = Object.values(man.entryJSFiles ?? {}).flat();
      const files = [...new Set([...common, ...entry.map(f => f.replace(/^\/?(_next\/)?/, '').replace(/^/, ''))])].map(f => f.startsWith('static/') ? f : f);
      rows.push({route: m[1].replace(/\/page$/, '') || '/', ...sum(files.filter(f => { try { statSync(join(next, f)); return true; } catch { return false; } }))});
    }
  }
})(join(next, 'server/app'), '');
console.log('route\tFirstLoad raw\tgzip');
for (const r of rows.sort((a, b) => b.raw - a.raw)) console.log(`${r.route}\t${kb(r.raw)}\t${kb(r.gz)}`);
const chunks = readdirSync(join(next, 'static/chunks')).filter(f => f.endsWith('.js')).map(f => ({f, ...sz('static/chunks/' + f)})).sort((a, b) => b.raw - a.raw);
console.log('\ntop chunks\traw\tgzip');
for (const c of chunks.slice(0, N)) console.log(`${c.f}\t${kb(c.raw)}\t${kb(c.gz)}`);
console.log('total JS chunks', chunks.length, kb(chunks.reduce((a, c) => a + c.raw, 0)), kb(chunks.reduce((a, c) => a + c.gz, 0)));
