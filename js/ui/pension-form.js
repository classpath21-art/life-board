// 연금의 입력칸. 꼭 필요한 것만 펼쳐 두고 나머지는 '더 적기'에 접어 둔다.

import { PENSION_CYCLES, isMonth } from '../rules/items.js';
import { todayLocal } from '../rules/dates.js';
import { nextPendingMonth, parsePensionForm, payDate, remainingCount } from '../rules/pensions.js';
import { h } from './dom.js';
import { createEntryForm } from './entry-form.js';
import { createChoiceField, createField, monthInput, moneyInput, textInput } from './field.js';
import { HOLIDAY_RULE_LABEL, PENSION_GROUPS, PENSION_KIND_LABEL, formatDate, formatPensionCycle, groupDigits } from './format.js';

const LOOK_AHEAD = 24; // 쉬는 날을 피하는 보기를 찾을 횟수

export function createPensionForm({ loadData, previous = null, ...options }) {
  const shownMonth = previous && (nextPendingMonth(loadData(), previous) ?? previous.startMonth);
  const fields = {
    kind: createField('pension-kind', '연금 종류', h('select', {}, h('option', { value: '' }, '종류를 골라 주세요'),
      PENSION_GROUPS.map(([label, kinds]) => h('optgroup', { label }, kinds.map((kind) => h('option', { value: kind }, PENSION_KIND_LABEL[kind]))))), 'list'),
    name: createField('pension-name', '연금 이름', textInput(), 'note'),
    company: createField('pension-company', '주는 회사나 기관 (선택)', textInput(), 'bank'),
    payDay: createField('pension-payDay', '기본 지급일', h('select', {}, h('option', { value: '' }, '날짜를 골라 주세요'),
      Array.from({ length: 31 }, (_, index) => h('option', { value: String(index + 1) }, index === 30 ? '말일' : `${index + 1}일`))), 'calendar'),
    cycle: createField('pension-cycle', '받는 주기', h('select', {}, PENSION_CYCLES.map((cycle) => h('option', { value: String(cycle) }, formatPensionCycle(cycle)))), 'repeat'),
    holidayRule: createChoiceField('pension-holiday', '지급일이 쉬는 날이면', Object.entries(HOLIDAY_RULE_LABEL), 'clock'),
    startMonth: createField('pension-startMonth', '다음에 받을 달', monthInput(), 'calendar'),
    amount: createField('pension-amount', '예상 입금액 (원, 선택)', moneyInput(), 'card'),
    bank: createField('pension-bank', '받는 은행 (선택)', textInput(), 'bank'),
    period: createChoiceField('pension-period', '받는 기간', [['life', '평생'], ['fixed', '정한 기간']], 'clock'),
    endMonth: createField('pension-endMonth', '마지막으로 받는 달', monthInput(), 'calendar'),
    phone: createField('pension-phone', '회사 연락처 (선택)', textInput({ type: 'tel' }), 'phone'),
    guaranteeMonth: createField('pension-guaranteeMonth', '보증 기간이 끝나는 달 (선택)', monthInput(), 'calendar'),
    memo: createField('pension-memo', '메모 (선택)', h('textarea', { rows: '2' }), 'note'),
  };
  const hint = (name, text) => fields[name].element.append(h('p', { class: 'hint' }, text));
  hint('name', '예: 가입한 상품 이름, 내 국민연금');
  hint('company', '계좌번호나 증권번호는 적지 마세요. 백업 파일은 암호화되지 않습니다.');
  hint('holidayRule', '상품마다 다릅니다. 모르면 그대로 두고, 통장에 들어온 날을 본 뒤 고치세요.');
  hint('startMonth', previous
    ? '주기를 바꾸면 이 달부터 새 주기로 셉니다. 지난 기록은 그대로입니다.'
    : '지난 입금도 넣으려면 그때의 달을 고르세요. 달마다 하나씩 확인하면 됩니다.');
  hint('amount', '세금을 떼고 통장에 들어오는 금액입니다.');
  hint('guaranteeMonth', '평생 받는 연금에서, 일찍 사망해도 가족이 이어 받는 기간입니다. 증권에서 확인하세요.');

  const filled = previous && {
    ...previous, payDay: String(previous.payDay), cycle: String(previous.cycle), startMonth: shownMonth, amount: groupDigits(previous.amount ?? ''),
    period: previous.endMonth === null ? 'life' : 'fixed',
  };
  if (!previous) {
    fields.holidayRule.control.value = 'same';
    fields.period.control.value = 'life';
    fields.startMonth.control.value = todayLocal().slice(0, 7);
  }

  const form = createEntryForm({
    ...options, previous: filled, fields,
    checkbox: { name: 'sensitive', input: h('input', { type: 'checkbox', id: 'pension-sensitive' }), label: '이 연금을 현황판에서 이름 숨기기' },
    parse: (values) => parsePensionForm(values, previous, shownMonth), addLabel: '연금 추가',
  });

  // 덜 쓰는 칸은 접어 둔다. 이미 적은 것이 있으면 펼친다.
  const folded = [fields.phone.element, fields.guaranteeMonth.element, fields.memo.element, form.querySelector('label.check')];
  const more = h('details', { class: 'more-fields', open: Boolean(previous && (previous.phone || previous.guaranteeMonth || previous.memo || previous.sensitive)) },
    h('summary', {}, '더 적기: 연락처, 보증 기간, 메모, 이름 숨기기'));
  fields.endMonth.element.after(more);
  more.append(...folded);
  form.addEventListener('submit', () => {
    const wrong = form.querySelector('[aria-invalid]');
    if (!wrong || !more.contains(wrong)) return;
    more.open = true;
    wrong.focus();
  });

  const preview = h('p', { class: 'preview', role: 'status' });
  fields.startMonth.element.after(preview);
  function update() {
    const value = (name) => fields[name].control.value;
    const today = todayLocal();
    fields.endMonth.element.hidden = value('period') !== 'fixed';
    preview.hidden = !value('payDay') || !isMonth(value('startMonth'));
    if (preview.hidden) return;
    const draft = {
      id: previous?.id ?? '', payDay: Number(value('payDay')), holidayRule: value('holidayRule'), startMonth: value('startMonth'), cycle: Number(value('cycle')),
      endMonth: value('period') === 'fixed' && isMonth(value('endMonth')) ? value('endMonth') : null,
    };
    const lines = [`다음 입금 예정일: ${formatDate(payDate(draft, draft.startMonth).date, today)}`];
    // 쉬는 날을 피해 옮겨지는 첫 번째 달을 보기로 든다.
    const probe = { ...loadData(), deposits: [] };
    let month = draft.startMonth;
    for (let index = 0; index < LOOK_AHEAD && month !== null; index += 1) {
      const { base, date } = payDate(draft, month);
      if (base !== date) {
        lines.push(`쉬는 날이면: ${formatDate(base, today)} → ${formatDate(date, today)}`);
        break;
      }
      probe.deposits.push({ pensionId: draft.id, month });
      month = nextPendingMonth(probe, { ...draft, endMonth: null });
    }
    if (draft.endMonth !== null) lines.push(`앞으로 ${remainingCount(loadData(), draft)}번 받습니다.`);
    preview.replaceChildren(...lines.flatMap((line, index) => (index === 0 ? [line] : [h('br'), line])));
  }
  // 국민연금은 25일에 주고, 쉬는 날이면 앞당긴다.
  fields.kind.control.addEventListener('change', () => {
    if (fields.kind.control.value !== 'national' || fields.payDay.control.value) return;
    fields.payDay.control.value = '25';
    fields.holidayRule.control.value = 'before';
  });
  form.addEventListener('input', update);
  form.addEventListener('change', update);
  form.addEventListener('click', update);
  update();
  return form;
}
