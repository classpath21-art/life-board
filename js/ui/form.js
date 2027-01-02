// 등록과 수정 화면.

import { buildItem } from '../rules/changes.js';
import { findEntry } from '../rules/catalog.js';
import { latestVisitDate } from '../rules/clinics.js';
import { isLastPayment } from '../rules/completion.js';
import { nextDueDate, todayLocal } from '../rules/dates.js';
import { parseForm } from '../rules/form.js';
import { isYearlyKind, upcoming } from '../rules/life.js';
import { recentItems } from '../rules/lists.js';
import { itemTitle } from '../rules/names.js';
import { createBillPaste } from './bill-paste.js';
import { callLink } from './call.js';
import { button, h } from './dom.js';
import { addBeside, createChoiceField, createField, dateInput, moneyInput, numberInput, showErrors, timeInput } from './field.js';
import { COST_METHOD_CHOICES, CYCLE_HINT, CYCLE_LABEL, DUE_LABEL, MEDICINE_COST_HINT, REPEAT_LABEL, TYPE_LABEL, formatFullDate, groupDigits } from './format.js';
import { backTo, pageHead } from './heading.js';
import { KIND_ICON, kindIcon } from './kind.js';
import { fillLifeKinds, kindButtons } from './life.js';
import { medicineInfo } from './medicines.js';
import { payeeInfo } from './payees.js';
import { createPeriod, medicinePreview } from './period.js';
import { createVoiceEntry } from './voice-entry.js';
import { icon } from './icon.js';

const TYPE_FIELDS = {
  payment: ['payeeId', 'dueDate', 'amount', 'repeat', 'memo'],
  visit: ['clinicId', 'title', 'dueDate', 'time', 'repeat', 'memo'],
  medicine: ['clinicId', 'medicineId', 'startDate', 'memo'],
  life: ['lifeKindId', 'title', 'dueDate', 'time', 'repeat', 'memo'],
};

const PAYMENT_HINT = '납부는 관리비·공과금·보험·통신비·세금처럼 기한까지 내는 돈입니다. 병원비는 병원 방문에 적습니다.';

function recentLabel(item, data) {
  if (item.type === 'life') return itemTitle(item, data);
  const names = [itemTitle(item, data), item.type === 'visit' ? item.title : findEntry(data.clinics, item.clinicId)?.name];
  return names.filter(Boolean).join(' · ');
}

/**
 * previous가 있으면 수정, 없으면 등록 화면이다.
 * initial은 등록 화면에 미리 채울 { type, clinicId, medicineId, startDate, from }이다. from은 이름 숨기기, 메모, 기간까지 이어받을 앞의 일정이다.
 * loadData()는 최근 등록과 목록에 쓸 데이터를, onAddClinic(), onAddMedicine(), onAddPayee()는 새로 추가한 항목이나 null을 돌려준다.
 * onSave(fields)와, 약을 이어서 등록하는 onSaveMore(fields)는 저장 결과를 돌려준다. onSave는 등록을 그만두면 null을 돌려줄 수 있다. 실패해도 입력한 내용은 그대로 남는다.
 */
