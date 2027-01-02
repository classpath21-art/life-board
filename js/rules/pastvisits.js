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
const FULL = `(20\\d{2}|(?<![\\d:])\\d{2})(?:${SEP}|\\s?년\\s?)(\\d{1,2})(?:${SEP}|\\s?월\\s?)(\\d{1,2})(?![\\d:])`;
// 연월일이 붙은 것(20261203)은 승인번호와 헷갈리므로 앞에 이름이 있거나 뒤에 시각이 있을 때만 본다.
const DAY_NAME = '(?:거래|승인|이용|결제|사용|출금|매출)\\s?(?:시간|일시|일자|일)\\s*[:：]?\\s*';
const FULL_DATE = new RegExp(`(?<![\\d.,/-])${FULL}|(?:${DAY_NAME})(20\\d{2})(\\d{2})(\\d{2})(?!\\d)|(?<!\\d)(20\\d{2})(\\d{2})(\\d{2})(?=\\s+\\d{1,2}:\\d{2})`, 'g');
const SHORT_DATE = new RegExp(`(?<![\\d.,:/-])(\\d{1,2})(?:${SEP}|\\s?월\\s?)(\\d{1,2})(?![\\d:,]|${SEP}\\d)`, 'g');
// 찾은 기간(2026.01.01~2026.12.31)은 다녀온 날이 아니다.
const PERIOD = new RegExp(`${FULL}\\s?[~∼〜]\\s?(?:${FULL}|\\d{1,2}[./-]\\d{1,2})`, 'g');
// 카드 문자의 낸 날. "거래시간 3/05 10:25"처럼 이름이 앞에 있거나 시각이 뒤에 있다. 시각은 잘려 있을 수 있다.
const SPENT = '(?<![\\d.,:/-])(\\d{1,2})\\s?[./-]\\s?(\\d{1,2})';
const MESSAGE_DATE = new RegExp(`${DAY_NAME}${SPENT}(?!\\d)|${SPENT}\\s+\\d{1,2}\\s?[:.]`, 'g');
const MONEY = /(?<![\d,.*])([-−][ \t]?)?(?:[₩￦][ \t]?)?(\d{1,3}(?:,\s?\d{3})+|\d{3,8}(?=\s?원))(?![\d,])\s?원?/g;
// 쉼표도 원도 없는 표의 금액. 다른 금액이 하나도 없을 때만 본다.
const BARE_MONEY = /(?<=[,\t ]|^)()(\d{3,7})(?=[,\t\r\n ]|$)/gm;
// 금액 바로 앞의 이름으로 낸 돈인지 가린다. 빈칸은 빼고 본다.
const NOT_PAID = /(?:누적|잔액|잔여|한도|포인트|마일리지|적립|할인|캐시백|공급가|부가세|부가가치세|세액|봉사료|공단부담|진료비총액|총진료비|면세|과세|보험자부담|(?:이번|지난)달이용|(?:이번|지난)달사용|(?:이번|지난)달결제|당월)[가-힣]{0,4}$/;
const SUM = /(?:합계|총계|총액|총금액|총|총이용금액|총결제금액|총사용금액|합계금액)$/;
const PAID = /(?:본인부담금?|본인부담액|납부한금액|납부금액|납부액|승인금액|결제금액|이용금액|거래금액|사용금액|출금액?|받은금액|수납액?|수납금액|카드결제|금액|매출금액)$/;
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
  const full = [...text.matchAll(FULL_DATE)].map((match) => {
    const [year, month, day] = match.slice(1).filter((part) => part !== undefined);
    return { index: match.index, end: match.index + match[0].length, date: toDate(year, month, day) };
  }).filter(({ date }) => isValidDate(date));
  const messages = [...text.matchAll(MESSAGE_DATE)].map((match) => ({ index: match.index, end: match.index + match[0].length, month: match[1] ?? match[3], day: match[2] ?? match[4] }))
    .filter(({ index }) => !full.some((entry) => index >= entry.index && index < entry.end));
  if (messages.length === 0 && full.length > 0) return { dates: full, full: [] };
  const short = messages.length > 0 ? messages : [...text.matchAll(SHORT_DATE)].map((match) => ({ index: match.index, end: match.index + match[0].length, month: match[1], day: match[2] }));
  // 문자 화면의 날짜 구분선처럼 같은 달과 날이 연도와 함께 적혀 있으면 그 연도를 쓴다.
  const years = new Map(full.map(({ date }) => [date.slice(5), date.slice(0, 4)]));
  const known = short.map((entry) => ({ ...entry, year: years.get(toDate('2000', entry.month, entry.day).slice(5)) }));
  const guessed = guessYears(known, today).map(({ year, ...entry }) => {
    if (!year) return entry;
    const { suggested, noYear, ...sure } = entry;
    return { ...sure, date: `${year}${entry.date.slice(4)}` };
  });
  return { dates: guessed, full };
}

