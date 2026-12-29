// 내용으로 시작(구성) 패널의 순수 도우미. Core 의 checkCompose·selectHarmonious 가 낸 값을 사람이 읽는 문장과 폼 값으로 옮기기만 한다.
// 검증·허용 목록·조화 점수는 여기서 계산하지 않는다(값은 Core 에 그대로 넘기고 Core 진단을 그대로 보인다). Core 를 import 하지 않아 시작 번들에 영향이 없다.

export type Form = {
  purpose: string;
  /** 자유 입력 질의. 분위기 칩과 라이트·다크 선택이 뒤에 붙어 Core 질의가 된다. */
  query: string;
  moods: string[];
  mode: 'any' | 'light' | 'dark';
  name: string;
  title: string;
  description: string;
  footer: string;
  /** none: 띠를 그리지 않는다(content.dateline=false). text: 아래 문구를 쓴다. masthead 셸에서만 보인다. */
  datelineMode: 'none' | 'text';
  dateline: string;
  tableTitle: string;
  tableText: string;
  paging: 'auto' | 'first' | 'all';
  featured: 'auto' | 'first' | 'none';
  /** 'auto' 는 Core 가 콘텐츠로 정한다. */
  pattern: string;
  /** 고급: 위 칸에 없는 content 키(works·articles·kpis 등)를 JSON 으로 더한다. 위 칸의 값이 우선한다. */
  extraJson: string;
};

/** 화면 이름표. 목적 id 는 Core(PURPOSES)가 정하고, 목록이 Core 와 같은지는 compose.unit.mjs 가 확인한다. */
export const COMPOSE_PURPOSES: {id: string; label: string}[] = [
  {id: 'work-dashboard', label: '업무 대시보드'}, {id: 'editorial-docs', label: '에디토리얼·문서'}, {id: 'saas-landing', label: 'SaaS 랜딩'},
  {id: 'commerce', label: '커머스'}, {id: 'creative-portfolio', label: '크리에이티브 포트폴리오'},
];

export const EMPTY_FORM: Form = {
  purpose: 'work-dashboard', query: '', moods: [], mode: 'any', name: '', title: '', description: '', footer: '',
  datelineMode: 'none', dateline: '', tableTitle: '', tableText: '', paging: 'auto', featured: 'auto', pattern: 'auto', extraJson: '',
};

/** 분위기 id 의 화면 이름. id 목록은 Core(MOOD_IDS)가 정하고 여기는 이름표만 둔다. */
export const MOOD_LABEL: Record<string, string> = {
  calm: '차분한', warm: '따뜻한', bold: '강렬한', premium: '고급', playful: '경쾌한', technical: '정밀한', editorial: '에디토리얼', minimal: '절제된', trust: '신뢰',
};
export const KIND_LABEL: Record<string, string> = {
  'style-context': '방향', palette: '팔레트', 'type-system': '서체', surface: '표면', background: '배경', motion: '움직임', media: '미디어', 'axis-value': '축 값',
};
const MODE_WORD = {light: '라이트', dark: '다크'} as const;

/** Core 질의 문장. 칩과 모드는 사전에 있는 한국어 낱말로 붙인다(Core 가 같은 사전으로 읽는다). 비어 있으면 목적 이름을 쓴다. */
export function queryOf(form: Pick<Form, 'query' | 'moods' | 'mode'>, purposeLabel: string): string {
  const parts = [...form.moods.map(m => MOOD_LABEL[m] ?? m), form.query.trim(), form.mode === 'any' ? '' : MODE_WORD[form.mode]].filter(Boolean);
  return parts.length ? parts.join(' ') : purposeLabel;
}

export type TableParse = {ok: true; table: {title?: string; columns: string[]; rows: string[][]} | null} | {ok: false; message: string};

/** 붙여 넣은 표. 탭이 있으면 탭, 아니면 쉼표로 나눈다. 첫 줄이 머리글이다. 칸 수·행 수 검증은 Core 가 한다. */
export function parseTable(text: string, title?: string): TableParse {
  const lines = text.split(/\r?\n/).filter(l => l.trim() !== '');
  if (!lines.length) return {ok: true, table: null};
  const sep = lines.some(l => l.includes('\t')) ? '\t' : ',';
  const cells = (l: string) => l.split(sep).map(c => c.trim());
  const [head, ...body] = lines;
  const columns = cells(head);
  if (columns.some(c => c === '')) return {ok: false, message: '표의 첫 줄(머리글)에 빈 칸이 있습니다. 모든 열에 이름이 있어야 합니다.'};
  return {ok: true, table: {...(title?.trim() ? {title: title.trim()} : {}), columns, rows: body.map(cells)}};
}

