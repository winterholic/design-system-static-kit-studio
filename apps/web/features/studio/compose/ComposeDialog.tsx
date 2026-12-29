'use client';
// 내용으로 시작: 목적·분위기·내용·구조 입력 → Core checkCompose 사전 점검(오류·경고·허용 대안을 사람이 읽는 문장으로) → ./harmony 조화 대안 적용 → 미리보기 → Studio 로 열기.
// 조화 점수·허용 목록·검증은 모두 Core(./harmony, ./compose)가 낸 값이며, 이 파일은 입력 수집과 표시, 마지막 정상 미리보기 유지만 한다.
import {useEffect, useMemo, useRef, useState} from 'react';
import {checkCompose, selectAndApply} from '@winterholic/design-system-static-kit/compose';
import {selectHarmonious, MOOD_IDS} from '@winterholic/design-system-static-kit/harmony';
import {Button, Chip, ChipGroup, Input, Segmented, Textarea} from '@/ui';
import {useStudio} from '../context';
import {needsConfirm} from '../model';
import {Modal} from '../components/Dialogs';
import {makeDiscovery} from '../presets/discovery-client';
import {PreviewFrame} from '../presets/PreviewFrame';
import type {Blueprint, Diagnostic} from '../types';
import {buildArgs, candidatesOf, COMPOSE_PURPOSES, describeIssue, EMPTY_FORM, KIND_LABEL, MOOD_LABEL, queryOf, type Candidate, type Diag, type Form, type Issue} from './compose';
import {loadDraft, saveDraft} from './draft';
import styles from '../presets/presets.module.css';

type Check = {verdict: 'pass' | 'blocked'; errors: Diag[]; warnings: Diag[]; patterns: string[]; picks: {kind: string; id?: string}[]};
type Good = {html: string; bp: Blueprint; key: string; direction: string};
type Env<T> = {ok: true; value: T} | {ok: false; errors: Diagnostic[]};

const MODES = [['any', '지정 안 함'], ['light', '라이트'], ['dark', '다크']] as const;
const labelOfPurpose = (id: string) => COMPOSE_PURPOSES.find(p => p.id === id)?.label ?? id;

