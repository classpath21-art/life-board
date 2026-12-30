// 지출 통계의 그림과 목록: 달마다 막대그래프, 금액이 큰 순서, 납부 대상마다 낸 것.

import { previousPayment } from '../rules/payments.js';
import { barParts, paidExtremes, rankSpending, seriesOf } from '../rules/paystats.js';
import { button, h, svg } from './dom.js';
import { createFoldState, foldGroup, foldLine, foldText } from './fold.js';
import { CATEGORY_LABEL, formatAmount, formatDate, formatMoney, formatMonth } from './format.js';
import { icon } from './icon.js';
import { goTo } from './row.js';

const PLOT = { top: 28, height: 132 };
export const categoryName = (category) => CATEGORY_LABEL[category] ?? '종류를 고르지 않은 납부';

/** period는 'YYYY'나 'YYYY-MM'. */
export const formatPeriod = (period) => (period.length === 4 ? `${Number(period)}년` : formatMonth(period));

/** 한 해 안이면 해를 한 번만 쓴다. months는 달마다의 금액이다. */
export function formatRange(months) {
  const [first, last] = [months[0].month, months[months.length - 1].month];
  const end = first.slice(0, 4) === last.slice(0, 4) ? `${Number(last.slice(5))}월` : formatMonth(last);
  return `${formatMonth(first)} ~ ${end}`;
}

/** 몫의 이름. 정해 둔 name이 있으면 그대로 쓰고, 이름을 숨긴 납부는 종류를 알리지 않는다. */
export function partName({ name = null, key, category, kind, hidden, others = 0 }) {
  if (others > 0) return `그 밖 (${others}개)`;
  if (name !== null) return name;
  if (key === 'treatment') return '진료비';
  if (key === 'medicine') return '약값';
  return hidden ? '납부 (이름 숨김)' : kind?.name ?? categoryName(category);
}

// 큰 순서로 다섯째부터는 그래프에서 하나로 모으므로 모두 같은 색이다.
export const seriesClass = (index) => `series-${Math.min(index, 4)}`;

/** 기록이 없는 것과 금액을 적지 않은 것을 0원과 나누어 쓴다. */
export function amountText({ paid, left, count, missing }, none) {
  if (count === 0) return none;
  return missing > 0 && paid + left === 0 ? '금액 미입력' : formatMoney(paid + left);
}

/** part가 all에서 차지하는 만큼 채운 가로 막대. series는 그래프의 몫과 같은 색을 쓸 때의 차례다. */
export function bar(part, all, series = null) {
  const width = all > 0 ? (part / all) * 100 : 0;
  return svg('svg', { class: 'pay-bar', 'aria-hidden': 'true' },
    svg('rect', { width: '100%', height: '100%', rx: '5', class: 'pay-bar-all' }),
    width > 0 ? svg('rect', { width: `${width}%`, height: '100%', rx: '5', class: series === null ? 'pay-bar-paid' : `pay-bar-paid ${seriesClass(series)}` }) : null);
}

/** 몫을 이어 붙인 가로 막대. rows는 [{ paid, series }]이고 all의 나머지는 비운다. 색은 그래프의 몫과 같다. */
export function stackBar(rows, all) {
  return svg('svg', { class: 'pay-bar', 'aria-hidden': 'true' },
    svg('rect', { width: '100%', height: '100%', rx: '5', class: 'pay-bar-all' }),
    barParts(rows, all).map(({ series, start, width }) => svg('rect', { x: `${start}%`, width: `${width}%`, height: '100%', rx: '3', class: `pay-bar-paid ${seriesClass(series)}` })));
}

/**
 * 열두 달의 막대. 해가 걸치면 고른 달을 해와 함께 쓴다. months에 count가 있으면 기록이 없는 달과 금액을 적지 않은 달을 0원과 나누어 알린다.
 *
 * 처음에는 마지막으로 낸 달(낸 달이 없으면 가장 먼저 낼 달)을 고르고, 막대를 누르거나 옆으로 밀면 그 달의 금액을 쓴다.
 * 좁은 막대만 누르지 않아도 되도록 그 달의 세로 칸 전체를 누를 수 있다. 달마다의 금액은 아래 목록에도 글자로 있다.
 *
 * split은 { parts, months }로, 막대를 몫마다 다른 색으로 쌓고 고른 달의 몫을 이름과 금액으로도 쓴다. 이 글이 색의 이름표다.
 * 색은 몫의 차례를 따르고, 몫에 series가 있으면 그것을 쓴다.
 * picked는 처음에 고를 달의 차례, onPick은 달을 고를 때마다 부른다.
 * below는 { element, show(index, detail) }로, 고른 달의 아래에 놓고 달을 고를 때마다 부른다.
 */
