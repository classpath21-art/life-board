// 혈압과 혈당: 입력 검사, 추가·수정·삭제, 기간의 평균과 최저·최고, 참고 범위. 높거나 낮다고 판정하지 않는다.

import { visitDate } from './clinics.js';
import { addDays, daysBetween, isValidDate } from './dates.js';
import { MEASURE_LIMITS, isMeasureNumber, newId } from './items.js';

/** 평균과 흐름을 보는 기간의 날수. 오늘까지 센다. */
export const MEASURE_PERIODS = [7, 30, 90];
export const DEFAULT_PERIOD = 30;
/** 평균을 낼 기록: 집에서 잰 것, 병원에서 잰 것, 모두. */
export const AVERAGE_PLACES = ['home', 'clinic', 'all'];
/** 다음에 열 때 먼저 보일 수 있는 것. 가끔 보는 검사 수치는 기억하지 않는다. 처음에는 혈압이다. */
export const MEASURE_VIEWS = ['pressure', 'sugar'];

/**
 * 일반 성인의 참고 범위. 출처의 숫자와 원문을 확인한 날은 docs/SPEC.md에 있다.
 * 혈압의 아래쪽(90, 60)은 저혈압이라고 부르는 기준이다.
 */
export const BASE_RANGES = {
  high: { min: 90, max: 120 }, low: { min: 60, max: 80 }, before: { min: 70, max: 100 }, after: { min: 90, max: 140 },
};
/** 참고 범위 창에 쓰는 짧은 출처. 자료마다의 날짜와 주소는 사용 방법에 있다. */
export const RANGE_SOURCE_LINE = '질병관리청 국가건강정보포털(고혈압, 저혈압, 당뇨병), 대한당뇨병학회. 2026년 12월 30일에 확인했습니다.';
export const RANGE_SOURCES = [
  { name: '질병관리청 국가건강정보포털, 고혈압 (2026년 10월 21일 자료)', address: 'health.kdca.go.kr → 건강정보 → 고혈압' },
  { name: '질병관리청 국가건강정보포털, 저혈압 (2026년 4월 23일 자료)', address: 'health.kdca.go.kr → 건강정보 → 저혈압' },
  { name: '질병관리청 국가건강정보포털, 당뇨병 (2026년 10월 23일 자료)', address: 'health.kdca.go.kr → 건강정보 → 당뇨병' },
  { name: '대한당뇨병학회, 혈당 조절 목표', address: 'www.diabetes.or.kr/general/info/treat/treat_01.php' },
];

const failure = (code, message) => ({ ok: false, error: { code, message } });
const notFound = () => failure('not-found', '기록을 찾을 수 없습니다.');
const result = (errors, fields) => (Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, fields });

/** 숫자 칸을 읽는다. 비었으면 empty를, 잘못되었으면 까닭을 errors에 적는다. empty가 null이면 비워도 된다. */
function readNumber(text, name, limit, empty, errors) {
  const digits = text.trim();
  if (digits === '') {
    if (empty !== null) errors[name] = empty;
    return null;
  }
  const value = /^\d{1,4}$/.test(digits) ? Number(digits) : NaN;
  if (isMeasureNumber(value, limit)) return value;
  const [min, max] = MEASURE_LIMITS[limit];
  errors[name] = `${min}부터 ${max}까지의 숫자로 적어 주세요.`;
  return null;
}

function readPressure(values, errors, names = { high: 'high', low: 'low' }) {
  const high = readNumber(values[names.high], names.high, 'high', '위 혈압을 적어 주세요.', errors);
  const low = readNumber(values[names.low], names.low, 'low', '아래 혈압을 적어 주세요.', errors);
  if (high !== null && low !== null && low >= high) errors[names.low] = '아래 혈압은 위 혈압보다 작아야 합니다. 두 칸이 바뀌지 않았는지 봐 주세요.';
  return { high, low };
}

