// 분류 하나의 12개월 화면: 종류마다 색을 나눈 막대그래프와 종류마다의 합계. 의료비는 진료비와 약값으로 나누고 병원별 합계를 보여준다.

import { unclaimedVisits } from '../rules/claims.js';
import { visitDate } from '../rules/clinics.js';
import { todayLocal } from '../rules/dates.js';
import { categoryTrend } from '../rules/paystats.js';
import { h } from './dom.js';
import { formatDate, formatMoney, formatVisitCost } from './format.js';
import { backTo, pageHead } from './heading.js';
import { monthBelow } from './pay-compare.js';
import { categoryName, createFolds, formatRange, rankRow, yearChart } from './paystats.js';
import { storageProblem } from './problem.js';
import { goTo } from './row.js';

/** category가 null이면 종류를 고르지 않은 납부이고, 'medical'이면 의료비다. */
export function createPayCategory({ load, actions }, { period, category }) {
  const element = h('div', { class: 'narrow' });
  const { entryFold, payeeFold } = createFolds();
  const compareView = { mode: 'none' };

  const clinicFold = ({ clinic, total, visits }, today) => entryFold(clinic?.id ?? 'hidden', {
    name: clinic?.name ?? '병원 (이름 숨김)',
    total,
    note: `${visits.length}번`,
    entries: visits.map((visit) => [formatDate(visitDate(visit), today), formatVisitCost(visit)]),
  });

  const group = (title, rows) => h('section', { class: 'group' }, h('h2', { class: 'section-title' }, title), h('div', { class: 'sheet' }, rows));
  const hint = (text) => h('p', { class: 'hint' }, text);

  function medicalContent({ treatment, medicine, clinics }, year, data, today) {
    const count = unclaimedVisits(data, today).length;
    const line = (label, amount) => h('p', { class: 'pay-line' }, h('span', {}, label), h('strong', { class: 'pay-amount' }, formatMoney(amount)));
    return [
      h('section', { class: 'sheet pay-split', 'aria-label': '진료비와 약값' }, line('진료비', treatment), line('약값', medicine)),
      goTo(count > 0 ? `실손보험 청구 (청구할 것 ${count}건)` : '실손보험 청구', actions.claims),
      goTo('한 해 의료비 정리', () => actions.medicalYear(year)),
      group('병원별', clinics.map((entry) => clinicFold(entry, today))),
      hint('병원을 누르면 다녀온 날마다의 금액이 나옵니다. 약값은 그 병원에서 처방받은 약의 값입니다.'),
    ];
  }

  function paymentContent({ kinds, payees, hidden, total }, data, today) {
    const named = category !== null;
    return [
      named ? group('종류별', kinds.map((entry, index) => rankRow(entry, index, total, {
        series: index, leftName: '납부할 금액', onOpen: entry.hidden ? null : () => actions.payTrend(period, entry.kind.id, categoryName(category)),
      }))) : null,
      payees.length > 0 ? group(`납부 대상 ${payees.length}개`, payees.map((entry) => payeeFold(entry, data, today))) : null,
      hidden ? group('이름을 숨긴 납부', [payeeFold(hidden, data, today)]) : null,
      named ? null : hint('납부 대상을 누르면 금액이 하나씩 나옵니다.'),
    ];
  }

  function refresh() {
    const today = todayLocal();
    const header = pageHead(['card', 'payment'], categoryName(category));
    const back = backTo('지출', () => history.back());
    const result = load();
    if (!result.ok) {
      element.replaceChildren(back, header, storageProblem(result, actions));
      return;
    }
    const { data } = result;
    const trend = categoryTrend(data, category, period, today);
    const { months, parts, total, left, missing, medical } = trend;
    const content = parts.length === 0 && !medical ? [h('p', { class: 'none' }, '이 12개월의 지출이 없습니다.')] : [
      h('section', { class: 'sheet pay-year', 'aria-label': '12개월 합계' },
        h('p', {}, '12개월 합계'),
        h('p', { class: 'pay-total' }, formatMoney(total)),
        left > 0 ? h('p', {}, `납부할 금액 ${formatMoney(left)} 포함`) : null,
        missing > 0 ? h('p', {}, `금액을 적지 않은 납부 ${missing}건은 넣지 않았습니다.`) : null,
        yearChart(months, { split: { parts, months }, below: monthBelow(trend, today, compareView, { onFill: category === 'medical' ? null : actions.payees }) })),
      ...(medical ? medicalContent(medical, months.at(-1).month.slice(0, 4), data, today) : paymentContent(trend, data, today)),
    ];
    element.replaceChildren(back, header, h('p', { class: 'pay-period' }, formatRange(months)), ...content.filter(Boolean));
  }

  return { element, refresh };
}
