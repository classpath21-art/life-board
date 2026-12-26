// 약 관리 화면의 카드와, 약이 어떤 약인지 보여주는 글.

import { createCatalogList } from './catalog.js';
import { button, h } from './dom.js';

export function medicineInfo(medicine) {
  return [
    h('p', {}, `관련 병명 ${medicine.condition ?? '없음'}`),
    h('p', { class: 'card-memo' }, medicine.description ?? '어떤 약인지 적지 않았습니다.'),
    medicine.memo ? h('p', { class: 'card-memo' }, `메모 ${medicine.memo}`) : null,
  ];
}

function medicineCard(medicine, items, today, actions) {
  return [
    h('h2', {}, medicine.name),
    ...medicineInfo(medicine),
    h('p', {}, `일정 ${items.filter((item) => item.medicineId === medicine.id).length}건`),
    h('div', { class: 'entry-actions' },
      button('수정', () => actions.editMedicine(medicine.id), { 'aria-label': `${medicine.name} 수정` })),
  ];
}

export function createMedicineList(context) {
  return createCatalogList({ ...context, list: 'medicines', label: '약', card: medicineCard, onAdd: context.actions.addMedicine });
}
