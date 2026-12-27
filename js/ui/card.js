// 일정 카드. 현황판과 전체 화면이 함께 쓴다.

import { findEntry } from '../rules/catalog.js';
import { classifyDueDate, medicineDaysLeft } from '../rules/dates.js';
import { itemStatus } from '../rules/lists.js';
import { isHidden, itemTitle } from '../rules/names.js';
import { button, h, labeled } from './dom.js';
import {
  DONE_LABEL, DUE_LABEL, TYPE_LABEL, formatDate, formatMoney, formatRelative, formatRepeat, formatStatus, formatTime,
} from './format.js';
import { kindBadge } from './kind.js';
import { medicineBadge } from './look.js';

function detailText(item, today) {
  if (item.type === 'payment') return item.amount === null ? '금액 미입력' : formatMoney(item.amount);
  if (item.type === 'visit') return item.time === null ? '시간 미정' : formatTime(item.time);
  return labeled('남은 약', `${medicineDaysLeft(item, today)}일분`);
}

// 제목 아래에 붙는 줄: 방문은 목적, 약은 복용 방법과 처방 병원.
function subtitles(item, data) {
  if (item.type === 'visit') return item.title ? [item.title] : [];
  const directions = findEntry(data.medicines, item.medicineId)?.directions;
  const clinic = findEntry(data.clinics, item.clinicId);
  return [directions && labeled('복용 방법', directions), clinic && labeled('처방 병원', clinic.name)].filter(Boolean);
}

// 이름을 숨긴 약은 모양과 색도 숨긴다.
function badgeOf(item, data, hidden = false) {
  if (item.type !== 'medicine') return kindBadge(item.type);
  return medicineBadge(hidden ? null : findEntry(data.medicines, item.medicineId));
}

function doneButton(item, name, actions) {
  const label = DONE_LABEL[item.type];
  return button(label, () => actions.complete(item), { class: 'primary', 'aria-label': `${name} ${label}` });
}

export function statusTag(item, today) {
  const status = itemStatus(item, today);
  return h('span', { class: `tag tag-${status}${status === 'planned' ? ` tag-${item.type}` : ''}` }, formatStatus(item.type, status));
}

/** 현황판 카드. 일정이나 병원이 이름 숨기기이면 종류와 숨김 표시만 보여준다. */
export function boardCard(item, data, today, actions) {
  const hidden = isHidden(item, data);
  const name = hidden ? `${TYPE_LABEL[item.type]} (이름 숨김)` : itemTitle(item, data);
  const extras = hidden ? [] : subtitles(item, data);
  return h('li', { class: `card kind-${item.type} ${classifyDueDate(item.dueDate, today)}` },
    h('div', { class: 'card-main' },
      h('p', { class: 'card-meta' },
        h('span', { class: 'badge' }, formatRelative(item.dueDate, today)),
        statusTag(item, today)),
      h('h3', { class: 'card-title' }, badgeOf(item, data, hidden), h('span', {}, name)),
      extras.map((text) => h('p', {}, text)),
      h('p', {}, labeled(DUE_LABEL[item.type], formatDate(item.dueDate, today))),
      h('p', { class: 'card-detail' }, detailText(item, today))),
    doneButton(item, name, actions));
}

/** 전체 화면 카드. 본문을 누르면 수정한다. */
export function listCard(item, data, today, actions) {
  const name = itemTitle(item, data);
  const extras = subtitles(item, data);
  const condition = findEntry(data.medicines, item.medicineId)?.condition;
  const done = item.completedAt !== null;
  return h('li', { class: `card kind-${item.type} ${done ? 'done' : classifyDueDate(item.dueDate, today)}` },
    h('button', { type: 'button', class: 'card-main card-open', onclick: () => actions.edit(item.id) },
      h('span', { class: 'card-meta' },
        done ? null : h('span', { class: 'badge' }, formatRelative(item.dueDate, today)),
        statusTag(item, today),
        item.repeat ? h('span', {}, formatRepeat(item.repeat)) : null,
        isHidden(item, data) ? h('span', {}, '민감') : null),
      h('span', { class: 'card-title' }, badgeOf(item, data), h('span', {}, name)),
      condition ? h('span', {}, labeled('관련 병명', condition)) : null,
      extras.map((text) => h('span', {}, text)),
      h('span', {}, labeled(DUE_LABEL[item.type], formatDate(item.dueDate, today))),
      done
        ? h('span', {}, labeled('완료 표시한 날', formatDate(item.completedAt, today)))
        : h('span', { class: 'card-detail' }, detailText(item, today)),
      item.memo ? h('span', { class: 'card-memo' }, item.memo) : null,
      h('span', { class: 'card-hint' }, '눌러서 수정')),
    done
      ? button('완료 취소', () => actions.undoComplete(item.id), { 'aria-label': `${name} 완료 취소` })
      : doneButton(item, name, actions));
}
