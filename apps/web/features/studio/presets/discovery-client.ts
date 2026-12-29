// 브라우저의 재료 색인 클라이언트. 빌드 때 만든 정적 색인(public/discovery)을 fetch 로 읽는다. 재료 검색과 내용으로 시작 패널이 같이 쓴다.
import {createDiscovery} from '@winterholic/design-system-static-kit/discovery';

export function makeDiscovery() {
  const loader = async (path: string, opts?: {signal?: AbortSignal}) => {
    const res = await fetch(`/discovery/${path}`, {signal: opts?.signal});
    if (!res.ok) throw new Error(`색인 파일을 받지 못했습니다(${res.status}): ${path}`);
    return res.text();
  };
  return createDiscovery(loader);
}
