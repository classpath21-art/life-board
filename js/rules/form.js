// 입력칸의 글자를 검사해 일정 값으로 바꾼다.

import { daysForMonths, isValidDate, medicineEndDate } from './dates.js';

const DUE_MESSAGE = { payment: '납부기한을 골라 주세요.', visit: '방문일을 골라 주세요.', life: '날짜를 골라 주세요.' };

/** 성공: { date }, 실패: { error } */
function parsePaidDate(text, today) {
  if (!isValidDate(text)) return { error: '실제로 낸 날을 골라 주세요.' };
  return text > today ? { error: '낸 날은 오늘이나 지난 날짜여야 합니다.' } : { date: text };
}

function parseInteger(text) {
  return /^\d+$/.test(text) ? Number(text) : NaN;
}

/** 쉼표와 "원"을 뺀 금액. 성공: { value: 정수, 비었으면 null }, 실패: { error } */
export function parseAmount(text) {
  const digits = text.replace(/[,\s]/g, '').replace(/원$/, '');
  const value = digits === '' ? null : parseInteger(digits);
  if (Number.isNaN(value)) return { error: '금액은 숫자만 입력해 주세요.' };
  return value !== null && !Number.isSafeInteger(value) ? { error: '금액이 너무 큽니다.' } : { value };
}

/** 방문의 진료비와 약값, 저마다 낸 방법('card', 'cash', 'transfer', 고르지 않았으면 ''). 금액이 없으면 낸 방법도 적지 않는다. 돌려주는 모양은 parseForm과 같다. */
export function parseCosts(values) {
  const errors = {};
  const fields = {};
  for (const [key, method] of [['treatmentCost', 'treatmentMethod'], ['medicineCost', 'medicineMethod']]) {
    const cost = parseAmount(values[key]);
    if (cost.error) errors[key] = cost.error;
    else fields[key] = cost.value;
    if (!cost.error && values[method] !== undefined) fields[method] = cost.value === null ? null : values[method] || null;
  }
  return finish(errors, fields);
}

function finish(errors, fields) {
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, fields };
}

/**
 * 성공: { ok: true, fields }, 실패: { ok: false, errors: { 칸 이름: 쉬운 설명 } }
 * paidDate는 이미 낸 납부를 고칠 때만 있고, today는 그 날짜를 검사할 때만 쓴다.
 * treatmentCost와 medicineCost, advice(들은 말)는 이미 다녀온 방문을 고칠 때만 있다.
 * timeIncomplete는 시간 칸을 일부만 채운 경우다. 비운 것과 구분해 알린다.
 * 약의 기간은 periodUnit이 'months'이면 periodMonths, 아니면 days 칸을 쓴다.
 */
export function parseForm(values, today) {
  const { type } = values;
  if (!['payment', 'visit', 'medicine', 'life'].includes(type)) return { ok: false, errors: { type: '종류를 골라 주세요.' } };

  const errors = {};
  const fields = { type, title: type === 'visit' || type === 'life' ? values.title.trim() : '', sensitive: values.sensitive, memo: values.memo };
  if (type === 'payment') fields.payeeId = values.payeeId || null;
  else if (type === 'life') fields.lifeKindId = values.lifeKindId || null;
  else fields.clinicId = values.clinicId || null;
  if (type === 'life' && !fields.lifeKindId) errors.lifeKindId = '무슨 일인지 골라 주세요. 목록에 없으면 새로 추가해 주세요.';
  if (type === 'visit' && !fields.clinicId) errors.clinicId = '병원을 골라 주세요. 목록에 없으면 새 병원을 추가해 주세요.';
  if (type === 'payment' && !fields.payeeId) errors.payeeId = '납부 대상을 골라 주세요. 목록에 없으면 새 납부 대상을 추가해 주세요.';

  if (type === 'medicine') {
    fields.medicineId = values.medicineId || null;
    if (!fields.medicineId) errors.medicineId = '약을 골라 주세요. 목록에 없으면 새 약을 추가해 주세요.';
    fields.startDate = values.startDate;
    const validStart = isValidDate(fields.startDate);
    if (!validStart) errors.startDate = '시작일을 골라 주세요.';
    if (values.periodUnit === 'months') {
      fields.months = parseInteger(values.periodMonths.trim());
      if (!(fields.months >= 1)) errors.periodMonths = '처방 개월 수는 1 이상의 숫자로 입력해 주세요.';
      else if (!Number.isSafeInteger(fields.months) || (validStart && !daysForMonths(fields.startDate, fields.months))) {
        errors.periodMonths = '처방 개월 수가 너무 큽니다.';
      }
      return finish(errors, fields);
    }
    fields.days = parseInteger(values.days.trim());
    if (!(fields.days >= 1)) errors.days = '처방 일수는 1 이상의 숫자로 입력해 주세요.';
    else if (!Number.isSafeInteger(fields.days) || (validStart && !medicineEndDate(fields.startDate, fields.days))) {
      errors.days = '처방 일수가 너무 큽니다.';
    }
  } else {
    fields.dueDate = values.dueDate;
    if (!isValidDate(fields.dueDate)) errors.dueDate = DUE_MESSAGE[type];
    if (type === 'payment') {
      const amount = parseAmount(values.amount);
      if (amount.error) errors.amount = amount.error;
      else fields.amount = amount.value;
      if (values.paidDate !== undefined) {
        const paid = parsePaidDate(values.paidDate, today);
        if (paid.error) errors.paidDate = paid.error;
        else fields.paidDate = paid.date;
      }
    } else {
      fields.time = values.time === '' ? null : values.time;
      if (values.treatmentCost !== undefined) {
        const costs = parseCosts(values);
        Object.assign(costs.ok ? fields : errors, costs.ok ? costs.fields : costs.errors);
      }
      if (values.advice !== undefined) fields.advice = values.advice;
      if (values.timeIncomplete) errors.time = '시간을 끝까지 입력하거나 비워 주세요.';
    }
    fields.repeat = values.repeat === 'none' ? null : { kind: values.repeat };
    if (values.repeat === 'everyNMonths') {
      fields.repeat.months = parseInteger(values.months.trim());
      if (!(fields.repeat.months >= 1)) errors.months = '개월 수는 1 이상의 숫자로 입력해 주세요.';
      else if (!Number.isSafeInteger(fields.repeat.months)) errors.months = '개월 수가 너무 큽니다.';
    }
  }
  return finish(errors, fields);
}
