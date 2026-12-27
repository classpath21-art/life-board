// 약을 먹는 간격: 매일, 며칠마다, 요일마다 중 하나를 고르는 칸.

import { button, h } from './dom.js';
import { createField, dateInput, numberInput } from './field.js';
import { SCHEDULE_LABEL, WEEKDAY_ORDER, WEEKDAYS } from './format.js';

/** 다른 입력칸처럼 control.value로 읽고 쓴다. 오류는 { part, message }이고 해당 칸 아래에 보인다. */
export function createScheduleField() {
  let kind = 'daily';
  let wrong = null;
  const days = createField('schedule-days', '며칠마다 먹나요?', numberInput());
  days.element.append(h('p', { class: 'hint' }, '2는 하루 걸러 하루, 7은 일주일에 한 번입니다.'));
  const anchorDate = createField('schedule-anchor', '마지막으로 먹은 날 (선택)', dateInput());
  anchorDate.element.append(h('p', { class: 'hint' }, '아직 먹지 않았으면 비워 두세요. 그러면 복용 시작일부터 나옵니다. 그다음부터는 기록한 날에서 셉니다.'));

  const boxes = WEEKDAY_ORDER.map((day) => h('input', { type: 'checkbox', value: String(day), 'aria-label': `${WEEKDAYS[day]}요일` }));
  const weekdayError = h('p', { class: 'field-error', id: 'schedule-weekdays-error', hidden: true });
  const weekdays = {
    element: h('div', { class: 'field', role: 'group', 'aria-label': '먹는 요일', 'aria-describedby': weekdayError.id, onchange: () => weekdays.setError(null) },
      h('div', { class: 'weekday-choices' }, WEEKDAY_ORDER.map((day, index) => h('label', { class: 'type-choice weekday-choice' },
        boxes[index], h('span', {}, WEEKDAYS[day])))),
      weekdayError),
    control: boxes[0],
    setError(message) {
      weekdayError.textContent = message ? `확인: ${message}` : '';
      weekdayError.hidden = !message;
    },
  };

  const parts = { days, anchorDate, weekdays };
  const SHOWN = { daily: [], everyNDays: ['days', 'anchorDate'], weekdays: ['weekdays'] };
  const kinds = Object.keys(SCHEDULE_LABEL);
  const kindButtons = kinds.map((name) => button(SCHEDULE_LABEL[name], () => setKind(name)));

  function setKind(name) {
    kind = name;
    kinds.forEach((key, index) => kindButtons[index].setAttribute('aria-pressed', String(key === kind)));
    for (const [key, part] of Object.entries(parts)) part.element.hidden = !SHOWN[kind].includes(key);
  }

  const control = {
    get value() {
      return {
        kind,
        days: days.control.value,
        anchorDate: anchorDate.control.value,
        weekdays: boxes.filter((box) => box.checked).map((box) => Number(box.value)),
      };
    },
    set value(schedule) {
      days.control.value = schedule.days ?? '2';
      anchorDate.control.value = schedule.anchorDate ?? '';
      for (const box of boxes) box.checked = schedule.weekdays?.includes(Number(box.value)) ?? false;
      setKind(schedule.kind);
    },
    focus: () => parts[wrong]?.control.focus(),
  };
  control.value = { kind: 'daily' };

  return {
    element: h('div', { class: 'period', role: 'group', 'aria-label': '먹는 간격' },
      h('p', { class: 'group-label' }, '먹는 간격'),
      h('div', { class: 'choices' }, kindButtons),
      Object.values(parts).map((part) => part.element)),
    control,
    setError(error) {
      wrong = error?.part ?? null;
      for (const [name, part] of Object.entries(parts)) part.setError(name === wrong ? error.message : null);
    },
  };
}
