// 병원, 약, 납부 대상 정보 입력의 공통 부분. 관리 화면과, 일정을 등록하다 여는 창이 함께 쓴다.

import { button, h } from './dom.js';
import { showErrors } from './field.js';
import { createMoreFields } from './more-fields.js';

/**
 * fields는 칸 이름이 저장 항목과 같은 입력칸, checkbox는 { name, input, label } 또는 null이다.
 * more는 { names: 덜 쓰는 칸의 이름들, summary, onHide }이고, 그 칸들을 저장 버튼 위의 더 적기에 접어 둔다. 안의 칸이 틀렸으면 펼쳐서 알린다.
 * parse(values)는 입력 검사, onSave(fields)는 저장 결과를 돌려준다. 실패해도 입력한 내용은 그대로 남는다. 나가는 버튼은 화면의 제목 위나 창의 제목 옆에 있다.
 */
export function createEntryForm({ fields, checkbox = null, more = null, parse, addLabel, previous = null, onSave, onDelete = null }) {
  const formError = h('p', { class: 'field-error', role: 'alert', hidden: true });

  if (previous) {
    for (const [name, field] of Object.entries(fields)) field.control.value = previous[name] ?? '';
    if (checkbox) checkbox.input.checked = previous[checkbox.name];
  }

  const isMore = (name) => more?.names.includes(name) ?? false;
  const pickFields = (test) => Object.fromEntries(Object.entries(fields).filter(([name]) => test(name)));
  const moreFields = more && createMoreFields('more-fields', more.summary, pickFields(isMore), more);

  // 접어 둔 칸이 틀렸으면 펼쳐서 보여준다.
  function tell(errors) {
    if (Object.keys(errors).some(isMore)) moreFields.open();
    showErrors(fields, errors);
  }

  function submit(event) {
    event.preventDefault();
    formError.hidden = true;
    const values = Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, field.control.value]));
    if (checkbox) values[checkbox.name] = checkbox.input.checked;
    const parsed = parse(values);
    if (!parsed.ok) {
      tell(parsed.errors);
      return;
    }
    showErrors(fields, {});
    const result = onSave(parsed.fields);
    if (result.ok) return;
    if (result.error.code === 'duplicate-name') {
      tell({ name: result.error.message });
      return;
    }
    if (result.error.code === 'duplicate-alias') {
      tell({ [result.error.field]: result.error.message });
      return;
    }
    formError.textContent = `${result.error.message} 입력한 내용은 남아 있습니다.`;
    formError.hidden = false;
  }

  return h('form', { novalidate: true, onsubmit: submit },
    Object.values(pickFields((name) => !isMore(name))).map((field) => field.element),
    checkbox ? h('label', { class: 'check' }, checkbox.input, h('span', {}, checkbox.label)) : null,
    moreFields?.element,
    formError,
    h('div', { class: 'form-actions' },
      h('button', { type: 'submit', class: 'primary wide' }, previous ? '수정 저장' : addLabel),
      onDelete ? button('삭제', onDelete, { class: 'danger wide' }) : null));
}
