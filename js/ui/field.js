// 이름표, 입력칸, 오류를 묶은 칸. 오류는 해당 칸 바로 아래에 보인다.

import { button, h } from './dom.js';
import { icon } from './icon.js';

/** iconName은 이름표 앞에 붙일 그림이다. 돌려주는 label의 글자는 바꿀 수 있다. */
export function createField(id, label, control, iconName = null) {
  control.id = id;
  const labelText = h('span', {}, label);
  const labelElement = h('label', { for: id }, iconName ? icon(iconName) : null, labelText);
  const error = h('p', { class: 'field-error', id: `${id}-error`, hidden: true });
  control.setAttribute('aria-describedby', error.id);

  function setError(message) {
    error.textContent = message ? `확인: ${message}` : '';
    error.hidden = !message;
    if (message) control.setAttribute('aria-invalid', 'true');
    else control.removeAttribute('aria-invalid');
  }
  control.addEventListener('input', () => setError(null));

  return { element: h('div', { class: 'field' }, labelElement, control, error), control, label: labelText, setError };
}

/** 하나만 고르는 버튼 칸. options는 [값, 글자]이고, 다른 입력칸처럼 control.value로 읽고 쓴다. 고르지 않았으면 ''이다. */
export function createChoiceField(id, label, options, iconName) {
  let picked = '';
  const buttons = options.map(([value, text]) => button(text, () => { control.value = value; }, { 'aria-pressed': 'false' }));
  const control = {
    get value() { return picked; },
    set value(value) {
      picked = value;
      buttons.forEach((element, index) => element.setAttribute('aria-pressed', String(options[index][0] === picked)));
    },
    focus: () => buttons[0].focus(),
  };
  return {
    element: h('div', { class: 'field', role: 'group', 'aria-labelledby': id },
      h('p', { class: 'group-label', id }, icon(iconName), h('span', {}, label)),
      h('div', { class: 'choices' }, buttons)),
    control,
    setError() {}, // 버튼으로만 고르므로 틀릴 수 없다.
  };
}

export const textInput = (props = {}) => h('input', { type: 'text', autocomplete: 'off', ...props });
export const dateInput = () => h('input', { type: 'date', max: '9999-12-31' });
export const numberInput = () => h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off' });
export const timeInput = () => h('input', { type: 'time' });

/** 오류를 칸마다 보여주고 첫 번째 잘못된 칸으로 옮긴다. */
export function showErrors(fields, errors) {
  for (const [name, field] of Object.entries(fields)) field.setError(errors[name] ?? null);
  const first = Object.keys(fields).find((name) => errors[name]);
  if (first) fields[first].control.focus();
}
