// 일정 카드. 현황판과 일정 목록이 함께 쓴다.

import { findEntry } from '../rules/catalog.js';
import { classifyDueDate, medicineDaysLeft } from '../rules/dates.js';
import { itemStatus } from '../rules/lists.js';
import { isHidden, itemTitle } from '../rules/names.js';
import { canBeOuting, outingOf } from '../rules/notes.js';
import { payKindOf } from '../rules/payees.js';
import { clinicQuestions } from '../rules/questions.js';
import { button, h, labeled } from './dom.js';
import {
  CATEGORY_LABEL, DUE_LABEL, METHOD_LABEL, TYPE_LABEL, formatAmount, formatDate, formatRepeat, formatStatus, formatTime, formatVisitCost,
} from './format.js';
import { ASK_LABEL, completeButton, dueBadges, kindBadge, statusText } from './kind.js';
import { medicineBadge } from './look.js';
import { mustBadge } from './must.js';
import { questionsButton } from './questions.js';
import { goTo, rowAction } from './row.js';

function detailText(item, data, today) {
  if (item.type === 'payment') return formatAmount(item, findEntry(data.payees, item.payeeId));
  if (item.type === 'visit') return item.time === null ? '시간 미정' : formatTime(item.time);
  if (item.type === 'life') return item.time === null ? null : formatTime(item.time);
  return labeled('남은 약', `${medicineDaysLeft(item, today)}일분`);
}

// 제목 아래에 붙는 줄: 방문은 목적, 약은 복용 방법과 처방 병원, 납부는 기관과 내는 방법.
function subtitles(item, data) {
  if (item.type === 'visit') return item.title ? [item.title] : [];
  if (item.type === 'life') return []; // 누구·무엇은 이름에 붙어 있다.
  if (item.type === 'payment') {
    const payee = findEntry(data.payees, item.payeeId);
    const text = [payee?.organization, METHOD_LABEL[payee?.method]].filter(Boolean).join(' · ');
    return text ? [text] : [];
  }
  const directions = findEntry(data.medicines, item.medicineId)?.directions;
  const clinic = findEntry(data.clinics, item.clinicId);
  return [directions && labeled('복용 방법', directions), clinic && labeled('처방 병원', clinic.name)].filter(Boolean);
}

// 이름을 숨긴 약은 모양과 색도 숨긴다.
function badgeOf(item, data, hidden = false) {
  if (item.type !== 'medicine') return kindBadge(item.type);
  return medicineBadge(hidden ? null : findEntry(data.medicines, item.medicineId));
}

// 꼭 챙길 약이면 이름 옆에 표시한다. 이름을 숨긴 약에도 붙인다.
const mustOf = (item, data) => (findEntry(data.medicines, item.medicineId)?.must ? mustBadge() : null);

function doneButton(item, name, actions) {
  const label = ASK_LABEL[item.type];
  return completeButton(label, () => actions.complete(item), { 'aria-label': `${name} ${label}` });
}

function doneDateLabel(item) {
  if (item.skipped) return '건너뛴 날';
  return item.type === 'payment' ? '낸 날' : '완료 표시한 날';
}

export function statusTag(item, data, today) {
  const status = itemStatus(item, today);
  const isAuto = findEntry(data.payees, item.payeeId)?.method === 'auto';
  return statusText(status, item.type, formatStatus(item.type, status, isAuto));
}

// 상태가 이미 오늘이라고 말하면 날수를 되풀이하지 않는다.
const relativeText = (item, today) => (itemStatus(item, today) === 'today' ? null : dueBadges(item.dueDate, today));

/**
 * 현황판 카드. 일정이나 그 병원, 납부 대상이 이름 숨기기이면 종류와 숨김 표시만 보여준다.
 * inFold는 묶음을 펼친 안에 있을 때다. 묶음의 제목에 있는 그림과 상태, 달 제목에 있는 연도를 되풀이하지 않는다. 약의 그림은 알아보는 데 필요해 남긴다.
 */