/** 성공: { ok: true, fields }, 실패: { ok: false, errors: { 칸 이름: 쉬운 설명 } } */
export function parseMeasure(kind, values, today) {
  const errors = {};
  const numbers = kind === 'pressure'
    ? { ...readPressure(values, errors), pulse: readNumber(values.pulse, 'pulse', 'pulse', null, errors) }
    : { value: readNumber(values.value, 'value', 'value', '혈당을 적어 주세요.', errors), timing: values.timing };
  if (!isValidDate(values.date)) errors.date = '잰 날을 골라 주세요.';
  else if (values.date > today) errors.date = '아직 오지 않은 날입니다.';
  if (values.timeIncomplete) errors.time = '시간을 끝까지 적거나 비워 주세요.';
  return result(errors, { kind, date: values.date, time: values.time || null, place: values.place, ...numbers, memo: values.memo.trim() });
}

/** 방문을 기록하는 창에서 함께 적은 것. 비운 것은 만들지 않는다. fields는 기록의 목록이다. */
export function parseVisitMeasures(values, { date, time }) {
  const errors = {};
  const fields = [];
  const base = { date, time, place: 'clinic', memo: '' };
  if (values.high.trim() !== '' || values.low.trim() !== '') fields.push({ kind: 'pressure', ...base, ...readPressure(values, errors), pulse: null });
  if (values.sugar.trim() !== '') fields.push({ kind: 'sugar', ...base, value: readNumber(values.sugar, 'sugar', 'value', '', errors), timing: values.timing });
  return result(errors, fields);
}

/** 방문하며 잰 날과 시간. 예약한 날보다 일찍 다녀왔으면 예약 시간은 잰 시간이 아니므로 비운다. */
export function visitMoment(visit, today) {
  const date = visitDate({ ...visit, completedAt: today });
  return { date, time: date === visit.dueDate ? visit.time : null };
}

/** 그 방문일에 병원에서 잰 것이 있는지. 방문과 잇지 않으므로 날짜로만 안다. */
export const hasVisitMeasures = (data, visit) => data.measures.some(({ place, date }) => place === 'clinic' && date === visitDate(visit));

/** 이미 있는 것과 모두 같은 것은 뺀다. 방문 완료를 취소했다가 다시 하며 같은 숫자를 적어도 두 번 들어가지 않는다. */
export function newMeasures(data, list) {
  const same = (entry, fields) => Object.keys(fields).every((key) => entry[key] === fields[key]);
  return list.filter((fields) => !data.measures.some((entry) => same(entry, fields)));
}

export function addMeasures(data, list, createId = newId) {
  const added = list.map((fields) => ({ id: createId(), ...fields }));
  return { ok: true, data: { ...data, measures: [...data.measures, ...added] }, added };
}

export function updateMeasure(data, id, fields) {
  const previous = data.measures.find((entry) => entry.id === id);
  if (!previous) return notFound();
  return { ok: true, data: { ...data, measures: data.measures.map((entry) => (entry.id === id ? { id, ...fields } : entry)) }, previous };
}

/** 지운 것은 restoreMeasure로 되돌린다. */
export function removeMeasure(data, id) {
  const index = data.measures.findIndex((entry) => entry.id === id);
  if (index < 0) return notFound();
  return { ok: true, data: { ...data, measures: data.measures.toSpliced(index, 1) }, removed: data.measures[index], index };
}

export function restoreMeasure(data, { removed, index }) {
  if (data.measures.some(({ id }) => id === removed.id)) return { ok: true, changed: false, data };
  return { ok: true, data: { ...data, measures: data.measures.toSpliced(index, 0, removed) } };
}

/** 한 종류의 기록. 가장 최근에 잰 것이 앞이다. 시간을 비운 것은 그날의 처음으로 본다. */
export function measuresOf(data, kind) {
  const at = ({ date, time }) => `${date} ${time ?? ''}`;
  return data.measures.map((entry, index) => ({ entry, index })).filter(({ entry }) => entry.kind === kind)
    .sort((a, b) => (at(a.entry) === at(b.entry) ? b.index - a.index : at(a.entry) < at(b.entry) ? 1 : -1))
    .map(({ entry }) => entry);
}

