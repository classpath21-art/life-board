// 계량기 지침: 가스, 전기, 수도의 지침 적기와 고치기, 쓴 양의 계산, 달마다와 해마다의 가스비와 쓴 양. 요금을 계산하거나 많고 적음을 판정하지 않는다.

import { findEntry } from './catalog.js';
import { isValidDate } from './dates.js';
import { MAX_READING, METER_KINDS, newId } from './items.js';
import { isHidden } from './names.js';
import { payKindOf } from './payees.js';
import { monthOf } from './payments.js';
import { kindTrend } from './paystats.js';

const failure = (code, message) => ({ ok: false, error: { code, message } });
const notFound = () => failure('not-found', '지침을 찾을 수 없습니다.');
const withReadings = (data, meterReadings) => ({ ok: true, data: { ...data, meterReadings } });
const round = (value) => Math.round(value * 100) / 100;
// 계량기를 바꾼 날에 헌 계량기의 마지막 숫자와 새 계량기의 숫자를 함께 적으면 새 것이 뒤이다.
const inOrder = (a, b) => (a.date === b.date ? Number(a.isStart) - Number(b.isStart) : a.date < b.date ? -1 : 1);

/** 계량기가 있는 종류의 단위. 없으면 null이다. */
export const meterUnit = (kindId) => METER_KINDS[kindId] ?? null;

/** 오래된 것부터. */
export const readingsOf = (data, kindId) => data.meterReadings.filter((reading) => reading.kindId === kindId).sort(inOrder);

/** 지침마다 앞의 지침부터 쓴 양. 처음 적은 것과 계량기를 바꾼 것은 앞과 견줄 수 없어 null이다. */
export function meterUsage(data, kindId) {
  const readings = readingsOf(data, kindId);
  return readings.map((reading, index) => {
    const before = readings[index - 1];
    const isKnown = before !== undefined && !reading.isStart && reading.value >= before.value;
    return { reading, from: isKnown ? before.date : null, used: isKnown ? round(reading.value - before.value) : null };
  });
}

/** 그 날짜에 적을 때 바로 앞과 뒤의 지침. exceptId는 고치고 있는 지침이다. */
export function readingsAround(data, kindId, { date, isStart = false }, exceptId = null) {
  const others = readingsOf(data, kindId).filter(({ id }) => id !== exceptId);
  const mine = { date, isStart };
  return { before: others.findLast((other) => inOrder(other, mine) < 0) ?? null, after: others.find((other) => inOrder(other, mine) > 0) ?? null };
}

/** 쉼표가 있어도 읽는다. 숫자가 아니면 null이다. */
export function readMeterValue(text) {
  const digits = text.replace(/[,\s]/g, '');
  return /^\d{1,7}(\.\d{1,2})?$/.test(digits) && Number(digits) <= MAX_READING ? Number(digits) : null;
}

/**
 * 창에 적은 지침을 검사한다. 앞의 지침보다 작으면 잘못 적었거나 계량기를 바꾼 것이므로 isSmaller로 알린다.
 * describe(지침)는 오류에 쓸 "4,752 (11월 27일)" 같은 글자이다.
 */
export function parseReading({ value: text, date, isStart }, { data, kindId, exceptId = null, today, describe }) {
  const errors = {};
  let isSmaller = false;
  const value = readMeterValue(text);
  if (text.trim() === '') errors.value = '계량기의 숫자를 적어 주세요.';
  else if (value === null) errors.value = '숫자로 적어 주세요. 소수점은 두 자리까지 적을 수 있습니다.';
  if (!isValidDate(date)) errors.date = '본 날을 골라 주세요.';
  else if (date > today) errors.date = '앞으로 올 날은 적을 수 없습니다.';
  else if (readingsOf(data, kindId).some((other) => other.id !== exceptId && other.date === date && other.isStart === isStart)) errors.date = '이 날의 지침이 이미 있습니다. 적은 지침에서 고쳐 주세요.';
  if (Object.keys(errors).length === 0) {
    const { before, after } = readingsAround(data, kindId, { date, isStart }, exceptId);
    if (!isStart && before && value < before.value) {
      isSmaller = true;
      errors.value = `지난번의 ${describe(before)}보다 작습니다. 잘못 적은 것이 아니면 아래의 계량기를 바꿨어요에 표시하세요.`;
    } else if (after && !after.isStart && value > after.value) errors.value = `그 뒤에 적은 ${describe(after)}보다 큽니다.`;
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors, isSmaller } : { ok: true, fields: { date, value, isStart } };
}

export function addReading(data, kindId, fields, id = newId()) {
  const added = { id, kindId, ...fields };
  return { ...withReadings(data, [...data.meterReadings, added]), added };
}

export function updateReading(data, id, fields) {
  if (!findEntry(data.meterReadings, id)) return notFound();
  return withReadings(data, data.meterReadings.map((reading) => (reading.id === id ? { ...reading, ...fields } : reading)));
}

/** 계량기를 바꾼 지침을 지우면 그 다음 지침이 새 계량기의 처음이 된다. 그대로 두면 헌 계량기와 이어서 셈한다. */
export function removeReading(data, id) {
  const removed = findEntry(data.meterReadings, id);
  if (!removed) return notFound();
  const { after } = readingsAround(data, removed.kindId, removed, id);
  return withReadings(data, data.meterReadings.filter((reading) => reading.id !== id)
    .map((reading) => (removed.isStart && reading.id === after?.id ? { ...reading, isStart: true } : reading)));
}