export function boardCard(item, data, today, actions, { inFold = false } = {}) {
  const isMedicine = item.type === 'medicine';
  const date = formatDate(item.dueDate, inFold ? item.dueDate : today);
  const hidden = isHidden(item, data);
  const name = hidden ? `${TYPE_LABEL[item.type]} (이름 숨김)` : itemTitle(item, data);
  const extras = hidden ? [] : subtitles(item, data);
  const showsStatus = !inFold || (isMedicine && itemStatus(item, today) === 'planned');
  return h('li', { class: `card kind-${item.type} ${classifyDueDate(item.dueDate, today)}` },
    h('div', { class: 'card-main' },
      h('p', { class: 'card-meta' },
        showsStatus ? relativeText(item, today) : dueBadges(item.dueDate, today),
        showsStatus ? statusTag(item, data, today) : null),
      h('div', { class: 'card-body' },
        h('h3', { class: 'card-title' }, inFold && !isMedicine ? null : badgeOf(item, data, hidden), h('span', {}, name), mustOf(item, data)),
        extras.map((text) => h('p', {}, text)),
        h('p', {}, labeled(DUE_LABEL[item.type], h('span', { class: 'keep' }, date))),
        detailText(item, data, today) ? h('p', { class: 'card-detail' }, detailText(item, data, today)) : null)),
    doneButton(item, name, actions),
    // 확인할 일은 오늘 할 일만 보이도록 적어 둔 것이 있을 때만 둔다.
    item.type === 'visit' && (inFold || clinicQuestions(data, item.clinicId).length > 0) ? questionsButton(data, item.clinicId, name, actions) : null);
}

// 한 생활 일정을 나들이로 이어 적거나, 적은 나들이를 여는 버튼.
function outingButton(item, name, data, actions) {
  const written = outingOf(data, item.id);
  if (!written && !canBeOuting(data, item)) return null;
  const label = written ? '나들이 보기' : '나들이로 적기';
  const element = goTo(label, () => actions.writeOuting(item.id));
  element.classList.add('card-more');
  element.setAttribute('aria-label', `${name} ${label}`);
  return element;
}

/**
 * 일정 목록의 카드. 본문을 누르면 수정한다. 종류의 그림은 묶음의 제목에 있으므로 약의 그림만 넣는다.
 * 약의 병명, 복용 방법, 처방 병원은 약 관리에 있으므로 목록이 길어지지 않게 빼고, 왜 찾았는지 알 수 있게 찾을 때(isFound)만 보여준다.
 */
export function listCard(item, data, today, actions, { isFound = false } = {}) {
  const name = itemTitle(item, data);
  const isShort = item.type === 'medicine' && !isFound;
  const extras = isShort ? [] : subtitles(item, data);
  const condition = isShort ? null : findEntry(data.medicines, item.medicineId)?.condition;
  const done = item.completedAt !== null;
  const kind = payKindOf(data, findEntry(data.payees, item.payeeId));
  return h('li', { class: `card kind-${item.type} ${done ? 'done' : classifyDueDate(item.dueDate, today)}` },
    h('button', { type: 'button', class: 'card-main card-open', onclick: () => actions.edit(item.id) },
      h('span', { class: 'card-meta' },
        done ? null : relativeText(item, today),
        statusTag(item, data, today),
        item.repeat ? h('span', {}, formatRepeat(item.repeat)) : null,
        isHidden(item, data) ? h('span', {}, '민감') : null),
      h('span', { class: 'card-body' },
        h('span', { class: 'card-title' }, item.type === 'medicine' ? badgeOf(item, data) : null, h('span', {}, name), mustOf(item, data)),
        condition ? h('span', {}, labeled('관련 병명', condition)) : null,
        kind ? h('span', {}, labeled('종류', `${CATEGORY_LABEL[kind.category]} › ${kind.name}`)) : null,
        extras.map((text) => h('span', {}, text)),
        h('span', {}, labeled(DUE_LABEL[item.type], h('span', { class: 'keep' }, formatDate(item.dueDate, today)))),
        done
          ? [h('span', {}, labeled(doneDateLabel(item), formatDate(item.completedAt, today))),
            item.type === 'payment' && !item.skipped ? h('span', { class: 'card-detail' }, detailText(item, data, today)) : null,
            item.type === 'visit' ? h('span', {}, formatVisitCost(item)) : null]
          : detailText(item, data, today) ? h('span', { class: 'card-detail' }, detailText(item, data, today)) : null,
        item.type === 'visit' && item.advice ? h('span', { class: 'card-memo' }, labeled('들은 말', item.advice)) : null,
        item.memo ? h('span', { class: 'card-memo' }, item.memo) : null,
        rowAction('수정'))),
    done
      ? button(item.skipped ? '건너뜀 취소' : '완료 취소', () => actions.undoComplete(item.id), { 'aria-label': `${name} ${item.skipped ? '건너뜀' : '완료'} 취소` })
      : doneButton(item, name, actions),
    done ? outingButton(item, name, data, actions) : null);
}