export function yearChart(months, { split = null, picked: start = null, onPick = () => {}, below = null, words = { paid: '지출 금액', left: '납부할 금액' } } = {}) {
  const max = Math.max(...months.map(({ paid, left }) => paid + left), 1);
  const monthNumber = (index) => Number(months[index].month.slice(5));
  const isOneYear = months[0].month.slice(0, 4) === months[11].month.slice(0, 4);
  const base = PLOT.top + PLOT.height;
  const colorOf = (slot) => seriesClass(split.parts[slot].series ?? slot);
  // 몫을 아래부터 쌓는다. 붙은 몫은 틈으로 나누고, 아직 내지 않은 금액은 속을 비운다.
  function stack(parts, index) {
    let top = PLOT.height;
    return svg('g', {}, parts.flatMap(({ paid, left }, slot) => [[paid, 'pay-bar-paid', 1], [left, 'pay-bar-left', 2]].map(([amount, name, gap]) => {
      if (amount === 0) return null;
      const height = (amount / max) * PLOT.height;
      top -= height;
      return svg('rect', { x: `${(index * 100) / 12 + 1.4}%`, width: '5.5%', rx: '2', y: top + gap, height: Math.max(height - gap * 2, 1.5), class: `${name} ${colorOf(slot)}` });
    })));
  }

  const columns = split ? split.months.map(({ parts }, index) => stack(parts, index)) : months.map(({ paid, left }, index) => {
    const paidHeight = (paid / max) * PLOT.height;
    const leftHeight = (left / max) * PLOT.height;
    const shape = { x: `${(index * 100) / 12 + 1.4}%`, width: '5.5%', rx: '4' };
    return svg('g', {},
      // 바닥 쪽은 그림 밖으로 내보내 둥근 모서리가 보이지 않게 한다.
      paid > 0 ? svg('rect', { ...shape, y: PLOT.height - paidHeight, height: paidHeight + 6, class: 'pay-bar-paid' }) : null,
      left > 0 ? svg('rect', { ...shape, y: PLOT.height - paidHeight - leftHeight + 1, height: Math.max(leftHeight - 3, 2), class: 'pay-bar-left' }) : null);
  });
  const names = months.map((_, index) => svg('text', { x: `${(index * 100) / 12 + 4.15}%`, y: base + 20, 'text-anchor': 'middle' }, String(monthNumber(index))));
  const value = svg('text', { class: 'pay-chart-value' });
  const detail = h(split ? 'div' : 'p', { class: 'pay-chart-detail', role: 'status' });
  let picked = null;

  function showValue(index) {
    const { paid, left } = months[index];
    let anchor = 'middle';
    if (index < 2) anchor = 'start';
    if (index > 9) anchor = 'end';
    value.setAttribute('x', `${(index * 100) / 12 + { start: 1.4, middle: 4.15, end: 6.9 }[anchor]}%`);
    value.setAttribute('y', base - ((paid + left) / max) * PLOT.height - 8);
    value.setAttribute('text-anchor', anchor);
    // 글자가 옆 달의 더 높은 막대와 겹치면 쓰지 않는다. 같은 금액이 바로 아래에 있다.
    const text = formatMoney(paid + left);
    const wide = text.length > 8 ? 1 : 0;
    const [before, after] = { start: [0, 2 + wide], middle: [1 + wide, 1 + wide], end: [2 + wide, 0] }[anchor];
    const tallest = Math.max(...months.slice(Math.max(index - before, 0), index + after + 1).map((month) => month.paid + month.left));
    value.textContent = ((tallest - paid - left) / max) * PLOT.height > 6 ? '' : text;
  }

  // 고른 달에 없는 몫은 어느 달에 있는지 함께 써서, 그래프나 한 해의 합계와 다른 것으로 보이지 않게 한다.
  function noneText(slot) {
    const others = split.months.flatMap(({ parts }, index) => (parts[slot].count > 0 ? [`${monthNumber(index)}월`] : []));
    return others.length > 0 && others.length <= 2 ? `없음 (${others.join(', ')}에 있음)` : '이 달은 없음';
  }

  function partLine(part, { paid, left, count, missing }, slot) {
    let note = '';
    if (left > 0) note = paid > 0 ? ` (${words.left} ${formatMoney(left)} 포함)` : ` (${words.left})`;
    return h('p', { class: 'pay-line' }, h('span', { class: `series-name ${colorOf(slot)}` }, h('span', {}, `${partName(part)}${note}`)), h('span', { class: 'pay-amount' }, amountText({ paid, left, count, missing }, noneText(slot))));
  }

  function pick(index) {
    if (index === picked) return;
    picked = index;
    onPick(index);
    below?.show(index, detail);
    showValue(index);
    [columns, names].forEach((group) => group.forEach((element, at) => element.classList.toggle('picked', at === index)));
    chart.classList.add('has-picked');
    const { month, paid, left, count, missing } = months[index];
    const name = isOneYear ? `${monthNumber(index)}월` : formatMonth(month);
    if (!split && (count === 0 || (missing > 0 && paid + left === 0))) {
      value.textContent = '';
      detail.textContent = `${name} · ${count === 0 ? '기록 없음' : '금액을 적지 않음'}`;
      return;
    }
    if (split) {
      const own = split.months[index];
      if (own.paid + own.left === 0) value.textContent = '';
      detail.replaceChildren(h('p', { class: 'pay-line' }, h('strong', {}, name), h('strong', { class: 'pay-amount' }, amountText(own, '기록 없음'))),
        ...split.parts.map((part, slot) => partLine(part, own.parts[slot], slot)));
      return;
    }
    const parts = [paid > 0 || left === 0 ? `${words.paid} ${formatMoney(paid)}` : null, left > 0 ? `${words.left} ${formatMoney(left)}` : null];
    detail.textContent = `${name} · ${parts.filter(Boolean).join(' · ')}`;
  }

  const chart = svg('svg', { class: split ? 'pay-chart is-split' : 'pay-chart', height: base + 28, 'aria-hidden': 'true' },
    svg('rect', { width: '100%', height: '100%', class: 'pay-chart-touch' }),
    svg('svg', { y: PLOT.top, width: '100%', height: PLOT.height, overflow: 'hidden' }, columns),
    svg('line', { x1: '0', x2: '100%', y1: base, y2: base, class: 'pay-chart-base' }), value, names);
  const pickAt = (event) => {
    const { left, width } = chart.getBoundingClientRect();
    pick(Math.min(11, Math.max(0, Math.floor(((event.clientX - left) / width) * 12))));
  };
  chart.addEventListener('click', pickAt);
  chart.addEventListener('pointermove', (event) => { if (event.buttons > 0) pickAt(event); });
  const lastPaid = months.findLastIndex(({ paid }) => paid > 0);
  pick(start ?? (lastPaid >= 0 ? lastPaid : Math.max(months.findIndex(({ left }) => left > 0), 0)));
  const hasLeft = split !== null && months.some(({ left }) => left > 0);
  return [chart, detail, below?.element ?? null,
    hasLeft ? h('p', { class: 'pay-legend' }, h('span', { class: 'key-empty' }, `속이 빈 막대는 ${words.left}`)) : null,
    h('p', { class: 'hint' }, '다른 막대를 누르면 그 달의 금액이 나옵니다.')];
}