export type Built = {ok: true; args: {purpose: string; query: string; content: Record<string, unknown>; structure?: Record<string, unknown>}} | {ok: false; problems: {field: string; message: string}[]};

/** 폼 → checkCompose 인자. JSON·표 모양이 깨졌으면 Core 를 부르기 전에 그 칸에서 알린다. 값의 의미 검증은 하지 않는다. */
export function buildArgs(form: Form, purposeLabel: string): Built {
  const problems: {field: string; message: string}[] = [];
  let extra: Record<string, unknown> = {};
  if (form.extraJson.trim()) {
    try {
      const v: unknown = JSON.parse(form.extraJson);
      if (v === null || typeof v !== 'object' || Array.isArray(v)) problems.push({field: 'extraJson', message: '추가 콘텐츠는 {"works": [...]} 같은 객체여야 합니다.'});
      else extra = v as Record<string, unknown>;
    } catch (e) { problems.push({field: 'extraJson', message: `추가 콘텐츠 JSON을 읽지 못했습니다: ${(e as Error).message}`}); }
  }
  const t = parseTable(form.tableText, form.tableTitle);
  if (!t.ok) problems.push({field: 'tableText', message: t.message});
  if (problems.length) return {ok: false, problems};
  const content: Record<string, unknown> = {...extra};
  if (form.name.trim()) content.name = form.name.trim();
  if (form.title.trim()) content.title = form.title.trim();
  if (form.description.trim()) content.description = form.description.trim();
  if (form.footer.trim()) content.footer = {note: form.footer.trim()};
  const extraTable = extra.table !== null && typeof extra.table === 'object' ? (extra.table as Record<string, unknown>) : {};
  if (t.ok && t.table) content.table = {...extraTable, ...t.table, ...(form.paging !== 'auto' ? {paging: form.paging} : {})};
  // 띠는 항상 명시한다: 없으면 Core 는 제작 메타 문구("정적 데모 · Static Kit")를 그린다.
  content.dateline = form.datelineMode === 'text' && form.dateline.trim() ? form.dateline.trim() : false;
  const structure: Record<string, unknown> = {};
  if (form.pattern !== 'auto') structure.pattern = form.pattern;
  if (form.featured !== 'auto') structure.featured = form.featured;
  return {ok: true, args: {purpose: form.purpose, query: queryOf(form, purposeLabel), content, ...(Object.keys(structure).length ? {structure} : {})}};
}

// ------------------------------------------------------------------ 진단을 사람이 읽는 문장으로

export type Diag = {code: string; path: string; message: string; hint?: string; lowerHint?: string; allowed?: unknown[]; allowedCount?: number; allowedFor?: string; patternsAccepting?: string[]};
export type Fix = {label: string; patch: Partial<Form>};
export type Issue = {key: string; level: 'error' | 'warning'; code: string; where: string; sentence: string; hint: string; allowed: string[]; more: number; fixes: Fix[]};

/** 오류 경로를 입력 칸 이름으로. 모르는 경로는 경로 그대로 보인다. */
export function whereOf(path: string): string {
  const p = path.replace(/^\$\.?/, '');
  const map: [RegExp, string][] = [
    [/^content\.name/, '이름'], [/^content\.title/, '제목'], [/^content\.description/, '설명'], [/^content\.footer/, '바닥글'], [/^content\.dateline/, '상단 띠'],
    [/^content\.table\.paging/, '표 쪽 나눔'], [/^content\.table/, '표 데이터'], [/^content\./, '추가 콘텐츠'],
    [/^structure\.pattern/, '화면 구조(pattern)'], [/^structure\.featured/, '대표 항목'], [/^structure\./, '구조 옵션'], [/^(styleContext|palette|typeSystem|surface|motion|background|media)/, '조화 선택'],
    [/^args\.refs|^pick/, '조화 선택'],
  ];
  return map.find(([re]) => re.test(p))?.[1] ?? (p || '입력');
}

