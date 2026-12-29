// 내용으로 시작 패널의 입력 초안. 이 브라우저(localStorage)에만 두고 문서 저장 기록과는 섞지 않는다.
// 문서를 연 뒤 다시 패널을 열면 같은 입력과 "이전에 연 방향"에서 이어서 다른 조화 대안을 비교할 수 있다.
import {EMPTY_FORM, type Form} from './compose';

const KEY = 'static-kit-studio-compose-draft/1';
export type Draft = {form: Form; alt: number; opened: {direction: string; alt: number} | null};

export function loadDraft(): Draft | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<Draft>;
    if (!d || typeof d !== 'object' || !d.form || typeof d.form !== 'object') return null;
    const form = {...EMPTY_FORM, ...d.form} as Form;
    if (!Array.isArray(form.moods)) form.moods = [];
    return {form, alt: Number.isInteger(d.alt) && (d.alt as number) >= 0 && (d.alt as number) <= 3 ? (d.alt as number) : 0, opened: d.opened && typeof d.opened.direction === 'string' && Number.isInteger(d.opened.alt) ? d.opened : null};
  } catch { return null; }
}

export function saveDraft(d: Draft): void {
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* 저장 공간이 없으면 초안만 잃는다 */ }
}
