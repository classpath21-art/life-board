// 월별·연별 지출 화면. 납부와 의료비를 달로 모아 납부할 금액과 지출 금액, 분류별 합계를 보여준다.

import { findEntry } from '../rules/catalog.js';
import { visitDate } from '../rules/clinics.js';
import { addMonths, todayLocal } from '../rules/dates.js';
import { hasCost, visitCost } from '../rules/medical.js';
import { isHidden, itemTitle } from '../rules/names.js';
import { monthOf, monthPayments } from '../rules/payments.js';
import { paidBySeries, seriesOf, yearCompare, yearPayments, yearSplit, yearTotals } from '../rules/paystats.js';
import { statusTag } from './card.js';
import { button, h } from './dom.js';
import { createFoldState, foldLine, foldText } from './fold.js';
import { METHOD_LABEL, formatAmount, formatDate, formatMoney, formatRelative, formatVisitCost } from './format.js';
import { icon, iconBadge } from './icon.js';
import { kindBadge } from './kind.js';
import { changeLine, monthBelow, pairBars } from './pay-compare.js';
import { amountText, formatPeriod, rankSection, stackBar, yearChart, yearRow, yearSection, withYear } from './paystats.js';
import { storageProblem } from './problem.js';

const GROUPS = [['check', '확인 필요'], ['planned', '납부 예정'], ['done', '납부 완료'], ['skipped', '건너뜀']];

// 아직 내지 않은 줄은 납부 창을, 낸 줄과 건너뛴 줄은 수정 화면을 연다.
function paymentRow(item, data, today, actions) {
  const payee = findEntry(data.payees, item.payeeId);
  const pending = item.completedAt === null;
  let date = `기한 ${formatDate(item.dueDate, today)} · ${formatRelative(item.dueDate, today)}`;
  if (!pending) date = `${item.skipped ? '건너뛴 날' : '낸 날'} ${formatDate(item.completedAt, today)}`;
  const about = isHidden(item, data) ? [] : [payee?.organization, METHOD_LABEL[payee?.method]].filter(Boolean);
  return button([kindBadge('payment'),
    h('span', { class: 'row-text' },
      h('span', { class: 'pay-line' }, h('strong', {}, isHidden(item, data) ? '납부 (이름 숨김)' : itemTitle(item, data)), h('strong', { class: 'pay-amount' }, formatAmount(item, payee))),
      about.length > 0 ? h('span', { class: 'row-note' }, about.join(' · ')) : null,
      h('span', { class: 'row-note' }, date),
      h('span', { class: 'pay-line' }, statusTag(item, data, today), h('span', { class: 'row-edit' }, pending ? '납부 확인' : '수정')))],
  () => (pending ? actions.complete(item) : actions.edit(item.id)), { class: 'row' });
}

// 다녀온 방문. 누르면 수정 화면에서 병원비를 적는다.
function visitRow(visit, data, today, actions) {
  return button([kindBadge('visit'),
    h('span', { class: 'row-text' },
      h('span', { class: 'pay-line' }, h('strong', {}, isHidden(visit, data) ? '병원 (이름 숨김)' : itemTitle(visit, data)),
        hasCost(visit) ? h('strong', { class: 'pay-amount' }, formatMoney(visitCost(visit))) : null),
      h('span', { class: 'row-note' }, `다녀온 날 ${formatDate(visitDate(visit), today)}`),
      h('span', { class: 'pay-line' }, h('span', { class: 'row-note' }, formatVisitCost(visit)), h('span', { class: 'row-edit' }, hasCost(visit) ? '수정' : '병원비 적기')))],
  () => actions.edit(visit.id), { class: 'row' });
}

const missingNote = (missing) => (missing > 0 ? h('p', {}, `금액을 적지 않은 ${missing}건은 0원으로 셌습니다.`) : null);

