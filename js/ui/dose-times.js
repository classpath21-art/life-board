// 때마다 약 먹는 시간을 정하는 화면과, 약에서 먹는 때를 고르는 칸.

import { parseDoseTimes } from '../rules/doses.js';
import { SLOTS } from '../rules/items.js';
import { button, h } from './dom.js';
import { createField, showErrors, timeInput } from './field.js';
import { SLOT_LABEL, formatTime } from './format.js';
import { icon, iconBadge } from './icon.js';

/** onSave(doseTimes)는 저장 결과를 돌려준다. */
export function createDoseTimesScreen({ doseTimes, onSave, onCancel }) {
  const fields = Object.fromEntries(SLOTS.map((slot) => [slot, createField(`time-${slot}`, SLOT_LABEL[slot], timeInput(), slot)]));
  for (const slot of SLOTS) fields[slot].control.value = doseTimes[slot];
  const formError = h('p', { class: 'field-error', role: 'alert', hidden: true });

  function submit(event) {
    event.preventDefault();
    formError.hidden = true;
    const parsed = parseDoseTimes(Object.fromEntries(SLOTS.map((slot) => [slot, fields[slot].control.value])));
    showErrors(fields, parsed.ok ? {} : parsed.errors);
    if (!parsed.ok) return;
    const result = onSave(parsed.fields);
    if (result.ok) return;
    formError.textContent = `${result.error.message} 입력한 내용은 남아 있습니다.`;
    formError.hidden = false;
  }

  return {
    element: h('div', { class: 'narrow' },
      h('header', { class: 'page-head' },
        h('h1', { tabindex: '-1' }, '복용 시간'),
        h('p', { class: 'hint' }, '한 번만 정하면 모든 약에 쓰입니다. 실제로 먹는 시간은 처방받은 대로 정하세요.')),
      h('form', { novalidate: true, onsubmit: submit },
        Object.values(fields).map((field) => field.element),
        h('p', { class: 'reminder' }, '이 앱은 알림을 울리지 않습니다. 휴대폰 시계 앱에 같은 시간으로 매일 알람을 맞춰 주세요.'),
        formError,
        h('div', { class: 'form-actions' },
          h('button', { type: 'submit', class: 'primary' }, '저장'),
          button('돌아가기', onCancel)))),
  };
}

/** 여러 개를 고르는 칸. 다른 입력칸처럼 control.value로 읽고 쓴다. 값은 고른 때의 배열이다. */
export function createSlotField(doseTimes) {
  const inputs = SLOTS.map((slot) => h('input', { type: 'checkbox', value: slot }));
  const error = h('p', { class: 'field-error', id: 'slots-error', hidden: true });
  function setError(message) {
    error.textContent = message ? `확인: ${message}` : '';
    error.hidden = !message;
  }
  return {
    element: h('fieldset', { class: 'types', 'aria-describedby': error.id, onchange: () => setError(null) },
      h('legend', {}, icon('clock'), h('span', {}, '먹는 때 (선택)')),
      h('div', { class: 'slot-choices' }, SLOTS.map((slot, index) => h('label', { class: 'type-choice slot-choice' },
        inputs[index], iconBadge(slot, slot), h('span', {}, SLOT_LABEL[slot], h('span', { class: 'slot-time' }, formatTime(doseTimes[slot]))), icon('check', 'choice-mark')))),
      error,
      h('p', { class: 'hint' }, '고르면 현황판의 오늘 복용에 나옵니다. 필요할 때만 먹는 약은 고르지 마세요.')),
    control: {
      get value() { return inputs.filter((input) => input.checked).map((input) => input.value); },
      set value(slots) { for (const input of inputs) input.checked = slots.includes(input.value); },
      focus: () => inputs[0].focus(),
    },
    setError,
  };
}
