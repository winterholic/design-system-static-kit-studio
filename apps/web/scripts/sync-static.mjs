import {cp,mkdir,rm,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';

const web=resolve(import.meta.dirname,'..'),site=resolve(web,'../../site'),out=join(web,'public');
const files=JSON.parse(await readFile(join(web,'migration-static-files.json'),'utf8'));
await rm(out,{recursive:true,force:true});await mkdir(out,{recursive:true});
for(const f of files){if(f.startsWith('/')||f.split('/').includes('..'))throw Error('Unsafe static input');const to=join(out,f);await mkdir(resolve(to,'..'),{recursive:true});await cp(join(site,f),to);}
// Font binaries are served by the digest-checked /fonts/[file] route. A public duplicate bypasses the route (including ?fail=1).
await cp(join(web,'assets/fonts'),join(out,'fonts'),{recursive:true,filter:src=>!src.endsWith('.woff2')});


// Material-first P1 견본(scripts/produce-specimens.mjs 가 만든 커밋 자산). 선택기가 보여 줄 재료에 견본 항목이 없거나 manifest 가 어긋나면 빌드를 멈춘다:
// 선택기가 전체 페이지 그림이나 빈 칸으로 조용히 돌아가면 안 된다.
const {readFile:read,writeFile,stat}=await import('node:fs/promises');
const {validateSpecimenManifest,SPECIMEN_RULES_REVISION}=await import('@winterholic/design-system-static-kit/specimens');
const {specimenJobs}=await import('../features/studio/specimen-jobs.mjs');
const {buildSpecimenIndex}=await import('../features/studio/specimen-index.mjs');
const manifest=JSON.parse(await read(join(web,'specimens/manifest.json'),'utf8'));
const problems=validateSpecimenManifest(manifest,{refs:specimenJobs().map(j=>j.ref)});
if(manifest.rulesRevision!==SPECIMEN_RULES_REVISION)problems.push(`rulesRevision ${manifest.rulesRevision} ≠ Core ${SPECIMEN_RULES_REVISION}`);
for(const it of manifest.items){if(it.status==='failed')problems.push(`failed specimen ${it.ref}: ${it.reason}`);if(it.status==='generated'&&!(await stat(join(web,'specimens',it.asset.split('/').pop())).catch(()=>null)))problems.push(`missing asset ${it.asset}`);}
const committed=await read(join(web,'specimens/index.json'),'utf8');
if(committed!==JSON.stringify(buildSpecimenIndex(manifest))+'\n')problems.push('specimens/index.json 이 manifest 와 다릅니다(produce-specimens 를 다시 돌리세요)');
if(problems.length)throw Error('specimens invalid: '+problems.slice(0,6).join('; '));
await cp(join(web,'specimens'),join(out,'specimens'),{recursive:true,filter:src=>!src.endsWith('manifest.json')&&!src.endsWith('index.json')});
console.log(`sync-static: ${manifest.items.filter(i=>i.status==='generated').length} P1 specimens, ${manifest.items.filter(i=>i.status==='unsupported').length} contextual-only`);

// 시작 화면 페이지 유형 카드 그림(P4). 색인이 가리키는 자산이 모두 있어야 한다.
const purposes=JSON.parse(await read(join(web,'specimens/purposes/index.json'),'utf8'));
for(const [id,it] of Object.entries(purposes.items))if(!(await stat(join(web,'specimens/purposes',it.src.split('/').pop())).catch(()=>null)))throw Error(`missing purpose thumb ${id}: ${it.src}`);
