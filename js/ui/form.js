// 등록과 수정 화면.

import { buildItem } from '../rules/changes.js';
import { nextDueDate } from '../rules/dates.js';
import { parseForm } from '../rules/form.js';
import { knownClinics, recentItems } from '../rules/lists.js';
import { button, h } from './dom.js';
import { createField, dateInput, numberInput, showErrors, timeInput } from './field.js';
import { DUE_LABEL, REPEAT_LABEL, TYPE_LABEL, formatFullDate } from './format.js';
import { createPeriod, medicinePreview } from './period.js';

const TITLE_LABEL = { payment: '납부 이름', visit: '병원 또는 방문 이름', medicine: '약 이름' };
const TYPE_FIELDS = {
  payment: ['title', 'dueDate', 'amount', 'repeat', 'memo'],
  visit: ['title', 'dueDate', 'time', 'repeat', 'memo'],
  medicine: ['title', 'clinic', 'startDate', 'memo'],
};

/**
 * previous가 있으면 수정, 없으면 등록 화면이다.
 * loadItems()는 최근 등록과 병원 목록에 쓸 일정을 돌려준다.
 * onSave(fields)와, 약을 이어서 등록하는 onSaveMore(fields)는 저장 결과를 돌려준다. 실패해도 입력한 내용은 그대로 남는다.
 */
