// 화면 밝기를 문서에 적용하고, 설정에서 고르는 칸을 만든다. 색은 css가 color-scheme에 따라 정한다.

import { THEME_MODES, themeProblem } from '../rules/theme.js';
import { button, h } from './dom.js';
import { createField, timeInput } from './field.js';
import { icon } from './icon.js';

const MODES = {
  system: ['phone', '휴대폰 설정대로'], light: ['noon', '밝게'], dark: ['bedtime', '어둡게'], time: ['clock', '시간에 따라'],
};

export const themeLabel = (mode) => MODES[mode][1];

// 휴대폰 맨 위 줄의 색. index.html에 밝은 색과 어두운 색을 하나씩 적어 두었다.
const bars = [...document.querySelectorAll('meta[name="theme-color"]')];
const [lightBar, darkBar] = bars.map((bar) => bar.content);

/** shown은 'light'나 'dark'이고, null이면 휴대폰 설정을 따른다. */
export function applyTheme(shown) {
  if (shown) document.documentElement.dataset.theme = shown;
  else delete document.documentElement.dataset.theme;
  const colors = { light: [lightBar, lightBar], dark: [darkBar, darkBar] }[shown] ?? [lightBar, darkBar];
  bars.forEach((bar, index) => { bar.content = colors[index]; });
}

/** 휴대폰 맨 위 줄을 화면 맨 위의 바탕과 같은 색으로 이어지게 한다. 바탕이 없는 화면은 applyTheme의 색 그대로이다. */
export function tintBar(screen) {
  const top = screen.querySelector('.scene');
  if (top) for (const bar of bars) bar.content = getComputedStyle(top).backgroundColor;
}

/** onChange(theme)는 저장 결과를 돌려준다. */
export function createThemePicker({ loadTheme, onChange }) {
  const buttons = THEME_MODES.map((mode) => button([icon(MODES[mode][0]), h('span', {}, MODES[mode][1])], () => save({ ...loadTheme(), mode })));
  const lightFrom = createField('theme-light', '밝게 바꾸는 시간', timeInput(), 'noon');
  const darkFrom = createField('theme-dark', '어둡게 바꾸는 시간', timeInput(), 'bedtime');
  const error = h('p', { class: 'field-error', role: 'alert', hidden: true });
  const times = h('div', { class: 'theme-times', onchange: () => save({ mode: 'time', lightFrom: lightFrom.control.value, darkFrom: darkFrom.control.value }) },
    lightFrom.element, darkFrom.element);

  function showError(message) {
    error.textContent = message ? `확인: ${message}` : '';
    error.hidden = !message;
  }

  function save(theme) {
    const problem = themeProblem(theme);
    const result = problem ? null : onChange(theme);
    showError(problem ?? result.error?.message);
    if (result?.ok) refresh();
  }

  function refresh() {
    const theme = loadTheme();
    THEME_MODES.forEach((mode, index) => buttons[index].setAttribute('aria-pressed', String(mode === theme.mode)));
    times.hidden = theme.mode !== 'time';
    // 시간을 고치는 중이면 입력한 내용을 바꾸지 않는다.
    if (times.contains(document.activeElement)) return;
    lightFrom.control.value = theme.lightFrom;
    darkFrom.control.value = theme.darkFrom;
    showError(null);
  }

  return {
    element: h('div', {}, h('div', { class: 'choices theme-choices', role: 'group', 'aria-label': '화면 밝기' }, buttons), times, error),
    refresh,
  };
}
