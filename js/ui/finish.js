// 방문이나 약을 다 했는지 확인하는 창. 진한 버튼을 눌러야 기록하고, 닫거나 뒤로 가면 아무것도 바뀌지 않는다.

import { buildItem } from '../rules/changes.js';
import { addDays, medicineDaysLeft, nextDueDate, todayLocal } from '../rules/dates.js';
import { parseCosts, parseForm } from '../rules/form.js';
import { parseVisitMeasures, visitMoment } from '../rules/measures.js';
import { hasCost } from '../rules/medical.js';
import { open } from './dialogs.js';
import { h } from './dom.js';
import { createChoiceField, createField, dateInput, moneyInput, numberInput, showErrors, timeInput } from './field.js';
import { COST_METHOD_CHOICES, DUE_LABEL, MEDICINE_COST_HINT, formatDate, formatRelative, groupDigits } from './format.js';
import { TIMING_LABEL } from './measures.js';
import { createMoreFields } from './more-fields.js';
import { createPeriod, medicinePreview } from './period.js';
import { voiceFill } from './voice-fill.js';

const hint = (text) => h('p', { class: 'hint' }, text);

/** 아니요와 네 가운데 고른다. 네를 골라야 area가 보인다. */
function yesNo(id, label, area = null) {
  const field = createChoiceField(id, label, [['no', '아니요'], ['yes', '네']], null, (value) => { if (area) area.hidden = value !== 'yes'; });
  field.control.value = 'no';
  if (area) area.hidden = true;
  return { element: field.element, isYes: () => field.control.value === 'yes' };
}

/** 이어서 등록할 일정. 이름, 병원, 메모, 이름 숨기기는 끝낸 일정에서 이어받는다. */
const parseNext = (item, values) => parseForm({
  type: item.type, title: item.title, sensitive: item.sensitive, memo: item.memo, repeat: 'none', clinicId: item.clinicId, medicineId: item.medicineId, ...values,
});

/** parse()는 { ok, answer }나 { ok: false, errors }, onSave(answer)는 저장 결과를 돌려준다. 저장한 answer를, 그만두면 null을 돌려준다. */
function ask(title, label, { fields, parse, onSave, oninput }, ...content) {
  const formError = h('p', { class: 'field-error', role: 'alert', hidden: true });
  return open(title, (close) => h('form', {
    novalidate: true,
    oninput,
    onsubmit: (event) => {
      event.preventDefault();
      formError.hidden = true;
      const parsed = parse();
      showErrors(fields, parsed.ok ? {} : parsed.errors);
      if (!parsed.ok) return;
      const result = onSave(parsed.answer);
      if (result.ok) {
        close(parsed.answer);
        return;
      }
      formError.textContent = `${result.error.message} 입력한 내용은 남아 있습니다.`;
      formError.hidden = false;
    },
  }, content, formError, h('div', { class: 'form-actions' }, h('button', { type: 'submit', class: 'primary wide' }, label))), { hasClose: true });
}

/**
 * 다녀왔는지 확인하고 병원비, 들은 말, 다음 방문일을 함께 받는다. name은 병원 이름이고 숨긴 방문이면 null이다.
 * 답은 { changes: 병원비와 들은 말, measures: 병원에서 잰 혈압과 혈당, hasCosts, added: 다음 방문이나 null, wantsMedicine }이다.
 */
