// 지출 통계의 그림과 목록: 달마다 막대그래프, 분류별 합계, 분류 안의 종류와 납부 대상, 병원.

import { visitDate } from '../rules/clinics.js';
import { previousPayment } from '../rules/payments.js';
import { paidByCategory, rankSpending } from '../rules/paystats.js';
import { todayLocal } from '../rules/dates.js';
import { button, h, svg } from './dom.js';
import { CATEGORY_LABEL, formatAmount, formatDate, formatMoney, formatMonth, formatVisitCost } from './format.js';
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

/**
 * 열두 달의 막대. 해가 걸치면 고른 달을 해와 함께 쓴다. months에 count가 있으면 기록이 없는 달과 금액을 적지 않은 달을 0원과 나누어 알린다.
 *
 * 처음에는 마지막으로 낸 달(낸 달이 없으면 가장 먼저 낼 달)을 고르고, 막대를 누르거나 옆으로 밀면 그 달의 금액을 쓴다.
 * 좁은 막대만 누르지 않아도 되도록 그 달의 세로 칸 전체를 누를 수 있다. 달마다의 금액은 아래 목록에도 글자로 있다.
 */
export function yearChart(months) {
  const max = Math.max(...months.map(({ paid, left }) => paid + left), 1);
  const monthNumber = (index) => Number(months[index].month.slice(5));
  const isOneYear = months[0].month.slice(0, 4) === months[11].month.slice(0, 4);
  const base = PLOT.top + PLOT.height;
  const columns = months.map(({ paid, left }, index) => {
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
  const detail = h('p', { class: 'pay-chart-detail', role: 'status' });
  let picked = null;

  function showValue(index) {
    const { paid, left } = months[index];
    let anchor = 'middle';
    if (index < 2) anchor = 'start';
    if (index > 9) anchor = 'end';
    value.setAttribute('x', `${(index * 100) / 12 + { start: 1.4, middle: 4.15, end: 6.9 }[anchor]}%`);
    value.setAttribute('y', base - ((paid + left) / max) * PLOT.height - 8);
    value.setAttribute('text-anchor', anchor);
    value.textContent = formatMoney(paid + left);
  }

  function pick(index) {
    if (index === picked) return;
    picked = index;
    showValue(index);
    [columns, names].forEach((group) => group.forEach((element, at) => element.classList.toggle('picked', at === index)));
    chart.classList.add('has-picked');
    const { month, paid, left, count, missing } = months[index];
    const name = isOneYear ? `${monthNumber(index)}월` : formatMonth(month);
    if (count === 0 || (missing > 0 && paid + left === 0)) {
      value.textContent = '';
      detail.textContent = `${name} · ${count === 0 ? '기록 없음' : '금액을 적지 않음'}`;
      return;
    }
    const parts = [paid > 0 || left === 0 ? `지출 금액 ${formatMoney(paid)}` : null, left > 0 ? `납부할 금액 ${formatMoney(left)}` : null];
    detail.textContent = `${name} · ${parts.filter(Boolean).join(' · ')}`;
  }

  const chart = svg('svg', { class: 'pay-chart', height: base + 28, 'aria-hidden': 'true' },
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
  pick(lastPaid >= 0 ? lastPaid : Math.max(months.findIndex(({ left }) => left > 0), 0));
  return [chart, detail, h('p', { class: 'hint' }, '다른 막대를 누르면 그 달의 금액이 나옵니다.')];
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

/**
 * 금액이 큰 순서. 종류별과 분류별을 바꿔 보고, 누르면 onOpen(rank)를 부른다.
 * 연별에 견줄 기록이 모자라면 onFill로 가는 버튼을 둔다.
 * view는 { by, all }이고 화면을 다시 그려도 남는다.
 */
export function rankSection(data, period, today, view, onOpen, onFill) {
  const element = h('section', { class: 'group', 'aria-label': '금액이 큰 순서' });
  const isYear = period.length === 4;
  const leftName = !isYear && period < today.slice(0, 7) ? '미납' : (isYear ? '납부할 금액' : '납부 예정');

  function draw() {
    const ranks = rankSpending(data, period, today, view.by);
    const all = ranks.reduce((sum, { total }) => sum + total, 0);
    const shown = view.all ? ranks : ranks.slice(0, RANK_SHORT);
    const before = beforeName(period, today);
    // 의료비는 지난 납부로 채울 수 없다.
    const canFill = isYear && ranks.some(({ category, change }) => category !== 'medical' && ['none', 'few'].includes(change?.state));
    const nameOf = ({ category, kind, hidden }) => (hidden ? '납부 (이름 숨김)' : kind?.name ?? categoryName(category));
    const pick = (by, label) => button(label, () => {
      view.by = by;
      draw();
      element.querySelector('.rank-modes [aria-pressed="true"]').focus();
    }, { 'aria-pressed': String(view.by === by) });

    element.replaceChildren(
      h('h2', { class: 'section-title' }, '금액이 큰 순서'),
      h('div', { class: 'choices rank-modes', role: 'group', 'aria-label': '묶는 방법' }, pick('kind', '종류별'), pick('category', '분류별')),
      h('div', { class: 'sheet' }, shown.map((rank, index) => {
        const percent = all > 0 ? (rank.total / all) * 100 : 0;
        const content = [
          h('span', { class: 'row-text' },
            h('span', { class: 'pay-line' }, h('strong', {}, `${index + 1}. ${nameOf(rank)}`),
              h('span', { class: 'pay-amount' }, `${formatMoney(rank.total)} · ${percent > 0 && percent < 1 ? '1% 미만' : `${Math.round(percent)}%`}`)),
            bar(rank.total, all),
            rank.left > 0 ? h('span', { class: 'row-note' }, `${leftName} ${formatMoney(rank.left)} 포함`) : null,
            rank.change ? h('span', { class: 'row-note' }, rankChange(rank.change, before)) : null)];
        // 숨긴 납부는 어느 분류인지 알리지 않으므로 열 곳이 없다.
        return rank.hidden ? h('div', { class: 'row' }, content) : button([...content, icon('next', 'row-mark')], () => onOpen(rank), { class: 'row' });
      })),
      ...(ranks.length > RANK_SHORT ? [button(view.all ? '5개만 보기' : `모두 보기 (${ranks.length}개)`, () => {
        view.all = !view.all;
        draw();
        element.querySelector('.rank-more').focus();
      }, { class: 'rank-more' })] : []),
      ...(canFill ? [button('지난 납부 채우기', onFill, { class: 'rank-fill' })] : []));
    return ranks.length > 0;
  }

  return draw() ? element : null;
}

// 가장 최근에 낸 금액이 그 앞에 낸 것과 얼마나 다른지.
function changeText(items, latest) {
  const before = previousPayment(items, latest);
  if (!before || before.amount === null || latest.amount === null) return null;
  const change = latest.amount - before.amount;
  if (change === 0) return '가장 최근 금액은 그 앞에 낸 것과 같습니다.';
  return `가장 최근 금액은 그 앞에 낸 것보다 ${formatMoney(Math.abs(change))} ${change > 0 ? '많습니다' : '적습니다'}.`;
}

/** 누르면 낸 것을 하나씩 펼치는 줄. 화면을 다시 그려도 펼친 것이 남도록 화면마다 한 번 만든다. */
export function createFolds() {
  const opened = new Set();

  // 이름과 합계를 보여주고, 누르면 낸 것을 하나씩 펼친다. entries는 [날짜 글, 금액 글]이다.
  function entryFold(key, { name, total, note, hint = null, entries }) {
    const body = h('div', { class: 'fold-body', id: `paid-${key}` },
      hint ? h('p', { class: 'hint' }, hint) : null,
      h('ul', { class: 'pay-entries' }, entries.map(([date, amount]) => h('li', { class: 'pay-line' },
        h('span', {}, date), h('strong', { class: 'pay-amount' }, amount)))));
    const toggle = h('button', { type: 'button', class: 'fold-button', 'aria-controls': body.id, onclick: () => setOpen(!opened.has(key)) },
      h('span', { class: 'row-text' },
        h('span', { class: 'pay-line' }, h('strong', {}, name), h('strong', { class: 'pay-amount' }, formatMoney(total))),
        h('span', { class: 'row-note' }, note)),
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

  function payeeFold({ payee, total, items }, data, today) {
    const latest = items.find((item) => item.completedAt !== null);
    const unpaid = items.filter((item) => item.completedAt === null).length;
    return entryFold(payee?.id ?? 'hidden', {
      name: payee?.name ?? '납부 (이름 숨김)',
      total,
      note: [payee?.organization, unpaid > 0 ? `${items.length}번 (아직 안 낸 것 ${unpaid}번)` : `${items.length}번`].filter(Boolean).join(' · '),
      hint: payee && latest ? changeText(data.items, latest) : null,
      entries: items.map((item) => [`기한 ${formatDate(item.dueDate, today)}${item.completedAt === null ? ' · 아직 안 냄' : ''}`, formatAmount(item, payee)]),
    });
  }

  return { entryFold, payeeFold };
}

/** 분류 하나의 안. 종류마다 납부 대상을 보여주고, 대상을 누르면 낸 것을 하나씩 펼친다. category가 null이면 종류를 고르지 않은 납부이고, 'medical'이면 병원별 의료비다. */
export function createPayCategory({ load, actions }, { period, category }) {
  const element = h('div', { class: 'narrow' });
  const { entryFold, payeeFold } = createFolds();

  const clinicFold = ({ clinic, total, visits }, today) => entryFold(clinic?.id ?? 'hidden', {
    name: clinic?.name ?? '병원 (이름 숨김)',
    total,
    note: `${visits.length}번`,
    entries: visits.map((visit) => [formatDate(visitDate(visit), today), formatVisitCost(visit)]),
  });

  function medicalContent({ treatment, medicine, clinics }, today) {
    const line = (label, amount) => h('p', { class: 'pay-line' }, h('span', {}, label), h('strong', { class: 'pay-amount' }, formatMoney(amount)));
    return [
      h('section', { class: 'sheet pay-split', 'aria-label': '진료비와 약값' }, line('진료비', treatment), line('약값', medicine)),
      h('section', { class: 'group' }, h('h2', { class: 'section-title' }, '병원별'),
        h('div', { class: 'sheet' }, clinics.map((entry) => clinicFold(entry, today)))),
      h('p', { class: 'hint' }, '병원을 누르면 다녀온 날마다의 금액이 나옵니다. 약값은 그 병원에서 처방받은 약의 값입니다.'),
    ];
  }

  function paymentContent(found, data, today) {
    if (!found) return [h('p', { class: 'none' }, '아직 낸 것이 없습니다.')];
    return [
      ...found.kinds.map(({ kind, hidden, total, payees }) => h('section', { class: 'group' },
        h('h2', { class: 'section-title' }, hidden ? '이름을 숨긴 납부' : kind?.name ?? '종류 없음', h('span', { class: 'pay-amount' }, formatMoney(total))),
        h('div', { class: 'sheet' }, payees.map((entry) => payeeFold(entry, data, today))))),
      h('p', { class: 'hint' }, '납부 대상을 누르면 낸 금액이 하나씩 나옵니다.'),
    ];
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
    const left = rankSpending(data, period, today, 'category').find((group) => group.category === category)?.left ?? 0;
    element.replaceChildren(header,
      h('p', { class: 'pay-period' }, `${formatPeriod(period)} 지출 금액 `, h('strong', {}, formatMoney(found?.total ?? 0))),
      ...(left > 0 ? [h('p', { class: 'hint' }, `아직 내지 않은 금액 ${formatMoney(left)}은 넣지 않았습니다.`)] : []), back,
      ...(found?.medical ? medicalContent(found.medical, today) : paymentContent(found, data, today)));
  }

  return { element, refresh };
}
