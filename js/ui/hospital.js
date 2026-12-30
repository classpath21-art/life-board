// 병원에서 보여 주기 화면. 남에게 보여 주는 화면이라 약을 확인하는 데 필요한 것만 큰 글자로 둔다. 병명, 메모, 병원, 약값은 넣지 않는다.

import { todayLocal } from '../rules/dates.js';
import { currentMedicines } from '../rules/hospital.js';
import { button, h } from './dom.js';
import { createFoldState, foldGroup } from './fold.js';
import { formatFullDate } from './format.js';
import { backTo, pageHead } from './heading.js';
import { slotText } from './medicines.js';
import { storageProblem } from './problem.js';

/** 열 때마다 새로 만들어, 나갔다 오면 이름을 다시 숨긴다. from은 연 화면(board, settings)이고, 그 밖이면 약 관리로 나간다. */
export function createHospitalPage({ load, actions }, from) {
  const results = h('div', { class: 'to-show' });
  const folds = createFoldState();
  const shown = new Set(); // 이름 보기를 누른 약
  const element = h('div', { class: 'narrow' },
    backTo(...({ board: ['현황판', actions.board], settings: ['전체', actions.settings] }[from] ?? ['약 관리', actions.medicines])),
    pageHead(['hospital', 'visit'], '병원에서 보여 주기'),
    results);

  function medicineRow({ medicine, hidden, startDate, endDate, ended }) {
    if (hidden && !shown.has(medicine.id)) {
      return h('li', {},
        h('strong', { class: 'show-name' }, '이름 숨긴 약'),
        button('이름 보기', () => {
          shown.add(medicine.id);
          refresh();
          element.querySelector('h1').focus({ preventScroll: true });
        }));
    }
    return h('li', {},
      h('strong', { class: 'show-name' }, medicine.name),
      medicine.directions ? h('p', { class: 'show-how' }, medicine.directions) : null,
      medicine.slots.length > 0 ? h('p', { class: 'show-how' }, slotText(medicine)) : null,
      h('p', { class: 'hint' }, `${medicine.prescribed ? '이번 처방' : '적어 둔 기간'}: ${formatFullDate(startDate)}부터`),
      ended ? h('p', { class: 'hint' }, `적어 둔 기간이 ${formatFullDate(endDate)}에 끝났습니다.`) : null);
  }

  const section = (title, className, ...content) => h('section', { class: 'group' }, h('h2', { class: `section-title ${className}`.trim() }, title), ...content);
  const list = (rows, className = '') => h('ul', { class: `sheet show-list ${className}`.trim() }, rows);

  function refresh() {
    const result = load();
    if (!result.ok) {
      results.replaceChildren(storageProblem(result, actions));
      return;
    }
    const today = todayLocal();
    const { allergies } = result.data;
    const medicines = currentMedicines(result.data, today);
    const prescribed = medicines.filter(({ medicine }) => medicine.prescribed);
    const others = medicines.filter(({ medicine }) => !medicine.prescribed);
    results.replaceChildren(
      h('p', { class: 'hint show-day' }, `${formatFullDate(today)} 기준`),
      section(allergies.length > 0 ? `알레르기·부작용 ${allergies.length}개` : '알레르기·부작용', 'overdue', allergies.length > 0
        ? list(allergies.toSorted((a, b) => a.name.localeCompare(b.name, 'ko')).map(({ name, symptom }) => h('li', {},
          h('strong', { class: 'show-name warning' }, name), symptom ? h('p', { class: 'show-how' }, symptom) : null)))
        : h('p', { class: 'none' }, '적어 둔 것이 없습니다.')),
      section(prescribed.length > 0 ? `지금 먹는 처방약 ${prescribed.length}개` : '지금 먹는 처방약', '', prescribed.length > 0
        ? list(prescribed.map(medicineRow))
        : h('p', { class: 'none' }, '적어 둔 것이 없습니다.')),
      ...(others.length > 0 ? [foldGroup(folds, 'others', {
        picture: 'pill', tone: 'medicine', title: '영양제·그 밖의 약', line: '지금 먹는 것', count: `${others.length}개`,
      }, h('ul', { class: 'fold-box show-list' }, others.map(medicineRow)))] : []),
      h('p', { class: 'hint' }, '하루챙김에 적어 둔 것만 나옵니다. 적지 않은 약과 알레르기는 따로 말씀하세요.'));
  }

  return { element, refresh };
}