const RANK_SHORT = 5; // 처음에 보여주는 수

// 지난 기간과 견준 글. 차이 금액에만 색을 넣어 달라진 줄이 눈에 띄게 한다. 색 없이도 읽히게 ▲▼와 글자를 함께 쓴다.
function rankChange(change, before) {
  if (!change) return null;
  return {
    more: () => [`${before}보다 `, h('strong', { class: 'change-more' }, `▲ ${formatMoney(change.change)} 많음`)],
    less: () => [`${before}보다 `, h('strong', { class: 'change-less' }, `▼ ${formatMoney(change.change)} 적음`)],
    same: () => `${before}과 같음`,
    none: () => `${before} 기록 없음`,
    few: () => `${before} 기록이 적어 비교하지 않음`,
    missing: () => '금액을 적지 않은 납부가 있어 비교하지 않음',
    overdue: () => '앞선 달에 내지 않은 납부가 있어 비교하지 않음',
  }[change.state]();
}

// 견주는 앞 기간의 이름.
function beforeName(period, today) {
  if (period.length === 4) return today.startsWith(period) ? '지난해 같은 기간' : `${Number(period) - 1}년`;
  return today.startsWith(period) ? '지난달' : `${(Number(period.slice(5)) + 10) % 12 + 1}월`;
}

