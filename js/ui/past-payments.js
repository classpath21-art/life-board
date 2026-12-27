// 지난 납부 넣기 화면. 적은 금액은 해를 넘기거나 다른 화면을 보고 와도 저장할 때까지 남는다.

import { todayLocal } from '../rules/dates.js';
import { itemStatus } from '../rules/lists.js';
import { parsePastPayments, pastMonths } from '../rules/pastpayments.js';
import { statusTag } from './card.js';
import { button, h } from './dom.js';
import { moneyInput, numberInput } from './field.js';
import { formatAmount } from './format.js';
import { icon } from './icon.js';

/** payee는 납부 대상, loadData()는 지금 데이터, onSave(entries)는 저장 결과를 돌려준다. */
export function createPastPayments({ payee, loadData, onSave, onCancel }) {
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

  function savedRow({ month, items }, data, today) {
    return h('div', { class: 'past-row' }, h('strong', {}, `${Number(month.slice(5))}월`),
      h('div', { class: 'past-saved' }, items.map((item) => h('p', { class: 'pay-line' }, statusTag(item, data, today),
        itemStatus(item, today) === 'skipped' ? null : h('span', {}, formatAmount(item, payee))))));
  }

  function inputRow({ month, day }) {
    const name = `${Number(month.slice(5))}월`;
    const draft = drafts.get(month) ?? { month, day, amount: '' };
    const inputs = { day: numberInput(), amount: moneyInput() };
    const labels = { day: `${name} 납부기한의 날`, amount: `${name}에 낸 금액` };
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
    return h('div', { class: 'past-row' }, h('strong', {}, name),
      h('span', { class: 'field past-day' }, inputs.day, h('span', { 'aria-hidden': 'true' }, '일')),
      h('span', { class: 'field past-amount' }, inputs.amount, h('span', { 'aria-hidden': 'true' }, '원')), error);
  }

  function render() {
    const today = todayLocal();
    const data = loadData();
    yearTitle.textContent = `${Number(year)}년`;
    for (const { direction, element: step } of steps) step.disabled = shift(direction) > today.slice(0, 4) || Number(year) + direction < 1;
    list.replaceChildren(
      h('div', { class: 'past-row past-head', 'aria-hidden': 'true' }, h('span', {}, '달'), h('span', {}, '납부기한'), h('span', {}, '낸 금액')),
      ...pastMonths(data, payee.id, year, today).map((row) => {
        if (row.items.length === 0) return inputRow(row);
        drafts.delete(row.month); // 다른 화면에서 넣은 달은 두 번 넣지 않는다.
        return savedRow(row, data, today);
      }));
    showCount();
  }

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
    h('header', { class: 'page-head' }, h('h1', { tabindex: '-1' }, '지난 납부 넣기'), h('p', {}, payee.name)),
    h('p', { class: 'hint' }, '낸 금액을 아는 달만 적으세요. 비운 달은 넣지 않습니다. 낸 날은 납부기한과 같게 넣고, 나중에 고칠 수 있습니다.'),
    h('form', { novalidate: true, onsubmit: submit },
      h('div', { class: 'month-steps past-steps' }, steps[0].element, yearTitle, steps[1].element),
      list, formError,
      h('div', { class: 'form-actions' }, save, button('돌아가기', onCancel))));

  return { element, render };
}