/** before는 바꾸기 전, after는 바꾼 뒤의 지침 모두이다. */
export function restoreReadings(data, before, after) {
  if (JSON.stringify(data.meterReadings) !== JSON.stringify(after)) return failure('changed', '그 사이에 지침이 바뀌어 되돌리지 않았습니다.');
  return withReadings(data, before);
}

/** 여러 지침의 쓴 양을 더한다. used가 null이면 쓴 양을 알 수 없는 것이다. */
function sumUsage(entries) {
  const known = entries.filter(({ used }) => used !== null);
  return {
    used: known.length > 0 ? round(known.reduce((total, { used }) => total + used, 0)) : null,
    from: known[0]?.from ?? null, to: known.at(-1)?.reading.date ?? null, last: entries.at(-1)?.reading ?? null,
  };
}

/** 한 해의 열두 달. [{ key: 'YYYY-MM', paid, left, count, missing, used, from, to, last }]. 쓴 양은 지침을 본 달로 센다. */
export function meterMonths(data, kindId, year, today) {
  const usage = meterUsage(data, kindId);
  return kindTrend(data, kindId, `${year}-12`, today).months.map(({ month, ...money }) => (
    { key: month, ...money, ...sumUsage(usage.filter(({ reading }) => monthOf(reading.date) === month)) }));
}

const ownPayments = (data, kindId) => data.items.filter((item) => item.type === 'payment' && !item.skipped && payKindOf(data, findEntry(data.payees, item.payeeId))?.id === kindId);
/** 이름을 숨긴 납부는 다른 지출 화면처럼 금액에 넣지 않으므로 화면에서 알린다. */
export const hasHiddenPayment = (data, kindId) => ownPayments(data, kindId).some((item) => isHidden(item, data));

/** 기록이 있는 해마다의 합계. 오래된 해부터이고 칸은 meterMonths와 같다(key는 'YYYY'). */
export function meterYears(data, kindId, today) {
  const usage = meterUsage(data, kindId);
  const years = new Set([...ownPayments(data, kindId).filter((item) => !isHidden(item, data)).map(({ dueDate }) => dueDate.slice(0, 4)), ...usage.map(({ reading }) => reading.date.slice(0, 4))]);
  return [...years].filter((year) => year <= today.slice(0, 4)).sort().map((year) => {
    const months = kindTrend(data, kindId, `${year}-12`, today).months;
    const sum = (name) => months.reduce((total, month) => total + month[name], 0);
    return { key: year, paid: sum('paid'), left: sum('left'), count: sum('count'), missing: sum('missing'), ...sumUsage(usage.filter(({ reading }) => reading.date.startsWith(year))) };
  });
}

const VALUES = {
  // 금액을 적지 않은 납부가 있는 달은 합계를 알 수 없어 견주지 않는다.
  money: ({ paid, left, count, missing }) => (count > 0 && missing === 0 ? paid + left : null),
  used: ({ used }) => used,
};
const pair = (now, before) => ({ now, before, change: now === null || before === null ? null : round(now - before) });
const yearBefore = (year) => String(Number(year) - 1).padStart(4, '0');

/** 고른 해와 전년의 같은 달. [{ key: 'YYYY-MM', money: { now, before, change }, used: { … } }]. 어느 한쪽을 모르면 change는 null이다. */
export function compareMeterMonths(data, kindId, year, today) {
  const before = meterMonths(data, kindId, yearBefore(year), today);
  return meterMonths(data, kindId, year, today).map((month, index) => (
    { key: month.key, ...Object.fromEntries(Object.entries(VALUES).map(([name, valueOf]) => [name, pair(valueOf(month), valueOf(before[index]))])) }));
}

/**
 * 해마다 전년과 견준 것. 두 해 모두 값이 있는 달끼리만 더해, 아직 끝나지 않은 해나 중간부터 적은 해가 줄어든 것처럼 보이지 않게 한다.
 * months는 두 해의 기록 가운데 일부만 견주었을 때 그 달들([1, 2, 3])이고, 모두 견주었거나 견줄 것이 없으면 null이다.
 */
export function compareMeterYears(data, kindId, today) {
  const sum = (values, picked) => (picked.length > 0 ? round(picked.reduce((total, index) => total + values[index], 0)) : null);
  return meterYears(data, kindId, today).map(({ key }) => {
    const [now, before] = [key, yearBefore(key)].map((year) => meterMonths(data, kindId, year, today));
    return { key, ...Object.fromEntries(Object.entries(VALUES).map(([name, valueOf]) => {
      const [mine, others] = [now.map(valueOf), before.map(valueOf)];
      const known = (values) => values.flatMap((value, index) => (value === null ? [] : [index]));
      const common = known(mine).filter((index) => others[index] !== null);
      if (common.length === 0) return [name, { ...pair(sum(mine, known(mine)), null), months: null }];
      const isPart = known(mine).length > common.length || known(others).length > common.length;
      return [name, { ...pair(sum(mine, common), sum(others, common)), months: isPart ? common.map((index) => index + 1) : null }];
    })) };
  });
}
