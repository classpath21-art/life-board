// 연금의 기본 정보 입력칸: 상품, 받는 조건, 입금. 날짜와 보증 기간은 적는 동안 셈해 보여준다.

import { PENSION_CYCLES } from '../rules/items.js';
import { isValidDate, todayLocal } from '../rules/dates.js';
import { guaranteePeriod, nextPendingMonth, parsePensionForm, payDate, remainingCount } from '../rules/pensions.js';
import { h } from './dom.js';
import { createEntryForm } from './entry-form.js';
import { createChoiceField, createField, dateInput, monthInput, moneyInput, numberInput, textInput } from './field.js';
import { HOLIDAY_RULE_LABEL, PENSION_GROUPS, PENSION_KIND_LABEL, formatDate, formatGuarantee, formatPensionCycle, groupDigits } from './format.js';

const LOOK_AHEAD = 24; // 쉬는 날을 피하는 보기를 찾을 횟수

export function createPensionForm({ loadData, previous = null, ...options }) {
  const pendingMonth = previous && nextPendingMonth(loadData(), previous);
  const fields = {
    kind: createField('pension-kind', '연금 종류', h('select', {}, h('option', { value: '' }, '종류를 골라 주세요'),
      PENSION_GROUPS.map(([label, kinds]) => h('optgroup', { label }, kinds.map((kind) => h('option', { value: kind }, PENSION_KIND_LABEL[kind]))))), 'list'),
    name: createField('pension-name', '연금 이름', textInput(), 'note'),
    company: createField('pension-company', '주는 회사나 기관 (선택)', textInput(), 'bank'),
    phone: createField('pension-phone', '회사 전화번호 (선택)', textInput({ type: 'tel' }), 'phone'),
    startDate: createField('pension-startDate', '연금개시일', dateInput(), 'calendar'),
    payDay: createField('pension-payDay', '지급일', h('select', {}, h('option', { value: '' }, '고르기'),
      Array.from({ length: 31 }, (_, index) => h('option', { value: String(index + 1) }, index === 30 ? '말일' : `${index + 1}일`))), 'calendar'),
    cycle: createField('pension-cycle', '받는 주기', h('select', {}, PENSION_CYCLES.map((cycle) => h('option', { value: String(cycle) }, formatPensionCycle(cycle)))), 'repeat'),
    holidayRule: createChoiceField('pension-holiday', '지급일이 쉬는 날이면', Object.entries(HOLIDAY_RULE_LABEL), 'clock'),
    period: createChoiceField('pension-period', '받는 기간', [['life', '종신(평생)'], ['fixed', '정한 기간']], 'clock'),
    endMonth: createField('pension-endMonth', '마지막으로 받는 달', monthInput(), 'calendar'),
    guaranteeYears: createField('pension-guaranteeYears', '보증 기간 (년, 선택)', numberInput(), 'clock'),
    coverage: createField('pension-coverage', '보장 내용 (선택)', h('textarea', { rows: '3' }), 'note'),
    amount: createField('pension-amount', '예상 입금액 (원, 선택)', moneyInput(), 'card'),
    bank: createField('pension-bank', '받는 은행 (선택)', textInput(), 'bank'),
    memo: createField('pension-memo', '메모 (선택)', h('textarea', { rows: '2' }), 'note'),
  };
  const hint = (name, text) => fields[name].element.append(h('p', { class: 'hint' }, text));
  hint('name', '예: 가입한 상품 이름, 내 국민연금');
  hint('company', '계좌번호나 증권번호는 적지 마세요. 잠그지 않은 백업 파일은 누구나 열 수 있습니다.');
  hint('startDate', '연금을 받기 시작한 날입니다. 증권이나 지급 안내에서 확인하세요.');
  hint('holidayRule', '상품마다 다릅니다. 모르면 그대로 두고, 통장에 들어온 날을 본 뒤 고치세요.');
  hint('guaranteeYears', '일찍 사망해도 가족이 이어 받는 기간입니다. 10을 적으면 개시일부터 10년을 셉니다.');
  hint('coverage', '예: 사망하면 남은 보증 기간 동안 가족이 받음. 증권번호와 주민등록번호는 적지 마세요.');
  hint('amount', '세금을 떼고 통장에 들어오는 금액입니다.');

  const filled = previous && {
    ...previous, payDay: String(previous.payDay), cycle: String(previous.cycle), amount: groupDigits(previous.amount ?? ''), period: previous.endMonth === null ? 'life' : 'fixed',
  };
  if (!previous) {
    fields.holidayRule.control.value = 'same';
    fields.period.control.value = 'life';
  }

  const parse = (values) => parsePensionForm(values, todayLocal(), previous, pendingMonth);
  const form = createEntryForm({
    ...options, previous: filled, fields,
    checkbox: { name: 'sensitive', input: h('input', { type: 'checkbox', id: 'pension-sensitive' }), label: '이 연금을 현황판에서 이름 숨기기' },
    parse, addLabel: '연금 추가',
  });
  for (const [name, title] of [['kind', '상품'], ['startDate', '받는 조건'], ['amount', '입금']]) {
    fields[name].element.before(h('h2', { class: 'form-section' }, title));
  }
  const pair = h('div', { class: 'field-pair' });
  fields.payDay.element.before(pair);
  pair.append(fields.payDay.element, fields.cycle.element);

  const preview = h('p', { class: 'preview', role: 'status' });
  fields.guaranteeYears.element.after(preview);

  // 연금의 이름처럼 날짜와 상관없는 칸은 아직 비어 있어도 된다.
  function draftOf() {
    const values = Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, field.control.value]));
    const parsed = parse({ ...values, kind: 'other', name: '-', phone: '', amount: '', sensitive: false });
    return parsed.ok ? { id: previous?.id ?? '', ...parsed.fields } : null;
  }

  function update() {
    const today = todayLocal();
    fields.endMonth.element.hidden = fields.period.control.value !== 'fixed';
    const draft = draftOf();
    const data = loadData();
    let month = draft && nextPendingMonth(data, draft);
    preview.hidden = draft === null;
    if (draft === null) return;
    const guarantee = guaranteePeriod(draft, today);
    const lines = guarantee ? [`보증 기간: ${formatGuarantee(guarantee)}`] : [];
    lines.push(month === null ? '받을 입금이 남아 있지 않습니다.' : `다음 입금 예정일: ${formatDate(payDate(draft, month).date, today)}`);
    // 쉬는 날을 피해 옮겨지는 첫 번째 달을 보기로 든다.
    const probe = { ...data, deposits: [...data.deposits] };
    for (let index = 0; index < LOOK_AHEAD && month !== null; index += 1) {
      const { base, date } = payDate(draft, month);
      if (base !== date) {
        lines.push(`쉬는 날이면: ${formatDate(base, today)} → ${formatDate(date, today)}`);
        break;
      }
      probe.deposits.push({ pensionId: draft.id, month });
      month = nextPendingMonth(probe, { ...draft, endMonth: null });
    }
    if (draft.endMonth !== null) lines.push(`앞으로 ${remainingCount(data, draft)}번 받습니다.`);
    preview.replaceChildren(...lines.flatMap((line, index) => (index === 0 ? [line] : [h('br'), line])));
  }
  function fillPayDay(day) {
    fields.payDay.control.value = day;
    fields.payDay.setError(null);
  }
  // 국민연금은 25일에 주고, 쉬는 날이면 앞당긴다. 다른 연금은 개시일과 같은 날로 채워 둔다.
  fields.kind.control.addEventListener('change', () => {
    if (fields.kind.control.value !== 'national' || fields.payDay.control.value) return;
    fillPayDay('25');
    fields.holidayRule.control.value = 'before';
  });
  fields.startDate.control.addEventListener('change', () => {
    const date = fields.startDate.control.value;
    if (isValidDate(date) && !fields.payDay.control.value) fillPayDay(String(Number(date.slice(8))));
  });
  form.addEventListener('input', update);
  form.addEventListener('change', update);
  form.addEventListener('click', update);
  update();
  return form;
}