/** 오늘까지 days일 동안 잰 것. timing은 혈당에서만 쓴다. */
export function measuresIn(data, { kind, timing = null, days }, today) {
  const from = addDays(today, 1 - days);
  return measuresOf(data, kind).filter((entry) => entry.date >= from && entry.date <= today && (kind === 'pressure' || entry.timing === timing));
}

/** 고른 곳에서 잰 것의 평균(반올림)과 최저, 최고. key는 high, low, value이다. 하나도 없으면 null이다. */
export function summarize(entries, key, place) {
  const values = entries.filter((entry) => place === 'all' || entry.place === place).map((entry) => entry[key]);
  if (values.length === 0) return null;
  return { count: values.length, average: Math.round(values.reduce((sum, value) => sum + value, 0) / values.length), min: Math.min(...values), max: Math.max(...values) };
}

/** 병원에서 보여 줄 때의 기간. 평균은 30일, 날짜별 표는 7일이다. */
const SHOW_DAYS = 30;
const TABLE_DAYS = 7;
const SHOW_KINDS = [{ name: 'pressure', kind: 'pressure', keys: ['high', 'low'] }, { name: 'before', kind: 'sugar', timing: 'before', keys: ['value'] }, { name: 'after', kind: 'sugar', timing: 'after', keys: ['value'] }];

/**
 * 병원에서 보여 줄 것. 집에서 잰 것만 쓰고, 30일 동안 잰 것이 없는 종류는 뺀다.
 * totals는 항목마다의 summarize, last는 마지막에 잰 날이다. days는 7일의 { date, morning, evening }이고 최근 날이 앞이다.
 * 낮 12시 전을 아침, 그 뒤를 저녁으로 본다. 같은 때에 여러 번 쟀으면 평균이고, 시간을 비운 것은 넣지 않는다.
 */
export function homeMeasures(data, today) {
  return SHOW_KINDS.flatMap(({ name, kind, timing, keys }) => {
    const entries = measuresIn(data, { kind, timing, days: SHOW_DAYS }, today).filter(({ place }) => place === 'home');
    if (entries.length === 0) return [];
    const from = addDays(today, 1 - TABLE_DAYS);
    const timed = entries.filter(({ date, time }) => date >= from && time !== null);
    const half = (date, isMorning) => {
      const list = timed.filter((entry) => entry.date === date && entry.time < '12:00' === isMorning);
      return list.length > 0 ? keys.map((key) => summarize(list, key, 'home').average) : null;
    };
    return [{
      name, totals: keys.map((key) => summarize(entries, key, 'home')), last: entries[0].date,
      days: [...new Set(timed.map(({ date }) => date))].map((date) => ({ date, morning: half(date, true), evening: half(date, false) })),
    }];
  });
}

/** 앞 방문이 없을 때 방문 전으로 볼 날수. */
const BEFORE_DAYS = 90;
/** 한쪽이라도 이보다 적게 쟀으면 우연히 달라 보일 수 있다고 알린다. */
const FEW = 5;

/** 다녀온 병원과 마지막 방문일(date), 그 앞 방문일(previous, 없으면 null). 최근에 다녀온 병원이 앞이다. */
export function visitedClinics(data, today) {
  return data.clinics.flatMap((clinic) => {
    const visits = data.items.filter((item) => item.type === 'visit' && item.clinicId === clinic.id && item.completedAt !== null).map(visitDate).filter((date) => date <= today);
    const [date, previous = null] = [...new Set(visits)].sort().reverse();
    return date ? [{ clinic, date, previous }] : [];
  }).sort((a, b) => (a.date < b.date ? 1 : -1));
}

/**
 * 지난 방문 앞뒤로 집에서 잰 것. 방문한 날까지가 전이고, 다음 날부터 오늘까지가 뒤이다. 처방은 진료 뒤에 바뀌기 때문이다.
 * parts는 항목마다의 { key, before, after, change }이고, 한쪽에 잰 것이 없으면 그쪽과 change가 null이다.
 */
