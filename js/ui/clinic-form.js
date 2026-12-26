// 병원 정보 입력. 병원 관리 화면과, 방문·약을 등록하다 여는 새 병원 창이 함께 쓴다.

import { parseClinicForm } from '../rules/clinics.js';
import { button, h } from './dom.js';
import { createField, showErrors } from './field.js';

const textInput = (props = {}) => h('input', { type: 'text', autocomplete: 'off', ...props });

/** onSave(fields)는 저장 결과를 돌려준다. 실패해도 입력한 내용은 그대로 남는다. */
export function createClinicForm({ previous = null, onSave, onCancel, onDelete = null }) {
  const fields = {
    name: createField('clinic-name', '병원 이름', textInput()),
    phone: createField('clinic-phone', '전화번호 (선택)', textInput({ type: 'tel' })),
    address: createField('clinic-address', '주소 (선택)', h('textarea', { rows: '2', autocomplete: 'off' })),
    memo: createField('clinic-memo', '메모 (선택)', h('textarea', { rows: '2' })),
  };
  fields.phone.element.append(h('p', { class: 'hint' }, '숫자만 입력하면 하이픈(-)을 넣어 드립니다.'));
  fields.address.element.append(h('p', { class: 'hint' }, '직접 쓰거나 지도 앱에서 복사해 붙여넣으세요.'));
  const sensitive = h('input', { type: 'checkbox', id: 'clinic-sensitive' });
  const formError = h('p', { class: 'field-error', role: 'alert', hidden: true });

  if (previous) {
    for (const [name, field] of Object.entries(fields)) field.control.value = previous[name] ?? '';
    sensitive.checked = previous.sensitive;
  }

  function submit(event) {
    event.preventDefault();
    formError.hidden = true;
    const values = Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, field.control.value]));
    const parsed = parseClinicForm({ ...values, sensitive: sensitive.checked });
    showErrors(fields, parsed.ok ? {} : parsed.errors);
    if (!parsed.ok) return;
    const result = onSave(parsed.fields);
    if (result.ok) return;
    if (result.error.code === 'duplicate-clinic') {
      showErrors(fields, { name: result.error.message });
      return;
    }
    formError.textContent = `${result.error.message} 입력한 내용은 남아 있습니다.`;
    formError.hidden = false;
  }

  return h('form', { novalidate: true, onsubmit: submit },
    Object.values(fields).map((field) => field.element),
    h('label', { class: 'check' }, sensitive, h('span', {}, '이 병원의 방문과 약을 현황판에서 이름 숨기기')),
    formError,
    h('div', { class: 'form-actions' },
      h('button', { type: 'submit', class: 'primary' }, previous ? '수정 저장' : '병원 추가'),
      button('돌아가기', onCancel),
      onDelete ? button('삭제', onDelete, { class: 'danger' }) : null));
}
