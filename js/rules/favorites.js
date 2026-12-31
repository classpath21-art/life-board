// 자주 쓰는 것: 전체 화면의 위쪽에 큰 버튼으로 둘 것과 그 차례.

/** 고를 수 있는 것. 고르는 화면에 보이는 순서다. */
export const FAVORITES = ['medicines', 'clinics', 'doses', 'backup', 'hospital', 'measures', 'payees', 'meter', 'notes', 'claims', 'pensionList', 'calories', 'help'];
export const DEFAULT_FAVORITES = ['doses', 'calories', 'backup', 'help'];
export const MAX_FAVORITES = 4;

/** 문제가 없으면 null, 있으면 설명 문자열. 하나도 고르지 않아도 된다. */
export function favoritesProblem(names) {
  const isRight = Array.isArray(names) && names.length <= MAX_FAVORITES && names.every((name) => FAVORITES.includes(name)) && new Set(names).size === names.length;
  return isRight ? null : '자주 쓰는 것이 올바르지 않습니다.';
}

/** 고르지 않은 것은 맨 뒤에 더하고 고른 것은 뺀다. 자리가 없으면 저절로 바꾸지 않고 알린다. */
export function toggleFavorite(names, name) {
  if (names.includes(name)) return { ok: true, names: names.filter((other) => other !== name) };
  if (names.length >= MAX_FAVORITES) return { ok: false, error: { code: 'full', message: `${MAX_FAVORITES}개까지 고를 수 있습니다. 고른 것 가운데 하나를 먼저 빼 주세요.` } };
  return { ok: true, names: [...names, name] };
}

export const isDefaultFavorites = (names) => names.join() === DEFAULT_FAVORITES.join();
