/** Presentation-only helpers: preserve option identity and registry ordering. */
export function groupSelectOptions(options) {
  const groups=new Map();
  options.forEach((option,index)=>{
    const name=option.group??null;
    if(!groups.has(name))groups.set(name,{name,items:[]});
    groups.get(name).items.push({option,index});
  });
  return [...groups.values()];
}
export function sameSelectPlacement(a,b) {
  if(a===b)return true;
  if(!a||!b||a.mode!==b.mode)return false;
  if(a.mode==='sheet')return true;
  return a.left===b.left&&a.width===b.width&&a.maxHeight===b.maxHeight&&a.top===b.top&&a.bottom===b.bottom;
}

/** P1 견본 표시 상한(CSS px). 넘는 재료만 비례 축소하고 작은 재료는 실제 크기로 둔다. 좁은 시트에서는 CSS(max-width:100%)가 폭에 맞춰 비례 축소한다. */
export const SPECIMEN_MAX = Object.freeze({w: 480, h: 240});
export function specimenSize(w, h) {
  const s = Math.min(1, SPECIMEN_MAX.w / w, SPECIMEN_MAX.h / h);
  return {width: Math.round(w * s), aspect: `${w} / ${h}`};
}
