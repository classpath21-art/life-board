// 종류를 구분하는 색과 아이콘. 모든 화면이 함께 쓴다. 색은 kind- 클래스가 정한다.

import { button, h } from './dom.js';
import { icon, iconBadge } from './icon.js';

/** 화면에 보여주는 종류의 순서. */
export const KIND_ORDER = ['visit', 'medicine', 'payment'];
export const KIND_ICON = { visit: 'hospital', medicine: 'pill', payment: 'card', pension: 'bank' };

export const kindIcon = (type) => icon(KIND_ICON[type], `kind-icon kind-${type}`);
export const kindBadge = (type) => iconBadge(KIND_ICON[type], type);

/** 종류 아이콘을 붙인 제목. */
export function kindHeading(type, text) {
  return h('h2', { class: 'kind-head' }, kindBadge(type), h('span', {}, text));
}

/** 줄 전체를 눌러 완료를 기록하는 곳에 넣는 표시. 완료 버튼과 같은 모양이다. 버튼 안에 넣는다. */
export const completeMark = (label, tone) => h('span', { class: `complete-mark tone-${tone}` }, icon('check'), h('span', {}, label));

/** 챙겼다고 기록하는 버튼. 고르는 버튼과 헷갈리지 않게 체크를 붙인다. */
export function completeButton(label, tone, onclick, { class: className = '', ...props } = {}) {
  return button([icon('check'), h('span', {}, label)], onclick, { ...props, class: `complete tone-${tone} ${className}`.trim() });
}
