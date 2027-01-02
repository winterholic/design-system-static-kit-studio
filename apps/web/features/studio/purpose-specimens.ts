import index from '@/specimens/purposes/index.json';
import {PURPOSES} from '@/features/platform/labels';

/** 시작 화면 페이지 유형 카드의 그림(P4 완성 결과). 조립 1단계와 같은 Core 조립 결과의 정적 미리보기를 줄인 webp 다. */
export type PurposeSpecimen = {id: string; src: string; w: number; h: number};

/** 유형별 그림이 모두 있어야 카드에 그림을 보인다. 하나라도 없으면 빈 칸을 섞지 않고 글자 카드로 둔다(조용한 대체 금지는 단위 시험이 잡는다). */
export function purposeSpecimens(): PurposeSpecimen[] {
  const items = index.items as Record<string, {src: string; w: number; h: number}>;
  return PURPOSES.flatMap(p => (items[p.id] ? [{id: p.id, src: items[p.id].src, w: items[p.id].w, h: items[p.id].h}] : []));
}
