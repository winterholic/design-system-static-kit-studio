'use client';
// 프리셋으로 시작(CURATED-PRESETS §4): browse → inspect → prepare → assemble → review → Studio 로 열기.
// 모든 값은 Core 프리셋 API(listPresets/inspectPreset/preparePreset/assemblePreset)가 낸 그대로이며, 이 파일은 표시와 입력 수집만 한다.
// 승인 상태는 Core 가 준 status 를 옮겨 적는다(승인됨 표기 금지). 미리보기는 assemblePreset 이 낸 html 이다(정적 이미지가 아니다).
import {useEffect, useMemo, useRef, useState} from 'react';
import {inspectPreset, listPresets, preparePreset, assemblePreset} from '@winterholic/design-system-static-kit/presets';
import {Button, Segmented} from '@/ui';
import {useStudio} from '../context';
import {needsConfirm} from '../model';
import {DiagnosticList} from '../components/Banners';
import {Modal} from '../components/Dialogs';
import type {Diagnostic} from '../types';
import {FieldEditor, type Constraint, type FieldError} from './FieldEditor';
import {docFingerprint, skeletonSig, STATUS_LABEL, VISUAL_LABEL, type ExactRef, type PresetLink} from './provenance';
import styles from './presets.module.css';

type Envelope<T> = {ok: true; value: T; warnings: Diagnostic[]} | {ok: false; errors: Diagnostic[]; warnings: Diagnostic[]};
type ListItem = {ref: ExactRef; title: string; description: string; mode: string; status: string; visualReview: string; supportedTasks: string[]; notFor: string[]; supportedContentScope: string};
type Summary = {
  fixed: Record<string, unknown>;
  editable: {key: string; label: string; type: string; required: boolean; constraints: Constraint}[];
  overrides: {bindingKey: string; allowedValues: string[]}[];
  states: string[];
  unsupported: Record<string, string>;
};
type Prepared = {presetRef: ExactRef; demo: boolean; inputs: Record<string, unknown>; overrides: Record<string, string>; inputDigest: string; filledFromFixture: string[]; omittedOptional: string[]; review: {status: string; visual: string; envelope: string; note: string}};
type Assembled = {html: string; blueprint: Record<string, any>; demo: boolean; provenance: {presetRef: ExactRef; inputDigest: string; outputDigest: string; coreVersion: string; catalogVersion: string; demo: boolean}; review: {status: string; visual: string; envelope: string}};

const call = <T,>(fn: () => unknown) => fn() as Envelope<T>;
const stripInputs = (p: string) => p.replace(/^\$args\.inputs\.?/, '');

/** 미리보기 iframe. 배율은 칸 폭에 맞추고, 문서는 sandbox="" 로 렌더만 한다. */
function Frame({html, device}: {html: string; device: 390 | 1280}) {
  const host = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const scale = w > 0 ? Math.min(1, w / device) : 1, height = 1600;
  return (
    <div ref={host} className={styles.frameHost} style={{maxHeight: '70vh', overflowY: 'auto'}} data-testid="preset-preview-host">
      <div style={{width: device * scale, height: height * scale}}>
        <iframe title="프리셋 조립 미리보기" sandbox="" srcDoc={html} className={styles.frame} style={{width: device, height, transform: `scale(${scale})`}} data-testid="preset-preview-frame" data-device={device} />
      </div>
    </div>
  );
}

