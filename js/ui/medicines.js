// 약 관리 화면의 카드와, 약이 어떤 약인지 보여주는 글.

import { allergyFold } from './allergies.js';
import { createCatalogList } from './catalog.js';
import { button, h, labeled } from './dom.js';
import { COLOR_LABEL, SHAPE_LABEL, PRESCRIBED_LABEL, SLOT_LABEL, formatSchedule } from './format.js';
import { createFoldState, foldDetails } from './fold.js';
import { medicineBadge } from './look.js';
import { mustBadge } from './must.js';
import { DOSAGE_INTRO, readableText } from './read-aloud.js';

const DETAILS = [['effects', '효능·효과'], ['dosage', '용법·용량'], ['manufacturer', '제조사'], ['memo', '메모']];

// 길게 적는 칸만 읽어 준다.
const READABLE = ['effects', 'dosage', 'memo'];
const INTRO = { dosage: DOSAGE_INTRO };

/** 먹는 간격과 때. 먹는 때를 고르지 않았으면 null이다. */
export const slotText = ({ schedule, slots }) => (slots.length > 0 ? `${formatSchedule(schedule)} ${slots.map((slot) => SLOT_LABEL[slot]).join(', ')}` : null);

/** 짧은 내용은 바로 보여주고, 긴 설명은 자세히 보기로 접어 둔다. allowReading을 주면 긴 설명에 읽어 주기 버튼을 둔다. */
export function medicineInfo(medicine, allowReading = null) {
  const details = DETAILS.filter(([key]) => medicine[key]);
  return [
    h('p', {}, labeled('복용 방법', medicine.directions ?? '없음')),
    h('p', {}, labeled('먹는 때', slotText(medicine) ?? '고르지 않음')),
    h('p', {}, labeled('관련 병명', medicine.condition ?? '없음')),
    medicine.look ? h('p', {}, labeled('모양과 색', `${SHAPE_LABEL[medicine.look.shape]} · ${COLOR_LABEL[medicine.look.color]}`)) : null,
    details.length > 0 ? foldDetails('자세히 보기', details.map(([key, label]) => (allowReading && READABLE.includes(key) ? readableText({
      name: medicine.name, label, text: medicine[key], intro: INTRO[key], allow: allowReading,
    }) : [
      h('p', { class: 'group-label' }, label),
      h('p', { class: 'card-memo' }, medicine[key]),
    ]))) : null,
  ];
}

function medicineCard(medicine, { items }, today, actions) {
  return { badge: medicineBadge(medicine), mark: medicine.must ? mustBadge() : null, line: slotText(medicine) ?? medicine.directions ?? '먹는 때를 고르지 않음', body: [
    // 접힌 줄은 통째로 버튼이라 사진을 크게 보는 버튼은 펼친 곳에 둔다.
    medicine.photo ? button('사진 크게 보기', () => actions.showPhoto(medicine), { 'aria-label': `${medicine.name} 사진 크게 보기` }) : null,
    ...medicineInfo(medicine, actions.allowReading),
    h('p', {}, labeled('약 구분', PRESCRIBED_LABEL[medicine.prescribed])),
    h('p', {}, labeled('일정', `${items.filter((item) => item.medicineId === medicine.id).length}건`)),
    h('div', { class: 'entry-actions' },
      button('수정', () => actions.editMedicine(medicine.id), { 'aria-label': `${medicine.name} 수정` })),
  ] };
}

export function createMedicineList(context) {
  const { actions } = context;
  const folds = createFoldState();
  return createCatalogList({
    ...context, list: 'medicines', label: '약', card: medicineCard, onAdd: actions.addMedicine,
    links: [['병원에서 보여 주기', actions.hospital]], top: (data) => allergyFold(folds, data.allergies, actions),
  });
}
