// 지난 방문 한꺼번에 넣기: 카드 내역에서 복사한 글의 날짜와 금액을 짝짓고, 이미 있는 방문과 견주어 넣을 것을 가린다.
// 병원에 낸 돈은 진료비로, 약국에 낸 돈은 같은 날 방문의 약값으로 넣는다. 짝을 정하지 못하면 짐작하지 않고 금액을 비워 둔다.

import { visitDate } from './clinics.js';
import { daysBetween, isValidDate } from './dates.js';
import { parseAmount } from './form.js';
import { createItem } from './items.js';
import { removeUnchanged } from './pastpayments.js';

const COST_OF = { clinic: 'treatmentCost', pharmacy: 'medicineCost' };
const METHOD_OF = { clinic: 'treatmentMethod', pharmacy: 'medicineMethod' };

const SEP = '\\s?[./-]\\s?';
const FULL = `(20\\d{2}|(?<![\\d:])\\d{2})(?:${SEP}|\\s?년\\s?)(\\d{1,2})(?:${SEP}|\\s?월\\s?)(\\d{1,2})(?![\\d:,])`;
const FULL_DATE = new RegExp(`(?<![\\d.,/-])${FULL}`, 'g');
const SHORT_DATE = new RegExp(`(?<![\\d.,:/-])(\\d{1,2})(?:${SEP}|\\s?월\\s?)(\\d{1,2})(?![\\d:,]|${SEP}\\d)`, 'g');
// 찾은 기간(2026.01.01~2026.12.31)은 다녀온 날이 아니다.
const PERIOD = new RegExp(`${FULL}\\s?[~∼〜]\\s?(?:${FULL}|\\d{1,2}[./-]\\d{1,2})`, 'g');
const MONEY = /(?<![\d,.])([-−]\s?)?(\d{1,3}(?:,\s?\d{3})+|\d{3,8}(?=\s?원))(?![\d,])\s?원?/g;
// 낸 돈이 아닌 금액. 카드 문자에는 누적 금액과 잔액이 함께 온다.
const TOTAL = /(?:합계|총|누적|잔액|한도)\s?(?:이용|사용|결제)?\s?(?:금?액)?\s*[:：]?\s*[-−]?[\d,]+\s?원/g;
// 카드 문자의 낸 날. "거래시간 3/05 10:25"처럼 이름이 앞에 있거나 시각이 뒤에 있다. 시각은 잘려 있을 수 있다.
const SPENT = '(?<![\\d.,:/-])(\\d{1,2})\\s?[./-]\\s?(\\d{1,2})';
const MESSAGE_DATE = new RegExp(`(?:거래|승인|이용|결제|사용)\\s?(?:시간|일시|일자|일)\\s*[:：]?\\s*${SPENT}(?!\\d)|${SPENT}\\s+\\d{1,2}\\s?[:.]`, 'g');
const CANCEL = /취소|환불/;

