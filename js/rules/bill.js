// 고지서에서 복사한 글자에서 금액과 납부기한으로 보이는 것을 찾는다. 고르는 것은 사용자이며, 붙여넣은 글자는 저장하지 않는다.

import { daysBetween, isValidDate } from './dates.js';

const MAX_CHOICES = 6;
const MAX_DAYS = 400;

// 앞에 있는 말로 무엇인지 짐작한다. [찾을 말, 보여줄 이름(null이면 찾은 말 그대로), 점수]. 점수가 높을수록 먼저 보여준다.
const TAIL = '\\s*(?:납부)?\\s*(?:하실|할)?\\s*(?:총\\s*)?(?:금액|액)?';
const AMOUNT_LABELS = [
  [`(?:납기|기한)\\s*(?:일\\s*)?(?:경과\\s*)?(?:후|경과)${TAIL}`, '납기 후 금액', -1],
  [`(?:납기|기한)\\s*(?:일\\s*)?내${TAIL}`, '납기 내 금액', 3],
  ['(?:미납|연체)\\s*(?:금액|액|료|금)?', '미납·연체', -1],
  ['(?:할인|감면|차감)\\s*(?:금액|액)?', '할인', -1],
  ['(?:전월|지난\\s*달)\\s*(?:분|금액|요금|부과액)?', '지난달', -1],
  ['(?:납부|내실|청구|결제|출금|이체)\\s*(?:하실|할|예정|될)?\\s*(?:총\\s*)?(?:금액|액|요금)', null, 2],
  ['(?:합계|총액|총\\s*금액|(?:당월|이번\\s*달)\\s*(?:부과액|요금|관리비|금액)|부과\\s*(?:금액|액))', null, 1],
];
const DATE_LABELS = [
  ['(?:납기|기한)\\s*(?:일\\s*)?(?:경과\\s*)?(?:후|경과)', '납기 후', -1],
  ['납부\\s*(?:기한|마감일?|기일)|납기\\s*일?|(?:납부|결제|이체|출금|인출)\\s*(?:예정)?\\s*일|마감일|기한', '납부기한', 2],
  ['(?:작성|발행|고지|청구|검침|사용|부과|출력|등록)\\s*(?:일자|일|기간)', '다른 날짜', -1],
];
const labelPattern = (labels) => new RegExp(labels.map(([pattern]) => `(${pattern})`).join('|'), 'g');
const AMOUNT_LABEL = labelPattern(AMOUNT_LABELS);
const DATE_LABEL = labelPattern(DATE_LABELS);

// 쉼표가 있거나 뒤에 "원"이 붙은 수만 금액으로 본다. 계좌번호, 전화번호, 사용량은 뺀다.
const AMOUNT = /(?<![\d,.-])(?:\d{1,3}(?:,\s?\d{3})+(?![\d,-]|\s*(?:kwh|m|㎥|㎡|톤|세대))|\d{1,9}(?=\s*원))/gi;
// "11월 7동"의 동 번호는 날짜가 아니다.
const DATE = /(?<![\d.,/-])(?:(\d{4}|\d{2})\s*(?:년|[./-])\s*)?(\d{1,2})\s*(월|[./-])\s*(\d{1,2})(?![\d,]|[./-]\d|\s*동)\s*일?/g;

function findLabels(text, pattern, labels) {
  return [...text.matchAll(pattern)].map((match) => {
    const index = match.slice(1).findIndex((group) => group !== undefined);
    const [, name, score] = labels[index];
    return { name: name ?? match[0].replace(/\s+/g, ' ').trim(), score };
  });
}

/**
 * 줄마다 값을 찾고 이름을 붙인다. 같은 줄에서 바로 앞에 있는 말이 먼저이고,
 * 없으면 값 없이 이름만 있던 앞줄의 말을 차례로 쓴다(고지서의 표를 읽으면 이름 줄과 값 줄이 나뉜다).
 */
