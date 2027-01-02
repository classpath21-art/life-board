// 완료와 완료 취소. 받은 데이터는 바꾸지 않고 새 데이터를 돌려준다.

import { nextDueDate, todayLocal } from './dates.js';
import { findEntry } from './catalog.js';
import { newId } from './items.js';

function failure(code, message) {
  return { ok: false, error: { code, message } };
}

function replaceItem(items, changed) {
  return items.map((item) => (item.id === changed.id ? changed : item));
}

// 완료한 일정에서 만들어지는 다음 회차. 표현할 수 없는 날짜가 되면 null.
function buildNext(item, id) {
  const dueDate = nextDueDate(item.repeat, item.dueDate);
  if (dueDate === null) return null;
  const next = { ...item, id, dueDate, repeat: { ...item.repeat }, completedAt: null, nextId: null };
  // 병원비와 들은 말은 다녀온 그 한 번의 것이다.
  if (item.type === 'visit') return { ...next, treatmentCost: null, medicineCost: null, treatmentMethod: null, medicineMethod: null, advice: '' };
  // 납부의 메모는 그 한 번에 대한 것이라 이어받지 않는다. 계속 볼 메모는 납부 대상에 적는다.
  return item.type === 'payment' ? { ...next, memo: '', skipped: false } : next;
}

function sameValue(a, b) {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => sameValue(a[key], b[key]));
}

/** 납입 만기가 있는 납부의 마지막 회차이면 true. 다음 회차가 만기보다 뒤이면 만들지 않는다. */
export function isLastPayment(data, item) {
  const endDate = findEntry(data.payees, item.payeeId)?.endDate ?? null;
  const next = item.repeat ? nextDueDate(item.repeat, item.dueDate) : null;
  return endDate !== null && next !== null && next > endDate;
}

/**
 * 일정을 완료한다. 반복 일정이면 다음 회차를 하나만 만든다.
 * today는 완료한 날이고, changes는 완료하면서 함께 바꿀 항목이다(납부의 amount와 memo, 건너뛸 때의 skipped).
 * 성공: { ok: true, changed, data }. 이미 완료된 일정이면 changed가 false이고 data는 그대로다.
 * 실패: { ok: false, error: { code: 'not-found' | 'date-range', message } }
 */
export function completeItem(data, id, { today = todayLocal(), createId = newId, changes = {} } = {}) {
  const item = data.items.find((candidate) => candidate.id === id);
  if (!item) return failure('not-found', '일정을 찾을 수 없습니다.');
  if (item.completedAt !== null) return { ok: true, changed: false, data };

  const completed = { ...item, ...changes, completedAt: today };
  // 취소할 때 지우지 않고 남겨 둔 다음 회차가 있으면 새로 만들지 않는다.
  const hasNext = item.nextId !== null && data.items.some((candidate) => candidate.id === item.nextId);
  if (!item.repeat || hasNext || isLastPayment(data, item)) {
    return { ok: true, changed: true, data: { ...data, items: replaceItem(data.items, completed) } };
  }

  const next = buildNext(completed, createId());
  if (!next) return failure('date-range', '다음 회차의 날짜를 만들 수 없습니다.');
  completed.nextId = next.id;
  return { ok: true, changed: true, data: { ...data, items: [...replaceItem(data.items, completed), next] } };
}

/**
 * 완료를 취소하고 그때 생긴 다음 회차를 지운다.
 * 다음 회차가 이미 완료되었거나 수정되었으면 지우지 않고 notice로 알린다.
 * 성공: { ok: true, changed, data, notice: null | { code: 'next-completed' | 'next-edited', message }, undone }
 * undone은 redoComplete로 다시 완료할 때 쓴다.
 * 실패: { ok: false, error: { code: 'not-found', message } }
 */
export function undoComplete(data, id) {
  const item = data.items.find((candidate) => candidate.id === id);
  if (!item) return failure('not-found', '일정을 찾을 수 없습니다.');
  if (item.completedAt === null) return { ok: true, changed: false, data, notice: null };

  const next = data.items.find((candidate) => candidate.id === item.nextId);
  let notice = null;
  if (next && next.completedAt !== null) {
    notice = { code: 'next-completed', message: '다음 회차가 이미 완료되어 지우지 않았습니다.' };
  } else if (next && !(item.repeat && sameValue(next, buildNext(item, next.id)))) {
    notice = { code: 'next-edited', message: '다음 회차의 내용이 처음 만들어진 것과 달라 지우지 않았습니다.' };
  }

  // 다음 회차를 남기면 연결도 남겨서, 다시 완료해도 중복으로 만들지 않게 한다.
  const reopened = { ...item, completedAt: null, nextId: notice ? item.nextId : null, ...(item.type === 'payment' && { skipped: false }) };
  const items = replaceItem(data.items, reopened)
    .filter((candidate) => notice || !next || candidate.id !== next.id);
  const removed = next && !notice ? { item: next, index: data.items.indexOf(next) } : null;
  return { ok: true, changed: true, data: { ...data, items }, notice, undone: { item, reopened, removed } };
}

/** 완료 취소를 되돌린다. undone은 undoComplete의 결과에 있다. 그 사이에 그 일정이 바뀌었으면 되돌리지 않는다. */
export function redoComplete(data, { item, reopened, removed }) {
  const current = data.items.find((candidate) => candidate.id === item.id);
  if (!current || !sameValue(current, reopened)) return failure('changed', '그 사이에 일정이 바뀌어 되돌리지 않았습니다.');
  const items = replaceItem(data.items, item);
  return { ok: true, data: { ...data, items: removed ? items.toSpliced(removed.index, 0, removed.item) : items } };
}
