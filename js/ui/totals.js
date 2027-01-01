// 현황판 맨 아래의 지출과 연금 현황: 이번 달의 완료, 예정, 합계와 다음 달의 예정, 올해의 완료. 금액은 지출과 연금 화면의 합계와 같다.

import { forecastMonth, nextMonthOf } from '../rules/forecast.js';
import { monthPayments } from '../rules/payments.js';
import { yearPayments } from '../rules/paystats.js';
import { monthDeposits, yearDeposits } from '../rules/pensions.js';
import { button, h } from './dom.js';
import { foldText } from './fold.js';
import { formatMoney } from './format.js';
import { iconBadge } from './icon.js';

const missingText = (count) => (count > 0 ? `금액을 적지 않은 ${count}건은 0원으로 셌습니다.` : null);

/** 접힌 줄에는 이번 달에 끝난 것만, 펼치면 기간마다의 상자를 보여준다. 연금이 없으면 지출만 나온다. */
export function totalsFold(createFold, data, today, actions) {
  const [year, month, next] = [today.slice(0, 4), today.slice(0, 7), nextMonthOf(today)];
  const hasPension = data.pensions.length > 0;
  const payments = monthPayments(data.items, month, today);
  const forecast = forecastMonth(data, next);
  const deposits = monthDeposits(data, month, today);
  const nextDeposits = monthDeposits(data, next, today);

  // amounts는 [지출, 연금]이다.
  const box = (title, open, rows, notes = []) => [
    h('div', { class: `fold-box totals${hasPension ? '' : ' single'}` },
      h('strong', { class: 'totals-title' }, title), h('span', { class: 'totals-head' }, '지출'), hasPension ? h('span', { class: 'totals-head' }, '연금') : null,
      rows.flatMap(([label, ...amounts]) => [
        h('span', { class: 'totals-label' }, label),
        ...amounts.slice(0, hasPension ? 2 : 1).map((amount, index) => button(formatMoney(amount), () => actions.openTotals(index === 0 ? 'payments' : 'pensions', open),
          { class: label === '예정' ? 'totals-planned' : '', 'aria-label': `${title} ${index === 0 ? '지출' : '연금'} ${label} ${formatMoney(amount)} 자세히 보기` })),
      ])),
    ...notes.filter(Boolean).map((note) => h('p', { class: 'hint fold-more' }, note)),
  ];

  const { check } = payments.groups;
  const lateDeposits = deposits.entries.filter(({ state }) => state === 'check').length;
  const line = (name, amount) => h('span', { class: 'fold-line' }, `이번 달 ${name} `, h('strong', { class: 'amount' }, formatMoney(amount)));
  return createFold('totals', [iconBadge('wallet', 'payment'), foldText(hasPension ? '지출과 연금 현황' : '지출 현황',
    [line('지출', payments.paid), hasPension ? line('받은 연금', deposits.paid) : null])], [
    box('이번 달', {}, [
      ['완료', payments.paid, deposits.paid],
      ['예정', payments.left, deposits.left],
      ['합계', payments.paid + payments.left, deposits.paid + deposits.left],
    ], [
      check.length > 0 ? `예정 가운데 ${check.length}건은 납부기한이 지났습니다.` : null,
      lateDeposits > 0 ? `예정 가운데 연금 ${lateDeposits}건은 입금일이 지났는데 확인하지 않았습니다.` : null,
      payments.earlier.length > 0 ? `앞선 달에 내지 않은 납부 ${payments.earlier.length}건(${formatMoney(payments.earlierTotal)})은 넣지 않았습니다.` : null,
      deposits.earlier.length > 0 ? `앞선 달에 확인하지 않은 연금 ${deposits.earlier.length}건은 넣지 않았습니다.` : null,
      missingText(payments.missing + deposits.missing),
    ]),
    box('다음 달', { month: next }, [['예정', forecast.total, nextDeposits.left]], [missingText(forecast.missing + nextDeposits.missing)]),
    box('올해', { isYear: true }, [['완료', yearPayments(data.items, year).paid, yearDeposits(data, year, today).paid]]),
    h('p', { class: 'hint fold-more' }, hasPension
      ? '완료는 이미 낸 돈과 받은 연금, 예정은 아직 안 낸 돈과 안 들어온 연금입니다. 예정은 실제와 다를 수 있고, 앞으로 갈 병원비는 없습니다.'
      : '완료는 이미 낸 돈, 예정은 아직 안 낸 돈입니다. 예정은 실제와 다를 수 있고, 앞으로 갈 병원비는 없습니다.'),
  ]);
}
