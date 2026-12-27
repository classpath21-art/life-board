// 고지서에서 복사한 글자로 금액과 납부기한 채우기. 붙여넣은 글자는 저장하지 않고, 고른 값만 칸에 넣는다.

import { readBill } from '../rules/bill.js';
import { todayLocal } from '../rules/dates.js';
import { button, h } from './dom.js';
import { createField } from './field.js';
import { formatFullDate, formatMoney } from './format.js';

const RECOMMENDED = 2;

/** onAmount(금액)과 onDate(날짜)는 고른 값을 칸에 넣는다. */
export function createBillPaste({ onAmount, onDate }) {
  const text = createField('bill-paste', '복사한 글자를 여기에 붙여넣으세요', h('textarea', { rows: '3', autocomplete: 'off' }));
  const status = h('p', { class: 'hint', role: 'status' });
  const results = h('div');
  const area = h('div', { class: 'paste', id: 'bill-paste-area', hidden: true },
    h('p', { class: 'hint' }, '고지서 사진을 갤러리에서 열고 텍스트 추출로 글자를 복사해 오세요. 문자나 전자 고지서는 글자를 바로 복사합니다. 붙여넣은 글자는 저장하지 않습니다.'),
    text.element, status, results);

  // 하나만 고르고, 고른 것을 다시 바꿀 수 있게 남겨 둔다.
  function choices(title, entries, describe, onPick) {
    if (entries.length === 0) return null;
    const buttons = entries.map((entry) => button([
      h('strong', {}, describe(entry)),
      h('span', {}, `${entry.label ?? '무엇인지 적혀 있지 않음'}${entry.score >= RECOMMENDED ? ' · 추천' : ''}`),
    ], () => {
      onPick(entry);
      buttons.forEach((element, index) => element.setAttribute('aria-pressed', String(entries[index] === entry)));
    }, { 'aria-pressed': 'false', class: 'bill-choice' }));
    return h('div', { class: 'bill-choices', role: 'group', 'aria-label': title }, h('p', { class: 'group-label' }, title), buttons);
  }

  function update() {
    const { amounts, dates } = readBill(text.control.value, todayLocal());
    const isEmpty = text.control.value.trim() === '';
    if (isEmpty) status.textContent = '';
    else if (amounts.length + dates.length === 0) status.textContent = '금액과 날짜를 찾지 못했습니다. 아래 칸에 직접 적어 주세요.';
    else status.textContent = '맞는 것을 누르면 칸에 들어갑니다. 고지서와 같은지 꼭 확인하세요.';
    results.replaceChildren(...[
      choices('금액', amounts, ({ amount }) => formatMoney(amount), ({ amount }) => onAmount(amount)),
      choices('납부기한', dates, ({ date }) => formatFullDate(date), ({ date }) => onDate(date)),
    ].filter(Boolean));
  }
  text.control.addEventListener('input', update);

  function toggle(shown) {
    area.hidden = !shown;
    toggleButton.textContent = shown ? '고지서 글자 닫기' : '고지서 글자로 채우기';
    toggleButton.setAttribute('aria-expanded', String(shown));
    if (shown) {
      text.control.focus();
      return;
    }
    text.control.value = '';
    update();
  }
  const toggleButton = button('고지서 글자로 채우기', () => toggle(area.hidden), { 'aria-expanded': 'false', 'aria-controls': area.id });
  return h('div', { class: 'bill-paste field' }, toggleButton, area);
}
