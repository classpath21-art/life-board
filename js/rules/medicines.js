// 약 정보: 입력 검사, 추가·수정·삭제와 복사한 글자 나누기.

import { createCatalog, findEntry } from './catalog.js';
import { isValidDate } from './dates.js';
import { MAX_INTERVAL_DAYS } from './items.js';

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
  /** 꼭 챙길 약인지만 바꾼다. */
  setMust(data, id, must) {
    const medicine = findEntry(data.medicines, id);
    if (!medicine) return catalog.update(data, id, {});
    const { id: _, ...fields } = medicine;
    return catalog.update(data, id, { ...fields, must });
  },
  restore(data, removal) {
    const result = catalog.restore(data, removal);
    return result.ok ? { ...result, data: { ...result.data, doses: [...data.doses, ...removal.doses] } } : result;
  },
};

/** 성공: { schedule }, 실패: { error: { part, message } }. part는 잘못된 칸이다. */
export function parseSchedule({ kind, days, anchorDate, weekdays }, today) {
  const wrong = (part, message) => ({ error: { part, message } });
  if (kind === 'weekdays') {
    if (weekdays.length === 0) return wrong('weekdays', '먹는 요일을 하나 이상 골라 주세요.');
    return { schedule: { kind, weekdays: weekdays.toSorted((a, b) => a - b) } };
  }
  if (kind === 'everyNDays') {
    const number = /^\d{1,3}$/.test(days.trim()) ? Number(days) : 0;
    if (number < 2 || number > MAX_INTERVAL_DAYS) return wrong('days', `2에서 ${MAX_INTERVAL_DAYS} 사이의 숫자를 입력해 주세요.`);
    if (anchorDate && !isValidDate(anchorDate)) return wrong('anchorDate', '날짜를 확인해 주세요.');
    if (anchorDate > today) return wrong('anchorDate', '오늘이나 지난 날짜를 입력해 주세요.');
    return { schedule: { kind, days: number, anchorDate: anchorDate || null } };
  }
  return { schedule: { kind: 'daily' } };
}

/** 성공: { ok: true, fields }, 실패: { ok: false, errors: { 칸 이름: 쉬운 설명 } } */
export function parseMedicineForm(values, today) {
  const name = values.name.trim();
  const { schedule, error } = parseSchedule(values.schedule, today);
  const errors = {};
  if (!name) errors.name = '약 이름을 입력해 주세요.';
  if (values.schedule.kind !== 'daily' && values.slots.length === 0) errors.slots = '먹는 때를 하나 이상 골라 주세요.';
  if (error) errors.schedule = error;
  if (Object.keys(errors).length > 0) return { ok: false, errors };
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
      schedule,
      look: values.look,
      photo: values.photo,
      ray: values.ray,
      must: values.must,
      prescribed: values.prescribed,
    },
  };
}

/** 사진에서 복사한 글자를 고를 수 있게 줄로 나눈다. 빈 줄과 겹치는 줄은 뺀다. 내용은 판단하지 않는다. */
export function pasteLines(text) {
  return [...new Set(text.split(/[\r\n]+/).map((line) => line.trim().replace(/\s+/g, ' ')).filter(Boolean))];
}
