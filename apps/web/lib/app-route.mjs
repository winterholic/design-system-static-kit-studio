import {ownerHref} from './owner-url.mjs';
import layoutIds from './layout-owned-ids.json' with {type:'json'};
import chartIds from './chart-owned-ids.json' with {type:'json'};
const own='studio';
const localPages=new Set(['/','/studio','/studio/assemble','/studio/agent-runs','/studio/civic-learning','/studio/domain-pages','/studio/expression','/studio/external-study','/studio/library','/studio/native-study','/studio/purpose-recipes','/studio/spatial','/studio/study-compare','/studio/timeline','/studio/topology','/studio/trade','/studio/visual-study','/studio/workspaces']);
const localEndpoints=new Set(['/platform/render','/platform/agent-run','/platform/civic-learning','/platform/expression','/platform/external-study','/platform/spatial','/platform/timeline','/platform/topology','/platform/trade','/platform/visual-study','/platform/workspace-board','/platform/workspace-specimen','/api/studio/option-availability','/api/studio/native-study','/api/version']);
const layoutWorkbench=new Set(['/studio/layouts','/studio/page-compose','/studio/layout-parts','/studio/layout-primitives']);
const layoutOwned=new Set(layoutIds);
const chartOwned=new Set(chartIds);

/** Only validated origins, never credentials, are serialized into the client header. @param {Record<string,string|undefined>} origins */
export function sanitizeOrigins(origins){
 return Object.fromEntries(Object.entries(origins).map(([name,value])=>{
  const target=ownerHref(value,'/');
  return [name,target?new URL(target).origin:undefined];
 }));
}
/** @param {string} raw @returns {string|null} */
export function routeOwner(raw){
 if(typeof raw!=='string'||!raw.startsWith('/')||raw.startsWith('//')||/[\\\u0000-\u001f\u007f]/u.test(raw)) return null;
 let u;try{u=new URL(raw,'https://local.invalid');}catch{return null;}
 if(u.origin!=='https://local.invalid'||u.pathname!==raw.split(/[?#]/u)[0])return null;
 const p=u.pathname,q=u.searchParams;
 if(localPages.has(p)||localEndpoints.has(p)||/^\/fonts\/[A-Za-z0-9.-]+$/.test(p))return own;
 if(layoutWorkbench.has(p))return 'layout';
 if(p==='/studio/charts')return 'data-viz';
 if(p==='/studio/foundations')return 'foundations';
 if(p==='/materials/typography')return 'typography';
 if(p==='/materials/color'||p==='/materials/palettes'||/^\/materials\/palettes\/[a-zA-Z0-9._-]+$/.test(p))return 'color';
 if(p==='/materials'||p==='/materials/styles'||p==='/materials/foundations'||/^\/materials\/foundations\/[a-zA-Z0-9._-]+$/.test(p))return 'foundations';
 if(p==='/explore/combos')return 'qa';
 if(p==='/explore'||p==='/explore/materials')return p==='/explore/materials'&&q.get('compare')==='chart'?'data-viz':'explore';
 if(p==='/docs'||p==='/docs/getting-started')return 'developer';
 if(p==='/components'){
  if(q.getAll('category').length>1||q.getAll('kind').length>1)return null;
  const category=q.get('category'),kind=q.get('kind');
  const chart=category==='charts'||kind==='chart-preset';
  const layout=category==='layouts'||['layout','layout-component','layout-primitive'].includes(kind??'');
  if(chart&&layout)return null;
  return chart?'data-viz':layout?'layout':'components';
 }
 if(/^\/components\/purpose\/[a-z0-9-]+\/[a-z0-9-]+$/.test(p))return 'components';
 const detail=/^\/components\/([^/]+)$/.exec(p);
 if(detail){
  let id;try{id=decodeURIComponent(detail[1]);}catch{return null;}
  if(!/^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(id))return null;
  if(chartOwned.has(id))return 'data-viz';
  if(layoutOwned.has(id))return 'layout';
  if(/^(chart-preset|layout|layout-primitive|layout-component):/.test(id))return null;
  return 'components';
 }
 return null;
}
/** @param {string} raw @param {Record<string,string|undefined>} origins */
export function appHref(raw,origins={}){
 if(typeof raw==='string'&&raw.startsWith('#'))return raw;
 const owner=routeOwner(raw);
 if(!owner)return null;
 return owner===own?raw:ownerHref(origins[owner],raw);
}
export const appOwner=own;