export function compareVisit(data, { kind, timing = null }, { date, previous }, today) {
  const from = previous === null ? addDays(date, 1 - BEFORE_DAYS) : addDays(previous, 1);
  const entries = measuresOf(data, kind).filter((entry) => entry.place === 'home' && entry.date >= from && entry.date <= today && (kind === 'pressure' || entry.timing === timing));
  const parts = (kind === 'pressure' ? ['high', 'low'] : ['value']).map((key) => {
    const before = summarize(entries.filter((entry) => entry.date <= date), key, 'home');
    const after = summarize(entries.filter((entry) => entry.date > date), key, 'home');
    return { key, before, after, change: before && after ? after.average - before.average : null };
  });
  const [{ before, after, change }] = parts;
  return { from, parts, isFew: change !== null && Math.min(before.count, after.count) < FEW };
}

/** 견주는 그림의 가로 자리(0부터 1까지). 잰 것과 참고 범위가 모두 들어온다. band의 min이 null이면 왼쪽 끝까지다. */
export function plotCompare({ before, after }, range) {
  const values = [before.min, before.max, after.min, after.max, range.max, range.min ?? range.max * 0.85];
  const [left, right] = [Math.min(...values), Math.max(...values)];
  const at = (value) => (value - left) / (right - left || 1);
  return { rows: [before, after].map(({ min, average, max }) => ({ min: at(min), average: at(average), max: at(max) })), band: { min: range.min === null ? 0 : at(range.min), max: at(range.max) } };
}

/** 보여줄 참고 범위. 의사가 알려 준 것을 적었으면 그것을 쓴다. min은 null일 수 있다. */
export function rangeOf(data, name) {
  const own = data.measureRanges[name];
  return own ? { ...own, isOwn: true } : { ...BASE_RANGES[name], isOwn: false };
}

const RANGE_NAMES = { pressure: ['high', 'low'], sugar: ['before', 'after'] };

/** 의사가 알려 준 범위. values는 { 이름Min, 이름Max }이다. 둘 다 비우면 일반 성인의 범위로 돌아간다. */
export function parseRanges(kind, values) {
  const errors = {};
  const fields = {};
  for (const name of RANGE_NAMES[kind]) {
    const limit = kind === 'pressure' ? name : 'value';
    const min = readNumber(values[`${name}Min`], `${name}Min`, limit, null, errors);
    const isEmpty = values[`${name}Min`].trim() === '' && values[`${name}Max`].trim() === '';
    const max = readNumber(values[`${name}Max`], `${name}Max`, limit, isEmpty ? null : '어디까지인지 적어 주세요.', errors);
    if (min !== null && max !== null && min >= max) errors[`${name}Max`] = '앞의 숫자보다 커야 합니다.';
    fields[name] = isEmpty ? null : { min, max };
  }
  return result(errors, fields);
}

export const setRanges = (data, fields) => ({ ok: true, data: { ...data, measureRanges: { ...data.measureRanges, ...fields } }, previous: data.measureRanges });

/**
 * 그래프에 놓을 자리. x와 y는 0부터 1까지이고 y는 위가 1이다. 앞에서부터 오래된 것이다.
 * 세로는 잰 것과 참고 범위가 모두 들어오게 잡는다. band의 min이 null이면 아래 끝까지다.
 */
export function plotMeasures(entries, key, range, days, today) {
  const values = [...entries.map((entry) => entry[key]), range.max, range.min ?? range.max * 0.85]; // 아래쪽이 없어도 띠가 보이게 자리를 둔다.
  const [bottom, top] = [Math.min(...values), Math.max(...values)];
  const y = (value) => (value - bottom) / (top - bottom || 1);
  const from = addDays(today, 1 - days);
  const hours = (time) => (time === null ? 12 : Number(time.slice(0, 2)) + Number(time.slice(3)) / 60);
  return {
    points: entries.toReversed().map((entry) => ({ x: (daysBetween(from, entry.date) + hours(entry.time) / 24) / days, y: y(entry[key]), place: entry.place })),
    band: { min: range.min === null ? 0 : y(range.min), max: y(range.max) },
  };
}
