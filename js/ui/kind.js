// 종류를 구분하는 색과 아이콘. 모든 화면이 함께 쓴다. 색은 kind- 클래스가 정한다.

import { h, svg } from './dom.js';

/** 화면에 보여주는 종류의 순서. */
export const KIND_ORDER = ['visit', 'medicine', 'payment'];

const SHAPES = {
  // 십자
  visit: () => [svg('path', { d: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z', class: 'icon-fill' })],
  // 반을 칠한 캡슐
  medicine: () => [svg('g', { transform: 'rotate(-45 12 12)' },
    svg('path', { d: 'M12 7.5H6.5a4.5 4.5 0 0 0 0 9H12z', class: 'icon-fill' }),
    svg('rect', { x: '2', y: '7.5', width: '20', height: '9', rx: '4.5', class: 'icon-line' }))],
  // 카드
  payment: () => [
    svg('rect', { x: '2.5', y: '5', width: '19', height: '14', rx: '2.5', class: 'icon-line' }),
    svg('rect', { x: '2.5', y: '8.5', width: '19', height: '4', class: 'icon-fill' })],
};

export function kindIcon(type) {
  return svg('svg', { class: 'kind-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, SHAPES[type]());
}

/** 종류 색을 띠로 깐 제목. */
export function kindHeading(type, text) {
  return h('h2', { class: `kind-head kind-${type}` }, kindIcon(type), h('span', {}, text));
}
