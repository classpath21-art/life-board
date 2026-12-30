// 약 관리의 알레르기·부작용 묶음과 입력칸.

import { parseAllergyForm } from '../rules/hospital.js';
import { button, h } from './dom.js';
import { createEntryForm } from './entry-form.js';
import { createField, textInput } from './field.js';
import { foldGroup } from './fold.js';
import { iconBadge } from './icon.js';
import { rowAction } from './row.js';

/** 약 관리의 맨 위에 두는 묶음. state는 createFoldState의 결과다. */
export function allergyFold(state, allergies, actions) {
  return foldGroup(state, 'allergies', {
    picture: 'info', tone: 'danger', title: '알레르기·부작용', line: '병원에서 보여 주기의 맨 위에 나옵니다',
    count: allergies.length > 0 ? `${allergies.length}개` : null,
  }, h('div', { class: 'fold-box' },
    allergies.toSorted((a, b) => a.name.localeCompare(b.name, 'ko')).map(({ id, name, symptom }) => button([iconBadge('info', 'danger'),
      h('span', { class: 'row-text' }, h('strong', {}, name), symptom ? h('span', { class: 'row-note' }, symptom) : null),
      rowAction('수정')], () => actions.editAllergy(id), { class: 'row' })),
    h('div', { class: 'allergy-add' }, button('알레르기·부작용 추가', actions.addAllergy))));
}

export function createAllergyForm(options) {
  const fields = {
    name: createField('allergy-name', '무엇에', textInput(), 'info'),
    symptom: createField('allergy-symptom', '어떤 증상 (선택)', textInput(), 'note'),
  };
  fields.name.element.append(h('p', { class: 'hint' }, '약 이름, 조영제, 음식처럼 알레르기나 부작용이 있던 것을 적으세요.'));
  fields.symptom.element.append(h('p', { class: 'hint' }, '예: 두드러기, 속쓰림. 앱은 새 약과 맞는지 확인하지 않으니 병원과 약국에 직접 알려 주세요.'));
  return createEntryForm({ ...options, fields, parse: parseAllergyForm, addLabel: '추가' });
}
