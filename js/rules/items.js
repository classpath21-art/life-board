// 일정의 형식: 만들기와 검사.

import { daysForMonths, isOccurrence, isValidDate, medicineEndDate } from './dates.js';

export const SCHEMA_VERSION = 2;

const COMMON_KEYS = ['id', 'type', 'title', 'dueDate', 'sensitive', 'memo', 'completedAt', 'nextId'];
const TYPE_KEYS = {
  payment: ['amount', 'repeat'],
  visit: ['time', 'repeat'],
  medicine: ['startDate', 'days', 'months', 'clinic'],
};
const REPEAT_KEYS = {
  weekly: ['kind', 'anchorDate'],
  monthly: ['kind', 'anchorDate'],
  yearly: ['kind', 'anchorDate'],
  everyNMonths: ['kind', 'anchorDate', 'months'],
};

export function emptyData() {
  return { schemaVersion: SCHEMA_VERSION, items: [] };
}

/**
 * 예전 버전의 데이터를 지금 형식으로 바꾼다. 형식 검사는 하지 않는다.
 * 1 → 2: 약에 처방 개월 수(months)와 처방 병원(clinic)을 더한다.
 */
export function upgradeData(data) {
  if (!isObject(data) || data.schemaVersion !== 1 || !Array.isArray(data.items)) return data;
  return {
    ...data,
    schemaVersion: 2,
    items: data.items.map((item) => (isObject(item) && item.type === 'medicine'
      ? { months: null, clinic: null, ...item }
      : item)),
  };
}

export function newId() {
  return crypto.randomUUID();
}

/**
 * 빠진 값을 기본값으로 채워 새 일정을 만든다. 형식 검사는 하지 않는다(validateItem 사용).
 * 약은 개월 수가 있으면 실제 일수로 바꾸고 소진일을 계산한다.
 * 반복 일정에 기준일이 없으면 기한을 기준일로 삼는다.
 */
export function createItem(fields, id = newId()) {
  const item = { title: '', sensitive: false, memo: '', ...fields, id, completedAt: null, nextId: null };
  if (item.type === 'medicine') {
    item.months ??= null;
    item.clinic ??= null;
    const validStart = isValidDate(item.startDate);
    if (item.months !== null) item.days = validStart ? daysForMonths(item.startDate, item.months) : null;
    item.dueDate = validStart ? medicineEndDate(item.startDate, item.days) : null;
    return item;
  }
  if (item.type === 'payment') item.amount ??= null;
  if (item.type === 'visit') item.time ??= null;
  item.repeat = item.repeat ? { anchorDate: item.dueDate, ...item.repeat } : null;
  return item;
}

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(object, keys) {
  return Object.keys(object).length === keys.length && keys.every((key) => Object.hasOwn(object, key));
}

function isNonEmptyText(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function validateRepeat(repeat, dueDate) {
  if (repeat === null) return null;
  if (!isObject(repeat) || !Object.hasOwn(REPEAT_KEYS, repeat.kind)) return '반복 종류가 올바르지 않습니다.';
  if (!hasExactKeys(repeat, REPEAT_KEYS[repeat.kind])) return '반복 항목이 올바르지 않습니다.';
  if (repeat.kind === 'everyNMonths' && !(Number.isSafeInteger(repeat.months) && repeat.months >= 1)) {
    return '반복 개월 수는 1 이상의 정수여야 합니다.';
  }
  if (!isValidDate(repeat.anchorDate)) return '반복 기준일이 올바르지 않습니다.';
  if (!isOccurrence(repeat, dueDate)) return '기한이 반복 기준일과 맞지 않습니다.';
  return null;
}

/** 문제가 없으면 null, 있으면 설명 문자열. 입력값을 설명에 넣지 않는다. */
export function validateItem(item) {
  if (!isObject(item) || !Object.hasOwn(TYPE_KEYS, item.type)) return '일정 종류가 올바르지 않습니다.';
  if (!hasExactKeys(item, [...COMMON_KEYS, ...TYPE_KEYS[item.type]])) return '일정 항목이 빠졌거나 더 있습니다.';
  if (!isNonEmptyText(item.id)) return 'id가 올바르지 않습니다.';
  if (!isNonEmptyText(item.title)) return '제목이 비어 있습니다.';
  if (!isValidDate(item.dueDate)) return '기한이 올바르지 않습니다.';
  if (typeof item.sensitive !== 'boolean') return '민감 여부가 올바르지 않습니다.';
  if (typeof item.memo !== 'string') return '메모가 올바르지 않습니다.';
  if (item.completedAt !== null && !isValidDate(item.completedAt)) return '완료일이 올바르지 않습니다.';
  if (item.nextId !== null && !isNonEmptyText(item.nextId)) return '다음 회차 id가 올바르지 않습니다.';

  if (item.type === 'medicine') {
    if (!isValidDate(item.startDate)) return '시작일이 올바르지 않습니다.';
    if (!Number.isSafeInteger(item.days) || item.days < 1) return '일수는 1 이상의 정수여야 합니다.';
    if (item.months !== null) {
      if (!Number.isSafeInteger(item.months) || item.months < 1) return '처방 개월 수는 1 이상의 정수여야 합니다.';
      if (item.days !== daysForMonths(item.startDate, item.months)) return '일수가 처방 개월 수와 맞지 않습니다.';
    }
    if (item.clinic !== null && !isNonEmptyText(item.clinic)) return '처방 병원이 올바르지 않습니다.';
    if (item.dueDate !== medicineEndDate(item.startDate, item.days)) return '소진일이 시작일과 일수에 맞지 않습니다.';
    return null;
  }
  if (item.type === 'payment' && item.amount !== null && !(Number.isSafeInteger(item.amount) && item.amount >= 0)) {
    return '금액은 0 이상의 정수여야 합니다.';
  }
  if (item.type === 'visit' && item.time !== null
    && !(typeof item.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(item.time))) {
    return '시간은 HH:MM 형식이어야 합니다.';
  }
  return validateRepeat(item.repeat, item.dueDate);
}

/** 저장 데이터 전체를 검사한다. 문제가 없으면 null, 있으면 설명 문자열. */
export function validateData(data) {
  if (!isObject(data) || !hasExactKeys(data, ['schemaVersion', 'items'])) return '저장 데이터의 구조가 올바르지 않습니다.';
  if (data.schemaVersion !== SCHEMA_VERSION) return '지원하지 않는 데이터 버전입니다.';
  if (!Array.isArray(data.items)) return '일정 목록이 올바르지 않습니다.';
  const ids = new Set();
  for (const item of data.items) {
    const problem = validateItem(item);
    if (problem) return problem;
    if (ids.has(item.id)) return '같은 id의 일정이 두 개 이상 있습니다.';
    ids.add(item.id);
  }
  return null;
}
