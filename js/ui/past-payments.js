// 지난 납부 넣기와 지난 입금 넣기 화면. 복사한 내역을 붙여넣으면 달마다의 칸을 채운다. 적은 금액은 해를 넘기거나 다른 화면을 보고 와도 저장할 때까지 남는다.

import { createAsk } from '../paste/ask.js';
import { createPasteBox } from '../paste/box.js';
import { readRecords } from '../paste/records.js';
import { todayLocal } from '../rules/dates.js';
import { itemStatus } from '../rules/lists.js';
import { firstPastYear, pastDepositMonths } from '../rules/pastdeposits.js';
import { parsePastPayments, pastMonths, shareMonths } from '../rules/pastpayments.js';
import { statusTag } from './card.js';
import { recordTag } from './deposit.js';
import { button, h } from './dom.js';
import { moneyInput, numberInput } from './field.js';
import { formatAmount, formatDate, formatFullDate, formatMoney, formatMonth, groupDigits } from './format.js';
import { backTo, pageHead } from './heading.js';
import { icon } from './icon.js';

/**
 * words는 화면의 글, rowsOf(data, year, today)는 달마다의 { month, day, saved: 이미 있으면 보여줄 줄들 }, firstYear는 넣을 수 있는 가장 이른 해나 null,
 * usualAmount가 undefined가 아니면 빈 달을 같은 금액으로 채우는 칸을 두고 이 금액을 적어 둔다.
 */