// 금액과 그 이름. 낸 돈이 아닌 것은 뺀다.
function findAmounts(text, dateCount, dates) {
  const inDate = ({ index }) => dates.some((entry) => index >= entry.index && index < entry.end);
  let found = [...text.matchAll(MONEY)];
  if (found.length === 0) found = [...text.matchAll(BARE_MONEY)].filter((match) => !inDate(match) && !/(?:번호|카드|승인|전화)\s*[:：]?\s*$/.test(text.slice(Math.max(0, match.index - 12), match.index)));
  const entries = found.map((match) => {
    const name = (text.slice(Math.max(0, match.index - 16), match.index).match(/[가-힣\s:：()]*$/)?.[0] ?? '').replace(/[\s:：()]/g, '');
    return { index: match.index, end: match.index + match[0].trimEnd().length, amount: Number(match[2].replace(/\D/g, '')), isMinus: Boolean(match[1]),
      role: NOT_PAID.test(name) ? 'other' : SUM.test(name) ? 'sum' : PAID.test(name) ? 'paid' : 'plain', name };
  }).filter(({ role }) => role !== 'other');
  // 날마다 하나씩 있는 합계(영수증)만 낸 돈이다. 목록의 위나 아래에 한 번 적힌 합계는 아니다.
  const sums = entries.filter(({ role }) => role === 'sum').length;
  const kept = entries.filter(({ role }) => role !== 'sum' || sums >= dateCount);
  // 모두 빼기로 적는 앱에서는 빼기가 쓴 돈이라는 뜻이다. 일부만 빼기이면 취소한 것이다.
  const minus = kept.filter(({ isMinus }) => isMinus).length;
  return minus * 2 > kept.length ? kept.map((entry) => ({ ...entry, isMinus: false })) : kept;
}

// 한 날짜에 딸린 금액에서 낸 돈을 정한다. 이름이 있는 것이 먼저이다. 여럿이면 더하지 않고 choices로 돌려준다.
// 나란히 붙어 있으면(isRow) 출금과 잔액일 수 있고, 떨어져 있으면 같은 날 두 번 냈거나 날짜 한 줄이 빠진 것일 수 있다.
function settleAmounts(text, own) {
  if (own.length === 0) return { amount: null, count: 1, isMinus: false };
  const named = own.filter(({ role }) => role !== 'plain');
  const used = named.length === 0 ? own : named.filter((entry, index) => !named.slice(0, index).some((other) => other.amount === entry.amount && other.name !== entry.name));
  const isRow = used.length > 1 && used.slice(1).every((entry, index) => /^[\s\d원,₩￦-]*$/.test(text.slice(used[index].end, entry.index)));
  const isMinus = used.some((entry) => entry.isMinus);
  if (used.length === 1) return { amount: used[0].amount, count: 1, isMinus };
  return { amount: null, count: isRow ? 1 : used.length, isMinus, choices: used.map(({ amount }) => amount), ...(isRow && { isRow }) };
}