/** 금액과 전체에서 차지하는 비율. "264,000원 · 85%" */
function rankAmount({ total }, all) {
  const percent = all > 0 ? (total / all) * 100 : 0;
  return `${formatMoney(total)} · ${percent > 0 && percent < 1 ? '1% 미만' : `${Math.round(percent)}%`}`;
}

/**
 * 순위 한 줄. rank는 { total, left, ... }, all은 비율을 낼 합계다. series는 그래프의 몫과 같은 색의 차례다.
 * onOpen이 null이면 누를 수 없는 줄이다.
 */
export function rankRow(rank, index, all, { series, leftName, change = null, onOpen }) {
  const content = [
    h('span', { class: 'row-text' },
      h('span', { class: 'pay-line' }, h('strong', {}, `${index + 1}. ${partName(rank)}`),
        h('span', { class: 'pay-amount' }, rankAmount(rank, all))),
      bar(rank.total, all, series),
      rank.left > 0 ? h('span', { class: 'row-note' }, `${leftName} ${formatMoney(rank.left)} 포함`) : null,
      change ? h('span', { class: 'row-note' }, change) : null)];
  return onOpen ? button([...content, icon('next', 'row-mark')], onOpen, { class: 'row' }) : h('div', { class: 'row' }, content);
}

/**
 * 금액이 큰 순서. 종류별과 분류별을 바꿔 보고, 누르면 onOpen(rank)를 부른다.
 * 연별에 견줄 기록이 모자라면 onFill로 가는 버튼을 둔다.
 * 월별과 연별 모두 그 해의 그래프와 같은 색을 쓰고, 묶는 방법을 바꾸면 onMode를 불러 위의 막대도 바꾼다.
 * view는 { by, all }이고 화면을 다시 그려도 남는다. folds는 createFoldState의 결과이고, 접혀 있으면 가장 큰 것 하나만 요약으로 쓴다.
 */
export function rankSection(folds, data, period, today, view, { onOpen, onFill, onMode = () => {} }) {
  const element = h('div');
  const line = h('span');
  const count = h('span');
  const isYear = period.length === 4;
  const leftName = !isYear && period < today.slice(0, 7) ? '미납' : (isYear ? '납부할 금액' : '납부 예정');

  function draw() {
    const ranks = rankSpending(data, period, today, view.by);
    const all = ranks.reduce((sum, { total }) => sum + total, 0);
    const shown = view.all ? ranks : ranks.slice(0, RANK_SHORT);
    const slots = seriesOf(data, period.slice(0, 4), today, view.by);
    const before = beforeName(period, today);
    // 의료비는 지난 납부로 채울 수 없다.
    const canFill = isYear && ranks.some(({ category, change }) => category !== 'medical' && ['none', 'few'].includes(change?.state));
    const pick = (by, label) => button(label, () => {
      view.by = by;
      draw();
      onMode();
      element.querySelector('.rank-modes [aria-pressed="true"]').focus();
    }, { 'aria-pressed': String(view.by === by) });

    count.textContent = `${ranks.length}개`;
    if (ranks.length > 0) line.textContent = `1위 ${partName(ranks[0])} ${rankAmount(ranks[0], all)}`;
    element.replaceChildren(
      h('div', { class: 'choices rank-modes', role: 'group', 'aria-label': '묶는 방법' }, pick('kind', '종류별'), pick('category', '분류별')),
      isYear ? h('p', { class: 'hint' }, `${Number(period)}년 한 해를 모두 더한 금액입니다.`) : '',
      // 숨긴 납부는 어느 분류인지 알리지 않으므로 열 곳이 없다.
      h('div', { class: 'fold-box' }, shown.map((rank, index) => rankRow(rank, index, all, {
        series: slots.get(rank.key), leftName, change: rankChange(rank.change, before), onOpen: rank.hidden ? null : () => onOpen(rank),
      }))),
      ...(ranks.length > RANK_SHORT ? [button(view.all ? '5개만 보기' : `모두 보기 (${ranks.length}개)`, () => {
        view.all = !view.all;
        draw();
        element.querySelector('.rank-more').focus();
      }, { class: 'rank-more' })] : []),
      ...(canFill ? [goTo('지난 납부 채우기', onFill)] : []));
    return ranks.length > 0;
  }

  return draw() ? foldGroup(folds, isYear ? 'year-rank' : 'month-rank', { picture: 'list', tone: 'payment', title: '금액이 큰 순서', count, line }, element) : null;
}

