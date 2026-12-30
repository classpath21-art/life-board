// 병원에서 보여 줄 것: 알레르기와 부작용 목록, 지금 먹는 약.

import { createCatalog } from './catalog.js';
import { hiddenIn } from './doses.js';

/** 일정에서 쓰지 않으므로 언제든 지울 수 있다. */
export const allergyCatalog = createCatalog({ list: 'allergies', ref: 'allergyId', label: '알레르기·부작용', describeUsage: () => '' });

/** 성공: { ok: true, fields }, 실패: { ok: false, errors: { 칸 이름: 쉬운 설명 } } */
export function parseAllergyForm(values) {
  const name = values.name.trim();
  if (!name) return { ok: false, errors: { name: '무엇에 알레르기나 부작용이 있었는지 입력해 주세요.' } };
  return { ok: true, fields: { name, symptom: values.symptom.trim() || null } };
}

/**
 * 시작했고 다 먹었다고 기록하지 않은 약. 같은 약의 일정이 여러 개면 가장 나중에 시작한 것 하나만 쓴다.
 * ended는 적어 둔 기간이 지났는지이다. 아직 먹는지는 앱이 알 수 없으므로 빼지 않는다. 이름 순서다.
 */
export function currentMedicines(data, today) {
  return data.medicines.flatMap((medicine) => {
    const items = data.items.filter((item) => item.type === 'medicine' && item.medicineId === medicine.id && item.completedAt === null && item.startDate <= today);
    if (items.length === 0) return [];
    const item = items.reduce((latest, candidate) => (candidate.startDate > latest.startDate ? candidate : latest));
    return [{ medicine, hidden: hiddenIn(data, medicine), startDate: item.startDate, endDate: item.dueDate, ended: item.dueDate < today }];
  }).sort((a, b) => a.medicine.name.localeCompare(b.medicine.name, 'ko'));
}
