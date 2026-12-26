// Run from apps/web after sync-static + Next production build.
// This guard never edits assets or fetches outside an explicitly supplied loopback origin.
import {readFile, readdir, lstat} from 'node:fs/promises';
import {resolve, dirname, basename} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

let web = resolve(import.meta.dirname, '..');
const fonts = {
  'PretendardGOVVariable.woff2': 'b097c96ed0bec69724bd07e357e399dde2869846c3b3da839526c8076f4d66b6',
  'NotoSerifKR-Variable.woff2': '5cb2160fbab99bacfc7aca467e7c2bd9581b475eba0ed86dd30e851b8df85b49',
  'JetBrainsMono-Variable.woff2': 'd882f8523510ef98b797b882e89b8a84e3fa3cf31a9d4951af3a11e3e1d2a26d'
};
const licenseFiles = ['JetBrainsMono-OFL.txt','NotoSerifKR-OFL.txt','PretendardGOV-OFL.txt'];
const sha = b => createHash('sha256').update(b).digest('hex');
const opts = process.argv.slice(2);
if (opts[0]==='--web') { assert(opts[1]); web=resolve(opts[1]); opts.splice(0,2); }
assert(opts.length === 0 || (opts.length===2 && opts[0]==='--origin'),
  'Usage: node scripts/font-route-guard.mjs [--web app-path] [--origin http://127.0.0.1:PORT]');
const origin = opts.length ? new URL(opts[1]) : null;
if (origin) {
  assert.equal(origin.protocol, 'http:');
  assert(['127.0.0.1','[::1]','localhost'].includes(origin.hostname));
  assert(origin.port && origin.pathname==='/' && !origin.search && !origin.hash && !origin.username && !origin.password);
}
const publicFiles = await readdir(resolve(web,'public/fonts'));
assert.deepEqual(publicFiles.sort(), [...licenseFiles].sort(), 'Only license TXT may be publicly copied; binary shadow would bypass dynamic route.');
const nft = resolve(web,'.next/server/app/fonts/[file]/route.js.nft.json');
const tracer = JSON.parse(await readFile(nft,'utf8'));
const resolvedTrace = new Set(tracer.files.map(f=>resolve(dirname(nft),f)));
const original = new Map();
for (const [file,expected] of Object.entries(fonts)) {
  const path=resolve(web,'assets/fonts',file);
  assert((await lstat(path)).isFile());
  const bytes=await readFile(path);
  assert.equal(bytes.subarray(0,4).toString('ascii'),'wOF2');
  assert.equal(sha(bytes),expected);
  assert(resolvedTrace.has(path), 'Missing actual Next runtime trace: '+file);
  original.set(file,bytes);
}
for (const file of licenseFiles) {
  const a=await readFile(resolve(web,'assets/fonts',file));
  const b=await readFile(resolve(web,'public/fonts',file));
  assert.deepEqual(b,a,'License copy drift: '+file);
  original.set(file,a);
}
console.log('PASS public fonts contain exact three license texts only; all three original WOFF2 SHA256 and actual NFT trace paths verified.');
if (origin) {
  async function req(file, search='') {
    const target = new URL('/fonts/'+encodeURIComponent(file)+search, origin);
    const res=await fetch(target,{redirect:'manual',headers:{'accept-encoding':'identity'}});
    return {res,bytes:Buffer.from(await res.arrayBuffer())};
  }
  for (const [file,expected] of Object.entries(fonts)) {
    const {res,bytes}=await req(file);
    assert.equal(res.status,200);
    assert.equal(res.headers.get('content-type'),'font/woff2');
    assert.equal(res.headers.get('x-font-sha256'),expected);
    assert.equal(res.headers.get('x-font-license'),'OFL-1.1');
    assert(res.headers.get('x-font-version'));
    assert.match(res.headers.get('cache-control')||'', /\bimmutable\b/i);
    // Next production may validly frame a dynamic font response as HTTP/1.1
    // chunked, even when the route supplied Content-Length. Never claim a
    // missing header; validate it when present and exact original bytes always.
    const declaredLength=res.headers.get('content-length');
    if(declaredLength!==null)assert.equal(Number(declaredLength),bytes.length);
    else assert.match(res.headers.get('transfer-encoding')||'', /\bchunked\b/i);
    assert.equal(bytes.length,original.get(file).length);
    assert.equal(sha(bytes),expected);
    assert.deepEqual(bytes,original.get(file));
    for (const query of ['?fail=1','?fail=true']) {
      const failed=await req(file,query);
      assert.equal(failed.res.status,404);
      assert.match(failed.res.headers.get('cache-control')||'', /\bno-store\b/i);
      assert.notEqual(failed.bytes.subarray(0,4).toString('ascii'),'wOF2');
    }
    console.log('PASS 200 integrity/headers, fail=1 404, fail=true 404: '+file);
  }
  const unknown=await req('unknown-font.woff2');
  assert.equal(unknown.res.status,404);
  for (const file of licenseFiles) {
    const {res,bytes}=await req(file);
    assert.equal(res.status,200);
    assert.deepEqual(bytes,original.get(file));
  }
  console.log('PASS unknown font 404 and all three exact public license texts; 13 HTTP checks.');
}