export function ComposeDialog() {
  const api = useStudio();
  const discovery = useMemo(makeDiscovery, []);
  const draft = useMemo(loadDraft, []);
  const [form, setForm] = useState<Form>(draft?.form ?? EMPTY_FORM);
  const [alt, setAlt] = useState(draft?.alt ?? 0);
  const [device, setDevice] = useState<390 | 1280>(() => (typeof window !== 'undefined' && window.innerWidth < 700 ? 390 : 1280));
  const [cands, setCands] = useState<{value: Parameters<typeof candidatesOf>[0]} | null>(null);
  const [harmonyErr, setHarmonyErr] = useState<Diagnostic[]>([]);
  const [check, setCheck] = useState<Check | null>(null);
  const [checkFor, setCheckFor] = useState('');
  const [fatal, setFatal] = useState<string | null>(null);
  const [good, setGood] = useState<Good | null>(null);
  const [busy, setBusy] = useState(false);
  const [openErrors, setOpenErrors] = useState<Diagnostic[]>([]);
  const [confirming, setConfirming] = useState(false);
  const patternsByPurpose = useRef<Record<string, string[]>>({});
  const set = (patch: Partial<Form>) => { setForm(f => ({...f, ...patch})); setConfirming(false); };

  const purposeLabel = labelOfPurpose(form.purpose);
  const built = useMemo(() => buildArgs(form, purposeLabel), [form, purposeLabel]);
  const query = queryOf(form, purposeLabel);
  const patternKey = form.pattern === 'auto' ? '' : form.pattern;
  // 이 입력 묶음(조화 방향 포함)의 식별자. 미리보기와 점검 결과가 지금 입력의 것인지 가른다.
  const argsKey = built.ok ? JSON.stringify([built.args, alt]) : 'invalid';

  // 조화 후보: 목적·질의·화면 구조가 바뀔 때만 다시 구한다(내용 입력은 후보에 영향이 없다).
  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      try {
        const r = await (selectHarmonious as (a: Record<string, unknown>) => Promise<unknown>)({discovery, query, purpose: form.purpose, ...(patternKey ? {pattern: patternKey} : {}), alternatives: 3, fields: ['moods', 'reasons']}) as Env<Parameters<typeof candidatesOf>[0]>;
        if (!live) return;
        if (r.ok) { setCands({value: r.value}); setHarmonyErr([]); setAlt(a => (a > r.value.alternatives.length ? 0 : a)); }
        else { setCands(null); setHarmonyErr(r.errors); }
      } catch (e) { if (live) { setCands(null); setHarmonyErr([{code: 'DISCOVERY_LOAD', path: '$', message: String((e as Error).message), hint: '색인(/discovery)을 받지 못했습니다.'}]); } }
    }, 400);
    return () => { live = false; clearTimeout(t); };
  }, [discovery, query, form.purpose, patternKey]);

  // 사전 점검과 미리보기. 점검이 통과해야만 조립하고, 막히면 마지막 정상 미리보기를 그대로 둔다.
  useEffect(() => {
    if (!built.ok || !api.core) return;
    let live = true;
    const key = argsKey;
    setBusy(true);
    const t = setTimeout(async () => {
      try {
        const run = {...built.args, selection: 'harmonious', alt, discovery};
        const c = await checkCompose(run) as {verdict: 'pass' | 'blocked'; errors: Diag[]; warnings: Diag[]; constraints?: {patterns?: {id: string}[]}; picks?: {kind: string; id?: string}[]};
        if (!live) return;
        const patterns = c.constraints?.patterns?.map(p => p.id) ?? [];
        if (patterns.length) patternsByPurpose.current[form.purpose] = patterns;
        setCheck({verdict: c.verdict, errors: c.errors, warnings: c.warnings, patterns, picks: c.picks ?? []});
        setCheckFor(key); setFatal(null);
        if (c.verdict === 'pass') {
          const a = await selectAndApply(run) as {ok: boolean; bp?: Blueprint; errors?: Diagnostic[]; harmony?: {direction?: {id: string}}};
          if (!live) return;
          if (!a.ok || !a.bp) { setFatal('점검은 통과했지만 조립하지 못했습니다. ' + (a.errors?.[0]?.message ?? '')); return; }
          const compiled = api.core!.service.compileBlueprint(a.bp, {include: ['html']});
          if (!live) return;
          if (!compiled.ok || !compiled.value.html) { setFatal('조립한 문서를 미리보기로 만들지 못했습니다. ' + (compiled.ok ? '' : compiled.errors[0]?.message ?? '')); return; }
          setGood({html: compiled.value.html, bp: a.bp, key, direction: a.harmony?.direction?.id ?? ''});
        }
      } catch (e) { if (live) setFatal(String((e as Error).message ?? e)); }
      finally { if (live) setBusy(false); }
    }, 450);
    return () => { live = false; clearTimeout(t); };
  }, [api.core, built, argsKey, alt, discovery, form.purpose]);

  useEffect(() => { saveDraft({form, alt, opened: draft?.opened ?? null}); }, [form, alt, draft]);

  const candidates: Candidate[] = useMemo(() => (cands ? candidatesOf(cands.value, Math.min(alt, cands.value.alternatives.length)) : []), [cands, alt]);
  const issues: Issue[] = useMemo(() => (check ? [...check.errors.map(e => describeIssue(e, 'error', form)), ...check.warnings.map(w => describeIssue(w, 'warning', form))] : []), [check, form]);
  const errorIssues = issues.filter(i => i.level === 'error'), warnIssues = issues.filter(i => i.level === 'warning');
  const fresh = !!(good && check?.verdict === 'pass' && checkFor === argsKey && good.key === argsKey);
  const problem = (field: string) => (built.ok ? undefined : built.problems.find(p => p.field === field)?.message);
  const patternChoices = ['auto', ...(patternsByPurpose.current[form.purpose] ?? [])];
  const settled = !busy && checkFor === argsKey;

  const open = () => {
    if (!good || !fresh || !api.core) return;
    const probe = api.core.edit.applyOp(null, 'importBlueprint', {blueprint: good.bp, discard: true});
    if (!probe.ok) { setOpenErrors(probe.errors); return; }
    setOpenErrors([]);
    saveDraft({form, alt, opened: {direction: good.direction, alt}});
    api.edit({kind: 'startCompose', blueprint: good.bp});
    api.closeDialog();
  };
  const onOpenClick = () => { if (needsConfirm(api.state) && !confirming) setConfirming(true); else open(); };

  const verdictText = !built.ok ? '입력 모양에 문제가 있습니다' : !settled ? '점검하는 중…' : check?.verdict === 'pass' ? '적용할 수 있습니다' : '적용하기 전에 고쳐야 합니다';

  return (
    <Modal title="내용으로 시작(조화 대안)" onClose={api.closeDialog} className={styles.wide}>
      <p className="visually-hidden" data-testid="compose-dialog-ready">내용으로 시작 패널을 불러왔습니다.</p>
      <div className={styles.note} role="note">
        <p>내용과 구조를 넣으면 Core가 적용 전에 점검하고, 어울리는 방향 대안을 보여 줍니다. AI를 쓰지 않습니다. 같은 입력과 같은 Core 버전이면 같은 문서가 나옵니다.</p>
        <p>결과는 기술 점검만 통과한 것이며 사람의 시각 검수는 받지 않았습니다.{draft ? ' 이전에 이 패널에 넣은 입력을 불러왔습니다.' : ''}</p>
      </div>
      <section aria-label="조화 대안" style={{marginBottom: 'var(--space-4)'}}>
  <h3 className={styles.sub} style={{marginTop: 0}}>조화 대안</h3>
  <p className={styles.constraint}>같은 질의에서 서로 다른 분위기 방향 {candidates.length ? `${candidates.length}개` : ''}입니다. 점수는 후보를 좁히는 관련도이며 어울림의 증명이 아닙니다. 고르면 미리보기가 바뀝니다.</p>
  {harmonyErr.length ? <div role="alert" data-testid="harmony-errors">{harmonyErr.map((e, i) => <p key={i} className={styles.fieldErr}>{e.message}</p>)}</div> : null}
  {candidates.length ? (
    <ol className={styles.cands} data-testid="harmony-list">
      {candidates.map(c => (
        <li key={c.index} className={styles.result} aria-current={c.index === alt} data-testid={`harmony-candidate-${c.index}`} data-direction={c.direction}>
          <p><strong>{c.index === 0 ? '1순위' : `대안 ${c.index}`} · {c.label}</strong> {c.moods.map(m => <span key={m} className={styles.badge}>{MOOD_LABEL[m] ?? m}</span>)}{!c.ok ? <span className={styles.badge}>재료 충돌</span> : null}{draft?.opened?.direction === c.direction && draft.opened.alt === c.index ? <span className={styles.badge}>이전에 연 방향</span> : null}</p>
          <p className={styles.status}>{c.reasons.join(' · ') || '이유 없음'}</p>
          {c.why ? <p className={styles.status} data-testid={`harmony-why-${c.index}`}>{c.why}</p> : null}
          <p className={styles.status}>{c.picks.map(p => `${KIND_LABEL[p.kind] ?? p.kind} ${p.id}`).join(' · ')}</p>
          {c.index !== alt ? <p className={styles.status} data-testid={`harmony-differs-${c.index}`}>지금 고른 방향과 다른 축: {c.differs.length ? c.differs.join(', ') : '없음'}</p> : null}
          <Button size="sm" variant={c.index === alt ? 'secondary' : 'primary'} disabled={c.index === alt} onClick={() => setAlt(c.index)} data-testid={`harmony-apply-${c.index}`}>{c.index === alt ? '적용 중' : '이 방향 적용'}</Button>
        </li>
      ))}
    </ol>
  ) : harmonyErr.length ? null : <p className={styles.status} role="status">조화 대안을 찾는 중입니다…</p>}

      </section>
      <div className={styles.layout}>
        <div className={styles.col}>
          <h3 className={styles.sub} style={{marginTop: 0}}>1. 무엇을 만들까요</h3>
          <Segmented label="페이지 목적" value={form.purpose} options={COMPOSE_PURPOSES.map(p => ({value: p.id, label: p.label}))} onChange={v => set({purpose: v, pattern: 'auto'})} />
          <div className={styles.fields} style={{marginTop: 'var(--space-3)'}}>
            <Input id="compose-query" label="분위기를 말로 (선택)" hint="예: 차분한 업무 화면. 아래 칩과 함께 조화 방향을 고르는 데 쓰입니다." value={form.query} onChange={e => set({query: e.target.value})} data-field="query" />
            <ChipGroup label="분위기">
              {MOOD_IDS.map((m: string) => <Chip key={m} pressed={form.moods.includes(m)} onClick={() => set({moods: form.moods.includes(m) ? form.moods.filter(x => x !== m) : [...form.moods, m]})} data-mood={m}>{MOOD_LABEL[m] ?? m}</Chip>)}
            </ChipGroup>
            <Segmented label="라이트·다크" value={form.mode} options={MODES.map(([v, l]) => ({value: v, label: l}))} onChange={v => set({mode: v as Form['mode']})} />
          </div>
          <h3 className={styles.sub}>2. 내용</h3>
          <div className={styles.fields}>
            <Input id="compose-name" label="이름 (선택)" value={form.name} onChange={e => set({name: e.target.value})} data-field="name" />
            <Input id="compose-title" label="제목 (선택)" value={form.title} onChange={e => set({title: e.target.value})} data-field="title" />
            <Textarea id="compose-description" label="설명 (선택)" rows={2} value={form.description} onChange={e => set({description: e.target.value})} data-field="description" />
            <Input id="compose-footer" label="바닥글 문구 (선택)" hint="비우면 템플릿 기본 문구가 남습니다." value={form.footer} onChange={e => set({footer: e.target.value})} data-field="footer" />
            <Input id="compose-table-title" label="표 제목 (선택)" value={form.tableTitle} onChange={e => set({tableTitle: e.target.value})} data-field="tableTitle" />
            <Textarea id="compose-table" label="표 데이터 (선택)" mono rows={6} hint="엑셀에서 복사해 붙이거나 쉼표로 구분합니다. 첫 줄이 열 이름입니다(열 2~8개)." error={problem('tableText')} placeholder={'항목,금액,증감\n광고비,1200,+3%'} value={form.tableText} onChange={e => set({tableText: e.target.value})} data-field="tableText" />
            <details>
              <summary>고급: 그 밖의 콘텐츠(JSON)</summary>
              <Textarea id="compose-extra" label="추가 콘텐츠 JSON" mono rows={5} hint='위 칸에 없는 항목입니다. 예: {"works": [{"title": "...", "kind": "..."}]}' error={problem('extraJson')} value={form.extraJson} onChange={e => set({extraJson: e.target.value})} data-field="extraJson" />
            </details>
          </div>
          <h3 className={styles.sub}>3. 구조 옵션</h3>
          <div className={styles.fields}>
            <div className={styles.group}>
              <p className={styles.constraint}>화면 구조(pattern) · 자동이면 내용으로 정해집니다. 점검 뒤에 고를 수 있는 값이 나타납니다.</p>
              <Segmented label="화면 구조" value={form.pattern} options={patternChoices.map(p => ({value: p, label: p === 'auto' ? '자동' : p}))} onChange={v => set({pattern: v})} />
            </div>
            <div className={styles.group}>
              <p className={styles.constraint}>표가 20행을 넘을 때: 첫 쪽만 놓거나 모든 행을 문서에 둡니다.</p>
              <Segmented label="표 쪽 나눔" value={form.paging} options={[{value: 'auto', label: '기본'}, {value: 'first', label: '첫 쪽만'}, {value: 'all', label: '모든 행'}]} onChange={v => set({paging: v as Form['paging']})} />
            </div>
            <div className={styles.group}>
              <p className={styles.constraint}>항목이 3개 이상인 글·작업 목록에서 첫 항목을 크게 놓을지 정합니다.</p>
              <Segmented label="대표 항목" value={form.featured} options={[{value: 'auto', label: '기본'}, {value: 'first', label: '첫 항목 대표'}, {value: 'none', label: '대표 없음'}]} onChange={v => set({featured: v as Form['featured']})} />
            </div>
            <div className={styles.group}>
              <p className={styles.constraint}>상단 띠는 제호형(masthead) 화면에서만 보입니다. 기본은 띠 없음이라 제작 메타 문구가 결과물에 남지 않습니다.</p>
              <Segmented label="상단 띠" value={form.datelineMode} options={[{value: 'none', label: '띠 없음'}, {value: 'text', label: '문구 넣기'}]} onChange={v => set({datelineMode: v as Form['datelineMode']})} />
              {form.datelineMode === 'text' ? <Input id="compose-dateline" label="띠 문구 (40자 이하)" value={form.dateline} onChange={e => set({dateline: e.target.value})} data-field="dateline" /> : null}
            </div>
          </div>
        </div>

        <div className={styles.col}>
          <h3 className={styles.sub} style={{marginTop: 0}}>적용 전 점검</h3>
          <p data-testid="compose-verdict" data-state={!built.ok ? 'invalid' : !settled ? 'checking' : check?.verdict ?? 'none'}><strong>{verdictText}</strong></p>
          {!built.ok ? <ul className={styles.diag} role="alert">{built.problems.map((p, i) => <li key={i}>{p.message}</li>)}</ul> : null}
          {fatal ? <p className={styles.fieldErr} role="alert" data-testid="compose-fatal">{fatal}</p> : null}
          <IssueList items={errorIssues} title="고쳐야 하는 것" testId="compose-errors" form={form} set={set} />
          <IssueList items={warnIssues} title="알아 둘 것" testId="compose-warnings" form={form} set={set} />
          {check?.verdict === 'pass' && settled ? <p className={styles.status} data-testid="compose-picks">고른 재료: {check.picks.map(p => `${KIND_LABEL[p.kind] ?? p.kind} ${p.id?.slice(p.id.indexOf(':') + 1) ?? ''}`).join(' · ')}</p> : null}

          <h3 className={styles.sub}>미리보기</h3>
          <section className={styles.previewBox} aria-label="미리보기" data-testid="compose-preview">
            <div className={styles.previewHead}>
              <span data-testid="compose-preview-label">{!good ? '아직 정상 미리보기가 없습니다' : fresh ? '지금 입력의 미리보기' : !settled ? '다시 만드는 중 · 이전 미리보기' : '마지막 정상 미리보기 · 지금 입력은 반영되지 않았습니다'}</span>
              <Segmented label="미리보기 폭" value={String(device)} options={[{value: '1280', label: '1280'}, {value: '390', label: '390'}]} onChange={v => setDevice(Number(v) as 390 | 1280)} />
            </div>
            {good ? <PreviewFrame html={good.html} device={device} title="내용으로 시작 미리보기" testId="compose-preview" />
              : <p className={styles.status} style={{margin: 'var(--space-3)'}} role="status" data-testid="compose-preview-empty">{settled ? '점검 결과의 오류를 고치면 이 자리에 미리보기가 나타납니다.' : '미리보기를 만드는 중입니다…'}</p>}
          </section>
        </div>
      </div>
      {openErrors.length ? <div role="alert"><p className={styles.fieldErr}>Studio가 이 문서를 열지 못했습니다. 현재 문서는 그대로입니다.</p><ul className={styles.diag}>{openErrors.map((e, i) => <li key={i}><code>{e.code}</code> {e.message}</li>)}</ul></div> : null}
      {confirming ? <p role="alert" className={styles.fieldErr} data-testid="compose-overwrite-warning">작업 중인 문서가 있습니다. 열면 지금 문서가 바뀝니다(실행 취소로 되돌릴 수 있습니다). 한 번 더 누르면 열립니다.</p> : null}
      <div className="btn-row">
        <Button onClick={api.closeDialog}>닫기</Button>
        <Button variant="primary" disabled={!fresh} onClick={onOpenClick} data-testid="compose-open">{confirming ? '지금 작업을 바꾸고 Studio에서 열기' : 'Studio에서 열기'}</Button>
      </div>
    </Modal>
  );
}

function IssueList({items, title, testId, form, set}: {items: Issue[]; title: string; testId: string; form: Form; set: (p: Partial<Form>) => void}) {
  if (!items.length) return null;
  void form;
  return (
    <div data-testid={testId} role={testId === 'compose-errors' ? 'alert' : 'status'}>
      <p className={styles.constraint}><strong>{title}</strong> ({items.length})</p>
      <ul className={styles.diag}>
        {items.map(i => (
          <li key={i.key} data-code={i.code}>
            <p><span className={styles.badge}>{i.where}</span> {i.sentence}</p>
            {i.hint ? <p className={styles.status}>고치는 법: {i.hint}</p> : null}
            {i.allowed.length ? <p className={styles.status} data-testid="issue-allowed">가능한 값: {i.allowed.join(', ')}{i.more ? ` 외 ${i.more}개` : ''}</p> : null}
            {i.fixes.length ? <div className={styles.rowEnd}>{i.fixes.map(f => <Button key={f.label} size="sm" disabled={!Object.keys(f.patch).length} onClick={() => set(f.patch)} data-testid="issue-fix">{f.label}</Button>)}</div> : null}
            <p className={styles.status}><code>{i.code}</code></p>
          </li>
        ))}
      </ul>
    </div>
  );
}