/**
 * 날짜마다 딸린 금액들. 글자가 놓인 모양은 카드 앱, 문자, 은행, 표마다 달라 셋 가운데 맞는 것을 고른다.
 * 날짜 뒤에 금액이 오는 글(under), 금액 뒤에 날짜가 오는 글(over), 날짜를 다 쓰고 금액을 쓰는 글(apart)이다.
 * 한 줄이 빠져 어느 쪽인지 모르면 금액이 옆 날짜로 밀릴 수 있으므로 정하지 않고 null을 돌려준다.
 */
function pairUp(text, dates, amounts) {
  if (dates.length === 0 || amounts.length === 0) return null;
  const under = dates.map(({ index }, order) => amounts.filter((entry) => entry.index > index && entry.index < (dates[order + 1]?.index ?? Infinity)));
  const over = dates.map(({ index }, order) => amounts.filter((entry) => entry.index < index && entry.index > (dates[order - 1]?.index ?? -1)));
  const filled = (groups) => groups.filter((own) => own.length > 0).length;
  const enough = (groups) => filled(groups) * 3 >= dates.length * 2;
  const startsWithAmount = amounts[0].index < dates[0].index;
  const endsWithAmount = amounts.at(-1).index > dates.at(-1).index;
  if (!startsWithAmount && endsWithAmount && enough(under)) return { mode: 'under', groups: under };
  if (startsWithAmount && !endsWithAmount && enough(over)) return { mode: 'over', groups: over };
  // 처음과 끝이 모두 날짜이거나 모두 금액이면 하나가 빠졌거나 남는 것이다. 같은 줄에 있는 짝으로만 정한다.
  const inLine = (from, to) => !text.slice(from, to).includes('\n');
  const pairsOver = over.filter((own, order) => own.length > 0 && inLine(own.at(-1).end, dates[order].index)).length;
  const pairsUnder = under.filter((own, order) => own.length > 0 && inLine(dates[order].end, own[0].index)).length;
  if (enough(over) && pairsOver * 3 >= dates.length * 2 && pairsUnder === 0) return { mode: 'over', groups: over };
  if (enough(under) && pairsUnder * 3 >= dates.length * 2 && pairsOver === 0) return { mode: 'under', groups: under };
  return dates.length === amounts.length && (amounts[0].index > dates.at(-1).index || dates[0].index > amounts.at(-1).index) ? { mode: 'apart', groups: amounts.map((entry) => [entry]) } : null;
}

