// 종류를 구분하는 색과 아이콘. 모든 화면이 함께 쓴다. 색은 kind- 클래스가 정한다.

import { button, h } from './dom.js';
import { formatLaterMonth, formatRelative } from './format.js';
import { icon, iconBadge } from './icon.js';

/** 화면에 보여주는 종류의 순서. */
export const KIND_ORDER = ['visit', 'medicine', 'payment', 'life'];
export const KIND_ICON = { visit: 'hospital', medicine: 'pill', payment: 'card', life: 'calendar', pension: 'bank' };

export const kindIcon = (type) => icon(KIND_ICON[type], `kind-icon kind-${type}`);
export const kindBadge = (type) => iconBadge(KIND_ICON[type], type);

/** 종류 아이콘을 붙인 제목. */
export function kindHeading(type, text) {
  return h('h2', { class: 'kind-head' }, kindBadge(type), h('span', {}, text));
}

/**
 * 아직 기록하지 않은 일에 앱이 묻는 말. 누르면 했다고 기록하거나 확인하는 창을 연다.
 * 그림 없이 물음표가 있는 말이면 아직, 체크가 있으면 끝난 것이다. 끝난 뒤의 말(납부 완료)과 같은 말을 쓰지 않는다.
 */
export const ASK_LABEL = { payment: '납부했어요?', visit: '다녀왔어요?', medicine: '다 먹었어요?', pension: '입금됐어요?', dose: '먹었어요?', claim: '청구했어요?', life: '했어요?' };

/** 묻는 말의 버튼. 종류와 관계없이 같은 모양과 색이다. */
export function completeButton(label, onclick, { class: className = '', ...props } = {}) {
  return button(label, onclick, { ...props, class: `complete ${className}`.trim() });
}

/** 줄 전체를 눌러 완료를 기록하는 곳에 넣는 표시. 묻는 말의 버튼과 같은 모양이다. 버튼 안에 넣는다. */
export const completeMark = (label) => h('span', { class: 'complete-mark' }, label);

/** 상태 글자. 예정은 종류의 색이고, 끝난 것은 종류와 관계없이 체크와 같은 색이다. */
export const statusText = (status, type, label) => h('span', { class: `tag tag-${status}${status === 'planned' ? ` tag-${type}` : ''}` },
  status === 'done' ? icon('check') : null, label);

/** 며칠 남았는지. 이번 달이 아니면 앞에 달을 붙인다. 달이 바뀌는 것을 날짜를 읽지 않아도 알게 한다. */
export function dueBadges(date, today) {
  const month = formatLaterMonth(date, today);
  return [month ? h('span', { class: 'due-month' }, h('span', { class: 'month-badge' }, month), '·') : null, h('span', { class: 'badge' }, formatRelative(date, today))];
}
