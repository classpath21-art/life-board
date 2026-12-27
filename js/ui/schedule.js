// 약을 먹는 간격: 매일, 며칠마다, 요일마다 중 하나를 고르는 칸.

import { todayLocal } from '../rules/dates.js';
import { parseSchedule } from '../rules/medicines.js';
import { button, h } from './dom.js';
import { createField, dateInput, numberInput } from './field.js';
import { SCHEDULE_LABEL, WEEKDAY_ORDER, WEEKDAYS, formatDate } from './format.js';
import { icon } from './icon.js';

const QUICK_DAYS = [[2, '하루 걸러'], [3, '이틀 걸러'], [7, '주 1회']];

/**
 * 다른 입력칸처럼 control.value로 읽고 쓴다. 오류는 { part, message }이고 해당 칸 아래에 보인다.
 * upcoming(schedule, today)은 다음 먹는 날들을 돌려준다.
 */
export function createScheduleField(upcoming) {
  let kind = 'daily';
  let wrong = null;
  const days = createField('schedule-days', '며칠마다 먹나요?', numberInput());
  days.element.append(h('p', { class: 'hint' }, '먹은 날에 더하는 수입니다. 쉬는 날의 수가 아닙니다.'));
  const quickButtons = QUICK_DAYS.map(([number, label]) => button([label, h('span', { class: 'slot-time' }, `${number}일마다`)], () => {
    days.control.value = number;
    days.setError(null);
    update();
  }));
  const quick = h('div', { class: 'choices quick-days', role: 'group', 'aria-label': '자주 쓰는 간격' }, quickButtons);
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

  const preview = h('p', { class: 'dose-preview', role: 'status' });

  const parts = { days, anchorDate, weekdays };
  const SHOWN = { daily: [], everyNDays: ['days', 'anchorDate'], weekdays: ['weekdays'] };
  const kinds = Object.keys(SCHEDULE_LABEL);
  const kindButtons = kinds.map((name) => button(SCHEDULE_LABEL[name], () => setKind(name)));

  function update() {
    quickButtons.forEach((quickButton, index) => quickButton.setAttribute('aria-pressed', String(days.control.value.trim() === String(QUICK_DAYS[index][0]))));
    preview.hidden = kind === 'daily';
    if (preview.hidden) return;
    const today = todayLocal();
    const { schedule } = parseSchedule(control.value, today);
    const dates = schedule ? upcoming(schedule, today) : null;
    if (!dates) preview.textContent = '간격을 정하면 다음 먹는 날을 보여 드립니다.';
    else if (dates.length === 0) preview.textContent = `복용 시작일부터 ${schedule.days}일마다 나옵니다.`;
    else preview.textContent = `다음 먹는 날: ${dates.map((date) => formatDate(date, today)).join(', ')}`;
  }

  function setKind(name) {
    kind = name;
    kinds.forEach((key, index) => kindButtons[index].setAttribute('aria-pressed', String(key === kind)));
    for (const [key, part] of Object.entries(parts)) part.element.hidden = !SHOWN[kind].includes(key);
    quick.hidden = kind !== 'everyNDays';
    update();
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
    element: h('div', { class: 'period', role: 'group', 'aria-label': '먹는 간격', oninput: update },
      h('p', { class: 'group-label' }, icon('calendar'), h('span', {}, '먹는 간격')),
      h('div', { class: 'choices' }, kindButtons),
      quick,
      Object.values(parts).map((part) => part.element),
      preview),
    control,
    setError(error) {
      wrong = error?.part ?? null;
      for (const [name, part] of Object.entries(parts)) part.setError(name === wrong ? error.message : null);
    },
  };
}
