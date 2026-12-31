// 이름표, 입력칸, 오류를 묶은 칸. 오류는 해당 칸 바로 아래에 보인다.

import { isValidDate } from '../rules/dates.js';
import { button, h } from './dom.js';
import { formatWeekday, groupDigits } from './format.js';
import { icon } from './icon.js';

/**
 * 날짜 칸의 이름과 같은 줄 오른쪽 끝에 보일 요일. 직접 고를 때도, 앱이 값을 채울 때도 바뀐다.
 * 값을 코드로 넣으면 이벤트가 없어서 이 칸의 value에 넣는 것을 함께 지켜본다.
 */
function weekdayOf(control) {
  const text = h('span', { class: 'field-weekday', id: `${control.id}-weekday` });
  const show = () => {
    const day = isValidDate(control.value) ? formatWeekday(control.value) : '';
    text.textContent = day && `(${day})`;
    text.setAttribute('aria-label', day && `${day}요일`);
  };
  const { get, set } = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  Object.defineProperty(control, 'value', {
    configurable: true,
    get() { return get.call(control); },
    set(value) {
      set.call(control, value);
      show();
    },
  });
  for (const name of ['input', 'change']) control.addEventListener(name, show);
  show();
  return text;
}

/** iconName은 이름표 앞에 붙일 그림이다. 돌려주는 label의 글자는 바꿀 수 있다. */
export function createField(id, label, control, iconName = null) {
  control.id = id;
  const labelText = h('span', {}, label);
  const labelElement = h('label', { for: id }, iconName ? icon(iconName) : null, labelText);
  const error = h('p', { class: 'field-error', id: `${id}-error`, hidden: true });
  const dayText = control.type === 'date' ? weekdayOf(control) : null;
  control.setAttribute('aria-describedby', [dayText?.id, error.id].filter(Boolean).join(' '));

  function setError(message) {
    error.textContent = message ? `확인: ${message}` : '';
    error.hidden = !message;
    if (message) control.setAttribute('aria-invalid', 'true');
    else control.removeAttribute('aria-invalid');
  }
  control.addEventListener('input', () => setError(null));

  return { element: h('div', { class: 'field' }, dayText ? h('div', { class: 'field-head' }, labelElement, dayText) : labelElement, control, error), control, label: labelText, setError };
}

/** 하나만 고르는 버튼 칸. options는 [값, 글자], onPick(값)은 눌러서 고를 때 부르고, 다른 입력칸처럼 control.value로 읽고 쓴다. 고르지 않았으면 ''이다. */
export function createChoiceField(id, label, options, iconName, onPick = () => {}) {
  let picked = '';
  const buttons = options.map(([value, text]) => button(text, () => { control.value = value; onPick(value); }, { 'aria-pressed': 'false' }));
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
      h('p', { class: 'group-label', id }, iconName ? icon(iconName) : null, h('span', {}, label)),
      h('div', { class: 'choices' }, buttons)),
    control,
    setError() {}, // 버튼으로만 고르므로 틀릴 수 없다.
  };
}

export const textInput = (props = {}) => h('input', { type: 'text', autocomplete: 'off', ...props });
/**
 * 목록에서 고르는 칸 옆에 새로 추가하는 버튼을 둔다. noun은 추가하는 것, onAdd()는 추가한 것이나 null을 돌려준다.
 * onAdded(entry)는 목록을 다시 채우고 새 것을 고른다.
 */
export function addBeside(field, noun, onAdd, onAdded) {
  const line = h('div', { class: 'pick-line' });
  field.control.before(line);
  line.append(field.control, button([icon('plus'), '새로 추가'], async () => {
    const entry = await onAdd();
    if (!entry) return;
    onAdded(entry);
    field.control.value = entry.id;
    field.setError(null);
  }, { class: 'with-icon', 'aria-label': `${noun} 새로 추가` }));
}

export const dateInput = () => h('input', { type: 'date', max: '9999-12-31' });
export const monthInput = () => h('input', { type: 'month', max: '9999-12', placeholder: '예: 2027-01' });
export const numberInput = () => h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off' });

/** 금액 칸. 치는 동안 천 단위 쉼표를 넣고, 커서 뒤의 숫자 개수를 세어 커서를 제자리에 둔다. */
export function moneyInput() {
  const input = numberInput();
  input.addEventListener('input', () => {
    const text = groupDigits(input.value);
    if (text === input.value) return;
    let after = input.value.slice(input.selectionEnd).replace(/,/g, '').length;
    input.value = text;
    let position = text.length;
    while (position > 0 && after > 0) {
      position -= 1;
      if (text[position] !== ',') after -= 1;
    }
    if (text[position - 1] === ',') position -= 1;
    input.setSelectionRange(position, position);
  });
  return input;
}

export const timeInput = () => h('input', { type: 'time' });

/** 오류를 칸마다 보여주고 첫 번째 잘못된 칸으로 옮긴다. */
export function showErrors(fields, errors) {
  for (const [name, field] of Object.entries(fields)) field.setError(errors[name] ?? null);
  const first = Object.keys(fields).find((name) => errors[name]);
  if (first) fields[first].control.focus();
}
