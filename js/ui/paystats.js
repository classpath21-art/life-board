// 납부 통계의 그림과 목록: 달마다 막대그래프, 분류별 합계, 분류 안의 종류와 납부 대상.

import { previousPayment } from '../rules/payments.js';
import { paidByCategory } from '../rules/paystats.js';
import { todayLocal } from '../rules/dates.js';
import { button, h, svg } from './dom.js';
import { CATEGORY_LABEL, formatAmount, formatDate, formatMoney, formatMonth, formatShortMoney } from './format.js';
import { icon } from './icon.js';
import { storageProblem } from './problem.js';

const PLOT = { top: 28, height: 132 };
const categoryName = (category) => CATEGORY_LABEL[category] ?? '종류를 고르지 않은 납부';

/** period는 'YYYY'나 'YYYY-MM'. */
export const formatPeriod = (period) => (period.length === 4 ? `${Number(period)}년` : formatMonth(period));

/** part가 all에서 차지하는 만큼 채운 가로 막대. */
export function bar(part, all) {
  const width = all > 0 ? (part / all) * 100 : 0;
  return svg('svg', { class: 'pay-bar', 'aria-hidden': 'true' },
    svg('rect', { width: '100%', height: '100%', rx: '5', class: 'pay-bar-all' }),
    width > 0 ? svg('rect', { width: `${width}%`, height: '100%', rx: '5', class: 'pay-bar-paid' }) : null);
}

/** 1월부터 12월까지의 막대. 값은 가장 큰 달에만 쓰고, 달마다의 금액은 아래 목록에서 글자로 보여준다. */
export function yearChart(months) {
  const max = Math.max(...months.map(({ paid, left }) => paid + left));
  const top = months.findIndex(({ paid, left }) => paid + left === max);
  const bars = months.flatMap(({ paid, left }, index) => {
    const x = `${(index * 100) / 12 + 1.4}%`;
    const paidHeight = (paid / max) * PLOT.height;
    const leftHeight = (left / max) * PLOT.height;
    const shape = { x, width: '5.5%', rx: '4' };
    return [
      // 바닥 쪽은 그림 밖으로 내보내 둥근 모서리가 보이지 않게 한다.
      paid > 0 ? svg('rect', { ...shape, y: PLOT.height - paidHeight, height: paidHeight + 6, class: 'pay-bar-paid' }) : null,
      left > 0 ? svg('rect', { ...shape, y: PLOT.height - paidHeight - leftHeight + 1, height: Math.max(leftHeight - 3, 2), class: 'pay-bar-left' }) : null,
    ];
  });
  let anchor = 'middle';
  if (top < 2) anchor = 'start';
  if (top > 9) anchor = 'end';
  const edge = { start: 1.4, middle: 4.15, end: 6.9 }[anchor];
  const base = PLOT.top + PLOT.height;
  return svg('svg', { class: 'pay-chart', height: base + 28, 'aria-hidden': 'true' },
    svg('svg', { y: PLOT.top, width: '100%', height: PLOT.height, overflow: 'hidden' }, bars),
    svg('line', { x1: '0', x2: '100%', y1: base, y2: base, class: 'pay-chart-base' }),
    svg('text', { x: `${(top * 100) / 12 + edge}%`, y: PLOT.top + 2 - 10, 'text-anchor': anchor, class: 'pay-chart-value' }, formatShortMoney(max)),
    months.map((_, index) => svg('text', { x: `${(index * 100) / 12 + 4.15}%`, y: base + 20, 'text-anchor': 'middle' }, String(index + 1))));
}

/** 분류마다 낸 돈과 비율. 누르면 onOpen(category)로 분류 안을 연다. */
export function categorySection(data, period, onOpen) {
  const categories = paidByCategory(data, period);
  if (categories.length === 0) return null;
  const all = categories.reduce((sum, { total }) => sum + total, 0);
  return h('section', { class: 'group' },
    h('h2', { class: 'section-title' }, '분류별 낸 돈'),
    h('div', { class: 'sheet' }, categories.map(({ category, total }) => {
      const percent = all > 0 ? (total / all) * 100 : 0;
      return button([
        h('span', { class: 'row-text' },
          h('span', { class: 'pay-line' }, h('strong', {}, categoryName(category)),
            h('span', { class: 'pay-amount' }, `${formatMoney(total)} · ${percent > 0 && percent < 1 ? '1% 미만' : `${Math.round(percent)}%`}`)),
          bar(total, all)),
        icon('next', 'row-mark')], () => onOpen(category), { class: 'row' });
    })));
}

