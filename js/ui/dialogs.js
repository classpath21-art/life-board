// 확인 창과, 완료한 뒤 다음 일정을 묻는 창.

import { addDays, todayLocal } from '../rules/dates.js';
import { buildItem } from '../rules/changes.js';
import { parseForm } from '../rules/form.js';
import { button, h } from './dom.js';
import { createField, dateInput, numberInput, showErrors, timeInput } from './field.js';
import { formatFullDate } from './format.js';

function open(title, build) {
  return new Promise((resolve) => {
    let answer = null;
    const close = (value) => { answer = value; dialog.close(); };
    const dialog = h('dialog', { 'aria-labelledby': 'dialog-title' },
      h('h2', { id: 'dialog-title' }, title), build(close));
    // 뒤로 가기나 Esc로 닫으면 답은 null이다.
    dialog.addEventListener('close', () => { dialog.remove(); resolve(answer); });
    document.body.append(dialog);
    dialog.showModal();
  });
}

/** 삭제하면 true. */
export async function confirmDelete(item) {
  return (await open('이 일정을 삭제할까요?', (close) => h('div', {},
    h('p', {}, item.repeat && item.completedAt === null
      ? '반복 일정입니다. 삭제하면 다음 회차도 더 만들어지지 않습니다.'
      : '삭제한 직후에는 실행 취소로 되돌릴 수 있습니다.'),
    h('div', { class: 'form-actions' },
      button('취소', () => close(false), { autofocus: true }),
      button('삭제', () => close(true), { class: 'danger' }))))) === true;
}

/**
 * 반복 없는 병원 일정이나 약을 완료한 뒤 다음 일정을 묻는다.
 * onSave(item)은 저장 결과를 돌려준다. 등록한 일정을, 건너뛰면 null을 돌려준다.
 */
export function askFollowUp(completed, onSave) {
  const isVisit = completed.type === 'visit';
  const fields = isVisit
    ? { dueDate: createField('next-dueDate', '다음 방문일', dateInput()), time: createField('next-time', '시간 (선택)', timeInput()) }
    : { startDate: createField('next-startDate', '새 시작일', dateInput()), days: createField('next-days', '처방 일수', numberInput()) };
  if (!isVisit) {
    // 이전 약이 남아 있으면 소진일 다음 날부터, 아니면 오늘부터를 먼저 채워 둔다.
    const today = todayLocal();
    const afterEnd = addDays(completed.dueDate, 1);
    fields.startDate.control.value = afterEnd !== null && afterEnd > today ? afterEnd : today;
    fields.days.control.value = completed.days;
  }

  const preview = h('p', { class: 'preview', role: 'status', hidden: isVisit });
  const formError = h('p', { class: 'field-error', role: 'alert', hidden: true });
  const parse = () => parseForm({
    type: completed.type, title: completed.title, sensitive: completed.sensitive, memo: completed.memo, repeat: 'none',
    dueDate: fields.dueDate?.control.value, time: fields.time?.control.value,
    timeIncomplete: fields.time?.control.validity.badInput,
    startDate: fields.startDate?.control.value, days: fields.days?.control.value,
  });
  function update() {
    if (isVisit) return;
    const parsed = parse();
    preview.textContent = parsed.ok ? `소진일: ${formatFullDate(buildItem(parsed.fields).dueDate)}` : '시작일과 처방 일수를 넣으면 소진일을 보여 드립니다.';
  }
  update();

  return open(isVisit ? '다음 방문일을 입력할까요?' : '새로 받은 약을 입력할까요?', (close) => h('form', {
    novalidate: true,
    oninput: update,
    onsubmit: (event) => {
      event.preventDefault();
      const parsed = parse();
      showErrors(fields, parsed.ok ? {} : parsed.errors);
      if (!parsed.ok) return;
      const item = buildItem(parsed.fields);
      const result = onSave(item);
      if (result.ok) {
        close(item);
        return;
      }
      formError.textContent = `${result.error.message} 입력한 내용은 남아 있습니다.`;
      formError.hidden = false;
    },
  },
  h('p', {}, '완료했습니다. 이름과 메모는 그대로 이어집니다.'),
  Object.values(fields).map((field) => field.element),
  preview,
  formError,
  h('div', { class: 'form-actions' },
    h('button', { type: 'submit', class: 'primary' }, '등록'),
    button('건너뛰기', () => close(null)))));
}
