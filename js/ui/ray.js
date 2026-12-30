// 햇살 색을 고르는 칸과, 약 이름 옆의 햇살 색 점.

import { MEDICINE_COLORS } from '../rules/items.js';
import { button, h } from './dom.js';
import { COLOR_LABEL } from './format.js';
import { icon } from './icon.js';

/** 해의 햇살과 같은 색의 점. 이름 옆에 두어 어느 햇살인지 알게 한다. */
export const rayDot = (color) => h('span', { class: `ray-dot sun-${color}`, 'aria-hidden': 'true' });

/**
 * 다른 입력칸처럼 control.value로 읽고 쓴다. 값은 직접 고른 색이고, 추천을 쓰면 null이다.
 * suggest(ray)는 지금 적은 약 색으로 정한 { color, isOwn, isShared, look }을 돌려준다. 약 색을 바꾸면 refresh()를 부른다.
 */
export function createRayField(suggest) {
  let isDirect = false;
  const inputs = MEDICINE_COLORS.map((color) => h('input', { type: 'radio', name: 'ray-color', value: color }));
  const status = h('p', { class: 'hint ray-status', role: 'status' });
  const picked = () => (isDirect ? inputs.find((input) => input.checked)?.value ?? null : null);

  const modes = [button('추천', () => setDirect(false)), button('직접 고르기', () => setDirect(true))];
  const choices = h('div', { class: 'color-choices', id: 'ray-colors' }, inputs.map((input) => h('label', { class: 'type-choice slot-choice look-choice' },
    input, h('span', { class: 'look-spot ray-spot' }, rayDot(input.value)), h('span', {}, COLOR_LABEL[input.value]), icon('check', 'choice-mark'))));

  function note({ color, isOwn, isShared, look }) {
    if (isDirect) return isShared ? '다른 약도 이 색을 쓰고 있어요. 그대로 써도 됩니다.' : '다른 약과 겹치지 않아요.';
    if (isShared) return '여덟 색을 모두 쓰고 있어 다른 약과 겹쳐요.';
    if (isOwn) return '약 색과 같아요.';
    return look && look.color !== color ? `${COLOR_LABEL[look.color]}은 다른 약이 쓰고 있어요.` : '다른 약과 겹치지 않아요.';
  }

  function refresh() {
    const suggested = suggest(picked());
    modes.forEach((mode, index) => mode.setAttribute('aria-pressed', String(isDirect === (index === 1))));
    choices.hidden = !isDirect;
    status.replaceChildren(rayDot(suggested.color), h('span', {}, `${isDirect ? '고른 색' : '추천'}: ${COLOR_LABEL[suggested.color]} · ${note(suggested)}`));
  }

  // 직접 고르기를 누르면 추천한 색에서 시작한다.
  function setDirect(direct) {
    if (direct && !isDirect) {
      const { color } = suggest(null);
      for (const input of inputs) input.checked = input.value === color;
    }
    isDirect = direct;
    refresh();
  }

  return {
    element: h('fieldset', { class: 'types ray-field', onchange: refresh },
      h('legend', {}, icon('noon'), h('span', {}, '햇살 색')),
      h('p', { class: 'hint' }, '현황판의 해에서 이 약을 나타내는 색입니다.'),
      h('div', { class: 'choices' }, modes),
      status,
      choices),
    control: {
      get value() { return picked(); },
      set value(color) {
        isDirect = Boolean(color);
        for (const input of inputs) input.checked = input.value === color;
        refresh();
      },
      focus: () => modes[0].focus(),
    },
    refresh,
    setError() {}, // 정해진 것 중에서만 고르므로 잘못될 수 없다.
  };
}