function createPastScreen({ words, name, rowsOf, firstYear = null, usualAmount, loadData, onSave, onCancel }) {
  const drafts = new Map(); // 'YYYY-MM' → { month, day, amount, date: 붙여넣어 채웠으면 그 날 }
  let asks = []; // 붙여넣은 것 가운데 사용자가 정할 것
  let lastId = 0;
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
    const total = filled().reduce((sum, { amount }) => sum + (Number(amount.replace(/\D/g, '')) || 0), 0);
    save.textContent = count > 0 ? `${count}건 넣기${total > 0 ? ` · ${formatMoney(total)}` : ''}` : '넣기';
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
        delete draft.date; // 손으로 고친 달은 붙여넣은 것으로 바꾸지 않는다.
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
    return h('div', { class: 'past-row', 'data-month': month }, h('strong', {}, label),
      h('span', { class: 'field past-day' }, inputs.day, h('span', { 'aria-hidden': 'true' }, '일')),
      h('span', { class: 'field past-amount' }, inputs.amount, h('span', { 'aria-hidden': 'true' }, '원')), error);
  }

  const box = createPasteBox({ hint: words.paste, onText: take, parts: { h, button, icon } });
  const askList = h('ul', { class: 'panel visit-lines past-asks', hidden: true });
  const { question } = createAsk({
    rowsOf: () => asks, onSettle, word: words.word, parts: { h, button },
    format: { day: (date) => formatDate(date, todayLocal()), fullDate: formatFullDate, money: formatMoney, input: groupDigits },
  });

  // 줄은 records.js가 찾은 것이다. 연도나 금액을 정하면 그 달의 칸에 넣고, 같은 달에 또 있으면 다시 묻는다.
  function place(records) {
    const today = todayLocal();
    const data = loadData();
    const monthAsk = (month) => asks.find((row) => row.month === month);
    const shared = shareMonths(records, (month) => {
      const row = rowsOf(data, month.slice(0, 4), today).find((entry) => entry.month === month);
      const draft = drafts.get(month);
      return {
        isSaved: Boolean(row?.saved.length), isClosed: !row, date: draft?.date, ask: monthAsk(month)?.found ?? null,
        amount: draft && draft.amount.trim() !== '' ? Number(draft.amount.replace(/\D/g, '')) : null,
      };
    });
    for (const { date, amount } of shared.fills) drafts.set(date.slice(0, 7), { month: date.slice(0, 7), day: String(Number(date.slice(8))), amount: groupDigits(amount), date });
    for (const found of shared.asks) {
      const month = found[0].date.slice(0, 7);
      const days = found.map(({ date }) => `${Number(date.slice(8))}일`);
      asks = asks.filter((row) => row.month !== month);
      drafts.delete(month);
      lastId += 1;
      asks.push({
        id: lastId, month, found, date: found.at(-1).date, choices: found.map(({ amount }) => amount), labels: found.map(({ amount }, index) => `${days[index]} ${formatMoney(amount)}`),
        title: `${formatMonth(month)}에 ${words.word} 돈은 얼마인가요?`, why: `이 달에 ${found.length}건이 있습니다. 한 달에 하나만 넣습니다.`, skipLabel: '이 달은 빼기',
      });
    }
    asks.sort((a, b) => ((a.suggested ?? a.date) < (b.suggested ?? b.date) ? 1 : -1));
    return shared;
  }

  function onSettle(row, same, chosen) {
    const settled = same.filter((one) => !one.isSkipped && !one.choices);
    asks = asks.filter((one) => one.isSkipped === undefined && !settled.includes(one));
    for (const one of settled) {
      const amount = one.amount === '' || one.amount === null || one.amount === undefined ? null : Number(one.amount.replace(/\D/g, ''));
      // 한 달의 두 건 가운데 고른 것이면 고른 날을, 더했거나 직접 적으면 늦은 날을 쓴다.
      const date = one.found && chosen !== undefined ? one.found[chosen].date : one.date;
      if (amount === null) drafts.set(date.slice(0, 7), { month: date.slice(0, 7), day: String(Number(date.slice(8))), amount: '' });
      else place([{ date, amount }]);
    }
    year = (settled[0]?.date ?? row.date).slice(0, 4);
    box.tell('');
    formError.hidden = true;
    render();
    (askList.querySelector('button') ?? list.querySelector(`[data-month="${row.date.slice(0, 7)}"] .past-amount input`) ?? save).focus();
  }

  function take(copied) {
    const { rows: found, expected, found: count } = readRecords(copied, todayLocal(), { isIncome: words.isIncome });
    if (found.length === 0) {
      box.tell('날짜를 찾지 못했습니다. 날짜와 금액이 모두 들어가게 복사했는지 확인하거나, 아래에 직접 적어 주세요.');
      return false;
    }
    const doubtful = found.filter((row) => row.isDoubtful).length;
    const cancelled = found.filter((row) => row.isCancelled && !row.isDoubtful);
    const clear = found.filter((row) => !row.isDoubtful && !row.isCancelled);
    for (const row of clear.filter(({ suggested, choices }) => suggested || choices)) {
      if (asks.some((other) => other.date === row.date && !other.month)) continue;
      lastId += 1;
      asks.push({ ...row, id: lastId, amount: groupDigits(row.amount ?? '') });
    }
    const shared = place(clear.filter(({ suggested, choices }) => !suggested && !choices));
    const filledYears = [...new Set(shared.fills.map(({ date }) => date.slice(0, 4)))].sort().reverse();
    if (filledYears.length > 0 && !filledYears.includes(year)) year = filledYears[0];
    box.tell([
      shared.fills.length > 0 ? `${shared.fills.length}달을 채웠습니다.${filledYears.length > 1 ? ` ${filledYears.map((one) => `${Number(one)}년 ${shared.fills.filter(({ date }) => date.startsWith(one)).length}달`).join(', ')}입니다.` : ''} 맞는지 보고 넣으세요.` : '새로 채운 달이 없습니다.',
      asks.length > 0 ? `아래에서 정해 주실 것이 ${asks.length}건 있습니다.` : null,
      found.some(({ noYear, suggested }) => noYear && !suggested) ? '연도가 적혀 있지 않은 것은 가장 가까운 지난날로 보았습니다.' : null,
      shared.saved > 0 ? `이미 있는 달의 ${shared.saved}건은 넣지 않습니다.` : null,
      shared.kept > 0 ? `직접 적어 둔 달의 ${shared.kept}건은 그대로 두었습니다.` : null,
      shared.repeated > 0 && shared.fills.length > 0 ? `앞에서 찾은 ${shared.repeated}건은 그대로입니다.` : null,
      shared.closed > 0 ? `넣을 수 없는 달의 ${shared.closed}건은 뺐습니다.` : null,
      shared.blank > 0 ? `금액을 확실히 알 수 없는 ${shared.blank}건은 비워 두었습니다.` : null,
      cancelled.length > 0 ? `취소가 섞인 ${cancelled.length}건은 넣지 않았습니다.` : null,
      doubtful > 0 ? `날짜를 믿기 어려운 ${doubtful}건은 넣지 않았습니다.` : null,
      expected !== null && expected !== count ? `내역은 ${expected}건인데 ${count}건을 찾았습니다. 빠진 것이 없는지 보세요.` : null,
    ].filter(Boolean).join(' '));
    errors = {};
    formError.hidden = true;
    render();
    return true;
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
    askList.hidden = asks.length === 0;
    askList.replaceChildren(...asks.map(question));
    box.setUsed(drafts.size > 0 || asks.length > 0);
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
    // 정하지 않은 것을 말없이 빼지 않는다.
    if (asks.length > 0) {
      showFormError('테두리가 있는 것을 먼저 정해 주세요.');
      askList.querySelector('button').focus();
      return;
    }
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
    h('form', { novalidate: true, onsubmit: submit },
      box.element, askList,
      h('p', { class: 'hint past-by-hand' }, words.hint),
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
      picture: ['card', 'payment'], title: '지난 납부 넣기', back: '납부 대상 관리', day: '납부기한', amount: '낸 금액', none: '넣을 달이 없습니다.', word: '낸', isIncome: false,
      hint: '직접 적을 때는 아는 달의 금액만 적으세요. 비운 달은 넣지 않습니다. 낸 날은 납부기한과 같게 넣고, 나중에 고칠 수 있습니다.',
      paste: '은행이나 카드의 내역에서 이 납부만 찾아 글자를 복사해 오면 달마다 채웁니다.',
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
      picture: ['bank', 'pension'], title: '지난 입금 넣기', back: '연금 관리', day: '입금일', amount: '받은 금액', none: '이 해에는 넣을 달이 없습니다.', word: '받은', isIncome: true,
      paste: '은행의 내역에서 이 연금만 찾아 글자를 복사해 오면 달마다 채웁니다.',
      hint: '직접 적을 때는 아는 달의 금액만 적으세요. 비운 달은 넣지 않습니다. 넣은 뒤에는 연금의 월별에서 고칠 수 있습니다.',
    },
    rowsOf: (data, year, today) => pastDepositMonths(data, pension.id, year, today).map(({ record, ...row }) => ({
      ...row, saved: record ? [[recordTag(record), record.skipped ? null : h('span', {}, record.amount === null ? '금액 미입력' : formatMoney(record.amount))]] : [],
    })),
  });
}
