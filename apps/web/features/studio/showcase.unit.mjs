import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeShare,encodeShare} from './share.ts';

test('all twelve 2.8.0 showcases survive the actual Studio share and boot path',async()=>{
  const {loadCore}=await import('./core.ts');
  const {computeBoot}=await import('./boot.ts');
  const {parseUrl}=await import('./url.ts');
  const {service,edit}=await loadCore();
  const list=service.listCatalog({kind:'showcase',limit:200});
  assert.equal(list.ok,true);
  assert.equal(list.value.items.length,12);
  assert.equal(typeof service.getShowcase,'function');
  for(const row of list.value.items){
    const original=service.getShowcase({id:row.id});
    assert.equal(original.ok,true,row.id);
    const doc=original.value;
    const shared={v:1,doc,origin:null,picked:{},modified:true};
    const token='j.'+Buffer.from(JSON.stringify(shared)).toString('base64url');
    const decoded=await decodeShare(token);
    assert.deepEqual(decoded,{ok:true,payload:shared});
    const boot=computeBoot(parseUrl(''),{kind:'empty'},{shared:decoded,sameSession:false});
    assert.equal(boot.phase,'ready',row.id);
    assert.deepEqual(boot.doc,doc,row.id);
    assert.equal(boot.doc.catalogVersion,'2.8.0');
    assert.equal(service.compileBlueprint(boot.doc,{include:['html']}).ok,true);
    const exported=await encodeShare({...shared,doc:boot.doc});
    assert.equal(exported.ok,true);
    assert.deepEqual((await decodeShare(exported.token)).payload.doc,doc);
    const imported=edit.applyOp(null,'importBlueprint',{blueprint:doc});
    assert.equal(imported.ok,true);
    assert.deepEqual(imported.doc,doc);
  }
});