/**
 * 해 하나의 줄. 지출과 연금이 같은 차례로 보여준다: 금액, 막대, 월평균, 앞 해와의 비교.
 * current는 보는 해의 { hasRecord }이고 다른 해는 null이다. change는 앞 해와의 비교, words는 { months, none }이다.
 */
export function yearRow(entry, { current, barElement, change, words, onOpen }) {
  const isEmpty = current !== null && !current.hasRecord;
  const text = [
    h('span', { class: 'pay-line' }, h('strong', {}, `${Number(entry.year)}년`), h('strong', { class: 'pay-amount' }, isEmpty ? '기록 없음' : formatMoney(entry.paid))),
    barElement,
    isEmpty ? null : h('span', { class: 'row-note' }, entry.paidMonths > 0 ? `월평균 ${formatMoney(entry.average)} · ${words.months} ${entry.paidMonths}개월` : words.none)];
  if (current === null) return button([h('span', { class: 'row-text' }, text, change), icon('next', 'row-mark')], onOpen, { class: 'row' });
  return h('div', { class: 'sheet-body year-shown' }, text, h('span', { class: 'row-note' }, '지금 보는 해'),
    isEmpty ? null : h('div', { class: 'year-compare' }, change));
}

const YEARS_SHORT = 3; // 처음에 보여주는 해의 수

/** 보는 해가 목록에 없으면 제자리에 넣는다. 해를 옮기면 목록에서도 그 해가 보이게 한다. */
export const withYear = (entries, year) => (entries.some((entry) => entry.year === year) ? entries
  : [...entries, { year, paid: 0, paidMonths: 0, average: 0, rows: [] }].sort((a, b) => (a.year < b.year ? 1 : -1)));

/**
 * 해마다의 목록. entries는 가까운 해부터이고, 처음에는 보는 해(year)를 넣어 이어진 셋만 보여준다. rowOf(entry)는 해 하나의 줄이다.
 * view는 { all }이고 화면을 다시 그려도 남는다. draw는 줄을 다시 그린다. 접혀 있으면 보는 해와 그 앞 해의 금액만 쓴다.
 */
export function yearSection(folds, tone, entries, year, view, rowOf) {
  const list = h('div');
  const at = entries.findIndex((entry) => entry.year === year);
  const line = entries.slice(at, at + 2).flatMap((entry) => [h('span', { class: 'keep fold-year' }, `${Number(entry.year)}년 ${entry.paid > 0 ? formatMoney(entry.paid) : '기록 없음'}`), ' ']);
  const element = foldGroup(folds, 'years', { picture: 'calendar', tone, title: '해마다', count: `${entries.length}년`, line }, list);
  function draw() {
    const start = Math.max(0, Math.min(at, entries.length - YEARS_SHORT));
    const shown = view.all ? entries : entries.slice(start, start + YEARS_SHORT);
    list.replaceChildren(h('div', { class: 'fold-box' }, shown.map(rowOf)),
      ...(entries.length > YEARS_SHORT ? [button(view.all ? `${YEARS_SHORT}개만 보기` : `모두 보기 (${entries.length}개)`, () => {
        view.all = !view.all;
        draw();
        list.querySelector('.rank-more').focus();
      }, { class: 'rank-more' })] : []));
  }
  draw();
  return { element, draw };
}