export function askVisitDone({ item, name }, onSave) {
  const today = todayLocal();
  const costs = {
    treatmentCost: createField('visit-treatment-cost', '진료비 (원, 선택)', moneyInput(), 'card'),
    medicineCost: createField('visit-medicine-cost', '약값 (원, 선택)', moneyInput(), 'pill'),
  };
  for (const [key, field] of Object.entries(costs)) field.control.value = groupDigits(item[key] ?? '');
  costs.medicineCost.element.append(hint(MEDICINE_COST_HINT));
  const advice = createField('visit-advice', '들은 말 (선택)', h('textarea', { rows: '2', class: 'short' }), 'note');
  advice.control.value = item.advice;
  advice.element.append(hint('다음 진료 전에 물어볼 것 화면에서 다시 볼 수 있습니다.'));
  const measures = {
    high: createField('visit-high', '위 혈압', numberInput()), low: createField('visit-low', '아래 혈압', numberInput()), sugar: createField('visit-sugar', '혈당 (mg/dL)', numberInput()),
  };
  const timing = createChoiceField('visit-timing', '혈당을 잰 때', Object.entries(TIMING_LABEL));
  timing.control.value = 'before';
  const methods = {
    treatmentMethod: createChoiceField('visit-treatment-method', '진료비를 낸 방법', COST_METHOD_CHOICES), medicineMethod: createChoiceField('visit-medicine-method', '약값을 낸 방법', COST_METHOD_CHOICES),
  };
  for (const [key, field] of Object.entries(methods)) field.control.value = item[key] ?? '';
  const more = createMoreFields('visit-more', '낸 방법, 들은 말, 혈압, 혈당', {
    ...methods, advice, high: { element: h('div', { class: 'field-pair' }, measures.high.element, measures.low.element), control: measures.high.control },
    sugar: measures.sugar, timing: { element: timing.element, control: { value: '' } },
  });
  const next = { dueDate: createField('next-dueDate', '다음 방문일', dateInput(), 'calendar'), time: createField('next-time', '시간 (선택)', timeInput(), 'clock') };
  const nextArea = h('div', {}, Object.values(next).map((field) => field.element));
  const hasNext = yesNo('has-next', '다음 방문일을 정했나요?', nextArea);
  const wantsMedicine = yesNo('wants-medicine', '처방받은 약을 등록할까요?');
  const nextDate = item.repeat ? nextDueDate(item.repeat, item.dueDate) : null;

  return ask(name === null ? '방문' : `${name} 방문`, '방문 완료로 기록', {
    fields: { ...costs, ...next, ...measures },
    onSave,
    parse() {
      const parsed = parseCosts({ treatmentCost: costs.treatmentCost.control.value, medicineCost: costs.medicineCost.control.value, treatmentMethod: methods.treatmentMethod.control.value, medicineMethod: methods.medicineMethod.control.value });
      const follow = !item.repeat && hasNext.isYes()
        ? parseNext(item, { dueDate: next.dueDate.control.value, time: next.time.control.value, timeIncomplete: next.time.control.validity.badInput }) : null;
      const measured = parseVisitMeasures({ ...Object.fromEntries(Object.entries(measures).map(([key, field]) => [key, field.control.value])), timing: timing.control.value }, visitMoment(item, today));
      if (!measured.ok) more.open();
      if (!parsed.ok || follow?.ok === false || !measured.ok) return { ok: false, errors: { ...parsed.errors, ...follow?.errors, ...measured.errors } };
      return { ok: true, answer: { changes: { ...parsed.fields, advice: advice.control.value }, hasCosts: hasCost(parsed.fields), added: follow && buildItem(follow.fields), wantsMedicine: wantsMedicine.isYes(), measures: measured.fields } };
    },
  },
  h('p', {}, `${DUE_LABEL.visit}: ${formatDate(item.dueDate, today)} · ${formatRelative(item.dueDate, today)}`),
  item.dueDate > today ? h('p', { class: 'warning' }, '아직 방문일이 되지 않았습니다.') : null,
  voiceFill('visit', { ...costs, ...measures, advice, timing }, { next: '방문 완료로 기록', more: { names: ['high', 'low', 'sugar', 'timing', 'advice'], open: more.open } }),
  Object.values(costs).map((field) => field.element),
  item.repeat ? (nextDate && hint(`다음 방문: ${formatDate(nextDate, today)}`)) : [hasNext.element, nextArea],
  wantsMedicine.element, more.element);
}

/**
 * 약을 다 먹었는지 확인하고 새로 받은 약의 기간을 함께 받는다. name은 약 이름이고 숨긴 약이면 null이다.
 * 답은 { added: 새 약이나 null }이다.
 */
export function askMedicineDone({ item, name }, onSave) {
  const today = todayLocal();
  const startDate = createField('next-startDate', '새 시작일', dateInput(), 'calendar');
  const preview = h('p', { class: 'preview', role: 'status' });
  const period = createPeriod({ idPrefix: 'next-', onChange: () => update() });
  const parse = () => parseNext(item, { startDate: startDate.control.value, ...period.values() });
  function update() {
    preview.textContent = medicinePreview(parse());
  }
  // 이전 약이 남아 있으면 소진일 다음 날부터, 아니면 오늘부터를 먼저 채워 둔다.
  const afterEnd = addDays(item.dueDate, 1);
  startDate.control.value = afterEnd !== null && afterEnd > today ? afterEnd : today;
  period.fill(item);
  const area = h('div', {}, startDate.element, period.element, preview);
  const hasNew = yesNo('has-new', '새로 받은 약이 있나요?', area);

  return ask(name === null ? '약 복용' : `${name} 복용`, '복용 완료로 기록', {
    fields: { startDate, ...period.fields },
    onSave,
    oninput: update,
    parse() {
      if (!hasNew.isYes()) return { ok: true, answer: { added: null } };
      const parsed = parse();
      return parsed.ok ? { ok: true, answer: { added: buildItem(parsed.fields) } } : parsed;
    },
  },
  h('p', {}, `${DUE_LABEL.medicine}: ${formatDate(item.dueDate, today)}`),
  item.dueDate > today ? h('p', { class: 'warning' }, `아직 ${medicineDaysLeft(item, today)}일분이 남아 있습니다.`) : null,
  hasNew.element, area);
}
