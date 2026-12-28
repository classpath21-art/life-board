// 현황판 맨 아래의 지출과 연금: 이번 달과 올해의 지출 금액, 받은 연금. 금액은 지출과 연금 화면의 합계와 같다.

import { monthPayments } from '../rules/payments.js';
import { yearPayments } from '../rules/paystats.js';
import { monthDeposits, yearDeposits } from '../rules/pensions.js';
import { button, h } from './dom.js';
import { foldText } from './fold.js';
import { formatMoney } from './format.js';
import { iconBadge } from './icon.js';

/** 접힌 줄에는 이번 달만, 펼치면 올해까지 보여준다. 연금이 없으면 지출만 나온다. */
export function totalsFold(createFold, data, today, actions) {
  const [year, month] = [today.slice(0, 4), today.slice(0, 7)];
  const columns = [
    { view: 'payments', name: '지출', month: monthPayments(data.items, month, today).paid, year: yearPayments(data.items, year).paid },
  ];
  if (data.pensions.length > 0) {
    columns.push({ view: 'pensions', name: '받은 연금', month: monthDeposits(data, month, today).paid, year: yearDeposits(data, year, today).paid });
  }
  const line = ({ name, month: paid }) => h('span', { class: 'fold-line' }, `이번 달 ${name} `, h('span', { class: 'keep' }, formatMoney(paid)));
  const row = (label, period) => [
    h('span', { class: 'totals-label' }, label),
    ...columns.map((column) => button(formatMoney(column[period]), () => actions.openTotals(column.view, period === 'year'),
      { 'aria-label': `${label} ${column.name} ${formatMoney(column[period])} 자세히 보기` })),
  ];
  return createFold('totals', [iconBadge('wallet', 'payment'), foldText(columns.length > 1 ? '지출과 연금' : '지출', columns.map(line))], [
    h('div', { class: `fold-box totals${columns.length > 1 ? '' : ' single'}` },
      h('span'), columns.map(({ name }) => h('span', { class: 'totals-head' }, name)),
      row('이번 달', 'month'), row('올해', 'year')),
    h('p', { class: 'hint fold-more' }, '이미 낸 돈과 입금을 확인한 연금만 더했습니다. 금액을 누르면 자세히 봅니다.'),
  ]);
}
