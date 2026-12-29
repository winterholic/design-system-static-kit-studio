'use client';
// 정확한 재료 선택: 빌드 시 만든 정적 색인(public/discovery)을 브라우저에서 createDiscovery 로 질의하고,
// 고른 exact ref 를 resolveSelection 으로 "지금 문서에 반영할 길이 있는가" 확인한 뒤에만 적용한다. 반영할 길이 없는 kind 는 Core 가 준 이유를 그대로 보인다.
import {useMemo, useRef, useState} from 'react';
import {createDiscovery} from '@winterholic/design-system-static-kit/discovery';
import {resolveSelection} from '@winterholic/design-system-static-kit/resolve';
import {Button, Input, Segmented} from '@/ui';
import {useStudio} from '../context';
import {DiagnosticList} from '../components/Banners';
import {Modal} from '../components/Dialogs';
import type {Diagnostic} from '../types';
import type {ExactRef} from './provenance';
import styles from './presets.module.css';

type Item = {ref: ExactRef; title: string; kind: string; reasons: string[]; facets: {registry?: string; quality?: string; group?: string | null}};
type Env<T> = {ok: true; value: T; warnings: Diagnostic[]} | {ok: false; errors: Diagnostic[]; warnings?: Diagnostic[]};
type Plan = {
  verified: {ref: ExactRef; kind: string; title: string}[];
  applied: {ref: ExactRef; kind: string; via: string; slot: string; value: string}[];
  unapplied: {ref: ExactRef; kind: string; code: string; reason: string}[];
  editSteps: {op: string; args: Record<string, any>}[];
};

const KINDS = [['', '전체'], ['theme', '테마'], ['axis-value', '스타일 축 값'], ['type-preset', '글자 조합'], ['palette', '팔레트'], ['type-system', '타입 시스템']];

function makeDiscovery() {
  const loader = async (path: string, opts?: {signal?: AbortSignal}) => {
    const res = await fetch(`/discovery/${path}`, {signal: opts?.signal});
    if (!res.ok) throw new Error(`색인 파일을 받지 못했습니다(${res.status}): ${path}`);
    return res.text();
  };
  return createDiscovery(loader);
}

