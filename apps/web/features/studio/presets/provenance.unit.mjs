import test from 'node:test';
import assert from 'node:assert/strict';
import * as service from '@winterholic/design-system-static-kit/service';
import * as edit from '@winterholic/design-system-static-kit/edit';
import {inspectPreset, listPresets, preparePreset, assemblePreset} from '@winterholic/design-system-static-kit/presets';
import {docFingerprint, isPresetLink, presetScope, skeletonSig} from './provenance.ts';
import {parseSaved, SCHEMA_VERSION} from '../storage.ts';

const core = {service, edit};
const P01 = listPresets().value.presets.find(p => p.ref.id === 'preset.operational-workspace').ref;
const overrides = {mode: ['light', 'dark'], density: ['compact', 'comfortable']};

function open() {
  const prepared = preparePreset({presetRef: P01, demo: true});
  const a = assemblePreset(prepared.value);
  assert.equal(a.ok, true);
  const r = edit.applyOp(null, 'importBlueprint', {blueprint: a.value.blueprint, discard: true});
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  const link = {
    presetRef: P01, title: 't', inputDigest: a.value.provenance.inputDigest, outputDigest: a.value.provenance.outputDigest, demo: true,
    status: 'technical-pass', visualReview: 'pending-human', coreVersion: '2.1.0', catalogVersion: a.value.provenance.catalogVersion, overrides,
    sig: skeletonSig(core, r.doc, overrides), fp: docFingerprint(r.doc),
  };
  return {doc: r.doc, link};
}

test('a freshly opened preset document is unchanged', () => {
  const {doc, link} = open();
  assert.equal(presetScope(core, link, doc), 'unchanged');
  assert.equal(isPresetLink(link), true);
});

test('content-only edits (title text, document name) stay within the preset', () => {
  const {doc, link} = open();
  const node = JSON.parse(JSON.stringify(doc));
  node.tree.children[0].title = '다른 제목';
  node.name = '다른 이름';
  assert.equal(presetScope(core, link, node), 'content-only');
});

test('a permitted override value keeps the scope, a locked material change leaves it', () => {
  const {doc, link} = open();
  const dark = {...doc, mode: doc.mode === 'dark' ? 'light' : 'dark'};
  assert.equal(presetScope(core, link, dark), 'content-only');
  assert.equal(presetScope(core, link, {...doc, theme: doc.theme === 'console' ? 'ledger' : 'console'}), 'outside');
  assert.equal(presetScope(core, link, {...doc, radius: doc.radius === 'round' ? 'square' : 'round'}), 'outside');
});

test('removing or adding a top-level node leaves the preset', () => {
  const {doc, link} = open();
  const fewer = JSON.parse(JSON.stringify(doc));
  fewer.tree.children.pop();
  assert.equal(presetScope(core, link, fewer), 'outside');
  const more = JSON.parse(JSON.stringify(doc));
  more.tree.children.push({type: 'divider'});
  assert.equal(presetScope(core, link, more), 'outside');
});

test('saved preset provenance round-trips and a malformed one is reported, not trusted', () => {
  const {doc, link} = open();
  const base = {schema: SCHEMA_VERSION, savedAt: 'x', doc, origin: null, picked: {}, selection: [], modified: false};
  const ok = parseSaved({...base, preset: link});
  assert.deepEqual(ok.preset, link);
  const bad = parseSaved({...base, preset: {...link, sig: 3}});
  assert.equal(bad.preset, null);
  assert.ok(bad.problems.some(p => p.includes('프리셋 출처')));
  assert.equal(parseSaved(base).preset, null);
});