// 목록과 문자가 섞인 글에서는 날짜와 금액의 수가 같다. 가까운 것부터 서로 짝짓는다.
function pairNearest(dates, amounts) {
  const gap = (date, money) => (money.index > date.index ? money.index - date.end : date.index - money.end);
  const links = dates.flatMap((date, d) => amounts.map((money, a) => ({ d, a, gap: gap(date, money) }))).sort((x, y) => x.gap - y.gap);
  const taken = new Set();
  const groups = dates.map(() => []);
  for (const { d, a } of links) {
    if (groups[d].length > 0 || taken.has(a)) continue;
    groups[d].push(amounts[a]);
    taken.add(a);
  }
  return groups;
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
 * 글에서 [{ date, amount, isCancelled, count, suggested?, isDoubtful?, noYear?, choices?, isRow? }]를 날짜가 늦은 것부터 찾는다. count는 그날의 건수이다.
 * 날짜와 금액의 짝을 정하지 못하면 amount가 모두 null이다. 취소가 섞인 날은 isCancelled이고 사용자가 고르게 한다.
 * choices는 그날의 금액이 여럿이라 사용자가 골라야 하는 금액들이고, isRow이면 나란히 붙어 있던 것(출금과 잔액처럼)이라 더할 수 없다. noYear는 글에 연도가 없어 앱이 정한 것이다. suggested는 연도를 잘못 읽은 것으로 보일 때 추천하는 날이고, isDoubtful은 추천할 날이 없지만 믿기 어려운 줄이다. 둘 다 사용자가 정한다.
 * expected는 글에 "총 11건"처럼 적힌 건수(없으면 null), found는 찾은 결제의 수다. 둘이 다르면 빠진 것이 있을 수 있다.
 */
export function readCardText(raw, today) {
  const text = raw.replace(PERIOD, ' ');
  const expected = Number(raw.match(/총\s*(\d{1,3})\s*건/)?.[1] ?? NaN);
  const { dates: found, full } = findDates(text, today);
  let dates = found;
  let amounts = findAmounts(text, dates.length, [...dates, ...full]);
  // 카드 앱의 목록과 카드 문자가 섞인 글이면, 문자보다 금액이 많을 때만 연도가 있는 날짜도 낸 날로 본다.
  if (full.length > 0 && amounts.length > dates.length) {
    const both = [...dates, ...full.filter(({ date }) => !dates.some((entry) => entry.date.slice(5) === date.slice(5)))].sort((a, b) => a.index - b.index);
    const all = findAmounts(text, both.length, both);
    if (all.length === both.length) [dates, amounts] = [both, all];
  }
  const isMixed = dates.some((entry) => full.includes(entry));
  const paired = isMixed ? { mode: 'near', groups: pairNearest(dates, amounts) } : pairUp(text, dates, amounts);
  const period = findPeriod(raw);
  const settled = settleYears(dates, period, today);
  const pairs = settled.map((entry, order) => {
    const own = paired?.groups[order] ?? [];
    const { isMinus, ...money } = settleAmounts(text, own);
    // 취소라는 말은 그 건의 글 안에서만 찾는다. 날짜와 금액이 떨어져 있으면 어느 것인지 몰라 모두 알린다.
    const lineEnd = text.indexOf('\n', entry.end);
    const near = {
      under: () => text.slice(entry.index, dates[order + 1]?.index),
      over: () => text.slice(dates[order - 1]?.end ?? 0, Math.min(lineEnd < 0 ? Infinity : lineEnd, amounts.find(({ index }) => index > entry.end)?.index ?? Infinity)),
      near: () => text.slice(Math.min(entry.index, own[0]?.index ?? Infinity), Math.max(entry.end, own[0]?.end ?? 0) + 12),
    }[paired?.mode]?.() ?? text;
    return {
      date: entry.date, ...money, isCancelled: isMinus || CANCEL.test(near),
      ...(entry.noYear && { noYear: true }), ...(entry.suggested && { suggested: entry.suggested }), ...(entry.isDoubtful && { isDoubtful: true }),
    };
  });
  // 다른 날에는 금액이 나란히 여럿인데 하나만 있으면, 남은 것이 잔액일 수 있어 그것도 묻는다.
  if (pairs.filter(({ isRow }) => isRow).length * 2 > pairs.length) {
    for (const pair of pairs) if (pair.amount !== null) Object.assign(pair, { choices: [pair.amount], amount: null, isRow: true });
  }
  const rows = new Map();
  for (const { date, amount, count, isCancelled, choices, isRow, ...doubt } of pairs) {
    const row = rows.get(date);
    if (!row) rows.set(date, { date, amount, isCancelled, count, ...(choices && { choices }), ...(isRow && { isRow }), ...doubt });
    else {
      // 같은 날짜가 두 번 있으면 두 금액을 함께 보여주고 사용자가 정한다.
      const both = [...(row.choices ?? [row.amount]), ...(choices ?? [amount])].filter((value) => value !== null);
      const { isRow: ignored, ...rest } = row;
      rows.set(date, { ...rest, ...doubt, amount: null, ...(both.length > 0 && { choices: both }), isCancelled: row.isCancelled || isCancelled, count: row.count + count });
    }
  }
  return {
    rows: [...rows.values()].sort((a, b) => ((a.suggested ?? a.date) < (b.suggested ?? b.date) ? 1 : -1)),
    expected: Number.isNaN(expected) ? null : expected, found: pairs.reduce((sum, { count }) => sum + count, 0),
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
