// 월별·연별 지출 화면. 납부와 의료비를 달로 모아 납부할 금액과 지출 금액, 분류별 합계를 보여준다.

import { findEntry } from '../rules/catalog.js';
import { visitDate } from '../rules/clinics.js';
import { addMonths, todayLocal } from '../rules/dates.js';
import { forecastMonth, nextMonthOf } from '../rules/forecast.js';
import { hasCost, visitCost } from '../rules/medical.js';
import { isHidden, itemTitle } from '../rules/names.js';
import { monthOf, monthPayments } from '../rules/payments.js';
import { paidBySeries, seriesOf, yearCompare, yearPayments, yearSplit, yearTotals } from '../rules/paystats.js';
import { statusTag } from './card.js';
import { amounts, button, h } from './dom.js';
import { foldGroup } from './fold.js';
import { METHOD_LABEL, formatAmount, formatDate, formatMoney, formatRelative, formatVisitCost } from './format.js';
import { menuHead } from './heading.js';
import { icon } from './icon.js';
import { ASK_LABEL, completeMark, kindBadge } from './kind.js';
import { changeLine, monthBelow, pairBars } from './pay-compare.js';
import { amountText, formatPeriod, monthList, partName, rankSection, stackBar, yearChart, yearRow, yearSection, withYear } from './paystats.js';
import { storageProblem } from './problem.js';
import { goTo, rowAction } from './row.js';

const FOLDS = [['planned', '납부 예정', 'clock'], ['done', '납부 완료', 'check'], ['skipped', '건너뜀', 'next']];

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
      h('span', { class: 'pay-line' }, statusTag(item, data, today), pending ? completeMark(ASK_LABEL.payment) : rowAction('수정')))],
  () => (pending ? actions.complete(item) : actions.edit(item.id)), { class: 'row' });
}

// 다녀온 방문. 누르면 수정 화면에서 병원비를 적는다.
function visitRow(visit, data, today, actions) {
  return button([kindBadge('visit'),
    h('span', { class: 'row-text' },
      h('span', { class: 'pay-line' }, h('strong', {}, isHidden(visit, data) ? '병원 (이름 숨김)' : itemTitle(visit, data)),
        hasCost(visit) ? h('strong', { class: 'pay-amount' }, formatMoney(visitCost(visit))) : null),
      h('span', { class: 'row-note' }, `다녀온 날 ${formatDate(visitDate(visit), today)}`),
      h('span', { class: 'pay-line' }, h('span', { class: 'row-note' }, formatVisitCost(visit)), rowAction(hasCost(visit) ? '수정' : '병원비 적기')))],
  () => actions.edit(visit.id), { class: 'row' });
}

// 접힌 줄에 쓰는 금액의 합계. 적지 않은 것이 있으면 건수를 덧붙인다.
function amountLine(amounts) {
  const missing = amounts.filter((amount) => amount === null).length;
  const sum = amounts.reduce((total, amount) => total + (amount ?? 0), 0);
  return [missing < amounts.length ? formatMoney(sum) : null, missing > 0 ? `금액 미입력 ${missing}건` : null].filter(Boolean).join(' · ');
}

const missingNote = (missing) => (missing > 0 ? h('p', {}, `금액을 적지 않은 ${missing}건은 0원으로 셌습니다.`) : null);

// '남은 돈'은 쓰고 남은 잔액으로 읽히므로 쓰지 않는다. 미납은 기한이 지났다는 뜻이라 지난달에만 쓴다.
function leftTitle(month, current) {
  if (month < current) return '미납 금액';
  return month === current ? '이번 달 납부 예정 금액' : '납부 예정 금액';
}

// 예정 금액을 무엇을 보고 정했는지. 숨긴 납부는 건수만 쓴다.
function basisText({ hidden, count, bases }, month) {
  const words = { entered: '등록한 금액', lastYear: `지난해 ${Number(month.slice(5))}월에 낸 금액`, last: '지난번에 낸 금액', none: '금액 미입력' };
  return [count > 1 || hidden ? `${count}건` : null, ...(hidden ? [] : bases.map((basis) => words[basis]))].filter(Boolean).join(' · ');
}