export function PresetDialog() {
  const api = useStudio();
  const list = useMemo(() => call<{presets: ListItem[]}>(() => listPresets()), []);
  const [ref, setRef] = useState<ExactRef | null>(null);
  const [inputs, setInputs] = useState<Record<string, unknown>>({});
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [demo, setDemo] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [assembled, setAssembled] = useState<{out: Assembled; at: string} | null>(null);
  const [assembleErrors, setAssembleErrors] = useState<Diagnostic[]>([]);
  const [device, setDevice] = useState<390 | 1280>(1280);
  const [confirming, setConfirming] = useState(false);
  const [openErrors, setOpenErrors] = useState<Diagnostic[]>([]);

  const items = list.ok ? list.value.presets : [];
  const item = ref ? items.find(p => p.ref.id === ref.id && p.ref.revision === ref.revision) ?? null : null;
  const inspected = useMemo(() => (ref ? call<{summary: Summary}>(() => inspectPreset(ref, {fields: ['summary']})) : null), [ref]);
  const summary = inspected?.ok ? inspected.value.summary : null;

  const cleanInputs = useMemo(() => Object.fromEntries(Object.entries(inputs).filter(([, v]) => v !== undefined)), [inputs]);
  const cleanOverrides = useMemo(() => Object.fromEntries(Object.entries(overrides).filter(([, v]) => v)), [overrides]);
  const prepared = useMemo(() => (ref && submitted ? call<Prepared>(() => preparePreset({presetRef: ref, inputs: cleanInputs, demo, ...(Object.keys(cleanOverrides).length ? {overrides: cleanOverrides} : {})})) : null), [ref, submitted, cleanInputs, demo, cleanOverrides]);
  const errors = prepared && !prepared.ok ? prepared.errors : [];
  const fieldErrors: FieldError[] = errors.map(e => ({path: stripInputs(e.path), message: e.message, code: e.code}));
  const fresh = !!(assembled && prepared?.ok && prepared.value.inputDigest === assembled.out.provenance.inputDigest);

  const choose = (r: ExactRef) => { setRef(r); setInputs({}); setOverrides({}); setDemo(false); setSubmitted(false); setAssembled(null); setAssembleErrors([]); setConfirming(false); setOpenErrors([]); };

  const assemble = () => {
    setSubmitted(true);
    setAssembleErrors([]);
    if (!ref) return;
    const p = call<Prepared>(() => preparePreset({presetRef: ref, inputs: cleanInputs, demo, ...(Object.keys(cleanOverrides).length ? {overrides: cleanOverrides} : {})}));
    if (!p.ok) { setAssembled(null); return; }
    const a = call<Assembled>(() => assemblePreset(p.value));
    if (!a.ok) { setAssembled(null); setAssembleErrors(a.errors); return; }
    setAssembled({out: a.value, at: p.value.inputDigest});
  };

  const open = () => {
    if (!ref || !item || !assembled || !api.core || !summary) return;
    const a = assembled.out;
    const probe = api.core.edit.applyOp(null, 'importBlueprint', {blueprint: a.blueprint, discard: true});
    if (!probe.ok) { setOpenErrors(probe.errors); return; }
    setOpenErrors([]);
    const allow = Object.fromEntries(summary.overrides.map(o => [o.bindingKey, o.allowedValues]));
    const link: PresetLink = {
      presetRef: a.provenance.presetRef, title: item.title, inputDigest: a.provenance.inputDigest, outputDigest: a.provenance.outputDigest, demo: a.demo,
      status: a.review.status, visualReview: a.review.visual, coreVersion: a.provenance.coreVersion, catalogVersion: a.provenance.catalogVersion,
      overrides: allow, sig: skeletonSig(api.core, probe.doc, allow), fp: docFingerprint(probe.doc),
    };
    api.edit({kind: 'startPreset', blueprint: a.blueprint, link});
    api.closeDialog();
  };
  const onOpenClick = () => { if (needsConfirm(api.state) && !confirming) setConfirming(true); else open(); };

  return (
    <Modal title="프리셋으로 시작" onClose={api.closeDialog} className={styles.wide}>
      <p className="visually-hidden" data-testid="preset-dialog-ready">프리셋 목록을 불러왔습니다.</p>
      {!list.ok ? <div role="alert"><p>프리셋 목록을 불러오지 못했습니다.</p><DiagnosticList items={list.errors} /></div> : null}
      {!ref ? (
        <>
          <div className={styles.note} role="note" data-testid="preset-review-note">
            <p><strong>검수 상태</strong>: 이 목록의 프리셋은 모두 기술 검증만 통과했고 사람의 시각 검수는 아직 받지 않았습니다. 승인된 프리셋이 아닙니다.</p>
            <p>AI를 쓰지 않습니다. 같은 입력과 같은 Core 버전이면 같은 문서가 나옵니다.</p>
          </div>
          <ul className={styles.list} data-testid="preset-list">
            {items.map(p => (
              <li key={`${p.ref.id}@${p.ref.revision}`} className={styles.card} data-preset={p.ref.id}>
                <h3>{p.title}</h3>
                <p><span className={styles.badge} data-testid="preset-status">{STATUS_LABEL[p.status] ?? p.status}</span><span className={styles.badge}>{VISUAL_LABEL[p.visualReview] ?? p.visualReview}</span></p>
                <p>{p.description}</p>
                <p className={styles.status}>{p.ref.id}@{p.ref.revision} · digest {p.ref.digest.slice(0, 12)}</p>
                <Button size="sm" variant="primary" onClick={() => choose(p.ref)}>입력 계약 보기</Button>
              </li>
            ))}
          </ul>
          {list.ok ? <ListWarnings items={list.warnings} /> : null}
        </>
      ) : item && summary ? (
        <>
          <p><Button size="sm" variant="quiet" onClick={() => setRef(null)}>목록으로</Button></p>
          <div className={styles.layout}>
            <div className={styles.col}>
              <h3 className={styles.sub} data-testid="preset-title">{item.title}</h3>
              <p><span className={styles.badge}>{STATUS_LABEL[item.status] ?? item.status}</span><span className={styles.badge}>{VISUAL_LABEL[item.visualReview] ?? item.visualReview}</span><span className={styles.badge}>{item.mode}</span></p>
              <p className={styles.status}>{item.ref.id}@{item.ref.revision} · digest {item.ref.digest}</p>
              <h4 className={styles.sub}>고정되는 것</h4>
              <dl className={styles.facts} data-testid="preset-fixed">
                {Object.entries(summary.fixed).filter(([, v]) => typeof v === 'string').map(([k, v]) => <div key={k} style={{display: 'contents'}}><dt>{k}</dt><dd>{String(v)}</dd></div>)}
              </dl>
              <h4 className={styles.sub}>맞는 과업</h4>
              <ul className={styles.bullets}>{item.supportedTasks.map(t => <li key={t}>{t}</li>)}</ul>
              <h4 className={styles.sub}>맞지 않는 곳</h4>
              <ul className={styles.bullets}>{item.notFor.map(t => <li key={t}>{t}</li>)}</ul>
              <h4 className={styles.sub}>콘텐츠 범위</h4>
              <p className={styles.status} data-testid="preset-scope">{item.supportedContentScope}</p>
              <p className={styles.status}>지원 상태: {summary.states.join(', ') || '없음'}</p>
              {Object.keys(summary.unsupported).length ? <><h4 className={styles.sub}>지원하지 않는 입력</h4><ul className={styles.bullets}>{Object.entries(summary.unsupported).map(([k, v]) => <li key={k}><code>{k}</code>: {v}</li>)}</ul></> : null}
            </div>
            <div className={styles.col}>
              <h4 className={styles.sub} style={{marginTop: 0}}>입력 (Core 입력 계약)</h4>
              <div className={styles.note} data-testid="preset-demo-note">
                <p>빈 칸을 샘플 글로 자동 채우지 않습니다. 필수 입력이 비면 Core가 거부합니다.</p>
                <Button size="sm" aria-pressed={demo} onClick={() => { setDemo(v => !v); setAssembled(null); }} data-testid="preset-demo-toggle">{demo ? '데모 데이터 끄기' : '데모 데이터 사용(비워 둔 입력을 선언된 데모 fixture로 채움)'}</Button>
                {demo ? <p data-testid="preset-demo-on"><strong>데모 모드</strong>: 비워 둔 입력은 Core가 선언한 데모 fixture로 채워집니다. 결과는 production-ready가 아니며 문서에도 데모로 기록됩니다.</p> : null}
              </div>
              {errors.length ? <div role="alert" data-testid="preset-errors"><p className={styles.fieldErr}>Core가 입력을 거부했습니다({errors.length}건). 값은 자르거나 고치지 않았습니다.</p><DiagnosticList items={errors} /></div> : null}
              <div className={styles.fields} data-testid="preset-form">
                {summary.editable.map(f => (
                  <FieldEditor key={f.key} c={f.constraints} label={f.label} path={f.key} idBase="preset" required={f.required} errors={fieldErrors}
                    value={inputs[f.key]} onChange={v => { setInputs(s => ({...s, [f.key]: v})); setAssembled(null); }} />
                ))}
                {summary.overrides.map(o => (
                  <div key={o.bindingKey} className={styles.group} data-testid={`preset-override-${o.bindingKey}`}>
                    <p className={styles.constraint}>허용된 override: <code>{o.bindingKey}</code>. 비워 두면 프리셋 잠금값을 씁니다.</p>
                    <Segmented label={`${o.bindingKey} override`} value={overrides[o.bindingKey] ?? ''} options={[{value: '', label: '잠금값'}, ...o.allowedValues.map(v => ({value: v, label: v}))]} onChange={v => { setOverrides(s => ({...s, [o.bindingKey]: v})); setAssembled(null); }} />
                  </div>
                ))}
              </div>
              <div className={styles.rowEnd} style={{marginTop: 'var(--space-3)'}}>
                <Button variant="primary" onClick={assemble} data-testid="preset-assemble">조립해서 미리보기</Button>
              </div>
              {assembleErrors.length ? <div role="alert" data-testid="preset-assemble-errors"><p className={styles.fieldErr}>조립하지 못했습니다.</p><DiagnosticList items={assembleErrors} /></div> : null}
            </div>
          </div>
          {assembled ? (
            <section className={styles.previewBox} style={{marginTop: 'var(--space-4)'}} aria-label="조립 결과" data-testid="preset-result">
              <div className={styles.previewHead}>
                <span>assemblePreset 결과{assembled.out.demo ? ' · 데모 데이터' : ''}{fresh ? '' : ' · 입력이 바뀌어 오래된 결과'}</span>
                <Segmented label="미리보기 폭" value={String(device)} options={[{value: '1280', label: '1280'}, {value: '390', label: '390'}]} onChange={v => setDevice(Number(v) as 390 | 1280)} />
              </div>
              <p className={styles.status} style={{margin: 'var(--space-1) var(--space-3)'}}>글꼴을 받는 동안(첫 조립은 몇 초 걸릴 수 있음) 화면이 비어 보일 수 있습니다.</p>
              <Frame html={assembled.out.html} device={device} />
            </section>
          ) : null}
          {assembled ? (
            <div className={styles.note} style={{marginTop: 'var(--space-3)'}} data-testid="preset-review">
              <p><strong>검토</strong>: {STATUS_LABEL[assembled.out.review.status] ?? assembled.out.review.status} · {VISUAL_LABEL[assembled.out.review.visual] ?? assembled.out.review.visual}. 범위 판정은 <code>{assembled.out.review.envelope}</code>(입력이 선언된 제약 안이라는 뜻이며 이 입력의 시각 품질이 승인된 것은 아닙니다).</p>
              <p>입력 digest <code>{assembled.out.provenance.inputDigest}</code><br />출력 digest <code>{assembled.out.provenance.outputDigest}</code><br />Core {assembled.out.provenance.coreVersion} · 카탈로그 {assembled.out.provenance.catalogVersion}</p>
              {assembled.out.demo ? <p><strong>데모 데이터</strong>로 만든 결과입니다. production-ready가 아닙니다.</p> : null}
            </div>
          ) : null}
          {openErrors.length ? <div role="alert"><p className={styles.fieldErr}>Studio가 이 문서를 열지 못했습니다. 현재 문서는 그대로입니다.</p><DiagnosticList items={openErrors} /></div> : null}
          {confirming ? <p role="alert" className={styles.fieldErr} data-testid="preset-overwrite-warning">작업 중인 문서가 있습니다. 열면 지금 문서가 바뀝니다(실행 취소로 되돌릴 수 있습니다). 한 번 더 누르면 열립니다.</p> : null}
          <div className="btn-row">
            <Button onClick={api.closeDialog}>닫기</Button>
            <Button variant="primary" disabled={!assembled || !fresh} onClick={onOpenClick} data-testid="preset-open">{confirming ? '지금 작업을 바꾸고 Studio에서 열기' : 'Studio에서 열기'}</Button>
          </div>
        </>
      ) : <p role="alert">이 프리셋을 불러오지 못했습니다.</p>}
      {!ref ? <div className="btn-row"><Button onClick={api.closeDialog}>닫기</Button></div> : null}
    </Modal>
  );
}

function ListWarnings({items}: {items: Diagnostic[]}) {
  return items.length ? <p className={styles.status} data-testid="preset-list-warning">{items.map(w => w.message).join(' ')}</p> : null;
}
