// 지난 납부 넣기와 지난 입금 넣기 화면. 적은 금액은 해를 넘기거나 다른 화면을 보고 와도 저장할 때까지 남는다.

import { todayLocal } from '../rules/dates.js';
import { itemStatus } from '../rules/lists.js';
import { firstPastYear, pastDepositMonths } from '../rules/pastdeposits.js';
import { parsePastPayments, pastMonths } from '../rules/pastpayments.js';
import { statusTag } from './card.js';
import { recordTag } from './deposit.js';
import { button, h } from './dom.js';
import { moneyInput, numberInput } from './field.js';
import { formatAmount, formatMoney, groupDigits } from './format.js';
import { backTo, pageHead } from './heading.js';
import { icon } from './icon.js';

/**
 * words는 화면의 글, rowsOf(data, year, today)는 달마다의 { month, day, saved: 이미 있으면 보여줄 줄들 }, firstYear는 넣을 수 있는 가장 이른 해나 null,
 * usualAmount가 undefined가 아니면 빈 달을 같은 금액으로 채우는 칸을 두고 이 금액을 적어 둔다.
 */
function createPastScreen({ words, name, rowsOf, firstYear = null, usualAmount, loadData, onSave, onCancel }) {
  const drafts = new Map(); // 'YYYY-MM' → { month, day, amount }
  let year = todayLocal().slice(0, 4);
  let errors = {};
  const list = h('div', { class: 'sheet past-list' });
  const yearTitle = h('h2', { role: 'status' });
  const formError = h('p', { class: 'field-error', role: 'alert', hidden: true });
  const save = h('button', { type: 'submit', class: 'primary' });
  const steps = [[-1, '이전 해', [icon('next', 'back'), '이전']], [1, '다음 해', ['다음', icon('next')]]].map(([direction, label, content]) => ({
    direction, element: button(content, () => { year = shift(direction); render(); }, { 'aria-label': label }),
  }));

  const shift = (direction) => String(Number(year) + direction).padStart(4, '0');
  const filled = () => [...drafts.values()].filter(({ amount }) => amount.trim() !== '');

  function showCount() {
    const count = filled().length;
    save.textContent = count > 0 ? `${count}건 넣기` : '넣기';
  }

  const savedRow = ({ month, saved }) => h('div', { class: 'past-row' }, h('strong', {}, `${Number(month.slice(5))}월`),
    h('div', { class: 'past-saved' }, saved.map((line) => h('p', { class: 'pay-line' }, line))));

  function inputRow({ month, day }) {
    const label = `${Number(month.slice(5))}월`;
    const draft = drafts.get(month) ?? { month, day, amount: '' };
    const inputs = { day: numberInput(), amount: moneyInput() };
    const labels = { day: `${label} ${words.day}의 날`, amount: `${label}에 ${words.amount}` };
    const error = h('p', { class: 'field-error', id: `past-${month}-error` });
    function showError(found) {
      error.textContent = found ? `확인: ${Object.values(found).join(' ')}` : '';
      error.hidden = !found;
      for (const [key, input] of Object.entries(inputs)) {
        if (found?.[key]) input.setAttribute('aria-invalid', 'true');
        else input.removeAttribute('aria-invalid');
      }
    }
    for (const [key, input] of Object.entries(inputs)) {
      input.value = draft[key];
      input.setAttribute('aria-label', labels[key]);
      input.setAttribute('aria-describedby', error.id);
      input.setAttribute('enterkeyhint', 'next');
      input.addEventListener('input', () => {
        draft[key] = input.value;
        drafts.set(month, draft);
        delete errors[month];
        showError(null);
        formError.hidden = true;
        showCount();
      });
      // 자판의 다음을 누르면 저장하지 않고 다음 달의 금액으로 간다.
      input.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' || event.isComposing) return;
        event.preventDefault();
        const amounts = [...list.querySelectorAll('.past-amount input')];
        (key === 'day' ? inputs.amount : amounts[amounts.indexOf(input) + 1] ?? save).focus();
      });
    }
    inputs.day.setAttribute('maxlength', '2');
    showError(errors[month]);
    return h('div', { class: 'past-row' }, h('strong', {}, label),
      h('span', { class: 'field past-day' }, inputs.day, h('span', { 'aria-hidden': 'true' }, '일')),
      h('span', { class: 'field past-amount' }, inputs.amount, h('span', { 'aria-hidden': 'true' }, '원')), error);
  }

  function render() {
    const today = todayLocal();
    const data = loadData();
    yearTitle.textContent = `${Number(year)}년`;
    for (const { direction, element: step } of steps) step.disabled = shift(direction) > today.slice(0, 4) || Number(year) + direction < Number(firstYear ?? 1);
    const rows = rowsOf(data, year, today);
    list.replaceChildren(
      h('div', { class: 'past-row past-head', 'aria-hidden': 'true' }, h('span', {}, '달'), h('span', {}, words.day), h('span', {}, words.amount)),
      ...rows.map((row) => {
        if (row.saved.length === 0) return inputRow(row);
        drafts.delete(row.month); // 다른 화면에서 넣은 달은 두 번 넣지 않는다.
        return savedRow(row);
      }));
    if (rows.length === 0) list.replaceChildren(h('p', { class: 'none sheet-body' }, words.none));
    showCount();
  }

  // 보고 있는 해의 빈 달에 같은 금액을 적는다. 이미 적은 달은 그대로 둔다.
  function fill() {
    const amount = usual.value;
    if (amount.trim() === '') {
      usual.focus();
      return;
    }
    for (const { month, day, saved } of rowsOf(loadData(), year, todayLocal())) {
      const draft = drafts.get(month) ?? { month, day, amount: '' };
      if (saved.length === 0 && draft.amount.trim() === '') drafts.set(month, { ...draft, amount });
    }
    formError.hidden = true;
    render();
  }

  const usual = moneyInput();
  usual.id = 'past-usual';
  usual.value = groupDigits(usualAmount ?? '');
  usual.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    fill();
  });
  const fillBox = usualAmount === undefined ? null : h('div', { class: 'panel past-fill' },
    h('label', { for: usual.id }, '달마다 같은 금액이었으면'),
    h('div', { class: 'field' }, usual, button('빈 달 채우기', fill)));

  function showFormError(message) {
    formError.textContent = message;
    formError.hidden = false;
  }

  function submit(event) {
    event.preventDefault();
    formError.hidden = true;
    const parsed = parsePastPayments(filled(), todayLocal());
    errors = parsed.ok ? {} : parsed.errors;
    if (!parsed.ok) {
      const wrong = Object.keys(errors).sort();
      if (!wrong.some((month) => month.startsWith(year))) year = wrong[0].slice(0, 4);
      render();
      list.querySelector('[aria-invalid]')?.focus();
      return;
    }
    if (parsed.entries.length === 0) {
      showFormError('금액을 적은 달이 없습니다.');
      return;
    }
    const result = onSave(parsed.entries);
    if (result.ok) return;
    render();
    showFormError(`${result.error.message} 입력한 내용은 남아 있습니다.`);
  }

  const element = h('div', { class: 'narrow' },
    backTo(words.back, onCancel),
    pageHead(words.picture, words.title, h('p', {}, name)),
    h('p', { class: 'hint' }, words.hint),
    h('form', { novalidate: true, onsubmit: submit },
      h('div', { class: 'month-steps past-steps' }, steps[0].element, yearTitle, steps[1].element),
      fillBox, list, formError,
      h('div', { class: 'form-actions' }, save)));

  return { element, render };
}