export function createPayments({ load, foldMemory, actions }) {
  let shown = null; // 보고 있는 달. null이면 이번 달이고, 달이 바뀌면 따라간다. 연별은 이 달의 해를 보여준다.
  let byYear = false;
  const folds = foldMemory.state('payments');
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

  // 예정, 완료, 건너뜀으로 묶는다. 이번 달과 지난달의 예정은 챙길 것이라 처음부터 펼쳐 둔다.
  const paymentFolds = (groups, data, today, { prefix, titles = {}, notes = {}, open = null }) => FOLDS.filter(([key]) => groups[key].length > 0)
    .map(([key, title, picture]) => foldGroup(folds, `${prefix}-${key}`, {
      picture, tone: 'payment', title: titles[key] ?? title, count: `${groups[key].length}건`, startsOpen: key === open,
      line: key === 'skipped' ? '내지 않고 넘긴 납부' : amountLine(groups[key].map(({ amount }) => amount)),
    }, notes[key] ? h('p', { class: 'hint' }, notes[key]) : null, h('div', { class: 'fold-box' }, groups[key].map((item) => paymentRow(item, data, today, actions)))));

  // 다음 달. 아직 등록되지 않은 납부까지 짐작한 예정과, 이미 등록된 납부를 보여준다. 첫 번째는 합계다.
  function nextContent(data, month, today) {
    const { total, count, missing, differs, kinds } = forecastMonth(data, month);
    const { groups, paid } = monthPayments(data.items, month, today);
    // 누르면 이번 달까지의 12개월을 연다. 지난해의 같은 달이 들어 있어 근거를 볼 수 있다.
    const kindRow = (entry) => {
      const content = [h('span', { class: 'row-text' },
        h('span', { class: 'pay-line' }, h('strong', {}, partName(entry)), h('strong', { class: 'pay-amount' }, formatMoney(entry.total))),
        h('span', { class: 'row-note' }, basisText(entry, month)))];
      return entry.kind ? button([...content, icon('next', 'row-mark')], () => actions.payTrend(monthOf(today), entry.kind.id), { class: 'row' }) : h('div', { class: 'row' }, content);
    };
    return [
      h('section', { class: 'hero pay-hero', 'aria-label': '합계' }, h('div', {},
        h('p', {}, '다음 달 납부 예정 금액'),
        h('p', { class: 'pay-total' }, count > 0 ? `약 ${formatMoney(total)}` : formatMoney(0)),
        h('p', {}, count > 0 ? `납부 ${count}건 · 병원비는 넣지 않음` : '다음 달에 낼 납부가 없습니다.'),
        paid > 0 ? h('p', {}, amounts(`미리 낸 금액 ${formatMoney(paid)}`)) : null,
        missingNote(missing))),
      kinds.length > 0 ? foldGroup(folds, 'next-kinds', { picture: 'list', tone: 'payment', title: '종류별 예정', count: `${kinds.length}개`, line: `약 ${formatMoney(total)}`, startsOpen: true },
        h('div', { class: 'fold-box' }, kinds.map(kindRow)),
        h('p', { class: 'hint' }, '아직 등록되지 않은 다음 납부도 내는 주기에 맞춰 넣었습니다. 실제 금액과 다를 수 있습니다.')) : null,
      ...paymentFolds(groups, data, today, { prefix: 'next', titles: { planned: '이미 등록된 납부' }, notes: { planned: differs ? '앞에 낸 금액을 옮겨 적은 것이라 위의 예정과 다를 수 있습니다.' : null } }),
    ];
  }

  // 첫 번째는 합계이고 나머지는 납부 대상 관리 버튼 아래에 보여줄 것이다. 연별은 모두 버튼 위에 둔다.
  function monthContent(data, month, today) {
    if (month === nextMonthOf(today)) return nextContent(data, month, today);
    const current = monthOf(today);
    const { groups, visits, paid, left, missing, earlier, earlierTotal } = monthPayments(data.items, month, today);
    const rows = (items) => h('div', { class: 'sheet' }, items.map((item) => paymentRow(item, data, today, actions)));
    const sections = paymentFolds(groups, data, today, { prefix: 'month', open: 'planned' });
    // 종류별과 분류별을 바꾸면 막대의 색도 따라 바뀐다.
    const paidBar = h('div');
    const drawBar = () => paidBar.replaceChildren(stackBar(paidBySeries(data, month, seriesOf(data, month.slice(0, 4), today, rankView.by), rankView.by), paid + left));
    drawBar();
    return [
      h('section', { class: 'hero pay-hero', 'aria-label': '합계' }, h('div', {},
        h('p', {}, leftTitle(month, current)),
        h('p', { class: 'pay-total' }, formatMoney(left)),
        paidBar,
        h('p', {}, amounts(`지출 금액 ${formatMoney(paid)} · 합계 ${formatMoney(paid + left)}`)),
        missingNote(missing))),
      month === current && earlier.length > 0 ? h('section', { class: 'group' },
        h('h2', { class: 'section-title overdue' }, `앞선 달에 내지 않은 납부 ${earlier.length}건`),
        h('p', { class: 'hint group-note' }, amounts(`모두 ${formatMoney(earlierTotal)}. 위의 합계에는 없고, 현황판의 확인할 일에 있습니다.`)), rows(earlier)) : null,
      // 기한이 지난 것은 놓치지 않게 접지 않는다.
      groups.check.length > 0 ? h('section', { class: 'group' },
        h('h2', { class: 'section-title overdue' }, `확인 필요 ${groups.check.length}건`), rows(groups.check)) : null,
      rankSection(folds, data, month, today, rankView, { onOpen: (rank) => openRank(month, rank), onFill: actions.payees, onMode: drawBar }),
      ...sections,
      visits.length > 0 ? foldGroup(folds, 'month-visits', { picture: 'hospital', tone: 'visit', title: '다녀온 병원', count: `${visits.length}건`, line: amountLine(visits.map((visit) => (hasCost(visit) ? visitCost(visit) : null))) },
        h('div', { class: 'fold-box' }, visits.map((visit) => visitRow(visit, data, today, actions)))) : null,
      groups.check.length + sections.length + visits.length === 0 ? h('p', { class: 'none' }, '이 달의 지출이 없습니다.') : null,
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
    const toggle = button([`${rankView.by === 'kind' ? '종류' : '분류'}마다 비교`, icon('down', 'fold-mark')], () => {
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
    const list = yearSection(folds, 'payment', years, year, yearView, (entry) => {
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
    const hasAmount = paid + left > 0;
    // 종류별과 분류별을 바꾸면 막대의 색도 따라 바뀐다. 고른 달은 그대로 둔다.
    const chart = h('div');
    let picked = null;
    function drawChart() {
      const split = yearSplit(data, year, today, rankView.by);
      chart.replaceChildren(...yearChart(split.months, { split, picked, onPick: (index) => { picked = index; }, below: monthBelow(split, today, compareView, { onFill: actions.payees }) }).filter(Boolean));
    }
    const monthArea = h('div');
    function drawMonths() {
      const slots = seriesOf(data, year, today, rankView.by);
      monthArea.replaceChildren(...[monthList(folds, months, {
        tone: 'payment', leftName: '납부할 금액', rowsOf: ({ month }) => paidBySeries(data, month, slots, rankView.by),
        onOpen: (month) => {
          byYear = false;
          move(month);
          window.scrollTo(0, 0);
          element.querySelector('h1').focus({ preventScroll: true });
        },
      })].filter(Boolean));
    }
    drawMonths();
    if (hasAmount) drawChart();
    return [
      h('section', { class: 'sheet pay-year', 'aria-label': '합계' },
        h('p', {}, year === today.slice(0, 4) ? '올해 지출 금액' : '지출 금액'),
        h('p', { class: 'pay-total' }, formatMoney(paid)),
        paidMonths > 1 ? h('p', {}, amounts(`월평균 지출 금액 ${formatMoney(average)} (지출한 ${paidMonths}개월 기준)`)) : null,
        left > 0 ? h('p', {}, amounts(`납부할 금액 ${formatMoney(left)}`)) : null,
        missingNote(missing),
        hasAmount ? chart : null),
      years.element,
      rankSection(folds, data, year, today, rankView, { onOpen: (rank) => openRank(year, rank), onFill: actions.payees, onMode: () => { drawChart(); years.draw(); drawMonths(); } }),
      monthArea,
    ];
  }

  function refresh() {
    const today = todayLocal();
    const current = monthOf(today);
    const month = shown ?? current;
    const year = month.slice(0, 4);
    const header = [
      menuHead('wallet', '지출'),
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
        ...details.splice(0, byYear ? details.length : 1),
        goTo('납부 대상 관리', actions.payees),
        ...details,
        h('p', { class: 'hint' }, '납부는 납부기한이 있는 달로, 병원비는 다녀온 달로 셉니다.'),
      ].filter(Boolean));
  }

  return { element, refresh, reset({ isYear = false, month = null } = {}) { shown = month; byYear = isYear; rankView = { by: 'kind', all: false }; compareView = { mode: 'none' }; yearOpen = false; yearView = { all: false }; } };
}