// 가장 최근에 낸 금액이 그 앞에 낸 것과 얼마나 다른지.
function changeText(items, latest) {
  const before = previousPayment(items, latest);
  if (!before || before.amount === null || latest.amount === null) return null;
  const change = latest.amount - before.amount;
  if (change === 0) return '가장 최근 금액은 그 앞에 낸 것과 같습니다.';
  return `가장 최근 금액은 그 앞에 낸 것보다 ${formatMoney(Math.abs(change))} ${change > 0 ? '많습니다' : '적습니다'}.`;
}

/**
 * 접어 두는 달마다의 금액. 가까운 달부터이고 누르면 그 달로 간다. months는 [{ month, paid, left }], state는 createFoldState의 결과다.
 * rowsOf(달)은 색마다의 [{ series, paid }]이고, 막대의 길이는 그 해의 가장 많은 달과 견준 것이다. 보여줄 달이 없으면 null이다.
 */
export function monthList(state, months, { tone, leftName, rowsOf, onOpen }) {
  const filled = months.filter(({ paid, left }) => paid + left > 0).reverse();
  if (filled.length === 0) return null;
  const most = Math.max(...filled.map(({ paid, left }) => paid + left));
  return foldGroup(state, 'months', { picture: 'calendar', tone, title: '달마다', count: `${filled.length}개월`, line: '기록이 있는 달의 금액' },
    h('div', { class: 'fold-box' }, filled.map((month) => button([
      h('span', { class: 'row-text' },
        h('span', { class: 'pay-line' }, h('strong', {}, `${Number(month.month.slice(5))}월`), h('strong', { class: 'pay-amount' }, formatMoney(month.paid))),
        stackBar(rowsOf(month), most),
        month.left > 0 ? h('span', { class: 'row-note' }, `${leftName} ${formatMoney(month.left)}`) : null),
      icon('next', 'row-mark')], () => onOpen(month.month), { class: 'row' }))));
}

/** 누르면 낸 것을 하나씩 펼치는 줄. 화면을 다시 그려도 펼친 것이 남도록 화면마다 한 번 만든다. */
export function createFolds() {
  const { fold } = createFoldState();

  // 이름과 합계를 보여주고, 누르면 낸 것을 하나씩 펼친다. entries는 [날짜 글, 금액 글, 금액의 색]이다.
  const entryFold = (key, { name, total, note, hint = null, entries }) => fold(key,
    h('span', { class: 'row-text' },
      h('span', { class: 'pay-line' }, h('strong', {}, name), h('strong', { class: 'pay-amount' }, formatMoney(total))),
      h('span', { class: 'row-note' }, note)),
    [hint ? h('p', { class: 'hint' }, hint) : null,
      h('ul', { class: 'pay-entries fold-box' }, entries.map(([date, amount, tone = '']) => h('li', { class: 'pay-line' },
        h('span', {}, date), h('strong', { class: `pay-amount ${tone}`.trim() }, amount))))]);

  function payeeFold({ payee, total, items }, data, today) {
    const latest = items.find((item) => item.completedAt !== null);
    // 이름을 숨긴 납부는 여러 대상이 섞여 있어 견주지 않는다.
    const extremes = payee ? paidExtremes(items) : null;
    const amountOf = (item) => {
      if (item === extremes?.most) return [`최고 ${formatAmount(item, payee)}`, 'change-more'];
      if (item === extremes?.least) return [`최저 ${formatAmount(item, payee)}`, 'change-less'];
      return [formatAmount(item, payee)];
    };
    const unpaid = items.filter((item) => item.completedAt === null).length;
    return entryFold(payee?.id ?? 'hidden', {
      name: payee?.name ?? '납부 (이름 숨김)',
      total,
      note: [payee?.organization, unpaid > 0 ? `${items.length}번 (아직 안 낸 것 ${unpaid}번)` : `${items.length}번`].filter(Boolean).join(' · '),
      hint: payee && latest ? changeText(data.items, latest) : null,
      entries: items.map((item) => [`기한 ${formatDate(item.dueDate, today)}${item.completedAt === null ? ' · 아직 안 냄' : ''}`, ...amountOf(item)]),
    });
  }

  return { entryFold, payeeFold };
}
