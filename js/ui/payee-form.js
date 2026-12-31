// 납부 대상과 납부 종류의 입력칸.

import { aliasText } from '../rules/aliases.js';
import { nextPayment, parsePayKindForm, parsePayeeForm } from '../rules/payees.js';
import { findEntry } from '../rules/catalog.js';
import { PAY_CATEGORIES } from '../rules/items.js';
import { ALIAS_LABEL, createAliasField } from './alias-field.js';
import { h } from './dom.js';
import { createEntryForm } from './entry-form.js';
import { addBeside, createChoiceField, createField, dateInput, moneyInput, numberInput, textInput } from './field.js';
import { CATEGORY_LABEL, CYCLE_HINT, CYCLE_LABEL, METHOD_LABEL, groupDigits } from './format.js';

// 분류로 묶은 종류. 종류 하나를 고르면 분류도 정해진다.
function fillKinds(select, payKinds) {
  const picked = select.value;
  select.replaceChildren(h('option', { value: '' }, '종류를 골라 주세요'),
    ...PAY_CATEGORIES.map((category) => h('optgroup', { label: CATEGORY_LABEL[category] },
      payKinds.filter((kind) => kind.category === category).map((kind) => h('option', { value: kind.id }, kind.name))))
      .filter((group) => group.children.length > 0));
  select.value = findEntry(payKinds, picked) ? picked : '';
}

/**
 * loadData()는 저장 데이터를, onAddKind()는 새로 추가한 종류나 null을 돌려준다.
 * withPayment가 false이면 다음 납부 칸을 뺀다. 납부를 등록하다 여는 창에서는 등록 화면에 그 칸이 있다.
 */
export function createPayeeForm({ loadData, onAddKind, withPayment = true, previous = null, ...options }) {
  const next = previous ? nextPayment(loadData().items, previous.id) : null;
  const fields = {
    name: createField('payee-name', '납부 이름', textInput(), 'card'),
    kindId: createField('payee-kind', '종류', h('select'), 'list'),
    organization: createField('payee-organization', '납부 기관 (선택)', textInput(), 'bank'),
    method: createChoiceField('payee-method', '내는 방법 (선택)', Object.entries(METHOD_LABEL), 'clock'),
    varies: createChoiceField('payee-varies', '금액', [['no', '매번 같음'], ['yes', '매번 다름']], 'card'),
    ...(withPayment ? {
      amount: createField('payee-amount', '다음에 낼 금액 (원, 선택)', moneyInput(), 'card'),
      dueDate: createField('payee-dueDate', next ? '다음 납부기한' : '다음 납부기한 (선택)', dateInput(), 'calendar'),
      repeat: createField('payee-repeat', '내는 주기', h('select', {},
        Object.entries(CYCLE_LABEL).map(([value, label]) => h('option', { value }, label))), 'repeat'),
      months: createField('payee-months', '몇 개월마다 내나요?', numberInput(), 'repeat'),
    } : {}),
    endDate: createField('payee-endDate', '납입 만기 (선택)', dateInput(), 'calendar'),
    memo: createField('payee-memo', '메모 (선택)', h('textarea', { rows: '2' }), 'note'),
    aliases: createAliasField('payee-aliases', '도시가스, 난방비'),
  };
  fields.name.element.append(h('p', { class: 'hint' }, '예: 우리 집 가스비, 내 휴대폰'));
  fields.organization.element.append(h('p', { class: 'hint' }, '계좌번호나 고객번호는 적지 마세요. 잠그지 않은 백업 파일은 누구나 열 수 있습니다.'));
  fields.endDate.element.append(h('p', { class: 'hint' }, '보험이나 대출처럼 납입이 모두 끝나는 날입니다. 이날 뒤로는 다음 납부를 만들지 않습니다.'));
  fillKinds(fields.kindId.control, loadData().payKinds);
  addBeside(fields.kindId, '종류', onAddKind, () => fillKinds(fields.kindId.control, loadData().payKinds));

  const filled = previous && {
    ...previous, aliases: aliasText(previous), varies: previous.varies ? 'yes' : 'no', amount: groupDigits(next?.amount ?? ''), dueDate: next?.dueDate ?? '',
    repeat: next?.repeat?.kind ?? (next ? 'none' : 'monthly'), months: next?.repeat?.months ?? '',
  };
  if (!previous) {
    fields.varies.control.value = 'no';
    if (withPayment) fields.repeat.control.value = 'monthly';
  }

  const form = createEntryForm({
    ...options, previous: filled, fields, more: { names: ['aliases'], summary: ALIAS_LABEL },
    checkbox: {
      name: 'sensitive', input: h('input', { type: 'checkbox', id: 'payee-sensitive' }),
      label: '이 납부를 현황판에서 이름 숨기기',
    },
    parse: (values) => parsePayeeForm(values, next !== null), addLabel: '납부 대상 추가',
  });
  if (withPayment) {
    fields.repeat.element.append(h('p', { class: 'hint' }, next
      ? '금액, 기한, 주기를 고치면 다음 납부부터 바뀝니다. 지난 기록은 그대로입니다.'
      : '납부기한을 넣으면 납부 일정도 함께 등록합니다.'), h('p', { class: 'hint' }, CYCLE_HINT));
    const update = () => { fields.months.element.hidden = fields.repeat.control.value !== 'everyNMonths'; };
    fields.repeat.control.addEventListener('change', update);
    update();
  }
  return form;
}

export function createPayKindForm(options) {
  const fields = {
    category: createField('pay-kind-category', '분류', h('select', {}, h('option', { value: '' }, '분류를 골라 주세요'),
      PAY_CATEGORIES.map((category) => h('option', { value: category }, CATEGORY_LABEL[category]))), 'list'),
    name: createField('pay-kind-name', '종류 이름', textInput(), 'card'),
  };
  fields.name.element.append(h('p', { class: 'hint' }, '예: 월세, 주차비'));
  return createEntryForm({ ...options, fields, parse: parsePayKindForm, addLabel: '종류 추가' });
}
