// 도구 모음 단추 누르기. 자주 쓰는 단추(실행 취소·HTML 내보내기 등)는 늘 보이고,
// 나머지는 메뉴("문서 관리", 좁은 화면에서는 "더보기") 안에 있다. 단추가 보이면 바로 누르고, 아니면 메뉴를 열고 누른다.
export async function toolbarButton(page, name) {
  const bar = page.getByRole('toolbar', {name: '문서 도구'});
  // 문서가 없는 시작 화면에는 도구 모음이 없고 같은 시작 단추가 본문에 있다.
  if (!(await bar.isVisible())) return page.getByRole('button', {name, exact: true});
  const button = bar.getByRole('button', {name, exact: true});
  if (await button.isVisible()) return button;
  for (const trigger of [/^문서 관리/, /^더보기/]) {
    const menu = bar.getByRole('button', {name: trigger});
    if (!(await menu.isVisible())) continue;
    if ((await menu.getAttribute('aria-expanded')) !== 'true') await menu.click();
    if (await button.isVisible()) return button;
  }
  throw new Error(`도구 모음에서 "${name}" 단추를 찾지 못했습니다`);
}
export async function clickToolbar(page, name) { await (await toolbarButton(page, name)).click(); }