// '남은 돈'은 쓰고 남은 잔액으로 읽히므로 쓰지 않는다. 미납은 기한이 지났다는 뜻이라 지난달에만 쓴다.
function leftTitle(month, current) {
  if (month < current) return '미납 금액';
  return month === current ? '이번 달 납부 예정 금액' : '납부 예정 금액';
}

export function createPayments({ load, actions }) {
  let shown = null; // 보고 있는 달. null이면 이번 달이고, 달이 바뀌면 따라간다. 연별은 이 달의 해를 보여준다.
  let byYear = false;
  const monthFold = createFoldState();
  let rankView = { by: 'kind', all: false };
  let compareView = { mode: 'none' };
  let yearOpen = false;
  let yearView = { all: false };
  const element = h('div', { class: 'narrow' });

  function move(month) {
    shown = month === monthOf(todayLocal()) ? null : month;
    refresh();
  }

  function setMode(value) {
    byYear = value;
    refresh();
    element.querySelector('.pay-modes [aria-pressed="true"]').focus();
  }

  // 첫 번째는 합계이고 나머지는 납부 대상 관리 버튼 아래에 보여줄 것이다. 연별은 두 번째인 해마다까지 버튼 위에 둔다.
  function monthContent(data, month, today) {
    const current = monthOf(today);
    const { groups, visits, paid, left, missing, earlier, earlierTotal } = monthPayments(data.items, month, today);
    const rows = (items) => h('div', { class: 'sheet' }, items.map((item) => paymentRow(item, data, today, actions)));
    const sections = GROUPS.filter(([key]) => groups[key].length > 0).map(([key, title]) => h('section', { class: 'group' },
      h('h2', { class: 'section-title' }, `${title} ${groups[key].length}건`), rows(groups[key])));
    // 종류별과 분류별을 바꾸면 막대의 색도 따라 바뀐다.
    const paidBar = h('div');
    const drawBar = () => paidBar.replaceChildren(stackBar(paidBySeries(data, month, seriesOf(data, month.slice(0, 4), today, rankView.by), rankView.by), paid + left));
    drawBar();
    return [
      h('section', { class: 'hero pay-hero', 'aria-label': '합계' }, h('div', {},
        h('p', {}, leftTitle(month, current)),
        h('p', { class: 'pay-total' }, formatMoney(left)),
        paidBar,
        h('p', {}, `지출 금액 ${formatMoney(paid)} · 합계 ${formatMoney(paid + left)}`),
        missingNote(missing))),
      month === current && earlier.length > 0 ? h('section', { class: 'group' },
        h('h2', { class: 'section-title overdue' }, `앞선 달에 내지 않은 납부 ${earlier.length}건`),
        h('p', { class: 'hint group-note' }, `모두 ${formatMoney(earlierTotal)}. 위의 합계에는 없고, 현황판의 남은 납부액에는 들어 있습니다.`), rows(earlier)) : null,
      rankSection(data, month, today, rankView, { onOpen: (rank) => openRank(month, rank), onFill: actions.payees, onMode: drawBar }),
      ...sections,
      visits.length > 0 ? h('section', { class: 'group' },
        h('h2', { class: 'section-title' }, `다녀온 병원 ${visits.length}건`),
        h('div', { class: 'sheet' }, visits.map((visit) => visitRow(visit, data, today, actions)))) : null,
      sections.length + visits.length === 0 ? h('p', { class: 'none' }, '이 달의 지출이 없습니다.') : null,
      month > current ? h('p', { class: 'hint' }, '계속 내는 납부는 앞의 납부를 완료하거나 건너뛰면 다음 것이 나옵니다.') : null,
    ];
  }

  // 종류를 고른 납부는 종류 하나의 12개월을, 나머지는 분류 안을 연다.
  function openRank(period, { kind, category }) {
    if (kind) actions.payTrend(period, kind.id);
    else actions.payCategory(period, category);
  }

  // 보는 해를 지난해와 견준 부분. 지난해 기록이 있으면 몫마다의 막대를 펼친다.
  function yearComparison(data, year, today, redraw) {
    const result = yearCompare(data, year, today, rankView.by);
    if (!result) return [];
    const { until, now, old, state, rows } = result;
    const name = `${Number(result.before)}년`;
    const range = until === 1 ? '1월' : `1~${until}월`;
    if (state === 'none') return [changeLine(result, name)];
    const toggle = button(yearOpen ? '접기' : `${rankView.by === 'kind' ? '종류' : '분류'}마다 비교`, () => {
      yearOpen = !yearOpen;
      redraw();
    }, { class: 'month-now year-toggle', 'aria-expanded': String(yearOpen) });
    const line = (label, sum, note = '') => h('p', { class: 'pay-line' }, h('span', {}, `${until < 12 ? `${label} ${range}` : label}${note}`), h('span', { class: 'pay-amount' }, amountText(sum, '없음')));
    return [
      // 위의 지출 금액과 다르면 비교에 쓴 금액도 적어 차이가 맞아 보이게 한다.
      until < 12 || now.left > 0 ? line(`${Number(year)}년`, now, now.left > 0 ? ' (납부할 금액 포함)' : '') : null,
      line(name, old),
      changeLine(result, name),
      toggle,
      yearOpen ? pairBars(rows, [name, `${Number(year)}년`]) : null,
    ];
  }

  // 해마다의 합계. 보는 해는 지난해와 견주고, 다른 해를 누르면 그 해로 간다.
  function yearList(data, year, today, hasRecord) {
    const totals = yearTotals(data.items);
    const years = withYear(totals, year);
    // 모든 해의 막대에 보는 해의 색을 쓴다. 보는 해에 기록이 없으면 가장 가까운 해의 색이다.
    const colorYear = hasRecord ? year : totals[0]?.year ?? year;
    const max = Math.max(...years.map(({ paid }) => paid), 1);
    const list = yearSection(years, year, yearView, (entry) => {
      const redraw = () => {
        list.draw();
        list.element.querySelector('.year-toggle').focus();
      };
      const isCurrent = entry.year === year;
      const other = isCurrent ? null : yearCompare(data, entry.year, today, rankView.by);
      return yearRow(entry, {
        current: isCurrent ? { hasRecord } : null, barElement: stackBar(paidBySeries(data, entry.year, seriesOf(data, colorYear, today, rankView.by), rankView.by), max), words: { months: '지출한', none: '아직 낸 것이 없음' },
        change: isCurrent ? yearComparison(data, year, today, redraw) : other && changeLine(other, `${Number(other.before)}년`, 'span'),
        onOpen() {
          move(`${entry.year}-${(shown ?? monthOf(todayLocal())).slice(5)}`);
          window.scrollTo(0, 0);
          element.querySelector('h1').focus({ preventScroll: true });
        },
      });
    });
    return list;
  }

  function yearContent(data, year, today) {
    const { months, paid, left, paidMonths, average, missing, count } = yearPayments(data.items, year);
    const years = yearList(data, year, today, count > 0);
    if (count === 0) return [h('p', { class: 'none' }, `이 해의 지출 기록이 없습니다.${year <= today.slice(0, 4) ? ' 낸 것이 있으면 납부 대상 관리의 지난 납부 넣기로 넣으세요.' : ''}`), years.element];
    const filled = months.filter((month) => month.paid + month.left > 0).reverse();
    // 종류별과 분류별을 바꾸면 막대의 색도 따라 바뀐다. 고른 달은 그대로 둔다.
    const chart = h('div');
    let picked = null;
    function drawChart() {
      const split = yearSplit(data, year, today, rankView.by);
      chart.replaceChildren(...yearChart(split.months, { split, picked, onPick: (index) => { picked = index; }, below: monthBelow(split, today, compareView, { onFill: actions.payees }) }).filter(Boolean));
    }
    if (filled.length > 0) drawChart();
    return [
      h('section', { class: 'sheet pay-year', 'aria-label': '합계' },
        h('p', {}, year === today.slice(0, 4) ? '올해 지출 금액' : '지출 금액'),
        h('p', { class: 'pay-total' }, formatMoney(paid)),
        paidMonths > 1 ? h('p', {}, `월평균 지출 금액 ${formatMoney(average)} (지출한 ${paidMonths}개월 기준)`) : null,
        left > 0 ? h('p', {}, `납부할 금액 ${formatMoney(left)}`) : null,
        missingNote(missing),
        filled.length > 0 ? chart : null),
      years.element,
      rankSection(data, year, today, rankView, { onOpen: (rank) => openRank(year, rank), onFill: actions.payees, onMode: () => { drawChart(); years.draw(); } }),
      filled.length > 0 ? h('div', { class: 'group sheet' }, monthFold.fold('months',
        [iconBadge('calendar', 'payment'), foldText('달마다', foldLine(`기록이 있는 ${filled.length}개월의 금액`))],
        h('div', { class: 'fold-box' }, filled.map((month) => button([
          h('span', { class: 'row-text' },
            h('span', { class: 'pay-line' }, h('strong', {}, `${Number(month.month.slice(5))}월`), h('strong', { class: 'pay-amount' }, formatMoney(month.paid))),
            month.left > 0 ? h('span', { class: 'row-note' }, `납부할 금액 ${formatMoney(month.left)}`) : null),
          icon('next', 'row-mark')], () => {
          byYear = false;
          move(month.month);
          window.scrollTo(0, 0);
          element.querySelector('h1').focus({ preventScroll: true });
        }, { class: 'row' }))), { level: 'h2' })) : null,
    ];
  }

  function refresh() {
    const today = todayLocal();
    const current = monthOf(today);
    const month = shown ?? current;
    const year = month.slice(0, 4);
    const header = [
      h('header', { class: 'page-head' }, h('h1', { tabindex: '-1' }, '지출')),
      h('div', { class: 'choices pay-modes', role: 'group', 'aria-label': '기간' },
        button('월별', () => setMode(false), { 'aria-pressed': String(!byYear) }), button('연별', () => setMode(true), { 'aria-pressed': String(byYear) })),
    ];
    const result = load();
    if (!result.ok) {
      element.replaceChildren(...header, storageProblem(result, actions));
      return;
    }
    const step = (direction, content) => {
      const target = addMonths(`${month}-01`, byYear ? direction * 12 : direction);
      const name = `${direction < 0 ? '이전' : '다음'} ${byYear ? '해' : '달'}`;
      return button(content, () => {
        move(monthOf(target));
        element.querySelector(`[aria-label="${name}"]`)?.focus();
      }, { 'aria-label': name, disabled: target === null });
    };
    const isCurrent = byYear ? year === current.slice(0, 4) : month === current;
    const details = byYear ? yearContent(result.data, year, today) : monthContent(result.data, month, today);
    element.replaceChildren(...header,
      h('div', { class: 'month-steps' }, step(-1, [icon('next', 'back'), '이전']), h('h2', { role: 'status' }, formatPeriod(byYear ? year : month)), step(1, ['다음', icon('next')])),
      ...[
        isCurrent ? null : button(byYear ? '올해로' : '이번 달로', () => move(current), { class: 'month-now' }),
        ...details.splice(0, byYear ? 2 : 1),
        button('납부 대상 관리', actions.payees, { class: 'month-now' }),
        ...details,
        h('p', { class: 'hint' }, '납부는 납부기한이 있는 달로, 병원비는 다녀온 달로 셉니다.'),
      ].filter(Boolean));
  }

  return { element, refresh, reset() { shown = null; byYear = false; monthFold.reset(); rankView = { by: 'kind', all: false }; compareView = { mode: 'none' }; yearOpen = false; yearView = { all: false }; } };
}
