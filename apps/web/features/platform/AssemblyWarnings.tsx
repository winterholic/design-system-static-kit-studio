import {visibleWarnings, type WarningInput} from './assembly-warnings.mjs';
import styles from './platform.module.css';

type Source = {from?: string; items?: readonly WarningInput[] | null};

/** Core 조립 결과의 warnings. 색만이 아니라 제목과 "!" 표지로도 알린다. 보여 줄 경고가 없으면 아무것도 그리지 않는다. */
export function AssemblyWarnings({sources, title = '조립 경고'}: {sources: Source[]; title?: string}) {
  const items = visibleWarnings(sources);
  if (!items.length) return null;
  return (
    <section className={styles.warnBox} role="region" aria-label={title} data-testid="assembly-warnings">
      <h3 className={styles.warnTitle}>{title} {items.length}건</h3>
      <ul className={styles.warnList}>
        {items.map((w, i) => <li key={i} data-code={w.code ?? undefined}>
          <p className={styles.warnMessage}>{w.code ? <code>{w.code}</code> : null} {w.message}</p>
          {w.hint ? <p className={styles.meta}>{w.hint}</p> : null}
          {w.from.length ? <p className={styles.meta}>{w.from.join(', ')}</p> : null}
        </li>)}
      </ul>
    </section>
  );
}