function labelValues(lines, pattern, labels, findValues) {
  const found = [];
  let waiting = [];
  for (const line of lines) {
    const values = findValues(line);
    if (values.length === 0) {
      waiting.push(...findLabels(line, pattern, labels));
      continue;
    }
    let from = 0;
    for (const value of values) {
      const own = findLabels(line.slice(from, value.index), pattern, labels).at(-1);
      if (own) waiting = [];
      found.push({ ...value, label: own ?? waiting.shift() ?? null });
      from = value.end;
    }
  }
  return found;
}

// 연도가 없으면 오늘과 가장 가까운 해로 본다.
function toDate(year, month, day, today) {
  const text = (value) => `${value}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  if (year) return text(year.length === 2 ? `20${year}` : year);
  const thisYear = Number(today.slice(0, 4));
  return [thisYear - 1, thisYear, thisYear + 1].map((value) => text(String(value).padStart(4, '0'))).filter(isValidDate)
    .sort((a, b) => Math.abs(daysBetween(today, a)) - Math.abs(daysBetween(today, b)))[0] ?? '';
}

// 같은 값은 점수가 가장 높은 것만 남기고, 점수가 높은 순서로 돌려준다.
function pick(found, key) {
  const best = new Map();
  for (const entry of found) {
    const score = entry.label?.score ?? 0;
    if (!best.has(entry[key]) || best.get(entry[key]).score < score) {
      best.set(entry[key], { [key]: entry[key], label: entry.label?.name ?? null, score });
    }
  }
  return [...best.values()].sort((a, b) => b.score - a.score || (a[key] < b[key] ? 1 : -1)).slice(0, MAX_CHOICES);
}

/**
 * { amounts: [{ amount, label, score }], dates: [{ date, label, score }] }. 맞을 것 같은 순서이고 label은 찾지 못하면 null이다.
 * score가 2 이상이면 내야 할 금액이나 납부기한이라고 적혀 있던 것이다.
 */
export function readBill(text, today) {
  // 칸을 맞추려고 "납 부 기 한"처럼 띄어 쓴 고지서가 있다.
  const lines = text.normalize('NFKC').split(/\r?\n/).map((line) => line.trim().replace(/납\s*부\s*기\s*한/g, '납부기한')).filter(Boolean);
  const amounts = labelValues(lines, AMOUNT_LABEL, AMOUNT_LABELS, (line) => [...line.matchAll(AMOUNT)]
    .map((match) => ({ amount: Number(match[0].replace(/\D/g, '')), index: match.index, end: match.index + match[0].length }))
    .filter(({ amount }) => amount > 0));
  const dates = labelValues(lines, DATE_LABEL, DATE_LABELS, (line) => [...line.matchAll(DATE)]
    .map((match) => ({ match, date: toDate(match[1], match[2], match[4], today), index: match.index, end: match.index + match[0].length }))
    .filter(({ date }) => isValidDate(date) && Math.abs(daysBetween(today, date)) <= MAX_DAYS)
    // "12.28"처럼 점만 있는 수는 납부기한이라는 말이 같은 줄에 있을 때만 날짜로 본다.
    .filter(({ match }) => match[1] || match[3] === '월' || findLabels(line, DATE_LABEL, DATE_LABELS).some(({ score }) => score > 0))
    .map((value) => {
      const after = line.slice(value.end);
      const isRange = /^\s*(?:\([^)]*\)\s*)?[~∼-]/.test(after) || /[~∼]\s*$/.test(line.slice(0, value.index));
      const isUntil = /^\s*(?:\([^)]*\)\s*)?까지/.test(after);
      return { ...value, isRange, isUntil };
    })).map((value) => {
    if (value.isUntil) return { ...value, label: { name: '납부기한', score: 3 } };
    return value.isRange ? { ...value, label: { name: '기간', score: -1 } } : value;
  });
  return { amounts: pick(amounts, 'amount'), dates: pick(dates, 'date') };
}
