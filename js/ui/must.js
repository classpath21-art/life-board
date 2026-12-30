// 꼭 챙길 약: 이름 옆의 표시, 켜고 끄는 칸, 오늘 복용에 나오지 않을 때의 안내.

import { unplannedMedicines } from '../rules/doses.js';
import { button, h } from './dom.js';
import { formatShortDate } from './format.js';
import { icon } from './icon.js';

/** 이름 옆에 붙이는 표시. 앱이 정하지 않고 사용자가 켠 것이다. */
export const mustBadge = () => h('span', { class: 'must-badge' }, '꼭', h('span', { class: 'visually-hidden' }, ' 챙길 약'));

/** 다른 입력칸처럼 control.value로 읽고 쓴다. */
export function createMustField() {
  const input = h('input', { type: 'checkbox', id: 'medicine-must' });
  return {
    element: h('div', { class: 'field' },
      h('label', { class: 'check' }, input, h('span', {}, '꼭 챙길 약')),
      h('p', { class: 'hint' }, '병원에서 거르면 안 된다고 들은 약이면 켜세요. 표시하지 않은 약도 처방대로 드세요.')),
    control: {
      get value() { return input.checked; },
      set value(must) { input.checked = Boolean(must); },
      focus: () => input.focus(),
    },
    setError() {}, // 켜거나 끄기만 하므로 잘못될 수 없다.
  };
}

const PLAN_LABEL = { none: '복용 일정 등록', ended: '새 처방 등록', slots: '먹는 때 고르기' };

/** 꼭 챙길 약인데 복용 기간이나 먹는 때가 없어 오늘 복용에 나오지 않는 것을 알린다. 없으면 null이다. */
export function mustNotice(data, today, actions) {
  const missing = unplannedMedicines(data, today);
  if (missing.length === 0) return null;
  return h('section', { class: 'reminder must-notice', 'aria-label': '꼭 챙길 약 안내' },
    h('p', {}, icon('pill'), h('strong', {}, `꼭 챙길 약 ${missing.length}개가 오늘 복용에 나오지 않아요`)),
    h('ul', {}, missing.map(({ medicine, hidden, reason, endDate }) => {
      const name = hidden ? '약 (이름 숨김)' : medicine.name;
      const why = { none: '복용 기간이 없습니다.', slots: '먹는 때가 없습니다.' }[reason] ?? `${formatShortDate(endDate, today)}에 끝났습니다.`;
      const stop = reason === 'slots' ? '표시 끄기' : '이제 안 먹어요';
      return h('li', {},
        h('p', {}, h('strong', { class: 'must-name' }, name), h('span', {}, why)),
        h('div', { class: 'must-actions' },
          button(PLAN_LABEL[reason], () => actions.planMedicine(medicine.id), { class: 'complete', 'aria-label': `${name} ${PLAN_LABEL[reason]}` }),
          button(stop, () => actions.unmarkMust(medicine.id), { 'aria-label': `${name} ${stop}` })));
    })));
}
