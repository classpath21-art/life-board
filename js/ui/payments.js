// 월별·연별 납부 화면. 납부기한이 있는 달로 모아 남은 돈과 낸 돈, 분류별 합계를 보여준다.

import { findEntry } from '../rules/catalog.js';
import { addMonths, todayLocal } from '../rules/dates.js';
import { isHidden, itemTitle } from '../rules/names.js';
import { monthOf, monthPayments } from '../rules/payments.js';
import { yearPayments } from '../rules/paystats.js';
import { statusTag } from './card.js';
import { button, h } from './dom.js';
import { METHOD_LABEL, formatAmount, formatDate, formatMoney, formatRelative } from './format.js';
import { icon } from './icon.js';
import { kindBadge } from './kind.js';
import { bar, categorySection, formatPeriod, yearChart } from './paystats.js';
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

const missingNote = (missing) => (missing > 0 ? h('p', {}, `금액을 적지 않은 ${missing}건은 0원으로 셌습니다.`) : null);

export function createPayments({ load, actions }) {
  let shown = null; // 보고 있는 달. null이면 이번 달이고, 달이 바뀌면 따라간다. 연별은 이 달의 해를 보여준다.
  let byYear = false;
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

  function monthContent(data, month, today) {
    const current = monthOf(today);
    const { groups, paid, left, missing, earlier, earlierTotal } = monthPayments(data.items, month, today);
    const rows = (items) => h('div', { class: 'sheet' }, items.map((item) => paymentRow(item, data, today, actions)));
    const sections = GROUPS.filter(([key]) => groups[key].length > 0).map(([key, title]) => h('section', { class: 'group' },
      h('h2', { class: 'section-title' }, `${title} ${groups[key].length}건`), rows(groups[key])));
    return [
      h('section', { class: 'hero pay-hero', 'aria-label': '합계' }, h('div', {},
        h('p', {}, month === current ? '이번 달 남은 돈' : '남은 돈'),
        h('p', { class: 'pay-total' }, formatMoney(left)),
        bar(paid, paid + left),
        h('p', {}, `낸 돈 ${formatMoney(paid)} · 모두 ${formatMoney(paid + left)}`),
        missingNote(missing))),
      month === current && earlier.length > 0 ? h('section', { class: 'group' },
        h('h2', { class: 'section-title overdue' }, `앞선 달에 내지 않은 납부 ${earlier.length}건`),
        h('p', { class: 'hint group-note' }, `모두 ${formatMoney(earlierTotal)}. 위의 합계에는 없고, 현황판의 남은 납부액에는 들어 있습니다.`), rows(earlier)) : null,
      ...sections,
      sections.length === 0 ? h('p', { class: 'none' }, '이 달의 납부가 없습니다.') : null,
      categorySection(data, month, (category) => actions.payCategory(month, category)),
      month > current ? h('p', { class: 'hint' }, '계속 내는 납부는 앞의 납부를 완료하거나 건너뛰면 다음 것이 나옵니다.') : null,
    ];
  }

  function yearContent(data, year, today) {
    const { months, paid, left, paidMonths, average, missing, count } = yearPayments(data.items, year);
    if (count === 0) return [h('p', { class: 'none' }, '이 해의 납부가 없습니다.')];
    const filled = months.filter((month) => month.paid + month.left > 0).reverse();
    return [
      h('section', { class: 'sheet pay-year', 'aria-label': '합계' },
        h('p', {}, year === today.slice(0, 4) ? '올해 낸 돈' : '낸 돈'),
        h('p', { class: 'pay-total' }, formatMoney(paid)),
        paidMonths > 1 ? h('p', {}, `낸 달 ${paidMonths}개월의 한 달 평균 ${formatMoney(average)}`) : null,
        left > 0 ? h('p', {}, `아직 남은 돈 ${formatMoney(left)}`) : null,
        missingNote(missing),
        filled.length > 0 ? yearChart(months) : null,
        filled.length > 0 ? h('p', { class: 'pay-legend' }, h('span', { class: 'key-paid' }, '낸 돈'), left > 0 ? h('span', { class: 'key-left' }, '남은 돈') : null) : null),
      categorySection(data, year, (category) => actions.payCategory(year, category)),
      filled.length > 0 ? h('section', { class: 'group' },
        h('h2', { class: 'section-title' }, '달마다'),
        h('div', { class: 'sheet' }, filled.map((month) => button([
          h('span', { class: 'row-text' },
            h('span', { class: 'pay-line' }, h('strong', {}, `${Number(month.month.slice(5))}월`), h('strong', { class: 'pay-amount' }, formatMoney(month.paid))),
            month.left > 0 ? h('span', { class: 'row-note' }, `남은 돈 ${formatMoney(month.left)}`) : null),
          icon('next', 'row-mark')], () => {
          byYear = false;
          move(month.month);
          window.scrollTo(0, 0);
          element.querySelector('h1').focus({ preventScroll: true });
        }, { class: 'row' })))) : null,
    ];
  }

  function refresh() {
    const today = todayLocal();
    const current = monthOf(today);
    const month = shown ?? current;
    const year = month.slice(0, 4);
    const header = [
      h('header', { class: 'page-head' }, h('h1', { tabindex: '-1' }, '납부')),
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
    element.replaceChildren(...header,
      h('div', { class: 'month-steps' }, step(-1, [icon('next', 'back'), '이전']), h('h2', { role: 'status' }, formatPeriod(byYear ? year : month)), step(1, ['다음', icon('next')])),
      ...[
        isCurrent ? null : button(byYear ? '올해로' : '이번 달로', () => move(current), { class: 'month-now' }),
        ...(byYear ? yearContent(result.data, year, today) : monthContent(result.data, month, today)),
        h('p', { class: 'hint' }, '납부기한이 있는 달로 셉니다. 늦게 내도 기한의 달에 들어갑니다.'),
        button('납부 대상 관리', actions.payees, { class: 'month-now' }),
      ].filter(Boolean));
  }

  return { element, refresh, reset() { shown = null; byYear = false; } };
}
