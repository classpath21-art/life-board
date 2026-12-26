// 이름표, 입력칸, 오류를 묶은 칸. 오류는 해당 칸 바로 아래에 보인다.

import { h } from './dom.js';

export function createField(id, label, control) {
  control.id = id;
  const labelElement = h('label', { for: id }, label);
  const error = h('p', { class: 'field-error', id: `${id}-error`, hidden: true });
  control.setAttribute('aria-describedby', error.id);

  function setError(message) {
    error.textContent = message ? `확인: ${message}` : '';
    error.hidden = !message;
    if (message) control.setAttribute('aria-invalid', 'true');
    else control.removeAttribute('aria-invalid');
  }
  control.addEventListener('input', () => setError(null));

  return { element: h('div', { class: 'field' }, labelElement, control, error), control, label: labelElement, setError };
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
