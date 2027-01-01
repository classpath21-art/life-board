// 종류 하나의 12개월 화면: 막대그래프, 한 달 평균과 지난해 같은 달 비교, 납부 대상마다 낸 것.

import { findEntry } from '../rules/catalog.js';
import { todayLocal } from '../rules/dates.js';
import { meterUnit } from '../rules/meters.js';
import { kindTrend } from '../rules/paystats.js';
import { amounts, h } from './dom.js';
import { formatMoney, formatMonth } from './format.js';
import { backTo, pageHead } from './heading.js';
import { monthBelow } from './pay-compare.js';
import { meterTitle } from './meters.js';
import { createFolds, formatRange, yearChart } from './paystats.js';
import { storageProblem } from './problem.js';
import { goTo } from './row.js';

const fact = (label, value) => h('p', { class: 'pay-line' }, h('span', {}, label), value);
const strong = (text, name = '') => h('strong', { class: `pay-amount ${name}` }, text);

// 지난해 같은 달과 견준 줄. 견주지 않은 까닭도 같은 자리에 쓴다.
function yearChangeFact({ month, before, state, change }, today) {
  const name = month.slice(0, 4) === today.slice(0, 4) ? `지난해 ${Number(before.slice(5))}월` : formatMonth(before);
  return {
    more: () => fact(`${name}보다`, strong(`▲ ${formatMoney(change)} 많음`, 'change-more')),
    less: () => fact(`${name}보다`, strong(`▼ ${formatMoney(change)} 적음`, 'change-less')),
    same: () => fact(`${name}과`, strong('같음')),
    none: () => fact(name, strong('기록 없음')),
    missing: () => fact(`${name}과`, h('span', { class: 'pay-amount' }, '금액을 적지 않은 납부가 있어 비교하지 않음')),
    overdue: () => fact(`${name}과`, h('span', { class: 'pay-amount' }, '앞선 달에 내지 않은 납부가 있어 비교하지 않음')),
  }[state]();
}

export function createPayTrend({ load, actions }, { period, kindId, from }) {
  const element = h('div', { class: 'narrow' });
  const { payeeFold } = createFolds();
  const compareView = { mode: 'none' };

  function content(data, today) {
    const { months, total, left, missing, average, averageMonths, most, least, yearChange, split, payees } = kindTrend(data, kindId, period, today);
    if (payees.length === 0) return [h('p', { class: 'none' }, '이 12개월의 납부가 없습니다.')];
    const facts = [
      average !== null ? fact(`한 달 평균 (${averageMonths}개월 기준)`, strong(formatMoney(average))) : null,
      // 달마다 같으면 많고 적은 달이 없다.
      most && most.amount !== least.amount ? fact('가장 많은 달', strong(`${Number(most.month.slice(5))}월 ${formatMoney(most.amount)}`)) : null,
      most && most.amount !== least.amount ? fact('가장 적은 달', strong(`${Number(least.month.slice(5))}월 ${formatMoney(least.amount)}`)) : null,
      yearChange ? yearChangeFact(yearChange, today) : null,
    ].filter(Boolean);
    return [
      h('section', { class: 'sheet pay-year', 'aria-label': '12개월 합계' },
        h('p', {}, '12개월 합계'),
        h('p', { class: 'pay-total' }, formatMoney(total)),
        left > 0 ? h('p', {}, amounts(`납부할 금액 ${formatMoney(left)} 포함`)) : null,
        missing > 0 ? h('p', {}, `금액을 적지 않은 납부 ${missing}건은 넣지 않았습니다.`) : null,
        yearChart(months, { below: monthBelow(split, today, compareView, { named: false, onFill: actions.payees }) }),
        h('p', { class: 'pay-legend' }, h('span', { class: 'key-paid' }, '지출 금액'), left > 0 ? h('span', { class: 'key-left' }, '납부할 금액') : null)),
      facts.length > 0 ? h('section', { class: 'group' },
        h('h2', { class: 'section-title' }, '한눈에'),
        h('div', { class: 'sheet pay-facts' }, facts),
        yearChange?.state === 'none' ? goTo('지난 납부 채우기', actions.payees) : null) : null,
      h('section', { class: 'group' },
        h('h2', { class: 'section-title' }, `납부 대상 ${payees.length}개`),
        h('div', { class: 'sheet' }, payees.map((entry) => payeeFold(entry, data, today)))),
      h('p', { class: 'hint' }, '납부 대상을 누르면 금액이 하나씩 나옵니다.'),
    ].filter(Boolean);
  }

  function refresh() {
    const today = todayLocal();
    const result = load();
    const back = backTo(from ?? '지출', () => history.back());
    const header = (title) => pageHead(['card', 'payment'], title);
    if (!result.ok) {
      element.replaceChildren(back, header('지출'), storageProblem(result, actions));
      return;
    }
    const kind = findEntry(result.data.payKinds, kindId);
    if (!kind) {
      element.replaceChildren(back, header('지출'), h('p', { class: 'none' }, '납부 종류를 찾을 수 없습니다.'));
      return;
    }
    const { months } = kindTrend(result.data, kindId, period, today);
    element.replaceChildren(back, header(kind.name), h('p', { class: 'pay-period' }, formatRange(months)), ...content(result.data, today), ...(meterUnit(kindId) ? [goTo(meterTitle(kind), () => actions.meter(kindId))] : []));
  }

  return { element, refresh };
}
