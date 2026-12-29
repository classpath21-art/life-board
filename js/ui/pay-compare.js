// 지출 비교: 고른 달을 이전 달이나 지난해 같은 달과, 한 해를 지난해와 몫마다 나란히 놓은 막대.

import { monthCompare } from '../rules/paystats.js';
import { button, h, svg } from './dom.js';
import { formatMoney, formatMonth } from './format.js';
import { amountText, partName, seriesClass } from './paystats.js';
import { goTo } from './row.js';

const isDifferent = (state) => state === 'more' || state === 'less';
const changeAmount = ({ state, change }) => h('strong', { class: `pay-amount change-${state}` }, `${state === 'more' ? '▲' : '▼'} ${formatMoney(change)}`);

/** 합계의 차이 한 줄. name은 견주는 달이나 해의 이름이다. 견주지 않으면 그 까닭을 쓴다. 버튼 안에서는 tag를 span으로 한다. */
export function changeLine(entry, name, tag = 'p') {
  if (isDifferent(entry.state)) return h(tag, { class: 'pay-line' }, h('span', {}, `${name}보다`), changeAmount(entry));
  return h(tag, {}, {
    same: `${name}과 같음`,
    none: `${name} 기록 없음`,
    gone: `이번 기록이 없어 ${name}과 비교하지 않음`,
    few: `${name} 기록이 적어 비교하지 않음`,
    missing: '금액을 적지 않은 것이 있어 비교하지 않음',
    overdue: '앞선 달에 내지 않은 납부가 있어 비교하지 않음',
    future: '아직 오지 않은 달이라 비교하지 않음',
    open: '이번 달은 더 갈 수 있어 비교하지 않음',
  }[entry.state]);
}

// 한쪽에만 있으면 막대 옆에 없음이라고 쓰므로 따로 알리지 않는다.
function rowNote(entry) {
  if (isDifferent(entry.state)) return changeAmount(entry);
  if (entry.state === 'none' || entry.state === 'gone') return null;
  return h('span', { class: 'pay-amount' }, entry.state === 'same' ? '같음' : '비교하지 않음');
}

/** 몫마다 앞의 것과 지금 것을 위아래로 놓은 막대. names는 [앞의 이름, 지금 이름]이고, 몫이 하나뿐인 화면은 이름을 쓰지 않는다. */
export function pairBars(rows, names, { named = true } = {}) {
  const max = Math.max(...rows.flatMap(({ now, before }) => [now.paid + now.left, before.paid + before.left]), 1);
  const line = (name, own, series, isBefore) => {
    const [paid, left] = [(own.paid / max) * 100, (own.left / max) * 100];
    return h('div', { class: 'pair-line' }, h('span', {}, name),
      svg('svg', { class: isBefore ? 'pair-bar is-before' : 'pair-bar', 'aria-hidden': 'true' },
        paid > 0 ? svg('rect', { width: `${paid}%`, height: '100%', rx: '3', class: `pay-bar-paid ${series}` }) : null,
        // 테두리가 잘리지 않게 안쪽에 그린다.
        left > 0 ? svg('svg', { x: `${paid}%`, width: `${left}%`, height: '100%' },
          svg('rect', { x: '2%', y: '1', width: '96%', height: '10', rx: '3', class: `pay-bar-left ${series}` })) : null),
      h('span', { class: 'pair-amount' }, amountText(own, '없음')));
  };
  return h('div', { class: 'pairs' }, rows.map((row) => {
    const series = named ? seriesClass(row.slot) : '';
    return h('div', {},
      named ? h('p', { class: 'pay-line' }, h('span', { class: `series-name ${series}` }, h('span', {}, row.part ? partName(row.part) : '그 밖의 지출')), rowNote(row)) : null,
      line(names[0], row.before, series, true), line(names[1], row.now, series, false));
  }));
}

/**
 * 그래프에서 고른 달의 비교. yearChart의 below로 쓴다. split은 splitMonths의 결과, view는 { mode }로 화면을 다시 그려도 남는다.
 * 지난해 기록이 없으면 onFill로 가는 버튼을 둔다. onFill이 null이면 채울 수 없는 의료비다.
 */
export function monthBelow(split, today, view, { named = true, onFill = null } = {}) {
  const element = h('div', { class: 'month-compare' });

  function show(index, detail) {
    const mode = view.mode === 'none' ? 'previous' : view.mode;
    const result = monthCompare(split, index, mode, today);
    const { now, before } = result;
    const monthName = (month) => `${Number(month.slice(5))}월`;
    const yearName = (month) => `${Number(month.slice(0, 4))}년`;
    const isYear = mode === 'lastYear';
    const isOpen = view.mode !== 'none';
    // 나란히 놓은 막대에 같은 금액이 있으므로 이 달만의 몫은 감춘다.
    detail.classList.toggle('is-brief', isOpen && named);
    const pick = (value, label) => button(label, () => {
      view.mode = value;
      show(index, detail);
      element.querySelector('[aria-pressed="true"]').focus();
    }, { 'aria-pressed': String(view.mode === value) });
    element.replaceChildren(...[
      changeLine(result, isYear || before.month.slice(0, 4) !== now.month.slice(0, 4) ? formatMonth(before.month) : monthName(before.month)),
      h('div', { class: 'choices', role: 'group', 'aria-label': '비교할 달' },
        pick('none', '이 달만'), pick('previous', '이전 달'), pick('lastYear', `전년 ${monthName(now.month)}`)),
      isOpen && result.rows.length > 0 ? pairBars(result.rows, (isYear ? [before, now].map(({ month }) => yearName(month)) : [before, now].map(({ month }) => monthName(month))), { named }) : null,
      isYear && result.state === 'none' && onFill ? goTo('지난 납부 채우기', onFill) : null,
    ].filter(Boolean));
  }

  return { element, show };
}
