// 약 정보: 입력 검사, 추가·수정·삭제와 복사한 글자 나누기.

import { createCatalog } from './catalog.js';

const catalog = createCatalog({
  list: 'medicines', ref: 'medicineId', label: '약', describeUsage: (items) => `일정 ${items.length}건`,
});

/** 약을 지우면 그 약의 복용 기록도 지우고, 되돌리면 함께 되돌린다. */
export const medicineCatalog = {
  ...catalog,
  remove(data, id) {
    const result = catalog.remove(data, id);
    if (!result.ok) return result;
    return {
      ...result,
      data: { ...result.data, doses: data.doses.filter((dose) => dose.medicineId !== id) },
      doses: data.doses.filter((dose) => dose.medicineId === id),
    };
  },
  restore(data, removal) {
    const result = catalog.restore(data, removal);
    return result.ok ? { ...result, data: { ...result.data, doses: [...data.doses, ...removal.doses] } } : result;
  },
};

/** 성공: { ok: true, fields }, 실패: { ok: false, errors: { 칸 이름: 쉬운 설명 } } */
export function parseMedicineForm(values) {
  const name = values.name.trim();
  if (!name) return { ok: false, errors: { name: '약 이름을 입력해 주세요.' } };
  return {
    ok: true,
    fields: {
      name,
      condition: values.condition.trim() || null,
      directions: values.directions.trim() || null,
      manufacturer: values.manufacturer.trim() || null,
      effects: values.effects.trim() || null,
      dosage: values.dosage.trim() || null,
      memo: values.memo,
      slots: values.slots,
    },
  };
}

/** 사진에서 복사한 글자를 고를 수 있게 줄로 나눈다. 빈 줄과 겹치는 줄은 뺀다. 내용은 판단하지 않는다. */
export function pasteLines(text) {
  return [...new Set(text.split(/[\r\n]+/).map((line) => line.trim().replace(/\s+/g, ' ')).filter(Boolean))];
}