const toDate = (year, month, day) => `${year.length === 2 ? `20${year}` : year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;

// 연도가 없으면 오늘이나 그 앞의 가장 가까운 날로 본다.
function pastDate(month, day, today) {
  const year = Number(today.slice(0, 4));
  return [year, year - 1].map((value) => toDate(String(value), month, day)).find((date) => date <= today && isValidDate(date)) ?? '';
}

// 연도가 없는 날짜들의 연도를 놓인 차례로 정한다. 새것부터 놓였는데 1월 뒤에 11월이 오면 앞선 해다.
// 차례를 알 수 없으면 가장 가까운 지난날로 본다. 차례로 정한 해가 그것과 다르면 suggested로 추천만 한다.
function guessYears(entries, today) {
  const near = entries.map((entry) => ({ ...entry, date: pastDate(entry.month, entry.day, today), noYear: true })).filter(({ date }) => date !== '');
  const steps = near.slice(1).map(({ date }, index) => Math.sign(date.slice(5).localeCompare(near[index].date.slice(5))));
  const [up, down] = [steps.filter((step) => step > 0).length, steps.filter((step) => step < 0).length];
  if (near.length < 3 || Math.max(up, down) < Math.min(up, down) * 2) return near;
  const fromNew = down > up ? near : near.toReversed();
  let last = null;
  const settled = fromNew.map((entry) => {
    let { date } = entry;
    while (last !== null && date > last) date = `${Number(date.slice(0, 4)) - 1}${date.slice(4)}`;
    if (isValidDate(date)) last = date;
    return date === entry.date || !isValidDate(date) ? entry : { ...entry, suggested: date };
  });
  return down > up ? settled : settled.toReversed();
}

function findDates(text, today) {
  // 카드 문자에서는 낸 날만 본다. 문자 화면의 날짜 구분선(2025년 1월 2일)은 낸 날이 아니다.
  const messages = [...text.matchAll(MESSAGE_DATE)].map((match) => ({ index: match.index, month: match[1] ?? match[3], day: match[2] ?? match[4] }));
  if (messages.length > 0) return guessYears(messages, today);
  const full = [...text.matchAll(FULL_DATE)].map((match) => ({ index: match.index, date: toDate(match[1], match[2], match[3]) }));
  if (full.length > 0) return full.filter(({ date }) => isValidDate(date));
  return guessYears([...text.matchAll(SHORT_DATE)].map((match) => ({ index: match.index, month: match[1], day: match[2] })), today);
}

// 글에 적힌 조회 기간. 없거나 날짜가 아니면 null.
function findPeriod(raw) {
  const match = [...raw.matchAll(PERIOD)][0];
  const [from, to] = match ? [toDate(match[1], match[2], match[3]), match[4] ? toDate(match[4], match[5], match[6]) : ''] : [];
  return match && isValidDate(from) && isValidDate(to) && from <= to ? { from, to } : null;
}

// 카드 내역은 날짜의 차례로 놓인다. 차례를 지키는 가장 긴 줄기의 자리를 돌려준다. 길이가 같으면 가까이 모인 쪽이다.
function inOrder(dates, follows) {
  const best = [];
  dates.forEach((date, index) => {
    let own = { length: 1, span: 0, path: [index] };
    for (let before = 0; before < index; before += 1) {
      if (best[before] === null || date === null || !follows(dates[before], date)) continue;
      const length = best[before].length + 1;
      const span = best[before].span + Math.abs(daysBetween(dates[before], date));
      if (length > own.length || (length === own.length && span < own.span)) own = { length, span, path: [...best[before].path, index] };
    }
    best.push(date === null ? null : own);
  });
  return best.filter(Boolean).reduce((a, b) => (b.length > a.length || (b.length === a.length && b.span < a.span) ? b : a), { length: 0, span: 0, path: [] }).path;
}

const FAR_DAYS = 730;

/**
 * 사진의 글자를 읽으면서 연도가 틀린 날짜를 찾는다(2026을 2020으로 읽는 것처럼). 조회 기간을 벗어나거나 앞뒤의 차례에 맞지 않는 날짜다.
 * 연도만 바꿔 기간과 차례에 모두 맞는 날이 하나뿐이면 그날을 suggested로 추천한다. 날짜는 바꾸지 않는다. 추천할 수 없으면 isDoubtful로 알린다.
 */
function settleYears(dates, period, today) {
  // 연도가 없는 날짜는 이미 차례로 정했다. 기간이 적혀 있으면 그 안의 해가 먼저다.
  if (dates.some(({ noYear }) => noYear)) {
    return dates.map(({ suggested, ...entry }) => {
      const inPeriod = period ? [entry.date, suggested, `${period.from.slice(0, 4)}${entry.date.slice(4)}`].find((date) => date && isValidDate(date) && date >= period.from && date <= period.to) : undefined;
      return inPeriod ? { ...entry, date: inPeriod } : { ...entry, ...(suggested && { suggested }) };
    });
  }
  const isInside = (date) => date <= today && (!period || (date >= period.from && date <= period.to));
  const known = dates.map(({ date }) => (isInside(date) ? date : null));
  const [down, up] = [inOrder(known, (a, b) => a >= b), inOrder(known, (a, b) => a <= b)];
  const isDown = down.length >= up.length;
  const path = isDown ? down : up;
  // 차례로 놓이지 않은 글이면 차례로 판단하지 않는다.
  const isSorted = path.length >= 2 && dates.length - path.length <= Math.max(1, dates.length / 4);
  return dates.map((entry, index) => {
    // 맨 앞과 맨 끝은 한쪽에만 이웃이 있어, 차례가 맞는 가장 가까운 날과의 거리로 본다.
    const beside = index === path[0] ? path[1] : index === path.at(-1) ? path.at(-2) : undefined;
    const isFar = !period && isSorted && path.length > 2 && beside !== undefined && Math.abs(daysBetween(entry.date, known[beside])) > FAR_DAYS;
    if (known[index] !== null && (!isSorted || path.includes(index))) return isFar ? { ...entry, isDoubtful: true } : entry;
    const before = isSorted ? known[path.findLast((place) => place < index)] : undefined;
    const after = isSorted ? known[path.find((place) => place > index)] : undefined;
    const [late, early] = isDown ? [before, after] : [after, before];
    const years = new Set([late, early, period?.from, period?.to].filter(Boolean).map((date) => date.slice(0, 4)));
    const choices = [...years].map((year) => `${year}${entry.date.slice(4)}`)
      .filter((date) => isValidDate(date) && isInside(date) && (!late || date <= late) && (!early || date >= early));
    return choices.length === 1 && choices[0] !== entry.date ? { ...entry, suggested: choices[0] } : { ...entry, isDoubtful: true };
  });
}

/**
 * 글에서 [{ date, amount, isCancelled, count, suggested?, isDoubtful?, noYear? }]를 날짜가 늦은 것부터 찾는다. 같은 날의 금액은 더하고 count에 건수를 둔다.
 * 날짜와 금액의 짝을 정하지 못하면 amount가 모두 null이다. 취소가 섞인 날은 isCancelled이고 사용자가 고르게 한다.
 * noYear는 글에 연도가 없어 앱이 정한 것이다. suggested는 연도를 잘못 읽은 것으로 보일 때 추천하는 날이고, isDoubtful은 추천할 날이 없지만 믿기 어려운 줄이다. 둘 다 사용자가 정한다.
 * expected는 글에 "총 11건"처럼 적힌 건수(없으면 null), found는 찾은 결제의 수다. 둘이 다르면 빠진 것이 있을 수 있다.
 */
export function readCardText(raw, today) {
  const text = raw.replace(PERIOD, ' ').replace(TOTAL, ' ');
  const expected = Number(raw.match(/총\s*(\d{1,3})\s*건/)?.[1] ?? NaN);
  const dates = settleYears(findDates(text, today), findPeriod(raw), today);
  const amounts = [...text.matchAll(MONEY)].map((match) => ({ index: match.index, amount: Number(match[2].replace(/\D/g, '')), isMinus: Boolean(match[1]) }));
  // 날짜마다 그 아래에 금액이 하나 이상 있으면 그대로 짝짓는다. 첫 날짜보다 앞에 금액이 있으면 날짜가 금액 뒤에 오는 글이다.
  const under = dates.map(({ index }, order) => amounts.filter((entry) => entry.index > index && entry.index < (dates[order + 1]?.index ?? Infinity)));
  const isUnder = dates.length > 0 && under.every((own) => own.length > 0) && !(amounts[0]?.index < dates[0].index);
  const isPaired = !isUnder && dates.length > 0 && dates.length === amounts.length;
  const pairs = dates.flatMap((entry, order) => {
    const doubt = { ...(entry.noYear && { noYear: true }), ...(entry.suggested && { suggested: entry.suggested }), ...(entry.isDoubtful && { isDoubtful: true }) };
    if (isUnder) return under[order].map((own) => ({ ...own, ...doubt, date: entry.date, isCancelled: own.isMinus || CANCEL.test(text.slice(entry.index, dates[order + 1]?.index)) }));
    if (isPaired) return [{ ...amounts[order], ...doubt, date: entry.date, isCancelled: amounts[order].isMinus || CANCEL.test(text) }];
    return [{ ...doubt, date: entry.date, amount: null, isCancelled: CANCEL.test(text) }];
  });
  const rows = new Map();
  for (const { date, amount, isCancelled, suggested, isDoubtful, noYear } of pairs) {
    const doubt = { ...(noYear && { noYear }), ...(suggested && { suggested }), ...(isDoubtful && { isDoubtful }) };
    const row = rows.get(date);
    if (!row) rows.set(date, { date, amount, isCancelled, count: 1, ...doubt });
    else rows.set(date, { ...row, ...doubt, amount: row.amount === null ? null : row.amount + amount, isCancelled: row.isCancelled || isCancelled, count: row.count + 1 });
  }
  return {
    rows: [...rows.values()].sort((a, b) => ((a.suggested ?? a.date) < (b.suggested ?? b.date) ? 1 : -1)),
    expected: Number.isNaN(expected) ? null : expected, found: pairs.length,
  };
}

/**
 * 그 날짜에 넣을 수 있는지. kind는 clinic(병원에 낸 돈)이나 pharmacy(약국에 낸 돈), joined는 함께 새로 넣을 방문의 날짜들이다.
 * amount는 적은 금액(모르면 null)이다.
 * 이 병원에 그날 방문이 없으면 alone이고, 사용자가 고르면 약값만 있는 방문을 새로 만들 수 있다.
 * new 새 방문, fill 이미 있는 방문의 빈 금액 채우기, mark 같은 금액이 이미 있고 낸 방법만 비어 있음, saved 이미 금액이 있음, waiting 아직 다녀왔다고 기록하지 않은 방문이 있음, alone 약값을 붙일 방문이 없음, future 오지 않은 날.
 */
export function pastVisitState(data, clinicId, kind, date, today, { joined = [], amount = null } = {}) {
  if (date > today) return 'future';
  const own = data.items.filter((item) => item.type === 'visit' && item.clinicId === clinicId);
  const visited = own.filter((item) => item.completedAt !== null && visitDate(item) === date);
  if (visited.some((item) => item[COST_OF[kind]] === null)) return 'fill';
  if (visited.some((item) => item[COST_OF[kind]] === amount && item[METHOD_OF[kind]] === null)) return 'mark';
  if (visited.length > 0) return 'saved';
  if (kind === 'pharmacy' && joined.includes(date)) return 'fill';
  if (own.some((item) => item.completedAt === null && item.dueDate === date)) return 'waiting';
  return kind === 'pharmacy' ? 'alone' : 'new';
}

/** 그날 다녀온 다른 병원들. 약국에 낸 돈을 다른 병원에 넣으려는 것인지 알려 줄 때 쓴다. */
export function visitedElsewhere(data, clinicId, date) {
  const ids = new Set(data.items.filter((item) => item.type === 'visit' && item.clinicId !== clinicId && item.completedAt !== null && visitDate(item) === date).map((item) => item.clinicId));
  return data.clinics.filter(({ id }) => ids.has(id));
}

/** rows는 [{ id, date, amount: 적은 글자 }]. 성공: { ok: true, rows: [{ id, date, amount }] }, 실패: { ok: false, errors: { id: { date나 amount: 쉬운 설명 } } } */
export function parsePastVisits(rows, today) {
  const errors = {};
  const parsed = [];
  const dates = new Set();
  for (const { id, date, amount: text } of rows) {
    const wrong = {};
    const amount = parseAmount(text);
    if (amount.error) wrong.amount = amount.error;
    else if (amount.value === null) wrong.amount = '금액을 적거나 체크를 빼 주세요.';
    if (!isValidDate(date)) wrong.date = '다녀온 날을 골라 주세요.';
    else if (date > today) wrong.date = '아직 오지 않은 날입니다.';
    else if (dates.has(date)) wrong.date = '같은 날이 두 번 있습니다.';
    dates.add(date);
    if (Object.keys(wrong).length > 0) errors[id] = wrong;
    else parsed.push({ id, date, amount: amount.value });
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, rows: parsed };
}

/**
 * entries는 [{ kind, date, amount, method: 낸 방법이나 null, makesVisit: 약값만 있는 방문을 만들지 }]. 이미 다녀온 방문이 있으면 빈 금액과 낸 방법만 채우고, 없으면 그날 다녀온 방문을 새로 만든다.
 * 적혀 있는 금액은 바꾸지 않는다. 하나라도 넣을 수 없으면 아무것도 바꾸지 않는다.
 * added는 되돌릴 때 쓰는 { items: 새로 만든 방문, filled: [{ id, before, after: 채운 항목 }] }이다. 최근 등록에 지난 것이 나오지 않게 목록의 앞에 넣는다.
 */
export function addPastVisits(data, clinicId, entries, today, createId) {
  if (!data.clinics.some(({ id }) => id === clinicId)) return { ok: false, error: { code: 'not-found', message: '병원을 찾을 수 없습니다.' } };
  let items = data.items;
  const made = new Set();
  const filled = [];
  // 약값은 같은 때 새로 만든 방문에도 붙으므로 병원에 낸 돈을 먼저 넣는다.
  for (const { kind, date, amount, method = null, makesVisit = false } of entries.toSorted((a, b) => (a.kind === b.kind ? 0 : a.kind === 'clinic' ? -1 : 1))) {
    const [key, methodKey] = [COST_OF[kind], METHOD_OF[kind]];
    const state = pastVisitState({ ...data, items }, clinicId, kind, date, today, { amount });
    if (state === 'new' || (state === 'alone' && makesVisit)) {
      const item = { ...createItem({ type: 'visit', clinicId, dueDate: date }, createId?.()), completedAt: date, [key]: amount, [methodKey]: method };
      made.add(item.id);
      items = [item, ...items];
    } else if (state === 'fill' || state === 'mark') {
      const visit = items.find((item) => item.type === 'visit' && item.clinicId === clinicId && item.completedAt !== null && visitDate(item) === date
        && (state === 'fill' ? item[key] === null : item[key] === amount && item[methodKey] === null));
      const after = { [key]: amount, [methodKey]: method };
      items = items.map((item) => (item === visit ? { ...item, ...after } : item));
      if (!made.has(visit.id)) filled.push({ id: visit.id, before: { [key]: visit[key], [methodKey]: null }, after });
    } else return { ok: false, error: { code: state, message: '이미 넣었거나 넣을 수 없는 날이 있어 넣지 않았습니다.' } };
  }
  return { ok: true, data: { ...data, items }, added: { items: items.filter(({ id }) => made.has(id)), filled } };
}

/** 한꺼번에 넣은 것을 되돌린다. 그 사이에 고친 것은 남기고 kept로 건수를 알린다. */
export function removePastVisits(data, added) {
  const { list, kept } = removeUnchanged(data.items, added.items);
  let changed = 0;
  const items = added.filled.reduce((rest, { id, before, after }) => {
    const visit = rest.find((item) => item.id === id);
    if (visit && Object.entries(after).every(([key, value]) => visit[key] === value)) return rest.map((item) => (item === visit ? { ...item, ...before } : item));
    if (visit) changed += 1;
    return rest;
  }, list);
  return { ok: true, data: { ...data, items }, kept: kept + changed };
}
