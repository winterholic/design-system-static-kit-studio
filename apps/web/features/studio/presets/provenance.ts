// 프리셋에서 연 문서의 출처(provenance)와 "프리셋 범위" 판정. 시작 번들에 들어가므로 Core 프리셋 모듈은 가져오지 않는다.
// CURATED-PRESETS §5: 콘텐츠만 바꾸면 선택 재료가 유지되고, 그 밖의 변경은 프리셋을 벗어난(fork) 문서다.
import type {Core} from '../core';
import type {Blueprint, Node} from '../types';

export type ExactRef = {id: string; revision: string; digest: string};

export type PresetLink = {
  presetRef: ExactRef;
  title: string;
  inputDigest: string;
  outputDigest: string;
  demo: boolean;
  /** Core manifest 상태 그대로(technical-pass 등). 승인 여부는 Core가 말한 것만 옮긴다. */
  status: string;
  visualReview: string;
  coreVersion: string;
  catalogVersion: string;
  /** 허용 override(bindingKey → 허용값). 이 축의 값 변경은 범위 안이다. */
  overrides: Record<string, string[]>;
  /** 조립 직후 문서의 골격 서명. 현재 문서의 서명과 같으면 콘텐츠만 바뀐 것이다. */
  sig: string;
  /** 연 직후 문서 전체의 지문. 같으면 한 글자도 고치지 않은 것이다. */
  fp: string;
};

export type PresetScope = 'unchanged' | 'content-only' | 'outside';

const enumFields = new Map<string, Set<string>>();
/** 값이 카탈로그 enum 인 노드 속성(variant, kind, ratio …)은 콘텐츠가 아니라 구성이다. 글·링크·목록 내용은 콘텐츠다. */
function structuralProps(core: Core, type: string): Set<string> {
  let s = enumFields.get(type);
  if (!s) {
    s = new Set();
    const spec = core.service.getComponentSpec({type});
    if (spec.ok) for (const [k, f] of Object.entries(spec.value.fields)) if (Array.isArray(f.enum)) s.add(k);
    enumFields.set(type, s);
  }
  return s;
}

function nodeSig(core: Core, n: Node): unknown {
  const props = structuralProps(core, n.type);
  const own: Record<string, unknown> = {};
  for (const k of Object.keys(n).sort()) if (props.has(k)) own[k] = n[k];
  return [n.type, own, Array.isArray(n.children) ? n.children.map(c => nodeSig(core, c)) : null];
}

/** 선택 재료(최상위 값, 허용 override 제외)와 트리 골격(노드 type·구성 속성·자식 구조)의 서명. 이름·chrome 문구·글 내용은 빠진다. */
export function skeletonSig(core: Core, doc: Blueprint, overrides: Record<string, string[]> = {}): string {
  const top: Record<string, unknown> = {};
  for (const k of Object.keys(doc).sort()) {
    if (k === 'tree' || k === 'name' || k === 'chrome') continue;
    if (Object.hasOwn(overrides, k) && overrides[k].includes(String(doc[k]))) continue;
    top[k] = doc[k];
  }
  return JSON.stringify([top, nodeSig(core, doc.tree as Node)]);
}

/** 문서 전체의 32비트 지문(길이 포함). 변경 유무를 가르는 데만 쓰고 보안 용도가 아니다. */
export function docFingerprint(doc: Blueprint): string {
  const text = JSON.stringify(doc);
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return `${text.length}.${h.toString(36)}`;
}

export function presetScope(core: Core, link: PresetLink, doc: Blueprint): PresetScope {
  if (docFingerprint(doc) === link.fp) return 'unchanged';
  return skeletonSig(core, doc, link.overrides) === link.sig ? 'content-only' : 'outside';
}

export const STATUS_LABEL: Record<string, string> = {
  'technical-pass': '기술 검증 통과(technical-pass)',
  draft: '초안(draft)',
  'visual-review': '시각 검수 중(visual-review)',
  approved: '승인됨(approved)',
  deprecated: '폐기 예정(deprecated)',
  withheld: '보류(withheld)',
};
export const VISUAL_LABEL: Record<string, string> = {'pending-human': '사람의 시각 검수 대기(pending-human)'};

export function isPresetLink(x: unknown): x is PresetLink {
  const r = x as PresetLink | null;
  const ref = r?.presetRef;
  return !!r && typeof r === 'object' && !!ref && typeof ref.id === 'string' && typeof ref.revision === 'string' && typeof ref.digest === 'string'
    && typeof r.title === 'string' && typeof r.inputDigest === 'string' && typeof r.outputDigest === 'string' && typeof r.demo === 'boolean'
    && typeof r.status === 'string' && typeof r.visualReview === 'string' && typeof r.sig === 'string' && typeof r.fp === 'string' && !!r.overrides && typeof r.overrides === 'object';
}