export function createForm({ previous = null, initial = null, loadData, loadDirectVoice, onAddClinic, onAddMedicine, onAddPayee, onAddLifeKind, onSave, onSaveMore, onCancel, backName = '현황판', onDelete }) {
  let type = previous?.type ?? initial?.type ?? '';

  function pickType(value) {
    type = value;
    fields.repeat.control.value = value === 'payment' ? 'monthly' : 'none';
    update();
    refresh();
    fillVisitDate();
  }

  function chooseType(value) {
    if (value === type) return;
    typeArea.querySelector(`[value="${value}"]`).checked = true;
    pickType(value);
  }

  const typeRadios = Object.entries(TYPE_LABEL).map(([value, label]) => h('label', { class: 'type-choice' },
    h('input', { type: 'radio', name: 'type', value, checked: value === type, onchange: () => { pickType(value); voiceNote.hidden = true; } }),
    kindIcon(value), h('span', {}, label), icon('check', 'choice-mark')));
  const typeHint = h('p', { class: 'hint type-hint' }, PAYMENT_HINT);
  const typeArea = previous
    ? h('p', { class: 'fixed-type' }, `종류: ${TYPE_LABEL[type]}`)
    : h('fieldset', { class: 'types' }, h('legend', {}, '종류를 골라 주세요'), h('div', { class: 'type-choices' }, typeRadios),
      typeHint);

  const fields = {
    clinicId: createField('clinicId', '병원', h('select'), 'hospital'),
    medicineId: createField('medicineId', '약', h('select'), 'pill'),
    payeeId: createField('payeeId', '납부 대상', h('select'), 'card'),
    lifeKindId: createField('lifeKindId', '무슨 일인가요?', h('select'), 'list'),
    title: createField('title', '방문 목적 (선택)', h('input', { type: 'text', autocomplete: 'off' }), 'note'),
    dueDate: createField('dueDate', '기한', dateInput(), 'calendar'),
    startDate: createField('startDate', '시작일', dateInput(), 'calendar'),
    amount: createField('amount', '금액 (원, 선택)', moneyInput(), 'card'),
    paidDate: createField('paidDate', '낸 날', dateInput(), 'calendar'),
    treatmentCost: createField('treatmentCost', '진료비 (원, 선택)', moneyInput(), 'card'),
    medicineCost: createField('medicineCost', '약값 (원, 선택)', moneyInput(), 'pill'),
    treatmentMethod: createChoiceField('treatmentMethod', '진료비를 낸 방법', COST_METHOD_CHOICES),
    medicineMethod: createChoiceField('medicineMethod', '약값을 낸 방법', COST_METHOD_CHOICES),
    advice: createField('advice', '들은 말 (선택)', h('textarea', { rows: '3' }), 'note'),
    time: createField('time', '시간 (선택)', timeInput(), 'clock'),
    repeat: createField('repeat', '반복', h('select', {},
      Object.entries(REPEAT_LABEL).map(([value, label]) => h('option', { value }, label))), 'repeat'),
    months: createField('months', '몇 개월마다 반복할까요?', numberInput(), 'repeat'),
    memo: createField('memo', '메모 (선택)', h('textarea', { rows: '3' }), 'note'),
  };
  const cycleHint = h('p', { class: 'hint' }, CYCLE_HINT);
  fields.repeat.element.append(cycleHint);
  // 이미 낸 납부는 낸 날도 고칠 수 있다.
  const isPaid = previous?.type === 'payment' && previous.completedAt !== null && !previous.skipped;
  // 다녀온 방문에는 병원비와 들은 말을 적을 수 있다.
  const isVisited = previous?.type === 'visit' && previous.completedAt !== null;
  fields.medicineCost.element.append(h('p', { class: 'hint' }, MEDICINE_COST_HINT));
  const medicineCostNote = h('p', { class: 'hint' }, '약값은 여기가 아니라 처방받은 병원 방문에 적습니다. 방문을 기록할 때 함께 적습니다.');
  const period = createPeriod({ onChange: () => update() });
  const setField = (name, value) => {
    fields[name].control.value = value;
    fields[name].setError(null);
    update();
  };
  const billPaste = createBillPaste({
    onAmount: (amount) => setField('amount', groupDigits(amount)), onDate: (date) => setField('dueDate', date),
  });
  const voiceNote = h('p', { class: 'panel voice-note', role: 'status', tabindex: '-1', hidden: true });
  const voiceEntry = previous ? null : createVoiceEntry({ loadData, loadDirectVoice, onToggle: (shown) => { inputs.hidden = shown; }, onFill: fillSpoken });
  const allFields = { ...fields, ...period.fields };

  // 목록을 다시 채운 뒤 새 것을 고르고 나서, 고른 것에 맞춰 화면을 바꾼다.
  const added = (field, after) => (entry) => {
    refresh();
    field.control.value = entry.id;
    after();
  };
  addBeside(fields.clinicId, '병원', onAddClinic, added(fields.clinicId, () => fillVisitDate()));
  fields.clinicId.control.addEventListener('change', () => {
    fillVisitDate();
    showCall();
  });

  // 방문을 열면 그 병원에 바로 전화할 수 있게 한다. 적어 둔 번호가 있을 때만 나온다.
  const callArea = h('div', { class: 'call-area' });
  fields.clinicId.element.append(callArea);
  function showCall() {
    const clinic = previous?.type === 'visit' ? findEntry(loadData().clinics, fields.clinicId.control.value) : null;
    callArea.replaceChildren(...(clinic?.phone ? [callLink(clinic.name, clinic.phone, `전화 ${clinic.phone}`)] : []));
  }

  // 고른 약이나 납부 대상이 무엇인지 바로 아래에 보여준다.
  let shownEntry = 'null';
  const info = h('div', { class: 'panel medicine-info', role: 'status', hidden: true });
  addBeside(fields.payeeId, '납부 대상', onAddPayee, added(fields.payeeId, () => update()));
  addBeside(fields.medicineId, '약', onAddMedicine, added(fields.medicineId, () => update()));

  // 생활의 종류는 처음에 버튼으로 펼쳐 보여주고, 고르면 목록 칸으로 접는다.
  addBeside(fields.lifeKindId, '생활 종류', onAddLifeKind, added(fields.lifeKindId, () => pickedKind()));
  const kindArea = h('div', { class: 'life-kinds' });
  const titleNote = h('p', { class: 'hint', role: 'status', hidden: true });
  fields.lifeKindId.element.querySelector('.pick-line').before(kindArea);
  fields.title.element.append(titleNote);
  fields.lifeKindId.control.addEventListener('change', () => pickedKind());
  // 생일, 기념일, 제사는 매년으로 맞춰 둔다. 직접 고른 반복은 바꾸지 않는다.
  function pickedKind() {
    fields.lifeKindId.setError(null);
    if (!previous && isYearlyKind(fields.lifeKindId.control.value) && fields.repeat.control.value === 'none') fields.repeat.control.value = 'yearly';
    update();
  }

  // 병원의 최근 방문일로 채운 시작일. 직접 고치면 null이 되고 더는 바꾸지 않는다.
  let filledStart = null;
  const startNote = h('p', { class: 'hint', role: 'status', hidden: true });
  fields.startDate.element.append(startNote);
  fields.startDate.control.addEventListener('input', () => {
    filledStart = null;
    startNote.hidden = true;
  });

  const recent = h('section', { class: 'recent', 'aria-label': '최근 등록에서 불러오기' });
  const moreButton = onSaveMore
    ? button('등록하고 같은 병원 약 더 등록', () => save(onSaveMore, startNextMedicine), { class: 'wide' })
    : null;

  const sensitive = h('input', { type: 'checkbox', id: 'sensitive' });
  const preview = h('p', { class: 'preview', role: 'status' });
  const formError = h('p', { class: 'field-error', role: 'alert', hidden: true });

  const details = h('div', { class: 'details' },
    recent,
    fields.clinicId.element,
    fields.medicineId.element,
    fields.payeeId.element,
    fields.lifeKindId.element,
    info,
    billPaste,
    ['title', 'dueDate', 'startDate', 'amount', 'paidDate', 'time', 'treatmentCost', 'treatmentMethod', 'medicineCost', 'medicineMethod', 'advice', 'repeat', 'months'].map((name) => fields[name].element),
    period.element,
    medicineCostNote,
    preview,
    h('label', { class: 'check' }, sensitive, h('span', {}, '현황판에서 이름 숨기기')),
    fields.memo.element,
    formError,
    h('div', { class: 'form-actions' },
      h('button', { type: 'submit', class: 'primary wide' }, previous ? '수정 저장' : '등록'),
      moreButton,
      onDelete ? button('삭제', onDelete, { class: 'danger wide' }) : null));

  const inputs = h('div', {}, typeArea, voiceNote, details); // 말하는 동안에는 숨긴다.
  const form = h('form', { novalidate: true, oninput: () => update(), onsubmit: (event) => { event.preventDefault(); save(onSave); } }, voiceEntry, inputs);

  function values() {
    const texts = Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, field.control.value]));
    return { ...texts, paidDate: isPaid ? texts.paidDate : undefined, treatmentCost: isVisited ? texts.treatmentCost : undefined, advice: isVisited ? texts.advice : undefined, ...period.values(), type, sensitive: sensitive.checked, timeIncomplete: fields.time.control.validity.badInput };
  }

  function previewText() {
    // 이름을 아직 쓰지 않았어도 날짜는 미리 보여준다.
    const parsed = parseForm({ ...values(), title: '-', clinicId: '-', medicineId: '-', payeeId: '-', lifeKindId: '-', amount: '', paidDate: undefined, treatmentCost: undefined, timeIncomplete: false });
    if (type === 'medicine') return medicinePreview(parsed);
    if (fields.repeat.control.value === 'none') return '';
    if (!parsed.ok) return type === 'payment' ? '납부기한과 내는 주기를 넣으면 다음 납부기한을 보여 드립니다.' : '날짜와 반복을 넣으면 다음 반복일을 보여 드립니다.';
    const item = buildItem(parsed.fields, previous);
    if (type === 'life' && !previous) {
      const moved = upcoming(item, todayLocal());
      if (moved.dueDate !== item.dueDate) return `지난 날짜라서 다음인 ${formatFullDate(moved.dueDate)}로 등록합니다.`;
    }
    if (isLastPayment(loadData(), { ...item, payeeId: fields.payeeId.control.value })) return '다음 회차가 납입 만기보다 뒤라서 이번이 마지막 납부입니다.';
    const next = nextDueDate(item.repeat, item.dueDate);
    if (next && type === 'payment') return `다음 납부기한(예정): ${formatFullDate(next)}`;
    return next ? `다음 반복일: ${formatFullDate(next)}` : '다음 반복일을 만들 수 없습니다. 날짜나 반복을 확인해 주세요.';
  }

  function update() {
    details.hidden = type === '';
    typeHint.hidden = type === 'visit' || type === 'medicine';
    typeHint.textContent = type === 'life' ? '생일, 자동차 검사, 필터 교체처럼 날짜가 있는 일입니다. 알림은 울리지 않습니다.' : PAYMENT_HINT;
    if (type === '') return;
    const visible = new Set(TYPE_FIELDS[type]);
    if (visible.has('repeat') && fields.repeat.control.value === 'everyNMonths') visible.add('months');
    if (isPaid) visible.add('paidDate');
    if (isVisited) ['treatmentCost', 'treatmentMethod', 'medicineCost', 'medicineMethod', 'advice'].forEach((name) => visible.add(name));
    for (const [name, field] of Object.entries(fields)) field.element.hidden = !visible.has(name);
    period.element.hidden = type !== 'medicine';
    medicineCostNote.hidden = type !== 'medicine';
    if (moreButton) moreButton.hidden = type !== 'medicine';
    showEntry();
    fields.clinicId.label.textContent = type === 'visit' ? '병원' : '처방 병원 (선택)';
    fields.dueDate.label.textContent = DUE_LABEL[type];
    fields.title.label.textContent = type === 'life' ? '누구·무엇 (선택)' : '방문 목적 (선택)';
    const { value: kindId, selectedOptions } = fields.lifeKindId.control;
    fields.lifeKindId.control.hidden = kindId === '';
    kindArea.hidden = kindId !== '';
    const subject = fields.title.control.value.trim();
    titleNote.hidden = type !== 'life' || kindId === '' || subject === '';
    titleNote.textContent = titleNote.hidden ? '' : `이렇게 보입니다: ${selectedOptions[0].textContent} · ${subject}`;
    const isPayment = type === 'payment';
    fields.amount.label.textContent = isPaid ? '낸 금액 (원, 선택)' : '금액 (원, 선택)';
    fields.repeat.label.textContent = isPayment ? '내는 주기' : '반복';
    fields.repeat.control.options[0].textContent = (isPayment ? CYCLE_LABEL : REPEAT_LABEL).none;
    fields.months.label.textContent = isPayment ? '몇 개월마다 내나요?' : '몇 개월마다 반복할까요?';
    cycleHint.hidden = !isPayment;
    billPaste.hidden = !isPayment;
    const text = previewText();
    if (preview.textContent !== text) preview.textContent = text;
    preview.hidden = text === '';
  }

  function showEntry() {
    const data = loadData();
    let entry = null;
    if (type === 'medicine') entry = findEntry(data.medicines, fields.medicineId.control.value);
    if (type === 'payment') entry = findEntry(data.payees, fields.payeeId.control.value);
    // 글자를 넣을 때마다 불리므로, 펼친 내용이 접히지 않게 고른 것이 바뀔 때만 다시 그린다.
    const key = JSON.stringify([type, entry]);
    if (key === shownEntry) return;
    shownEntry = key;
    info.hidden = entry === null;
    if (entry === null) info.replaceChildren();
    else info.replaceChildren(...(type === 'medicine' ? medicineInfo(entry) : payeeInfo(entry, data, todayLocal())).filter(Boolean));
  }

  function fillPicker(picker, entries, emptyLabel) {
    const picked = picker.value;
    picker.replaceChildren(h('option', { value: '' }, emptyLabel),
      ...entries.toSorted((a, b) => a.name.localeCompare(b.name, 'ko')).map((entry) => h('option', { value: entry.id }, entry.name)));
    picker.value = findEntry(entries, picked) ? picked : '';
  }

  // 최근 등록과 병원·약 목록만 새로 만든다. 입력한 내용은 건드리지 않는다.
  function refresh() {
    const data = loadData();
    fillPicker(fields.clinicId.control, data.clinics, type === 'visit' ? '골라 주세요' : '고르지 않음');
    fillPicker(fields.medicineId.control, data.medicines, '골라 주세요');
    fillPicker(fields.payeeId.control, data.payees, '골라 주세요');
    fillLifeKinds(fields.lifeKindId.control, data.lifeKinds);
    kindArea.replaceChildren(kindButtons(data.lifeKinds, (id) => { fields.lifeKindId.control.value = id; pickedKind(); fields.title.control.focus(); }));
    showEntry();

    const choices = previous || type === '' ? [] : recentItems(data.items, type);
    recent.hidden = choices.length === 0;
    recent.replaceChildren(
      h('p', { class: 'group-label' }, '최근 등록에서 불러오기'),
      h('div', { class: 'recent-items' }, choices.map((item) => button(recentLabel(item, data), () => copyFrom(item)))));
  }

  // 약의 시작일이 비었거나 앞서 자동으로 채운 값이면 고른 병원의 최근 방문일로 채운다.
  function fillVisitDate() {
    const start = fields.startDate.control;
    if (previous || type !== 'medicine' || (start.value !== '' && start.value !== filledStart)) return;
    const { items } = loadData();
    filledStart = fields.clinicId.control.value
      ? latestVisitDate(items, fields.clinicId.control.value, todayLocal())
      : null;
    start.value = filledStart ?? '';
    startNote.hidden = filledStart === null;
    if (filledStart !== null) {
      startNote.textContent = `최근 방문일 ${formatFullDate(filledStart)}로 채웠습니다. 약을 시작한 날이 다르면 고쳐 주세요.`;
      fields.startDate.setError(null);
    }
    update();
  }

  // 말한 것만 넣는다. 말하지 않은 칸은 그대로 두고, 꼭 필요한데 빈 칸은 그 자리에서 알린다.
  function fillSpoken({ type: spokenType, values: spoken, missing, notes }) {
    chooseType(spokenType);
    for (const field of Object.values(allFields)) field.setError(null);
    for (const name of ['clinicId', 'payeeId', 'lifeKindId', 'title', 'dueDate', 'time', 'memo']) if (spoken[name]) fields[name].control.value = spoken[name];
    if (spoken.amount !== undefined) fields.amount.control.value = groupDigits(spoken.amount);
    if (spoken.repeat) {
      fields.repeat.control.value = spoken.repeat.kind;
      fields.months.control.value = spoken.repeat.months ?? '';
    }
    for (const [name, message] of Object.entries(missing)) if (!fields[name].control.value) fields[name].setError(message);
    update();
    voiceNote.textContent = ['말한 내용을 칸에 넣었습니다. 맞는지 확인하고 맨 아래의 등록을 누르세요.', ...notes].join(' ');
    voiceNote.hidden = false;
    voiceNote.focus();
  }

  // 날짜와 시간은 매번 다르므로 복사하지 않는다. 약의 시작일은 병원의 최근 방문일로 채운다.
  function copyFrom(item) {
    fill(item);
    for (const field of Object.values(allFields)) field.setError(null);
    update();
    fillVisitDate();
    fields[type === 'medicine' ? 'startDate' : 'dueDate'].control.focus();
  }

  function fill(item) {
    for (const name of ['title', 'clinicId', 'medicineId', 'payeeId', 'lifeKindId', 'memo']) fields[name].control.value = item[name] ?? '';
    fields.amount.control.value = groupDigits(item.amount ?? '');
    fields.repeat.control.value = item.repeat?.kind ?? 'none';
    fields.months.control.value = item.repeat?.months ?? '';
    sensitive.checked = item.sensitive;
    period.fill(item);
  }

  function startNextMedicine() {
    fields.medicineId.control.value = '';
    refresh();
    fields.medicineId.control.focus();
  }

  async function save(store, afterSave = null) {
    formError.hidden = true;
    const parsed = parseForm(values(), todayLocal());
    showErrors(allFields, parsed.ok ? {} : parsed.errors);
    if (!parsed.ok) {
      if (parsed.errors.lifeKindId) kindArea.querySelector('button')?.focus(); // 목록 칸은 접혀 있다.
      return;
    }
    const result = await store(parsed.fields);
    if (!result) return;
    if (result.ok) {
      afterSave?.();
    } else {
      formError.textContent = `${result.error.message} 입력한 내용은 남아 있습니다.`;
      formError.hidden = false;
    }
  }

  refresh();
  if (previous) {
    fill(previous);
    for (const name of ['dueDate', 'startDate', 'time']) fields[name].control.value = previous[name] ?? '';
    if (isPaid) fields.paidDate.control.value = previous.completedAt;
    showCall();
    if (isVisited) fields.advice.control.value = previous.advice;
    if (isVisited) for (const name of ['treatmentCost', 'medicineCost']) fields[name].control.value = groupDigits(previous[name] ?? '');
    if (isVisited) for (const name of ['treatmentMethod', 'medicineMethod']) fields[name].control.value = previous[name] ?? '';
  } else {
    if (initial?.from) fill(initial.from);
    else period.fill(null);
    fields.clinicId.control.value = initial?.clinicId ?? '';
    fields.medicineId.control.value = initial?.medicineId ?? '';
    fields.startDate.control.value = initial?.startDate ?? '';
  }
  update();

  const back = h('div', {}, backTo(backName, onCancel));

  return {
    /** 등록 화면은 쓰던 내용을 두고 여러 곳에서 열어, 나갈 곳만 바꾼다. */
    setBack(name) { back.replaceChildren(backTo(name, onCancel)); },
    element: h('div', { class: 'narrow' },
      back,
      previous ? pageHead([KIND_ICON[type], type], '일정 수정') : pageHead('add', '등록'), form),
    refresh,
    chooseType,
    /** 종류를 고른 것 말고도 적거나 고른 것이 있는지. */
    hasDraft: () => ['clinicId', 'medicineId', 'payeeId', 'lifeKindId', 'title', 'dueDate', 'startDate', 'amount', 'memo'].some((name) => fields[name].control.value !== ''),
  };
}
