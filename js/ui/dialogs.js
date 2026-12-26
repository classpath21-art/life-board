// 확인 창과, 완료한 뒤 다음 일정을 묻는 창.

import { addDays, todayLocal } from '../rules/dates.js';
import { buildItem } from '../rules/changes.js';
import { parseForm } from '../rules/form.js';
import { button, h } from './dom.js';
import { createField, dateInput, showErrors, timeInput } from './field.js';
import { createPeriod, medicinePreview } from './period.js';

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

/** 확인하면 true. swap이면 두 버튼의 자리를 바꾼다. */
async function confirm(title, messages, label, { danger = true, swap = false } = {}) {
  return (await open(title, (close) => {
    const buttons = [
      button('취소', () => close(false), { autofocus: true }),
      button(label, () => close(true), { class: danger ? 'danger' : 'primary' }),
    ];
    return h('div', {},
      messages.map((message) => h('p', {}, message)),
      h('div', { class: 'form-actions' }, swap ? buttons.reverse() : buttons));
  })) === true;
}

export function confirmDelete(item) {
  return confirm('이 일정을 삭제할까요?', [item.repeat && item.completedAt === null
    ? '반복 일정입니다. 삭제하면 다음 회차도 더 만들어지지 않습니다.'
    : '삭제한 직후에는 실행 취소로 되돌릴 수 있습니다.'], '삭제');
}

export function confirmBackup() {
  return confirm('백업 파일을 저장할까요?', [
    '이 파일은 암호화되지 않습니다. 파일을 여는 사람은 숨긴 이름과 메모까지 모두 볼 수 있습니다.',
    '다른 사람과 함께 쓰는 곳에는 두지 마세요.',
  ], '파일 저장', { danger: false });
}

/** currentCount가 null이면 지금 데이터를 읽을 수 없는 상태다. */
export function confirmRestore(currentCount, fileCount) {
  return confirm('백업 파일로 바꿀까요?', [
    `현재 일정: ${currentCount === null ? '읽을 수 없음' : `${currentCount}건`}`,
    `파일 일정: ${fileCount}건`,
    '합치지 않고 현재 일정을 모두 파일의 일정으로 바꿉니다.',
    currentCount === null
      ? '현재 데이터를 읽을 수 없어 실행 취소는 할 수 없습니다.'
      : '바꾼 직후에는 실행 취소로 되돌릴 수 있습니다.',
  ], '모두 바꾸기');
}

export async function confirmClear() {
  return await confirm('모든 일정을 삭제할까요?', [
    '일정, 완료 이력, 직전 저장본이 모두 지워집니다. 필요하면 먼저 백업 파일을 저장해 주세요.',
  ], '계속')
    // 연달아 눌러도 삭제되지 않도록 두 번째 창에서는 버튼 자리를 바꾼다.
    && await confirm('정말 모두 삭제할까요?', ['실행 취소로 되돌릴 수 없습니다.'], '모두 삭제', { swap: true });
}

/**
 * 반복 없는 병원 일정이나 약을 완료한 뒤 다음 일정을 묻는다.
 * onSave(item)은 저장 결과를 돌려준다. 등록한 일정을, 건너뛰면 null을 돌려준다.
 */
export function askFollowUp(completed, onSave) {
  const isVisit = completed.type === 'visit';
  const fields = isVisit
    ? { dueDate: createField('next-dueDate', '다음 방문일', dateInput()), time: createField('next-time', '시간 (선택)', timeInput()) }
    : { startDate: createField('next-startDate', '새 시작일', dateInput()) };
  const period = isVisit ? null : createPeriod({ idPrefix: 'next-', onChange: () => update() });
  if (period) Object.assign(fields, period.fields);
  if (!isVisit) {
    // 이전 약이 남아 있으면 소진일 다음 날부터, 아니면 오늘부터를 먼저 채워 둔다.
    const today = todayLocal();
    const afterEnd = addDays(completed.dueDate, 1);
    fields.startDate.control.value = afterEnd !== null && afterEnd > today ? afterEnd : today;
  }

  const preview = h('p', { class: 'preview', role: 'status', hidden: isVisit });
  const formError = h('p', { class: 'field-error', role: 'alert', hidden: true });
  const parse = () => parseForm({
    type: completed.type, title: completed.title, sensitive: completed.sensitive, memo: completed.memo, repeat: 'none',
    dueDate: fields.dueDate?.control.value, time: fields.time?.control.value,
    timeIncomplete: fields.time?.control.validity.badInput,
    startDate: fields.startDate?.control.value, clinic: completed.clinic, ...period?.values(),
  });
  function update() {
    if (isVisit) return;
    preview.textContent = medicinePreview(parse());
  }
  period?.fill(completed);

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
  h('p', {}, `완료했습니다. ${isVisit ? '이름과 메모는' : '이름, 처방 병원, 메모는'} 그대로 이어집니다.`),
  isVisit ? Object.values(fields).map((field) => field.element) : [fields.startDate.element, period.element],
  preview,
  formError,
  h('div', { class: 'form-actions' },
    h('button', { type: 'submit', class: 'primary' }, '등록'),
    button('건너뛰기', () => close(null)))));
}
