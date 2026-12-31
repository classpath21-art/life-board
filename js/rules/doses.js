// 복용 시간과 복용 기록: 날짜별로 먹을 약, 먹음·건너뜀 기록, 최근 7일. 알리거나 조언하지 않는다.

import { findEntry } from './catalog.js';
import { addDays, weekday } from './dates.js';
import { MAX_INTERVAL_DAYS, SLOTS } from './items.js';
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

/** 그날 복용 기간인 약의 가장 이른 시작일. 복용 기간이 아니면 undefined. */
const startOn = (data, medicine, date) => data.items
  .filter((item) => item.medicineId === medicine.id && covers(item, date)).map((item) => item.startDate).sort()[0];

// 며칠마다 먹는 약의 차례. 그날보다 앞선 마지막 기록(건너뜀 포함)이나 마지막으로 먹은 날부터 센다.
function intervalDueDay(data, { id, schedule: { days, anchorDate } }, date, start) {
  const known = data.doses.filter((dose) => dose.medicineId === id && dose.date < date).map((dose) => dose.date);
  if (anchorDate !== null && anchorDate <= date) known.push(anchorDate);
  if (known.length === 0) return start;
  const next = addDays(known.sort().at(-1), days);
  return next > start ? next : start;
}

/**
 * 그날이 약을 먹는 날인지. 하루 일찍 먹는 때도 있어, 기록이 있는 날은 먹는 날로 본다.
 * 며칠마다 먹는 약은 기록할 때까지 오늘도 차례지만, 지난 날은 차례였던 하루만 센다.
 */
function isDoseDay(data, medicine, date, today) {
  const start = startOn(data, medicine, date);
  if (start === undefined) return false;
  const { schedule } = medicine;
  if (schedule.kind === 'daily' || data.doses.some((dose) => dose.medicineId === medicine.id && dose.date === date)) return true;
  if (schedule.kind === 'weekdays') return schedule.weekdays.includes(weekday(date));
  const dueDay = intervalDueDay(data, medicine, date, start);
  return date < today ? date === dueDay : date >= dueDay;
}

/** 이름을 숨긴 일정이 하나라도 있는 약인지. */
export const hiddenIn = (data, medicine) => data.items.some((item) => item.medicineId === medicine.id && isHidden(item, data));

/** 복용 기간이지만 오늘은 먹는 날이 아닌 약과 다음에 먹는 날. 복용 기간 안에 없으면 next가 null이다. */
export function restingMedicines(data, today) {
  const later = Array.from({ length: MAX_INTERVAL_DAYS }, (_, index) => addDays(today, index + 1));
  return data.medicines
    .filter((medicine) => medicine.slots.length > 0 && startOn(data, medicine, today) !== undefined && !isDoseDay(data, medicine, today, today))
    .map((medicine) => ({
      medicine, hidden: hiddenIn(data, medicine), next: later.find((date) => isDoseDay(data, medicine, date, today)) ?? null,
    }));
}

/**
 * 먹는 간격을 저장하기 전에 보여줄, 오늘부터 먹는 날 count개. 정해진 날에 먹는다고 보고 센다.
 * 새 약이면 medicineId가 null이다. 며칠마다인데 먹은 날도 복용 시작일도 모르면 빈 배열이다.
 */
export function upcomingDoseDays(data, medicineId, schedule, today, count = 3) {
  const start = data.items
    .filter((item) => item.type === 'medicine' && item.medicineId === medicineId && item.completedAt === null && item.dueDate >= today)
    .map((item) => item.startDate).sort()[0] ?? '';
  const latest = (a, b) => (a > b ? a : b);
  if (schedule.kind === 'everyNDays') {
    const due = intervalDueDay(data, { id: medicineId, schedule }, addDays(today, 1), start);
    if (!due) return [];
    return Array.from({ length: count }, (_, index) => addDays(latest(due, today), index * schedule.days));
  }
  const recorded = data.doses.some((dose) => dose.medicineId === medicineId && dose.date === today);
  const first = latest(recorded ? addDays(today, 1) : today, start);
  const days = Array.from({ length: count * 7 }, (_, index) => addDays(first, index));
  return days.filter((date) => schedule.kind === 'daily' || schedule.weekdays.includes(weekday(date))).slice(0, count);
}

