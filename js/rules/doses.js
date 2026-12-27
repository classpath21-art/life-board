// 복용 시간과 복용 기록: 날짜별로 먹을 약, 먹음·건너뜀 기록, 최근 7일. 알리거나 조언하지 않는다.

import { findEntry } from './catalog.js';
import { addDays } from './dates.js';
import { SLOTS } from './items.js';
import { isHidden } from './names.js';

const DAYS = 7;
const SLOT_NAME = { morning: '아침', noon: '점심', evening: '저녁', bedtime: '자기 전' };

/** 때마다 { 칸 이름: 'HH:MM' }을 검사한다. 하루 안에서 순서가 바뀌지 않아야 한다. */
export function parseDoseTimes(values) {
  const errors = {};
  SLOTS.forEach((slot, index) => {
    if (!values[slot]) errors[slot] = '시간을 끝까지 입력해 주세요.';
    else if (index > 0 && values[SLOTS[index - 1]] >= values[slot]) {
      errors[slot] = `${SLOT_NAME[SLOTS[index - 1]]}보다 늦은 시간으로 입력해 주세요.`;
    }
  });
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, fields: Object.fromEntries(SLOTS.map((slot) => [slot, values[slot]])) };
}

/** 그 시각까지 때가 된 것들. */
export function dueSlots(doseTimes, time) {
  return SLOTS.filter((slot) => doseTimes[slot] <= time);
}

// 시작일부터 소진일까지 먹는다. 복용 완료한 날부터는 먹을 약으로 보지 않는다.
const covers = (item, date) => item.type === 'medicine' && item.startDate <= date && date <= item.dueDate
  && (item.completedAt === null || date < item.completedAt);

/**
 * 그날 그때의 약. 같은 약을 겹쳐 등록했어도 한 번만 나온다.
 * expected는 먹을 약인지, dose는 기록이나 null이다. 먹을 약이 아니어도 기록이 있으면 넣는다.
 */
function slotEntries(data, date, slot) {
  const active = new Set(data.items.filter((item) => covers(item, date)).map((item) => item.medicineId));
  return data.medicines.map((medicine) => ({
    medicine,
    hidden: data.items.some((item) => item.medicineId === medicine.id && isHidden(item, data)),
    expected: active.has(medicine.id) && medicine.slots.includes(slot),
    dose: data.doses.find((dose) => dose.medicineId === medicine.id && dose.date === date && dose.slot === slot) ?? null,
  })).filter((entry) => entry.expected || entry.dose);
}

/** 기록이 하나라도 없으면 때가 되었는지에 따라 'missing'이나 'later', 다 있으면 'taken'이나 'skipped'(하나라도 건너뜀). */
function stateOf(entries, due) {
  if (entries.some((entry) => !entry.dose)) return due ? 'missing' : 'later';
  return entries.some((entry) => entry.dose.status === 'skipped') ? 'skipped' : 'taken';
}

/** 현황판의 오늘 복용. 먹을 약이 있는 때만 나온다. */
export function todayDoses(data, today, time) {
  const due = dueSlots(data.doseTimes, time);
  return SLOTS
    .map((slot) => ({ slot, entries: slotEntries(data, today, slot).filter((entry) => entry.expected) }))
    .filter(({ entries }) => entries.length > 0)
    .map(({ slot, entries }) => ({ slot, entries, state: stateOf(entries, due.includes(slot)) }));
}

/**
 * 오늘까지 7일의 기록. cells는 때마다 날짜 순서로 { date, slot, entries, state }이고, 약이 없으면 state가 null이다.
 * 기록을 시작하기 전의 날을 기록 없음으로 보지 않도록, 약마다 그때의 첫 기록보다 앞선 날은 뺀다.
 */
export function weekDoses(data, today, time) {
  const first = new Map();
  for (const { medicineId, slot, date } of data.doses) {
    const key = JSON.stringify([medicineId, slot]);
    if (!first.has(key) || date < first.get(key)) first.set(key, date);
  }
  const due = dueSlots(data.doseTimes, time);
  const dates = Array.from({ length: DAYS }, (_, index) => addDays(today, index - DAYS + 1));
  const rows = SLOTS.map((slot) => ({
    slot,
    cells: dates.map((date) => {
      const entries = slotEntries(data, date, slot)
        .filter(({ medicine }) => date === today || date >= first.get(JSON.stringify([medicine.id, slot])));
      return { date, slot, entries, state: entries.length > 0 ? stateOf(entries, date < today || due.includes(slot)) : null };
    }),
  })).filter(({ cells }) => cells.some(({ state }) => state !== null));
  const counts = { taken: 0, skipped: 0, missing: 0 };
  for (const { date, slot, entries } of rows.flatMap(({ cells }) => cells)) {
    for (const { dose } of entries) {
      if (dose) counts[dose.status] += 1;
      else if (date < today || due.includes(slot)) counts.missing += 1;
    }
  }
  return { dates, rows, counts };
}

const matches = (dose, { date, slot, medicineIds }) => dose.date === date && dose.slot === slot && medicineIds.includes(dose.medicineId);

/** target은 { date, slot, medicineIds }. status가 null이면 기록을 지운다. 되돌릴 수 있게 이전 기록을 함께 돌려준다. */
export function recordDoses(data, target, status, time = null) {
  if (!target.medicineIds.every((id) => findEntry(data.medicines, id))) {
    return { ok: false, error: { code: 'not-found', message: '약을 찾을 수 없습니다.' } };
  }
  const added = status === null ? []
    : target.medicineIds.map((medicineId) => ({ medicineId, date: target.date, slot: target.slot, status, time }));
  return { ...restoreDoses(data, target, added), previous: data.doses.filter((dose) => matches(dose, target)) };
}

/** target의 기록을 doses로 바꾼다. */
export function restoreDoses(data, target, doses) {
  return { ok: true, data: { ...data, doses: [...data.doses.filter((dose) => !matches(dose, target)), ...doses] } };
}
