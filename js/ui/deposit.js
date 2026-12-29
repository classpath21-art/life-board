// 입금 확인: 확인 창, 현황판의 카드와 한 줄. 연금 화면과 현황판이 함께 쓴다.

import { classifyDueDate, todayLocal } from '../rules/dates.js';
import { findDeposit, nextPendingMonth, parseDepositForm, previousDeposit } from '../rules/pensions.js';
import { open } from './dialogs.js';
import { button, h, labeled } from './dom.js';
import { createField, dateInput, moneyInput, showErrors, textInput } from './field.js';
import { formatDate, formatMoney, formatRelative, groupDigits } from './format.js';
import { icon } from './icon.js';
import { completeButton, kindBadge } from './kind.js';

const STATE_LABEL = { planned: '입금 예정', today: '오늘 입금', check: '입금 확인 필요', done: '입금됨', skipped: '건너뜀' };
const CHANGE_MARK = { more: '▲', less: '▼' };

export const pensionTitle = ({ pension }) => (pension.sensitive ? '연금 (이름 숨김)' : pension.name);
export const depositAmount = ({ state, amount }) => {
  if (state === 'skipped') return '건너뜀';
  return amount === null ? '금액 미입력' : formatMoney(amount);
};
/** 달의 이름. 올해가 아니면 연도를 붙인다. */
export const portion = (month, today) => `${month.slice(0, 4) === today.slice(0, 4) ? '' : `${Number(month.slice(0, 4))}년 `}${Number(month.slice(5))}월분`;
export const depositTag = ({ state }) => h('span', { class: `tag tag-${state === 'planned' ? 'pension' : state}` }, STATE_LABEL[state]);

export const recordTag = ({ skipped }) => depositTag({ state: skipped ? 'skipped' : 'done' });

/** 쉬는 날이라 옮겨졌으면 그 까닭. 아니면 null. */
export function movedText({ base, date }, today) {
  if (base === null || base === date) return null;
  return `기본 지급일 ${formatDate(base, today)}이 쉬는 날이라 ${date < base ? '앞당겨집니다' : '미뤄집니다'}`;
}

export const changeText = ({ state, change }) => `${CHANGE_MARK[state]} ${formatMoney(change)}`;

/** 받는 돈이라 늘고 주는 것에 빨강과 파랑을 쓰지 않는다. */
export const changeMark = (entry) => h('strong', { class: 'pay-amount' }, changeText(entry));

/** 입금을 적을 연금을 고르는 창. 고르면 { pensionId, month }, 새로 추가하려면 'add', 그만두면 null이다. */
export function askPension(data) {
  const today = todayLocal();
  const entries = data.pensions.toSorted((a, b) => a.name.localeCompare(b.name, 'ko')).map((pension) => {
    const month = nextPendingMonth(data, pension);
    return month === null ? { pension, month } : findDeposit(data, pension.id, month, today);
  });
  return open('어느 연금의 입금인가요?', (close) => h('div', {},
    h('div', { class: 'pension-pick' }, entries.map((entry) => button([kindBadge('pension'), h('span', { class: 'row-text' },
      h('strong', {}, pensionTitle(entry)),
      h('span', { class: 'row-note' }, entry.month === null ? '모두 받음' : `${portion(entry.month, today)} ${STATE_LABEL[entry.state]} · ${depositAmount(entry)}`)),
    icon('next', 'row-mark')], () => close({ pensionId: entry.pension.id, month: entry.month }), { class: 'row', disabled: entry.month === null }))),
    h('p', { class: 'hint' }, '지난 입금은 연금 관리의 지난 입금 넣기에서 한꺼번에 넣을 수 있습니다.'),
    h('div', { class: 'form-actions' }, button('새 연금 추가', () => close('add')), button('닫기', () => close(null)))));
}

/** 현황판의 카드. */
export function depositCard(entry, today, actions, { inFold = false } = {}) {
  const title = pensionTitle(entry);
  const { pension } = entry;
  return h('li', { class: `card kind-pension ${classifyDueDate(entry.date, today)}` },
    h('div', { class: 'card-main' },
      h('p', { class: 'card-meta' }, entry.state === 'today' && !inFold ? null : h('span', { class: 'badge' }, formatRelative(entry.date, today)), inFold ? null : depositTag(entry)),
      h('h3', { class: 'card-title' }, inFold ? null : kindBadge('pension'), h('span', {}, title)),
      pension.sensitive || !pension.company ? null : h('p', {}, pension.company),
      h('p', {}, labeled('입금 예정일', h('span', { class: 'keep' }, formatDate(entry.date, inFold ? entry.date : today)))),
      h('p', { class: 'card-detail' }, depositAmount(entry)),
      entry.more > 0 ? h('p', { class: 'row-note' }, `확인할 입금이 ${entry.more}건 더 있습니다.`) : null),
    completeButton('입금 확인', 'pension', () => actions.openDeposit(pension.id, entry.month), { 'aria-label': `${title} 입금 확인` }));
}

