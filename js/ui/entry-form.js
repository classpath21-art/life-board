// 병원, 약, 납부 대상 정보 입력의 공통 부분. 관리 화면과, 일정을 등록하다 여는 창이 함께 쓴다.

import { button, h } from './dom.js';
import { showErrors } from './field.js';

/**
 * fields는 칸 이름이 저장 항목과 같은 입력칸, checkbox는 { name, input, label } 또는 null이다.
 * parse(values)는 입력 검사, onSave(fields)는 저장 결과를 돌려준다. 실패해도 입력한 내용은 그대로 남는다.
 * onCancel은 창에서만 준다. 화면에서는 제목 위의 버튼으로 나간다.
 */
export function createEntryForm({ fields, checkbox = null, parse, addLabel, previous = null, onSave, onCancel = null, onDelete = null }) {
  const formError = h('p', { class: 'field-error', role: 'alert', hidden: true });

  if (previous) {
    for (const [name, field] of Object.entries(fields)) field.control.value = previous[name] ?? '';
    if (checkbox) checkbox.input.checked = previous[checkbox.name];
  }

  function submit(event) {
    event.preventDefault();
    formError.hidden = true;
    const values = Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, field.control.value]));
    if (checkbox) values[checkbox.name] = checkbox.input.checked;
    const parsed = parse(values);
    showErrors(fields, parsed.ok ? {} : parsed.errors);
    if (!parsed.ok) return;
    const result = onSave(parsed.fields);
    if (result.ok) return;
    if (result.error.code === 'duplicate-name') {
      showErrors(fields, { name: result.error.message });
      return;
    }
    formError.textContent = `${result.error.message} 입력한 내용은 남아 있습니다.`;
    formError.hidden = false;
  }

  return h('form', { novalidate: true, onsubmit: submit },
    Object.values(fields).map((field) => field.element),
    checkbox ? h('label', { class: 'check' }, checkbox.input, h('span', {}, checkbox.label)) : null,
    formError,
    h('div', { class: 'form-actions' },
      h('button', { type: 'submit', class: 'primary' }, previous ? '수정 저장' : addLabel),
      onCancel ? button('닫기', onCancel) : null,
      onDelete ? button('삭제', onDelete, { class: 'danger' }) : null));
}
