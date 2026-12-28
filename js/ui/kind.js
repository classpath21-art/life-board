// 종류를 구분하는 색과 아이콘. 모든 화면이 함께 쓴다. 색은 kind- 클래스가 정한다.

import { h } from './dom.js';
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
