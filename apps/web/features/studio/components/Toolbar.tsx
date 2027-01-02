'use client';
import {useEffect, useRef, useState, type ReactNode} from 'react';
import {useStudio} from '../context';
import type {Pane} from '../types';
import {useNarrow} from '../useNarrow';
import {Button, Chip, ChipGroup} from '@/ui';
import styles from '../studio.module.css';

const PANE_LABEL: Record<Pane, string> = {split: '나란히', edit: '편집', preview: '미리보기'};

export function Toolbar() {
  const api = useStudio();
  const narrow = useNarrow();
  const [menu, setMenu] = useState<'manage' | 'more' | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const {state} = api;
  const {session, view, document: document_} = state;
  const hasDoc = !!document_.doc;
  const panes: Pane[] = narrow ? ['edit', 'preview'] : ['split', 'edit', 'preview'];
  const effective: Pane = narrow && view.pane === 'split' ? 'edit' : view.pane;
  const close = (fn: () => void) => () => { setMenu(null); fn(); };

  // 메뉴는 바깥을 누르거나 Esc 를 누르면 닫힌다. 닫을 때 포커스는 메뉴를 연 단추로 돌려준다.
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: PointerEvent) => { if (root.current && !root.current.contains(e.target as Node)) setMenu(null); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setMenu(null);
      root.current?.querySelector<HTMLElement>(`[data-menu-trigger="${menu}"]`)?.focus();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [menu]);

  // 문서가 없을 때는 고칠 것도 내보낼 것도 없고, 시작 화면이 같은 시작 경로를 이미 보인다. 눌러도 할 일이 없는 단추를 늘어놓지 않는다.
  if (!hasDoc) return null;

  const save = session.storage.status === 'saved' ? '브라우저에 저장됨' : session.storage.status === 'error' ? '저장 실패' : session.storage.status === 'unavailable' ? '저장되지 않음' : session.storage.status === 'conflict' ? '저장 중지됨(다른 탭)' : session.recovery ? '저장 중지됨' : '';
  const manage = (
    <>
      <Button size="sm" onClick={close(() => api.withCore(() => api.openDialog({kind: 'template'})))}>템플릿 바꾸기</Button>
      <Button size="sm" onClick={close(() => api.withCore(() => api.openDialog({kind: 'preset'})))}>프리셋으로 시작</Button>
      <Button size="sm" onClick={close(() => api.withCore(() => api.openDialog({kind: 'compose'})))}>내용으로 시작(조화 대안)</Button>
      <Button size="sm" onClick={close(() => api.withCore(() => api.openDialog({kind: 'import'})))}>JSON 가져오기</Button>
      <Button size="sm" onClick={close(() => api.requestAction({kind: 'reset'}))}>초기화</Button>
    </>
  );
  const share = (
    <>
      <Button size="sm" onClick={close(api.copyLink)}>링크 복사</Button>
      <Button size="sm" onClick={close(api.exportJson)}>JSON 내보내기</Button>
    </>
  );
  const menuButton = (id: 'manage' | 'more', label: string, items: ReactNode) => (
    <div className={styles.more}>
      <Button size="sm" aria-expanded={menu === id} aria-controls={`studio-${id}`} data-menu-trigger={id} onClick={() => setMenu(menu === id ? null : id)}>{label}<span aria-hidden="true">▾</span></Button>
      {menu === id ? <div id={`studio-${id}`} className={styles.moreList}>{items}</div> : null}
    </div>
  );

  return (
    <div className={styles.toolbar} role="toolbar" aria-label="문서 도구" ref={root}>
      <div className={styles.docInfo}>
        <h2 className={styles.docName}>{String(document_.doc!.name)}</h2>
        <p className={styles.docStatus} role="status">{session.modified ? '수정됨' : '수정 없음'}{save ? ` · ${save}` : ''}{session.origin ? '' : session.preset ? ' · 프리셋에서 연 문서' : ' · 가져온 문서'}{session.shareUrl.ok ? '' : ' · 링크 공유 불가(문서가 큼)'}</p>
      </div>
      <ChipGroup label="화면 배치" className={styles.group}>
        {panes.map(p => (
          <Chip key={p} pressed={effective === p} onClick={() => api.navigate({pane: p}, 'push')}>{PANE_LABEL[p]}</Chip>
        ))}
      </ChipGroup>
      <div className={styles.actions}>
        <span className={styles.actionGroup}>
          <Button size="sm" disabled={!session.undo.length} onClick={api.undo} aria-keyshortcuts="Control+Z Meta+Z">실행 취소</Button>
          <Button size="sm" disabled={!session.redo.length} onClick={api.redo} aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y">다시 실행</Button>
        </span>
        {narrow ? menuButton('more', '더보기', <>{share}{manage}</>) : (
          <>
            {menuButton('manage', '문서 관리', manage)}
            <span className={styles.actionGroup}>{share}</span>
          </>
        )}
        <Button size="sm" variant="primary" disabled={!api.core} onClick={close(api.exportHtml)}>HTML 내보내기</Button>
      </div>
    </div>
  );
}
