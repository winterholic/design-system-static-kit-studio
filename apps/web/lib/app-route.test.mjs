import {test} from 'node:test';
import assert from 'node:assert/strict';
import {appHref,routeOwner,sanitizeOrigins,appOwner} from './app-route.mjs';
import layoutIds from './layout-owned-ids.json' with {type:'json'};
import chartIds from './chart-owned-ids.json' with {type:'json'};
test('only the Studio-owned explicit pages and view/export endpoints stay local',()=>{
 assert.equal(appOwner,'studio');
 for(const path of ['/','/studio','/studio/assemble','/studio/agent-runs','/studio/civic-learning','/studio/domain-pages','/studio/expression','/studio/external-study','/studio/library','/studio/native-study','/studio/purpose-recipes','/studio/spatial','/studio/study-compare','/studio/timeline','/studio/topology','/studio/trade','/studio/visual-study','/studio/workspaces','/platform/render?r=abc&part=blueprint&download=1','/platform/workspace-board?part=manifest&item=a&item=b','/platform/workspace-specimen','/api/studio/option-availability','/api/studio/native-study','/api/version','#main'])assert.equal(appHref(path),path,path);
 for(const path of ['/studio/unknown','/platform/unknown','/api/studio/layout-edit','/api/studio/chart-edit','/api/v1/platform/native-study','/api/v1/assemble','/api/v1/compile','/components/unknown/render','/studio/../studio/assemble','/%73tudio','//evil.test','/\\evil.test','/components/%2Fbad'])assert.equal(appHref(path),null,path);
});
test('outbound selected owner handoffs preserve exact selected query and hash',()=>{
 const cases=[
 ['/studio/layouts?layout=layout%3Abento&device=390','layout'],['/studio/page-compose?preset=api-success','layout'],['/studio/layout-parts?part=component%3Astack&option=gap-stretch','layout'],['/studio/layout-primitives?kind=tags&mode=dark','layout'],['/studio/charts?preset=erp-quarterly-revenue','data-viz'],['/studio/foundations?mode=dark','foundations'],['/components/purpose/table/log-viewer?tab=playground&c_note=%ED%95%9C%EA%B8%80#preview','components'],['/materials','foundations'],['/explore','explore'],['/docs','developer']];
 for(const [path,owner] of cases){
  assert.equal(routeOwner(path),owner);assert.equal(appHref(path,{}),null);assert.equal(appHref(path,{[owner]:'https://owner.test'}),'https://owner.test'+path);
 }
 const share='/studio?catalogVersion=2.6.0&component=stack&componentAxes=gap%3Atight#d=z.abc';
 const assembly='/studio/assemble?purpose=work-dashboard&palette=static-kit&device=390&c_unread=false#preview';
 assert.equal(appHref(share),share);assert.equal(appHref(assembly),assembly);
});
test('owner IDs are exact and detail filter cannot override ownership',()=>{
 assert.equal(layoutIds.length,37);assert.equal(chartIds.length,44);
 for(const id of layoutIds)assert.equal(routeOwner('/components/'+encodeURIComponent(id)+'?category=charts'),'layout');
 for(const id of chartIds)assert.equal(routeOwner('/components/'+encodeURIComponent(id)+'?kind=layout'),'data-viz');
 for(const id of ['section','grid','split','bento','master-detail','tabs-control','component:section'])assert.equal(routeOwner('/components/'+encodeURIComponent(id)+'?category=layouts'),'components');
 assert.equal(routeOwner('/components?kind=layout&category=charts'),null);
 assert.equal(routeOwner('/components?kind=layout&kind=chart-preset'),null);
 assert.equal(routeOwner('/components/layout%3Aunknown'),null);
});
test('invalid configured origins fail closed and cannot leak credentials into client props',()=>{
 const safe=sanitizeOrigins({layout:'https://user:private@layout.test',components:'https://components.test/path',studio:'https://studio.test/',explore:'http://localhost:3000'});
 assert.equal(safe.layout,undefined);assert.equal(safe.components,undefined);assert.equal(safe.studio,'https://studio.test');assert.equal(safe.explore,'http://localhost:3000');
 assert.ok(!JSON.stringify(safe).includes('private'));
});

test('Studio projected asset metadata and local route boundaries remain exact',async()=>{
 const {readFileSync,existsSync,readdirSync}=await import('node:fs');
 const site=new URL('../../../site/',import.meta.url);
 const data=JSON.parse(readFileSync(new URL('previews/previews-data.json',site),'utf8'));
 const available=JSON.parse(readFileSync(new URL('previews/app-asset-index.json',site),'utf8'));
 assert.equal(data.totalPreviews,30);assert.equal(Object.keys(data.items).length,30);
 assert.deepEqual(new Set(Object.values(data.items).map(x=>x.path)),new Set(available));
 const files=readdirSync(new URL('previews/',site)).filter(x=>x.endsWith('.svg')).map(x=>'/previews/'+x);
 assert.deepEqual(new Set(files),new Set(available));
 const kinds=new Set(['studio-purpose','platform','type-system','type-compare','type-specimen','explore-style','explore-layout']);
 for(const row of Object.values(data.items))assert.ok(kinds.has(row.kind)&&readFileSync(new URL(row.path.slice(1),site)).length>0);
 assert.equal(data.skipped.length,31);
 for(const row of data.skipped)assert.ok(['type-system','type-compare'].includes(row.kind));
 const app=new URL('../app/',import.meta.url);
 for(const page of ['','assemble','agent-runs','civic-learning','domain-pages','expression','external-study','library','native-study','purpose-recipes','spatial','study-compare','timeline','topology','trade','visual-study','workspaces']){
  const path=page?'/studio/'+page:'/studio';assert.equal(appHref(path),path);
  assert.ok(existsSync(new URL('studio/'+(page?page+'/':'')+'page.tsx',app)),path);
 }
 for(const page of ['layouts','page-compose','layout-parts','layout-primitives','charts','foundations'])assert.equal(existsSync(new URL('studio/'+page+'/page.tsx',app)),false);
 assert.ok(existsSync(new URL('api/studio/native-study/route.ts',app)));
 for(const path of ['api/v1/platform/native-study/route.ts','api/studio/layout-edit/route.ts','api/studio/chart-edit/route.ts'])assert.equal(existsSync(new URL(path,app)),false,path);
 const editor=readFileSync(new URL('../features/platform/NativeStudyEditor.tsx',import.meta.url),'utf8');
 assert.ok(editor.includes('/api/studio/native-study'));assert.ok(!editor.includes('/api/v1/platform/native-study'));
});