/** payee는 납부 대상, loadData()는 지금 데이터, onSave(entries)는 저장 결과를 돌려준다. */
export function createPastPayments({ payee, ...options }) {
  return createPastScreen({
    ...options, name: payee.name,
    words: {
      picture: ['card', 'payment'], title: '지난 납부 넣기', back: '납부 대상 관리', day: '납부기한', amount: '낸 금액', none: '넣을 달이 없습니다.',
      hint: '낸 금액을 아는 달만 적으세요. 비운 달은 넣지 않습니다. 낸 날은 납부기한과 같게 넣고, 나중에 고칠 수 있습니다.',
    },
    rowsOf: (data, year, today) => pastMonths(data, payee.id, year, today).map(({ items, ...row }) => ({
      ...row, saved: items.map((item) => [statusTag(item, data, today), itemStatus(item, today) === 'skipped' ? null : h('span', {}, formatAmount(item, payee))]),
    })),
  });
}

/** pension은 연금. 나머지는 createPastPayments와 같다. */
export function createPastDeposits({ pension, ...options }) {
  return createPastScreen({
    ...options, name: pension.name, firstYear: firstPastYear(pension), usualAmount: pension.amount,
    words: {
      picture: ['bank', 'pension'], title: '지난 입금 넣기', back: '연금 관리', day: '입금일', amount: '받은 금액', none: '이 해에는 넣을 달이 없습니다.',
      hint: '받은 금액을 아는 달만 적으세요. 비운 달은 넣지 않습니다. 넣은 뒤에는 연금의 월별에서 고칠 수 있습니다.',
    },
    rowsOf: (data, year, today) => pastDepositMonths(data, pension.id, year, today).map(({ record, ...row }) => ({
      ...row, saved: record ? [[recordTag(record), record.skipped ? null : h('span', {}, record.amount === null ? '금액 미입력' : formatMoney(record.amount))]] : [],
    })),
  });
}
