// 등록과 수정 화면.

import { buildItem } from '../rules/changes.js';
import { nextDueDate } from '../rules/dates.js';
import { parseForm } from '../rules/form.js';
import { button, h } from './dom.js';
import { createField, dateInput, numberInput, showErrors, timeInput } from './field.js';
import { DUE_LABEL, REPEAT_LABEL, TYPE_LABEL, formatFullDate } from './format.js';

const TITLE_LABEL = { payment: '납부 이름', visit: '병원 또는 방문 이름', medicine: '약 이름' };
const TYPE_FIELDS = {
  payment: ['title', 'dueDate', 'amount', 'repeat', 'memo'],
  visit: ['title', 'dueDate', 'time', 'repeat', 'memo'],
  medicine: ['title', 'startDate', 'days', 'memo'],
};

/**
 * previous가 있으면 수정, 없으면 등록 화면이다.
 * onSave(fields)는 저장 결과를 돌려준다. 실패해도 입력한 내용은 그대로 남는다.
 */
export function createForm({ previous = null, onSave, onCancel, onDelete }) {
  let type = previous?.type ?? '';

  const typeRadios = Object.entries(TYPE_LABEL).map(([value, label]) => h('label', { class: 'type-choice' },
    h('input', { type: 'radio', name: 'type', value, onchange: () => { type = value; update(); } }),
    h('span', {}, label)));
  const typeArea = previous
    ? h('p', { class: 'fixed-type' }, `종류: ${TYPE_LABEL[type]}`)
    : h('fieldset', { class: 'types' }, h('legend', {}, '종류를 골라 주세요'), h('div', { class: 'type-choices' }, typeRadios));

  const fields = {
    title: createField('title', '이름', h('input', { type: 'text', autocomplete: 'off' })),
    dueDate: createField('dueDate', '기한', dateInput()),
    startDate: createField('startDate', '시작일', dateInput()),
    days: createField('days', '처방 일수', numberInput()),
    amount: createField('amount', '금액 (원, 선택)', numberInput()),
    time: createField('time', '시간 (선택)', timeInput()),
    repeat: createField('repeat', '반복', h('select', {},
      Object.entries(REPEAT_LABEL).map(([value, label]) => h('option', { value }, label)))),
    months: createField('months', '몇 개월마다 반복할까요?', numberInput()),
    memo: createField('memo', '메모 (선택)', h('textarea', { rows: '3' })),
  };
  const sensitive = h('input', { type: 'checkbox', id: 'sensitive' });
  const preview = h('p', { class: 'preview', role: 'status' });
  const formError = h('p', { class: 'field-error', role: 'alert', hidden: true });

  const details = h('div', { class: 'details' },
    ['title', 'dueDate', 'startDate', 'days', 'amount', 'time', 'repeat', 'months'].map((name) => fields[name].element),
    preview,
    h('label', { class: 'check' }, sensitive, h('span', {}, '현황판에서 이름 숨기기')),
    fields.memo.element,
    formError,
    h('div', { class: 'form-actions' },
      h('button', { type: 'submit', class: 'primary' }, previous ? '수정 저장' : '등록'),
      onCancel ? button('돌아가기', onCancel) : null,
      onDelete ? button('삭제', onDelete, { class: 'danger' }) : null));

  const form = h('form', { novalidate: true, oninput: () => update(), onsubmit: submit }, typeArea, details);

  function values() {
    const texts = Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, field.control.value]));
    return { ...texts, type, sensitive: sensitive.checked, timeIncomplete: fields.time.control.validity.badInput };
  }

  function previewText() {
    // 이름을 아직 쓰지 않았어도 날짜는 미리 보여준다.
    const parsed = parseForm({ ...values(), title: '-', amount: '', timeIncomplete: false });
    if (type === 'medicine') {
      return parsed.ok ? `소진일: ${formatFullDate(buildItem(parsed.fields).dueDate)}` : '시작일과 처방 일수를 넣으면 소진일을 보여 드립니다.';
    }
    if (fields.repeat.control.value === 'none') return '';
    if (!parsed.ok) return '날짜와 반복을 넣으면 다음 반복일을 보여 드립니다.';
    const item = buildItem(parsed.fields, previous);
    const next = nextDueDate(item.repeat, item.dueDate);
    return next ? `다음 반복일: ${formatFullDate(next)}` : '다음 반복일을 만들 수 없습니다. 날짜나 반복을 확인해 주세요.';
  }

  function update() {
    details.hidden = type === '';
    if (type === '') return;
    const visible = new Set(TYPE_FIELDS[type]);
    if (visible.has('repeat') && fields.repeat.control.value === 'everyNMonths') visible.add('months');
    for (const [name, field] of Object.entries(fields)) field.element.hidden = !visible.has(name);
    fields.title.label.textContent = TITLE_LABEL[type];
    fields.dueDate.label.textContent = DUE_LABEL[type];
    const text = previewText();
    if (preview.textContent !== text) preview.textContent = text;
    preview.hidden = text === '';
  }

  function submit(event) {
    event.preventDefault();
    formError.hidden = true;
    const parsed = parseForm(values());
    showErrors(fields, parsed.ok ? {} : parsed.errors);
    if (!parsed.ok) return;
    const result = onSave(parsed.fields);
    if (!result.ok) {
      formError.textContent = `${result.error.message} 입력한 내용은 남아 있습니다.`;
      formError.hidden = false;
    }
  }

  if (previous) {
    for (const name of ['title', 'dueDate', 'startDate', 'memo', 'time']) fields[name].control.value = previous[name] ?? '';
    fields.days.control.value = previous.days ?? '';
    fields.amount.control.value = previous.amount ?? '';
    fields.repeat.control.value = previous.repeat?.kind ?? 'none';
    fields.months.control.value = previous.repeat?.months ?? '';
    sensitive.checked = previous.sensitive;
  }
  update();

  return {
    element: h('div', { class: 'narrow' },
      h('header', { class: 'page-head' }, h('h1', { tabindex: '-1' }, previous ? '일정 수정' : '등록')), form),
  };
}
