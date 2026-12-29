'use client';
// Core 프리셋 manifest 의 제약(constraints)을 그대로 입력 폼으로 만든다. 검증은 하지 않는다: 값은 Core preparePreset 에 그대로 넘기고
// 돌아온 진단(PRESET_INPUT_REQUIRED/INVALID)을 해당 칸 아래에 그대로 보인다. 입력 칸에 길이 제한(maxLength)을 걸지 않는 것도 같은 이유다.
import {Button, Checkbox, Input, Segmented, Textarea} from '@/ui';
import styles from './presets.module.css';

export type Constraint =
  | {type: 'text'; minLength?: number; maxLength?: number; multiline?: boolean}
  | {type: 'enum'; values: string[]}
  | {type: 'number'; integer?: boolean; minimum: number; maximum: number}
  | {type: 'boolean'}
  | {type: 'array'; minItems: number; maxItems: number; item: Constraint}
  | {type: 'object'; required?: string[]; properties: Record<string, Constraint>};

export type FieldError = {path: string; message: string; code: string};

export function constraintHint(c: Constraint): string {
  switch (c.type) {
    case 'text': return `${c.minLength ?? 1}~${c.maxLength}자${c.multiline ? ' · 줄바꿈 가능' : ' · 한 줄'}`;
    case 'enum': return `허용값: ${c.values.join(', ')}`;
    case 'number': return `${c.minimum}~${c.maximum}${c.integer ? ' 정수' : ''}`;
    case 'boolean': return '켜짐 또는 꺼짐';
    case 'array': return `${c.minItems}~${c.maxItems}개`;
    case 'object': return '';
  }
}

type Props = {c: Constraint; label: string; path: string; value: unknown; onChange: (v: unknown) => void; errors: FieldError[]; required: boolean; idBase: string};

const here = (errors: FieldError[], path: string) => errors.filter(e => e.path === path);

function Errors({errors}: {errors: FieldError[]}) {
  return errors.length ? <>{errors.map((e, i) => <p key={i} className={styles.fieldErr} role="alert" data-code={e.code}>{e.message}</p>)}</> : null;
}

export function FieldEditor({c, label, path, value, onChange, errors, required, idBase}: Props) {
  const own = here(errors, path);
  const errText = own.length ? own.map(e => e.message).join(' ') : undefined;
  const id = `${idBase}-${path.replace(/[^a-zA-Z0-9]+/g, '-')}`;
  const star = required ? ' (필수)' : ' (선택)';
  switch (c.type) {
    case 'text': {
      const text = typeof value === 'string' ? value : '';
      const hint = `${constraintHint(c)} · 현재 ${text.length}자`;
      const set = (v: string) => onChange(v === '' ? undefined : v);
      return c.multiline || (c.maxLength ?? 0) > 200
        ? <Textarea id={id} label={label + star} hint={hint} rows={6} value={text} error={errText} onChange={e => set(e.target.value)} data-field={path} />
        : <Input id={id} label={label + star} hint={hint} value={text} error={errText} onChange={e => set(e.target.value)} data-field={path} />;
    }
    case 'enum':
      // 모달 대화상자 안에서는 공용 Select 의 팝업이 대화상자 뒤에 깔려 눌리지 않아 라디오 묶음(Segmented)을 쓴다.
      return (
        <div className={styles.group} data-field={path}>
          <p className={styles.constraint}>{label + star} · {constraintHint(c)}</p>
          <Segmented label={label} value={typeof value === 'string' ? value : ''} options={c.values.map(v => ({value: v, label: v}))} onChange={v => onChange(v === '' ? undefined : v)} />
          <Errors errors={own} />
        </div>
      );
    case 'number':
      return <Input id={id} type="number" label={label + star} hint={constraintHint(c)} value={typeof value === 'number' ? String(value) : ''} error={errText} onChange={e => onChange(e.target.value === '' ? undefined : Number(e.target.value))} data-field={path} />;
    case 'boolean':
      return <Checkbox id={id} label={label + star} checked={value === true} error={errText} onChange={e => onChange(e.target.checked)} />;
    case 'array': {
      const list = Array.isArray(value) ? value : [];
      const setList = (next: unknown[]) => onChange(next.length === 0 && !required ? undefined : next);
      return (
        <fieldset className={styles.group} data-field={path} aria-describedby={`${id}-hint`}>
          <legend>{label}{star}</legend>
          <p id={`${id}-hint`} className={styles.constraint}>{constraintHint(c)} · 현재 {list.length}개</p>
          <Errors errors={own} />
          {list.map((item, i) => (
            <div key={i} className={styles.item}>
              <FieldEditor c={c.item} label={`${label} ${i + 1}`} path={`${path}[${i}]`} value={item} errors={errors} required idBase={idBase}
                onChange={v => setList(list.map((x, j) => (j === i ? (v === undefined ? '' : v) : x)))} />
              <Button size="sm" variant="quiet" onClick={() => setList(list.filter((_, j) => j !== i))}>{label} {i + 1} 지우기</Button>
            </div>
          ))}
          <Button size="sm" onClick={() => setList([...list, c.item.type === 'object' ? {} : c.item.type === 'array' ? [] : ''])}>{label} 추가</Button>
        </fieldset>
      );
    }
    case 'object': {
      const obj = (value && typeof value === 'object' && !Array.isArray(value) ? value : {}) as Record<string, unknown>;
      const req = new Set(c.required ?? []);
      const set = (k: string, v: unknown) => {
        const next: Record<string, unknown> = {...obj, [k]: v};
        if (v === undefined) delete next[k];
        onChange(Object.keys(next).length === 0 && !required ? undefined : next);
      };
      return (
        <fieldset className={styles.group} data-field={path}>
          <legend>{label}{star}</legend>
          <Errors errors={own} />
          <div className={styles.fields}>
            {Object.entries(c.properties).map(([k, sub]) => (
              <FieldEditor key={k} c={sub} label={labelFor(k)} path={`${path}.${k}`} value={obj[k]} errors={errors} required={req.has(k)} idBase={idBase} onChange={v => set(k, v)} />
            ))}
          </div>
        </fieldset>
      );
    }
  }
}

/** 하위 속성에는 한국어 라벨이 manifest 에 없다. key 를 그대로 쓰되 흔한 key 만 풀어 쓴다. */
const KEY_LABEL: Record<string, string> = {title: '제목', meta: '메타', preview: '미리보기 문장', state: '읽음 상태', flag: '표시 문구', body: '본문', facts: '메타 정보', label: '이름', value: '값', actions: '주요 액션', history: '처리 이력', note: '메모', author: '글쓴이', role: '역할', quote: '인용문', text: '내용'};
const labelFor = (k: string) => (KEY_LABEL[k] ? `${KEY_LABEL[k]}(${k})` : k);
