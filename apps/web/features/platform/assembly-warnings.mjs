// Core assembleDesign/validateBlueprint 결과의 warnings 를 화면에 올릴 만한 것만 추린다.
// - severity 'info' 와 `$blocked` 경로는 막힌 후보 조합에 대한 설명이라 "막힌 후보" 목록과 겹친다. 경고로 올리지 않는다.
// - 같은 code·path·message 는 한 번만 남기고, 어느 후보에서 나왔는지 출처를 모은다.
// Core 의 이후 버전이 같은 자리(warnings)로 돌려줄 안티슬롭 경고도 별도 처리 없이 그대로 올라온다.

/** @typedef {{code?: string, path?: string, message?: string, hint?: string, severity?: string, rule?: string, fix?: string}} Diag */

/** @param {{from?: string, items?: Diag[] | null | undefined}[]} sources */
export function visibleWarnings(sources) {
  const seen = new Map();
  for (const {from, items} of sources) {
    for (const w of items ?? []) {
      if (!w || typeof w.message !== 'string' || !w.message) continue;
      if (w.severity === 'info' || w.path === '$blocked') continue;
      const key = `${w.code ?? ''}|${w.path ?? ''}|${w.message}`;
      const hit = seen.get(key);
      if (hit) { if (from && !hit.from.includes(from)) hit.from.push(from); continue; }
      seen.set(key, {code: w.code ?? null, path: w.path ?? null, message: w.message, hint: w.hint ?? w.fix ?? null, rule: w.rule ?? null, severity: w.severity ?? 'warning', from: from ? [from] : []});
    }
  }
  return [...seen.values()];
}
