// 병원 검사 수치: 살펴볼 항목 고르기, 결과지 한 장의 입력 검사와 추가·수정·삭제, 항목마다의 흐름. 정상 범위를 정해 두지 않고, 높거나 낮다고 판정하지 않는다.

import { visitDate } from './clinics.js';
import { daysBetween, isValidDate } from './dates.js';
import { MAX_LAB_VALUE, newId } from './items.js';

/** 결과지에 자주 나오는 항목. id는 저장하는 값이라 바꾸지 않는다. */
export const LAB_GROUPS = [
  { title: '당', tests: [{ id: 'hba1c', name: '당화혈색소', unit: '%' }] },
  { title: '콜레스테롤', tests: [
    { id: 'cholesterol', name: '총콜레스테롤', unit: 'mg/dL' }, { id: 'ldl', name: 'LDL 콜레스테롤', unit: 'mg/dL' },
    { id: 'hdl', name: 'HDL 콜레스테롤', unit: 'mg/dL' }, { id: 'triglyceride', name: '중성지방', unit: 'mg/dL' },
  ] },
  { title: '콩팥', tests: [{ id: 'creatinine', name: '크레아티닌', unit: 'mg/dL' }, { id: 'egfr', name: 'eGFR 사구체여과율', unit: 'mL/min' }] },
  { title: '간', tests: [{ id: 'ast', name: 'AST', unit: 'U/L' }, { id: 'alt', name: 'ALT', unit: 'U/L' }, { id: 'ggt', name: '감마지티피', unit: 'U/L' }] },
  { title: '그 밖', tests: [{ id: 'hemoglobin', name: '혈색소', unit: 'g/dL' }] },
];
const PRESETS = LAB_GROUPS.flatMap(({ tests }) => tests);

const failure = (code, message) => ({ ok: false, error: { code, message } });
const notFound = () => failure('not-found', '검사 결과를 찾을 수 없습니다.');
const result = (errors, fields) => (Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, fields });

export const shownTests = (data) => data.labTests.filter(({ isShown }) => isShown);
/** 직접 더한 항목. */
export const customTests = (data) => data.labTests.filter(({ id }) => !PRESETS.some((preset) => preset.id === id));
const isUsed = (data, testId) => data.labs.some(({ values }) => Object.hasOwn(values, testId));

/** 목록에 없는 항목의 이름과 단위. names는 이미 있는 이름이다. */
export function parseLabTest({ name, unit }, names) {
  const errors = {};
  const trimmed = name.trim();
  if (!trimmed) errors.name = '검사 이름을 적어 주세요.';
  else if (names.includes(trimmed)) errors.name = '같은 이름의 항목이 이미 있습니다.';
  return result(errors, { name: trimmed, unit: unit.trim() });
}
export const labTestNames = (data) => [...PRESETS, ...customTests(data)].map(({ name }) => name);

/**
 * 살펴볼 항목을 정한다. picked는 고른 id들, added는 새로 더한 { id, name, unit }이다.
 * 뺀 항목의 결과는 남긴다. 직접 더했다가 한 번도 적지 않고 뺀 항목만 없앤다.
 */
export function setLabTests(data, picked, added = []) {
  const before = new Map(data.labTests.map((test) => [test.id, test]));
  const make = ({ id, name, unit }) => ({ range: null, ...before.get(id), id, name, unit, isShown: picked.includes(id) });
  const presets = PRESETS.filter(({ id }) => before.has(id) || picked.includes(id)).map(make);
  const custom = [...customTests(data), ...added].map(make).filter(({ id, isShown }) => isShown || isUsed(data, id));
  return { ok: true, data: { ...data, labTests: [...presets, ...custom] } };
}

/** 숫자 하나를 읽는다. 성공: { value: 숫자, 비었으면 null }, 실패: { error } */
function readValue(text) {
  const digits = text.replaceAll(',', '').trim();
  if (digits === '') return { value: null };
  const value = /^\d{1,6}(\.\d{1,3})?$/.test(digits) ? Number(digits) : NaN;
  return value <= MAX_LAB_VALUE ? { value } : { error: '숫자로 적어 주세요. 소수점은 세 자리까지 적을 수 있습니다.' };
}

/** 결과지 한 장. values는 { date, clinicId, 항목의 id: 글자 }이고, tests는 창에 나온 항목이다. */
export function parseLab(values, tests, today) {
  const errors = {};
  const numbers = {};
  if (!isValidDate(values.date)) errors.date = '검사한 날을 골라 주세요.';
  else if (values.date > today) errors.date = '아직 오지 않은 날입니다.';
  for (const { id } of tests) {
    const { value, error } = readValue(values[id]);
    if (error) errors[id] = error;
    else if (value !== null) numbers[id] = value;
  }
  if (Object.keys(errors).length === 0 && Object.keys(numbers).length === 0) errors[tests[0].id] = '하나 이상 적어 주세요.';
  return result(errors, { date: values.date, clinicId: values.clinicId || null, values: numbers });
}

