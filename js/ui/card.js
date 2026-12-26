// 일정 카드. 현황판과 전체 화면이 함께 쓴다.

import { classifyDueDate, medicineDaysLeft } from '../rules/dates.js';
import { button, h } from './dom.js';
import { DUE_LABEL, TYPE_LABEL, formatDate, formatMoney, formatRelative, formatRepeat, formatTime } from './format.js';

function detailText(item, today) {
  if (item.type === 'payment') return item.amount === null ? '금액 미입력' : formatMoney(item.amount);
  if (item.type === 'visit') return item.time === null ? '시간 미정' : formatTime(item.time);
  return `남은 약 ${medicineDaysLeft(item, today)}일분`;
}

/** 현황판 카드. sensitive이면 이름 대신 종류와 숨김 표시만 보여주고 처방 병원도 숨긴다. */
export function boardCard(item, today, actions) {
  const name = item.sensitive ? `${TYPE_LABEL[item.type]} (이름 숨김)` : item.title;
  return h('li', { class: `card ${classifyDueDate(item.dueDate, today)}` },
    h('div', { class: 'card-main' },
      h('p', { class: 'card-meta' },
        h('span', { class: 'badge' }, formatRelative(item.dueDate, today)),
        item.sensitive ? null : h('span', {}, TYPE_LABEL[item.type])),
      h('h3', { class: 'card-title' }, name),
      item.clinic && !item.sensitive ? h('p', {}, `처방 병원 ${item.clinic}`) : null,
      h('p', {}, `${DUE_LABEL[item.type]} ${formatDate(item.dueDate, today)}`),
      h('p', { class: 'card-detail' }, detailText(item, today))),
    button('완료', () => actions.complete(item), { class: 'primary', 'aria-label': `${name} 완료` }));
}

/** 전체 화면 카드. 본문을 누르면 수정한다. */
export function listCard(item, today, actions) {
  const done = item.completedAt !== null;
  return h('li', { class: `card ${done ? 'done' : classifyDueDate(item.dueDate, today)}` },
    h('button', { type: 'button', class: 'card-main card-open', onclick: () => actions.edit(item.id) },
      h('span', { class: 'card-meta' },
        h('span', { class: 'badge' }, done ? '완료' : formatRelative(item.dueDate, today)),
        h('span', {}, TYPE_LABEL[item.type]),
        item.repeat ? h('span', {}, formatRepeat(item.repeat)) : null,
        item.sensitive ? h('span', {}, '민감') : null),
      h('span', { class: 'card-title' }, item.title),
      item.clinic ? h('span', {}, `처방 병원 ${item.clinic}`) : null,
      h('span', {}, `${DUE_LABEL[item.type]} ${formatDate(item.dueDate, today)}`),
      done
        ? h('span', {}, `완료일 ${formatDate(item.completedAt, today)}`)
        : h('span', { class: 'card-detail' }, detailText(item, today)),
      item.memo ? h('span', { class: 'card-memo' }, item.memo) : null,
      h('span', { class: 'card-hint' }, '눌러서 수정')),
    done
      ? button('완료 취소', () => actions.undoComplete(item.id), { 'aria-label': `${item.title} 완료 취소` })
      : button('완료', () => actions.complete(item), { class: 'primary', 'aria-label': `${item.title} 완료` }));
}