export function createForm({ previous = null, loadItems, onSave, onSaveMore, onCancel, onDelete }) {
  let type = previous?.type ?? '';

  const typeRadios = Object.entries(TYPE_LABEL).map(([value, label]) => h('label', { class: 'type-choice' },
    h('input', { type: 'radio', name: 'type', value, onchange: () => { type = value; update(); refresh(); } }),
    h('span', {}, label)));
  const typeArea = previous
    ? h('p', { class: 'fixed-type' }, `종류: ${TYPE_LABEL[type]}`)
    : h('fieldset', { class: 'types' }, h('legend', {}, '종류를 골라 주세요'), h('div', { class: 'type-choices' }, typeRadios));

  const fields = {
    title: createField('title', '이름', h('input', { type: 'text', autocomplete: 'off' })),
    dueDate: createField('dueDate', '기한', dateInput()),
    clinic: createField('clinic', '처방 병원 (선택)', h('input', { type: 'text', autocomplete: 'off' })),
    startDate: createField('startDate', '시작일', dateInput()),
    amount: createField('amount', '금액 (원, 선택)', numberInput()),
    time: createField('time', '시간 (선택)', timeInput()),
    repeat: createField('repeat', '반복', h('select', {},
      Object.entries(REPEAT_LABEL).map(([value, label]) => h('option', { value }, label)))),
    months: createField('months', '몇 개월마다 반복할까요?', numberInput()),
    memo: createField('memo', '메모 (선택)', h('textarea', { rows: '3' })),
  };
  const period = createPeriod({ onChange: () => update() });
  const allFields = { ...fields, ...period.fields };

  // 등록한 병원을 고르면 처방 병원 칸에 넣는다. 고른 뒤에도 고쳐 쓸 수 있다.
  const clinicPicker = h('select', { class: 'pick', 'aria-label': '등록한 병원에서 고르기' });
  clinicPicker.addEventListener('change', () => {
    fields.clinic.control.value = clinicPicker.value;
    clinicPicker.value = '';
  });
  fields.clinic.element.append(clinicPicker);

  const recent = h('section', { class: 'recent', 'aria-label': '최근 등록에서 불러오기' });
  const moreButton = onSaveMore
    ? button('등록하고 같은 병원 약 더 등록', () => save(onSaveMore, startNextMedicine), { class: 'wide' })
    : null;

  const sensitive = h('input', { type: 'checkbox', id: 'sensitive' });
  const preview = h('p', { class: 'preview', role: 'status' });
  const formError = h('p', { class: 'field-error', role: 'alert', hidden: true });

  const details = h('div', { class: 'details' },
    recent,
    ['title', 'clinic', 'dueDate', 'startDate', 'amount', 'time', 'repeat', 'months'].map((name) => fields[name].element),
    period.element,
    preview,
    h('label', { class: 'check' }, sensitive, h('span', {}, '현황판에서 이름 숨기기')),
    fields.memo.element,
    formError,
    h('div', { class: 'form-actions' },
      h('button', { type: 'submit', class: 'primary' }, previous ? '수정 저장' : '등록'),
      moreButton,
      onCancel ? button('돌아가기', onCancel) : null,
      onDelete ? button('삭제', onDelete, { class: 'danger' }) : null));

  const form = h('form', { novalidate: true, oninput: () => update(), onsubmit: (event) => { event.preventDefault(); save(onSave); } }, typeArea, details);

  function values() {
    const texts = Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, field.control.value]));
    return { ...texts, ...period.values(), type, sensitive: sensitive.checked, timeIncomplete: fields.time.control.validity.badInput };
  }

  function previewText() {
    // 이름을 아직 쓰지 않았어도 날짜는 미리 보여준다.
    const parsed = parseForm({ ...values(), title: '-', amount: '', timeIncomplete: false });
    if (type === 'medicine') return medicinePreview(parsed);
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
    period.element.hidden = type !== 'medicine';
    if (moreButton) moreButton.hidden = type !== 'medicine';
    fields.title.label.textContent = TITLE_LABEL[type];
    fields.dueDate.label.textContent = DUE_LABEL[type];
    const text = previewText();
    if (preview.textContent !== text) preview.textContent = text;
    preview.hidden = text === '';
  }

  // 최근 등록과 병원 목록만 새로 만든다. 입력한 내용은 건드리지 않는다.
  function refresh() {
    const items = loadItems();
    const clinics = knownClinics(items);
    clinicPicker.replaceChildren(h('option', { value: '' }, '등록한 병원에서 고르기'),
      ...clinics.map((name) => h('option', { value: name }, name)));
    clinicPicker.hidden = clinics.length === 0;

    const choices = previous || type === '' ? [] : recentItems(items, type);
    recent.hidden = choices.length === 0;
    recent.replaceChildren(
      h('p', { class: 'group-label' }, '최근 등록에서 불러오기'),
      h('div', { class: 'recent-items' }, choices.map((item) => button(
        item.clinic ? `${item.title} · ${item.clinic}` : item.title,
        () => copyFrom(item),
      ))));
  }

  // 날짜와 시간은 매번 다르므로 복사하지 않는다.
  function copyFrom(item) {
    fill(item);
    for (const field of Object.values(allFields)) field.setError(null);
    update();
    fields[type === 'medicine' ? 'startDate' : 'dueDate'].control.focus();
  }

  function fill(item) {
    for (const name of ['title', 'clinic', 'memo', 'amount']) fields[name].control.value = item[name] ?? '';
    fields.repeat.control.value = item.repeat?.kind ?? 'none';
    fields.months.control.value = item.repeat?.months ?? '';
    sensitive.checked = item.sensitive;
    period.fill(item);
  }

  function startNextMedicine() {
    fields.title.control.value = '';
    refresh();
    fields.title.control.focus();
  }

  function save(store, afterSave = null) {
    formError.hidden = true;
    const parsed = parseForm(values());
    showErrors(allFields, parsed.ok ? {} : parsed.errors);
    if (!parsed.ok) return;
    const result = store(parsed.fields);
    if (result.ok) {
      afterSave?.();
    } else {
      formError.textContent = `${result.error.message} 입력한 내용은 남아 있습니다.`;
      formError.hidden = false;
    }
  }

  if (previous) {
    fill(previous);
    for (const name of ['dueDate', 'startDate', 'time']) fields[name].control.value = previous[name] ?? '';
  } else {
    period.fill(null);
  }
  update();
  refresh();

  return {
    element: h('div', { class: 'narrow' },
      h('header', { class: 'page-head' }, h('h1', { tabindex: '-1' }, previous ? '일정 수정' : '등록')), form),
    refresh,
  };
}
