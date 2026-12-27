// 화면 밝기: 휴대폰 설정대로, 밝게, 어둡게, 시간에 따라. 이 기기의 보기 설정이라 일정 데이터에 넣지 않는다.

export const THEME_MODES = ['system', 'light', 'dark', 'time'];
export const DEFAULT_THEME = { mode: 'system', lightFrom: '07:00', darkFrom: '19:00' };

const isTime = (value) => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

/** 문제가 없으면 null, 있으면 쉬운 설명. */
export function themeProblem(theme) {
  if (!THEME_MODES.includes(theme?.mode)) return '화면 밝기를 다시 골라 주세요.';
  if (!isTime(theme.lightFrom) || !isTime(theme.darkFrom)) return '시간을 끝까지 입력해 주세요.';
  if (theme.lightFrom === theme.darkFrom) return '두 시간을 다르게 입력해 주세요.';
  return null;
}

/** 지금 쓸 밝기 'light'나 'dark'. 휴대폰 설정을 따르면 null. 밝은 시간이 자정을 넘어도 된다. */
export function themeAt({ mode, lightFrom, darkFrom }, time) {
  if (mode === 'system') return null;
  if (mode !== 'time') return mode;
  const isLight = lightFrom < darkFrom
    ? lightFrom <= time && time < darkFrom
    : time >= lightFrom || time < darkFrom;
  return isLight ? 'light' : 'dark';
}
