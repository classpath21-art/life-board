// 접고 펼친 모습의 기억. 이 기기의 보기 설정이라 일정 데이터에 넣지 않는다.
// open에는 화면과 묶음의 이름(예: payments-years)마다 마지막에 펼쳤는지만 둔다. 사용자가 쓴 글자는 넣지 않는다.

export const DEFAULT_FOLDS = { remember: true, open: {} };

/** 문제가 없으면 null, 있으면 쉬운 설명. */
export function foldsProblem(folds) {
  const { remember, open } = folds ?? {};
  if (typeof remember !== 'boolean' || typeof open !== 'object' || open === null || Array.isArray(open)) return '접기와 펼치기를 다시 골라 주세요.';
  return Object.values(open).every((isOpen) => typeof isOpen === 'boolean') ? null : '접기와 펼치기를 다시 골라 주세요.';
}

/** 기억해 둔 모습. 한 번도 누르지 않았거나 기억하지 않기로 했으면 undefined. */
export const rememberedFold = ({ remember, open }, name) => (remember && Object.hasOwn(open, name) ? open[name] : undefined);

export const withFold = (folds, name, isOpen) => (folds.remember ? { ...folds, open: { ...folds.open, [name]: isOpen } } : folds);

/** 기억하지 않기로 하면 그동안 기억한 것도 지운다. */
export const withRemember = (folds, remember) => ({ remember, open: remember ? folds.open : {} });