export function addLab(data, fields, id = newId()) {
  return { ok: true, data: { ...data, labs: [...data.labs, { id, ...fields }] }, added: id };
}

export function updateLab(data, id, fields) {
  const previous = data.labs.find((lab) => lab.id === id);
  if (!previous) return notFound();
  return { ok: true, data: { ...data, labs: data.labs.map((lab) => (lab.id === id ? { id, ...fields } : lab)) }, previous };
}

/** 지운 것은 restoreLab으로 되돌린다. */
export function removeLab(data, id) {
  const index = data.labs.findIndex((lab) => lab.id === id);
  if (index < 0) return notFound();
  return { ok: true, data: { ...data, labs: data.labs.toSpliced(index, 1) }, removed: data.labs[index], index };
}

export function restoreLab(data, { removed, index }) {
  if (data.labs.some(({ id }) => id === removed.id)) return { ok: true, changed: false, data };
  return { ok: true, data: { ...data, labs: data.labs.toSpliced(index, 0, removed) } };
}

/** 한 항목의 결과 { lab, value }. 최근 것이 앞이고, 같은 날이면 나중에 적은 것이 앞이다. */
export function labSeries(data, testId) {
  return data.labs.map((lab, index) => ({ lab, index, value: lab.values[testId] })).filter(({ value }) => value !== undefined)
    .sort((a, b) => (a.lab.date === b.lab.date ? b.index - a.index : a.lab.date < b.lab.date ? 1 : -1))
    .map(({ lab, value }) => ({ lab, value }));
}

/** 소수의 뺄셈에서 생기는 꼬리를 없앤 차이. 적은 자릿수까지만 쓴다. */
export function labChange(value, before) {
  const digits = Math.max(...[value, before].map((number) => (String(number).split('.')[1] ?? '').length));
  return Number((value - before).toFixed(digits));
}

/** 새로 적을 때 먼저 고를 병원: 마지막 결과지의 병원, 없으면 가장 최근에 다녀온 병원이다. */
export function likelyClinic(data, today) {
  const [last] = data.labs.toSorted((a, b) => (a.date < b.date ? 1 : -1));
  const visits = data.items.filter((item) => item.type === 'visit' && item.completedAt !== null && visitDate(item) <= today);
  const id = last ? last.clinicId : visits.sort((a, b) => (visitDate(a) < visitDate(b) ? 1 : -1))[0]?.clinicId ?? null;
  return data.clinics.some((clinic) => clinic.id === id) ? id : null;
}

/** 결과지에 적힌 범위. 사구체여과율처럼 "60 이상"만 있는 것도 있어 한쪽을 비울 수 있고, 둘 다 비우면 범위를 두지 않는다. */
export function parseLabRange(values) {
  const errors = {};
  const [min, max] = ['min', 'max'].map((name) => {
    const { value, error } = readValue(values[name]);
    if (error) errors[name] = error;
    return value ?? null;
  });
  if (min !== null && max !== null && min >= max) errors.max = '앞의 숫자보다 커야 합니다.';
  return result(errors, { range: min === null && max === null ? null : { min, max } });
}

export function setLabRange(data, testId, range) {
  const test = data.labTests.find(({ id }) => id === testId);
  if (!test) return failure('not-found', '항목을 찾을 수 없습니다.');
  return { ok: true, data: { ...data, labTests: data.labTests.map((one) => (one === test ? { ...one, range } : one)) }, previous: test.range };
}

/**
 * 그래프의 자리. x와 y는 0부터 1까지이고 y는 위가 1, 앞에서부터 오래된 것이다. 가로는 날짜의 간격대로 놓는다.
 * band는 결과지의 범위이고 없으면 null이다. 한쪽만 있으면 그림의 끝까지이다.
 */
export function plotLab(series, range) {
  const entries = series.toReversed();
  const numbers = [...entries.map(({ value }) => value), ...[range?.min, range?.max].filter((value) => value !== null && value !== undefined)];
  const [low, high] = [Math.min(...numbers), Math.max(...numbers)];
  const room = (high - low || Math.abs(high) || 1) * 0.15; // 범위의 한쪽만 있어도 띠가 보이게 위아래에 자리를 둔다.
  const y = (value) => (value - low + room) / (high - low + room * 2);
  const [first, last] = [entries[0].lab.date, entries.at(-1).lab.date];
  const days = daysBetween(first, last) || 1;
  return {
    points: entries.map(({ lab, value }) => ({ x: daysBetween(first, lab.date) / days, y: y(value) })),
    band: range && { min: range.min === null ? 0 : y(range.min), max: range.max === null ? 1 : y(range.max) },
  };
}