/**
 * 입금을 확인하거나 확인한 것을 고치는 창. onSave(fields, keepAmount)는 저장 결과를 돌려준다.
 * 답은 'saved', 'skip', 'cancel'(확인이나 건너뛰기 취소), 'edit'(연금 정보 고치기), 그만두면 null이다.
 */
export function askDeposit(entry, data, onSave) {
  const today = todayLocal();
  const { pension, record, month } = entry;
  const hidden = pension.sensitive;
  const title = hidden ? '입금 확인' : `${pension.name} 입금 확인`;
  const about = [
    h('p', {}, `${portion(month, today)} · 예정일 ${formatDate(entry.date, today)}`),
    movedText(entry, today) ? h('p', { class: 'hint' }, movedText(entry, today)) : null,
  ];
  if (record?.skipped) {
    return open(title, (close) => h('div', {}, about, h('p', {}, '이번 입금을 건너뛰었습니다.'), h('div', { class: 'form-actions' },
      button('건너뛰기 취소', () => close('cancel'), { class: 'wide' }), button('닫기', () => close(null), { class: 'wide', autofocus: true }))));
  }

  const fields = {
    receivedDate: createField('deposit-date', '실제 입금일', dateInput(), 'calendar'),
    amount: createField('deposit-amount', '실제 입금액 (원)', moneyInput(), 'card'),
    bank: createField('deposit-bank', '받은 은행 (선택)', textInput(), 'bank'),
    memo: createField('deposit-memo', '이번 입금의 메모 (선택)', h('textarea', { rows: '1', class: 'short' }), 'note'),
  };
  const values = record ?? { receivedDate: entry.date < today ? entry.date : today, amount: entry.amount, bank: pension.bank, memo: '' };
  fields.receivedDate.control.value = values.receivedDate;
  fields.amount.control.value = groupDigits(values.amount ?? '');
  fields.bank.control.value = values.bank ?? '';
  fields.memo.control.value = values.memo;

  // 금액을 적는 동안 지난번과의 차이와, 다음에도 이 금액으로 볼지를 보여준다.
  const last = previousDeposit(data, pension.id, month);
  const change = h('p', { class: 'hint', role: 'status' });
  const keep = h('input', { type: 'checkbox', id: 'deposit-keep', checked: record === null });
  const keepLine = h('label', { class: 'check' }, keep, h('span', {}, '다음부터 이 금액으로 예상하기'));
  const read = () => parseDepositForm(Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, field.control.value])), today);
  function update() {
    const digits = fields.amount.control.value.replace(/\D/g, '');
    const amount = digits === '' ? null : Number(digits);
    keepLine.hidden = amount === null || amount === pension.amount;
    if (!last) change.textContent = '세금을 떼고 통장에 들어온 금액을 적으세요.';
    else if (amount === null || amount === last.amount) change.textContent = `지난번(${portion(last.month, today)}): ${formatMoney(last.amount)}`;
    else {
      const more = amount > last.amount;
      change.textContent = `지난번(${portion(last.month, today)}) ${formatMoney(last.amount)}보다 ${more ? '▲' : '▼'} ${formatMoney(Math.abs(amount - last.amount))}`;
    }
  }
  fields.amount.control.addEventListener('input', update);
  fields.amount.element.append(change, keepLine);
  update();

  const formError = h('p', { class: 'field-error', role: 'alert', hidden: true });
  return open(title, (close) => h('form', {
    novalidate: true,
    onsubmit: (event) => {
      event.preventDefault();
      formError.hidden = true;
      const parsed = read();
      showErrors(fields, parsed.ok ? {} : parsed.errors);
      if (!parsed.ok) return;
      const result = onSave(parsed.fields, !keepLine.hidden && keep.checked);
      if (result.ok) {
        close('saved');
        return;
      }
      formError.textContent = `${result.error.message} 입력한 내용은 남아 있습니다.`;
      formError.hidden = false;
    },
  }, about, Object.values(fields).map((field) => field.element), formError,
  h('div', { class: 'form-actions' },
    h('button', { type: 'submit', class: 'primary wide' }, record ? '수정 저장' : '입금 확인'),
    record ? button('입금 확인 취소', () => close('cancel')) : button('이번은 건너뛰기', () => close('skip')),
    button('연금 정보 고치기', () => close('edit')),
    button('닫기', () => close(null), { class: 'wide' }))));
}
