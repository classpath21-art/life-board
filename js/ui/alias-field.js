// 부르는 다른 말의 칸. 병원, 납부 대상, 생활 종류의 입력 화면이 함께 쓴다.

import { h, labeled } from './dom.js';
import { createField, textInput } from './field.js';

export const ALIAS_LABEL = '부르는 다른 말';

export function createAliasField(id, example) {
  const field = createField(id, `${ALIAS_LABEL} (선택)`, textInput(), 'mic');
  field.element.append(h('p', { class: 'hint' }, `말로 등록하거나 찾을 때 이렇게 불러도 알아듣습니다. 쉼표로 나눕니다. 예: ${example}`));
  return field;
}

/** 관리 화면에 보일 줄. 적은 것이 없으면 null이다. */
export const aliasLine = ({ aliases }) => (aliases.length > 0 ? h('p', {}, labeled(ALIAS_LABEL, aliases.join(', '))) : null);
