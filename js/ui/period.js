// 약의 처방 기간. 일수와 개월 중 하나를 골라 입력한다.

import { buildItem } from '../rules/changes.js';
import { button, h } from './dom.js';
import { createField, numberInput } from './field.js';
import { formatFullDate } from './format.js';
import { icon } from './icon.js';

const UNITS = {
  days: { label: '일수', field: 'days', suffix: '일', quick: [30, 60, 90] },
  months: { label: '개월', field: 'periodMonths', suffix: '개월', quick: [1, 2, 3] },
};

export function createPeriod({ idPrefix = '', onChange }) {
  let unit = 'days';
  const fields = {
    days: createField(`${idPrefix}days`, '처방 일수', numberInput()),
    periodMonths: createField(`${idPrefix}periodMonths`, '처방 개월 수', numberInput()),
  };

  const unitButtons = Object.entries(UNITS).map(([name, { label }]) => button(label, () => setUnit(name)));
  const quickButtons = h('div', { class: 'choices', role: 'group', 'aria-label': '자주 쓰는 기간' });

  function setUnit(name) {
    unit = name;
    const { field, suffix, quick } = UNITS[unit];
    Object.keys(UNITS).forEach((key, index) => unitButtons[index].setAttribute('aria-pressed', String(key === unit)));
    for (const [key, { element }] of Object.entries(fields)) element.hidden = key !== field;
    quickButtons.replaceChildren(...quick.map((number) => button(`${number}${suffix}`, () => {
      fields[field].control.value = number;
      fields[field].setError(null);
      onChange();
    })));
    onChange();
  }

  const element = h('div', { class: 'period', role: 'group', 'aria-label': '처방 기간' },
    h('p', { class: 'group-label' }, icon('calendar'), h('span', {}, '처방 기간 입력 방법')),
    h('div', { class: 'choices' }, unitButtons),
    fields.days.element,
    fields.periodMonths.element,
    quickButtons);

  // 만드는 동안에는 onChange가 쓸 화면이 아직 없으므로 처음 모양은 fill에서 정한다.
  return {
    element,
    fields,
    values: () => ({ periodUnit: unit, days: fields.days.control.value, periodMonths: fields.periodMonths.control.value }),
    /** 약의 기간을 입력했던 방법 그대로 채운다. */
    fill(item) {
      fields.days.control.value = item?.months ? '' : item?.days ?? '';
      fields.periodMonths.control.value = item?.months ?? '';
      setUnit(item?.months ? 'months' : 'days');
    },
  };
}

/** parseForm의 결과로 소진일을 미리 보여준다. 개월로 넣었으면 실제 일수도 보여준다. */
export function medicinePreview(parsed) {
  if (!parsed.ok) return '시작일과 처방 기간을 넣으면 소진일을 보여 드립니다.';
  const item = buildItem(parsed.fields);
  const end = `소진일: ${formatFullDate(item.dueDate)}`;
  return item.months ? `${end} · 실제 ${item.days}일분` : end;
}