const SHOW = 8;
const asText = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v));

/** 사람이 읽을 문장. Core 의 message·hint·allowed 를 그대로 쓰고, 입력 칸으로 되돌릴 수 있는 것만 한 번에 고치는 버튼(fixes)으로 만든다. */
export function describeIssue(d: Diag, level: 'error' | 'warning', form: Pick<Form, 'name'>): Issue {
  const all = (d.allowed ?? []).map(asText);
  const total = d.allowedCount ?? all.length;
  const fixes: Fix[] = [];
  // 화면 구조는 세 곳에서 온다: 허용 pattern 목록, 재료가 허용되는 pattern(patternsAccepting), "pattern: id" 꼴의 대안 문구.
  const patterns = d.allowedFor === 'structure.pattern' ? all : [...(d.patternsAccepting ?? []), ...all.map(v => /^pattern: (.+)$/.exec(v)?.[1]).filter((v): v is string => !!v)];
  for (const v of new Set(patterns)) fixes.push({label: `화면 구조를 ${v}로`, patch: {pattern: v}});
  if (d.allowedFor === 'structure.pattern') { /* 위에서 처리 */ } else if (d.allowedFor === 'content.table.paging') for (const v of all) fixes.push({label: v === 'all' ? '모든 행을 문서에 두기' : '첫 쪽만 두기', patch: {paging: v as Form['paging']}});
  else if (d.allowedFor === 'structure.featured') for (const v of all) fixes.push({label: v === 'first' ? '첫 항목을 대표로' : '대표 없이', patch: {featured: v as Form['featured']}});
  if (d.code === 'W_FOOTER_DEFAULT') {
    const name = form.name.trim();
    fixes.push(name ? {label: `바닥글을 "© 2026 ${name}"로`, patch: {footer: `© 2026 ${name}`}} : {label: '이름을 먼저 입력하세요', patch: {}});
  }
  const shown = all.slice(0, SHOW);
  return {
    key: `${d.code}|${d.path}|${d.message}`, level, code: d.code, where: whereOf(d.path), sentence: d.message,
    hint: d.hint ?? '', allowed: shown, more: Math.max(0, total - shown.length), fixes: fixes.filter(f => Object.keys(f.patch).length || f.label.startsWith('이름')),
  };
}

// ------------------------------------------------------------------ 조화 후보

export type PickRef = {kind: string; id: string};
export type Candidate = {index: number; direction: string; label: string; moods: string[]; reasons: string[]; why: string; picks: PickRef[]; differs: string[]; ok: boolean};

type HDir = {direction: {id: string; label: string; moods: string[]; reasons: string[]}; picks: {kind: string; ref: {id: string}; reasons?: string[]}[]; compatibility?: {ok: boolean}; difference?: {why: string}};
const bare = (id: string) => id.slice(id.indexOf(':') + 1);

/** selectHarmonious 의 selection + alternatives 를 화면 후보로. differs 는 지금 고른 후보(baseIndex)와 재료가 다른 축이다. */
export function candidatesOf(value: {selection: HDir; alternatives: HDir[]}, baseIndex = 0): Candidate[] {
  const all = [value.selection, ...value.alternatives];
  const baseDir = all[baseIndex] ?? value.selection;
  const first = new Map<string, string>([['style-context', baseDir.direction.id], ...baseDir.picks.map(p => [p.kind, p.ref.id] as [string, string])]);
  return all.map((d, index) => {
    const picks: PickRef[] = d.picks.map(p => ({kind: p.kind, id: bare(p.ref.id)}));
    const mine = new Map<string, string>([['style-context', d.direction.id], ...d.picks.map(p => [p.kind, p.ref.id] as [string, string])]);
    const differs = index === baseIndex ? [] : [...mine].filter(([k, id]) => first.get(k) !== id).map(([k]) => KIND_LABEL[k] ?? k);
    return {index, direction: d.direction.id, label: d.direction.label, moods: d.direction.moods, reasons: d.direction.reasons, why: d.difference?.why ?? '', picks, differs, ok: d.compatibility?.ok !== false};
  });
}