export function DiscoverDialog() {
  const api = useStudio();
  const discovery = useMemo(makeDiscovery, []);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const [items, setItems] = useState<Item[] | null>(null);
  const [searchErrors, setSearchErrors] = useState<Diagnostic[]>([]);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<Item | null>(null);
  const [plan, setPlan] = useState<{plan: Plan; errors: Diagnostic[]} | null>(null);
  const [applied, setApplied] = useState(false);
  const seq = useRef(0);

  const search = async () => {
    const my = ++seq.current;
    setBusy(true); setSearchErrors([]); setPicked(null); setPlan(null); setApplied(false);
    try {
      const r = await discovery.discover({query: query.trim() || undefined, ...(kind ? {kind} : {}), limit: 12}) as Env<{items: Item[]}>;
      if (my !== seq.current) return;
      if (r.ok) setItems(r.value.items); else { setItems([]); setSearchErrors(r.errors); }
    } catch (e) {
      if (my === seq.current) { setItems([]); setSearchErrors([{code: 'DISCOVERY_LOAD', path: '$', message: String((e as Error).message), hint: '색인(/discovery)을 받지 못했습니다. 네트워크와 빌드 산출물을 확인하세요.'}]); }
    } finally { if (my === seq.current) setBusy(false); }
  };

  const pick = async (it: Item) => {
    setPicked(it); setPlan(null); setApplied(false);
    const r = await resolveSelection({refs: [it.ref], target: 'check', onUnsupported: 'report'}, {discovery}) as Env<Plan>;
    setPlan(r.ok ? {plan: r.value, errors: []} : {plan: {verified: [], applied: [], unapplied: [], editSteps: []}, errors: r.errors});
  };

  // 지금 문서(Blueprint)에 편집 연산으로 넣을 수 있는 것만 적용 가능이다. assembleDesign 요청 키(palette·type-system 등)는 새 조립에만 쓰인다.
  const editable = plan ? plan.plan.applied.filter(a => a.via.startsWith('edit.')) : [];
  const assembleOnly = plan ? plan.plan.applied.filter(a => !a.via.startsWith('edit.')) : [];
  const apply = () => {
    if (!plan) return;
    for (const step of plan.plan.editSteps) {
      if (step.op === 'setTheme') api.edit({kind: 'setTheme', theme: step.args.theme});
      else if (step.op === 'setAppearance') {
        if (step.args.mode) api.edit({kind: 'setMode', mode: step.args.mode});
        for (const [axis, value] of Object.entries(step.args.axes ?? {})) api.edit({kind: 'setAxis', axis, value: String(value)});
      }
    }
    setApplied(true);
  };

  return (
    <Modal title="재료 검색(정확한 ref로 선택)" onClose={api.closeDialog} className={styles.wide}>
      <p>정적 색인에서 재료를 찾고, 고른 재료가 지금 문서에 들어갈 수 있는지 Core가 확인한 뒤에만 적용합니다. 모델을 쓰지 않습니다.</p>
      <form className={styles.small} onSubmit={e => { e.preventDefault(); search(); }}>
        <Input id="discover-q" label="검색어" value={query} onChange={e => setQuery(e.target.value)} placeholder="예: 세리프, ledger, 다크" />
        <Segmented label="종류" value={kind} options={KINDS.map(([v, l]) => ({value: v, label: l}))} onChange={setKind} />
        <Button variant="primary" type="submit" disabled={busy} data-testid="discover-search">{busy ? '찾는 중…' : '검색'}</Button>
      </form>
      {searchErrors.length ? <div role="alert" data-testid="discover-errors"><DiagnosticList items={searchErrors} /></div> : null}
      {items ? (items.length ? (
        <ul className={styles.results} data-testid="discover-results">
          {items.map(it => (
            <li key={it.ref.id} className={styles.result} aria-current={picked?.ref.id === it.ref.id} data-ref={it.ref.id}>
              <strong>{it.title}</strong> <span className={styles.badge}>{it.kind}</span>
              <div className={styles.status}>{it.ref.id}@{it.ref.revision} · {it.ref.digest.slice(0, 19)} · 일치: {it.reasons.join(', ')}</div>
              <Button size="sm" onClick={() => pick(it)}>이 ref 고르기</Button>
            </li>
          ))}
        </ul>
      ) : <p role="status" data-testid="discover-empty">일치하는 재료가 없습니다. 색인이 완전하다면 없다는 뜻이고, 가장 가까운 것을 대신 보여 주지 않습니다.</p>) : null}
      {picked && plan ? (
        <section className={styles.note} aria-label="반영 가능 여부" data-testid="discover-plan">
          <p><strong>{picked.title}</strong> <code>{picked.ref.id}</code></p>
          {plan.errors.length ? <><p className={styles.fieldErr}>확인하지 못했습니다.</p><DiagnosticList items={plan.errors} /></> : null}
          {editable.length ? <p data-testid="discover-applicable">지금 문서에 반영할 수 있습니다: {editable.map(a => `${a.slot}=${a.value}`).join(', ')}.{api.state.session.preset ? ' 프리셋으로 연 문서라면 재료를 바꾸는 순간 "프리셋 범위를 벗어남"이 됩니다.' : ''}</p> : null}
          {assembleOnly.length ? <p data-testid="discover-assemble-only">지금 문서에는 반영할 수 없습니다: {assembleOnly.map(a => `${a.kind}(${a.slot})`).join(', ')}. 이 종류는 새 조립(assembleDesign) 요청에서만 쓰이고 Studio의 기존 문서를 편집하는 연산이 없습니다.</p> : null}
          {plan.plan.unapplied.map(u => <p key={u.ref.id} data-testid="discover-unapplied"><code>{u.code}</code> {u.reason}</p>)}
          {applied ? <p role="status" data-testid="discover-applied">적용했습니다. 문서가 거부했다면 편집 영역의 오류 안내에 이유가 나옵니다.</p> : null}
          <div className="btn-row"><Button variant="primary" disabled={!editable.length || !api.state.document.doc || applied} onClick={apply} data-testid="discover-apply">{applied ? '적용함' : '문서에 적용'}</Button></div>
        </section>
      ) : null}
      <div className="btn-row"><Button onClick={api.closeDialog}>닫기</Button></div>
    </Modal>
  );
}
