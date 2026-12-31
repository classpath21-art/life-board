// 병원 정보 입력칸.

import { aliasText } from '../rules/aliases.js';
import { parseClinicForm } from '../rules/clinics.js';
import { ALIAS_LABEL, createAliasField } from './alias-field.js';
import { h } from './dom.js';
import { createEntryForm } from './entry-form.js';
import { createField, textInput } from './field.js';

export function createClinicForm({ previous = null, ...options }) {
  const fields = {
    name: createField('clinic-name', '병원 이름', textInput()),
    phone: createField('clinic-phone', '전화번호 (선택)', textInput({ type: 'tel' })),
    address: createField('clinic-address', '주소 (선택)', h('textarea', { rows: '2', autocomplete: 'off' })),
    memo: createField('clinic-memo', '메모 (선택)', h('textarea', { rows: '2' })),
    aliases: createAliasField('clinic-aliases', '동네 내과, 이 치료하는 데'),
  };
  fields.phone.element.append(h('p', { class: 'hint' }, '숫자만 입력하면 하이픈(-)을 넣어 드립니다.'));
  fields.address.element.append(h('p', { class: 'hint' }, '직접 쓰거나 지도 앱에서 복사해 붙여넣으세요.'));
  const checkbox = {
    name: 'sensitive', input: h('input', { type: 'checkbox', id: 'clinic-sensitive' }),
    label: '이 병원의 방문과 약을 현황판에서 이름 숨기기',
  };
  return createEntryForm({
    ...options, previous: previous && { ...previous, aliases: aliasText(previous) }, fields, checkbox, more: { names: ['aliases'], summary: ALIAS_LABEL },
    parse: parseClinicForm, addLabel: '병원 추가',
  });
}