/**
 * 그날 그때의 약. 같은 약을 겹쳐 등록했어도 한 번만 나온다.
 * expected는 먹을 약인지, off는 복용 기간이지만 먹는 날이 아닌지, dose는 기록이나 null이다.
 * 먹을 약이 아니어도 기록이 있으면 넣는다. 꼭 챙길 약이 먼저이다.
 */
function slotEntries(data, date, slot, today) {
  return data.medicines.map((medicine) => {
    const active = medicine.slots.includes(slot) && startOn(data, medicine, date) !== undefined;
    const expected = active && isDoseDay(data, medicine, date, today);
    return {
      medicine,
      hidden: hiddenIn(data, medicine),
      expected,
      off: active && !expected,
      dose: data.doses.find((dose) => dose.medicineId === medicine.id && dose.date === date && dose.slot === slot) ?? null,
    };
  }).filter((entry) => entry.expected || entry.off || entry.dose)
    .sort((a, b) => Number(b.medicine.must) - Number(a.medicine.must));
}

/** 먹는 날인 약이 없으면 'off'. 기록이 하나라도 없으면 때가 되었는지에 따라 'missing'이나 'later', 다 있으면 'taken'이나 'skipped'(하나라도 건너뜀). */
function stateOf(all, due) {
  const entries = all.filter((entry) => !entry.off);
  if (entries.length === 0) return 'off';
  if (entries.some((entry) => !entry.dose)) return due ? 'missing' : 'later';
  return entries.some((entry) => entry.dose.status === 'skipped') ? 'skipped' : 'taken';
}

/** 현황판의 오늘 복용. 먹을 약이 있는 때만 나온다. */
export function todayDoses(data, today, time) {
  const due = dueSlots(data.doseTimes, time);
  return SLOTS
    .map((slot) => ({ slot, entries: slotEntries(data, today, slot, today).filter((entry) => entry.expected) }))
    .filter(({ entries }) => entries.length > 0)
    .map(({ slot, entries }) => ({ slot, entries, state: stateOf(entries, due.includes(slot)) }));
}

/** 지금까지 먹을 때가 된 약 가운데 아직 기록하지 않은 수. */
export const todayDosesLeft = (data, today, time) => todayDoses(data, today, time).filter(({ state }) => state === 'missing')
  .reduce((total, { entries }) => total + entries.filter(({ dose }) => !dose).length, 0);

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
      const entries = slotEntries(data, date, slot, today)
        .filter(({ medicine }) => date === today || date >= first.get(JSON.stringify([medicine.id, slot])));
      return { date, slot, entries, state: entries.length > 0 ? stateOf(entries, date < today || due.includes(slot)) : null };
    }),
  })).filter(({ cells }) => cells.some(({ state }) => state !== null));
  const counts = { taken: 0, skipped: 0, missing: 0 };
  for (const { date, slot, entries } of rows.flatMap(({ cells }) => cells)) {
    for (const { dose, off } of entries) {
      if (off) continue;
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

/**
 * 꼭 챙길 약인데 오늘 복용에 나올 수 없는 것. 앞으로 시작할 일정이 있거나 오늘이 쉬는 날인 약은 넣지 않는다.
 * reason은 일정이 없었으면 'none', 끝났으면 'ended', 기간은 있는데 먹는 때가 없으면 'slots'이다.
 * last는 마지막 일정이나 null, endDate는 끝난 날이나 null이다.
 */
export function unplannedMedicines(data, today) {
  return data.medicines.filter((medicine) => medicine.must).flatMap((medicine) => {
    const items = data.items.filter((item) => item.type === 'medicine' && item.medicineId === medicine.id);
    const hidden = hiddenIn(data, medicine);
    if (items.some((item) => item.completedAt === null && item.dueDate >= today)) {
      return medicine.slots.length > 0 ? [] : [{ medicine, hidden, reason: 'slots', last: null, endDate: null }];
    }
    const endOf = ({ completedAt, dueDate }) => (completedAt !== null && completedAt < dueDate ? completedAt : dueDate);
    const last = items.toSorted((a, b) => (endOf(a) < endOf(b) ? 1 : -1))[0] ?? null;
    return [{ medicine, hidden, reason: last ? 'ended' : 'none', last, endDate: last && endOf(last) }];
  });
}
