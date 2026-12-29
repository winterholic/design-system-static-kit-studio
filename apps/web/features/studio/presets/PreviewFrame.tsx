'use client';
// 대화상자 안 미리보기 iframe. 배율은 칸 폭에 맞추고 문서는 sandbox="" 로 렌더만 한다(스크립트·같은 출처 없음).
import {useEffect, useRef, useState} from 'react';
import styles from './presets.module.css';

export function PreviewFrame({html, device, title, testId}: {html: string; device: 390 | 1280; title: string; testId: string}) {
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
    <div ref={host} className={styles.frameHost} style={{maxHeight: '70vh', overflowY: 'auto'}} data-testid={`${testId}-host`}>
      <div style={{width: device * scale, height: height * scale}}>
        <iframe title={title} sandbox="" srcDoc={html} className={styles.frame} style={{width: device, height, transform: `scale(${scale})`}} data-testid={`${testId}-frame`} data-device={device} />
      </div>
    </div>
  );
}