// 가장 최근에 낸 금액이 그 앞에 낸 것과 얼마나 다른지.
function changeText(items, latest) {
  const before = previousPayment(items, latest);
  if (!before || before.amount === null || latest.amount === null) return null;
  const change = latest.amount - before.amount;
  if (change === 0) return '가장 최근 금액은 그 앞에 낸 것과 같습니다.';
  return `가장 최근 금액은 그 앞에 낸 것보다 ${formatMoney(Math.abs(change))} ${change > 0 ? '많습니다' : '적습니다'}.`;
}

/** 분류 하나의 안. 종류마다 납부 대상을 보여주고, 대상을 누르면 낸 것을 하나씩 펼친다. category가 null이면 종류를 고르지 않은 납부다. */
export function createPayCategory({ load, actions }, { period, category }) {
  const element = h('div', { class: 'narrow' });
  const opened = new Set();

  function payeeFold({ payee, total, items }, data, today) {
    const key = payee?.id ?? '';
    const change = payee ? changeText(data.items, items[0]) : null;
    const body = h('div', { class: 'fold-body', id: `paid-${key || 'hidden'}` },
      change ? h('p', { class: 'hint' }, change) : null,
      h('ul', { class: 'pay-entries' }, items.map((item) => h('li', { class: 'pay-line' },
        h('span', {}, `기한 ${formatDate(item.dueDate, today)}`), h('strong', { class: 'pay-amount' }, formatAmount(item, payee))))));
    const toggle = h('button', { type: 'button', class: 'fold-button', 'aria-controls': body.id, onclick: () => setOpen(!opened.has(key)) },
      h('span', { class: 'row-text' },
        h('span', { class: 'pay-line' }, h('strong', {}, payee?.name ?? '납부 (이름 숨김)'), h('strong', { class: 'pay-amount' }, formatMoney(total))),
        h('span', { class: 'row-note' }, [payee?.organization, `${items.length}번`].filter(Boolean).join(' · '))),
      icon('down', 'fold-mark'));
    function setOpen(open) {
      if (open) opened.add(key);
      else opened.delete(key);
      toggle.setAttribute('aria-expanded', String(open));
      body.hidden = !open;
    }
    setOpen(opened.has(key));
    return h('div', {}, toggle, body);
  }

  function refresh() {
    const today = todayLocal();
    const header = h('header', { class: 'page-head' }, h('h1', { tabindex: '-1' }, categoryName(category)));
    const back = h('div', { class: 'form-actions pay-links' }, button('돌아가기', () => history.back()));
    const result = load();
    if (!result.ok) {
      element.replaceChildren(header, back, storageProblem(result, actions));
      return;
    }
    const { data } = result;
    const found = paidByCategory(data, period).find((group) => group.category === category);
    element.replaceChildren(header,
      h('p', { class: 'pay-period' }, `${formatPeriod(period)}에 낸 돈 `, h('strong', {}, formatMoney(found?.total ?? 0))), back,
      ...(found?.kinds ?? []).map(({ kind, hidden, total, payees }) => h('section', { class: 'group' },
        h('h2', { class: 'section-title' }, hidden ? '이름을 숨긴 납부' : kind?.name ?? '종류 없음', h('span', { class: 'pay-amount' }, formatMoney(total))),
        h('div', { class: 'sheet' }, payees.map((entry) => payeeFold(entry, data, today))))),
      found ? h('p', { class: 'hint' }, '납부 대상을 누르면 낸 금액이 하나씩 나옵니다.') : h('p', { class: 'none' }, '낸 납부가 없습니다.'));
  }

  return { element, refresh };
}
