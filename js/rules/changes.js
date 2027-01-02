// 일정 등록, 수정, 삭제. 받은 데이터는 바꾸지 않고 새 데이터를 돌려준다.

import { completeItem, undoComplete } from './completion.js';
import { daysBetween } from './dates.js';
import { createItem } from './items.js';
import { addMeasures, newMeasures } from './measures.js';
import { restoreQuestion, takeAsked } from './questions.js';

const notFound = () => ({ ok: false, error: { code: 'not-found', message: '일정을 찾을 수 없습니다.' } });

function sameRepeat(a, b) {
  return Boolean(a && b) && a.kind === b.kind && a.months === b.months;
}

/**
 * 입력값으로 일정을 만든다. previous가 있으면 id와 완료 상태를 이어받는다.
 * 기한과 반복이 그대로면 원래 기준일을 지키고, 하나라도 바뀌면 새 기한이 기준일이 된다.
 * paidDate는 이미 낸 납부의 낸 날을 고칠 때만 있다.
 */
export function buildItem({ paidDate = null, ...fields }, previous = null) {
  if (!previous) return createItem(fields);
  const item = {
    ...createItem(fields, previous.id),
    completedAt: previous.completedAt === null ? null : paidDate ?? previous.completedAt,
    nextId: previous.nextId,
  };
  if (item.type === 'payment') item.skipped = previous.skipped;
  // 병원비와 들은 말의 칸은 다녀온 방문에만 있다. 칸이 없었으면 적어 둔 것을 그대로 둔다.
  if (item.type === 'visit') {
    for (const key of ['treatmentCost', 'medicineCost', 'treatmentMethod', 'medicineMethod', 'advice']) if (fields[key] === undefined) item[key] = previous[key];
    // 금액을 지우면 낸 방법도 없다.
    if (item.treatmentCost === null) item.treatmentMethod = null;
    if (item.medicineCost === null) item.medicineMethod = null;
  }
  if (item.dueDate === previous.dueDate && sameRepeat(item.repeat, previous.repeat)) {
    item.repeat.anchorDate = previous.repeat.anchorDate;
  }
  return item;
}

export function addItem(data, item) {
  return { ok: true, data: { ...data, items: [...data.items, item] } };
}

/**
 * 새로 등록하려는 방문이나 납부와 겹칠 수 있는, 같은 병원이나 납부 대상의 미완료 일정. 날짜가 가장 가까운 것이고 없으면 null이다.
 * 오늘이나 지난 방문은 다녀온 기록일 수 있어 날짜가 같을 때만 겹친 것으로 본다.
 */
export function findPending(data, item, today) {
  const key = { visit: 'clinicId', payment: 'payeeId' }[item.type];
  if (!key || item[key] === null) return null;
  const distance = ({ dueDate }) => Math.abs(daysBetween(item.dueDate, dueDate));
  return data.items
    .filter((other) => other.type === item.type && other[key] === item[key] && other.completedAt === null)
    .filter((other) => item.type === 'payment' || item.dueDate > today || other.dueDate === item.dueDate)
    .toSorted((a, b) => distance(a) - distance(b))[0] ?? null;
}

/**
 * 등록하려던 내용을 이미 있는 일정에 옮길 때의 입력값. 적은 것만 바꾸고 비운 칸은 원래 값을 지킨다.
 * 납부의 내는 주기는 처음 값이 늘 매월이라 바꾸려던 것인지 알 수 없으므로 원래 것을 지킨다.
 */
export function mergeFields(existing, item) {
  const { type, dueDate } = item;
  const repeat = type === 'visit' && item.repeat ? item.repeat : existing.repeat;
  const { anchorDate, ...rule } = repeat ?? {};
  const isNewMemo = item.memo !== '' && item.memo !== existing.memo;
  return {
    type, dueDate,
    title: item.title || existing.title,
    sensitive: existing.sensitive || item.sensitive,
    memo: isNewMemo ? [existing.memo, item.memo].filter(Boolean).join('\n') : existing.memo,
    repeat: repeat ? rule : null,
    ...(type === 'visit'
      ? { clinicId: existing.clinicId, time: item.time ?? existing.time }
      : { payeeId: existing.payeeId, amount: item.amount ?? existing.amount }),
  };
}

/** 이어서 등록하려는 것과 같은 미완료 일정. 방문은 병원과 날짜, 약은 약과 기간이 같고, 시간을 둘 다 적었으면 시간도 같아야 한다. */
function findSame(items, added) {
  return items.find((item) => item.type === added.type && item.completedAt === null && item.dueDate === added.dueDate
    && (added.type === 'visit'
      ? added.clinicId !== null && item.clinicId === added.clinicId && (item.time === added.time || item.time === null || added.time === null)
      : added.medicineId !== null && item.medicineId === added.medicineId && item.startDate === added.startDate)) ?? null;
}

/**
 * 방문이나 약을 끝낸 것으로 한 번에 기록한다. changes는 함께 적은 병원비와 들은 말, added는 이어서 등록할 일정이다.
 * isNew이면 이미 다녀온 방문을 등록하는 것이라 방문일에 끝낸 것으로 하고, 반복이면 다음 회차도 만든다.
 * 완료 이력에서 취소하고 다시 끝내면 앞서 이어서 등록한 것이 남아 있다. 같은 것이 있으면 새로 만들지 않고 existing으로 돌려준다.
 * 그때 시간이 비어 있었으면 새로 적은 시간을 채운다.
 * 방문이면 그 병원의 물어본 것을 목록에서 빼고 taken으로 돌려준다. measures는 함께 적은 혈압과 혈당이고, 이미 있는 것과 같지 않아 새로 넣은 것을 measured로 돌려준다.
 * 돌려주는 모양은 completeItem과 같다. 하나라도 할 수 없으면 아무것도 바꾸지 않는다.
 */
export function finishItem(data, item, options) {
  const result = finishOne(data, item, options);
  if (!result.ok || !result.changed || item.type !== 'visit') return result;
  const { data: withMeasures, added: measured } = addMeasures(result.data, newMeasures(result.data, options?.measures ?? []));
  return { ...result, ...takeAsked(withMeasures, item.clinicId), measured };
}

function finishOne(data, item, { changes = {}, added = null, isNew = false, ...options } = {}) {
  const result = isNew
    ? completeItem(addItem(data, item).data, item.id, { today: item.dueDate, changes, ...options })
    : completeItem(data, item.id, { changes, ...options });
  if (!result.ok || !result.changed || !added) return result;
  const same = findSame(result.data.items, added);
  if (!same) return { ...result, data: addItem(result.data, added).data };
  const existing = same.type === 'visit' && same.time === null ? { ...same, time: added.time } : same;
  return { ...result, existing, data: { ...result.data, items: result.data.items.map((candidate) => (candidate === same ? existing : candidate)) } };
}

export function updateItem(data, id, fields) {
  const previous = data.items.find((item) => item.id === id);
  if (!previous) return notFound();
  const changed = buildItem(fields, previous);
  return { ok: true, data: { ...data, items: data.items.map((item) => (item.id === id ? changed : item)) } };
}

/** 되돌릴 수 있도록 지운 일정과 자리를 함께 돌려준다. */
export function removeItem(data, id) {
  const index = data.items.findIndex((item) => item.id === id);
  if (index < 0) return notFound();
  return { ok: true, data: { ...data, items: data.items.toSpliced(index, 1) }, removed: data.items[index], index };
}

/** 지운 일정을 원래 자리에 돌려놓는다. 이미 있으면 그대로 둔다. */
export function restoreItem(data, item, index) {
  if (data.items.some((candidate) => candidate.id === item.id)) return { ok: true, changed: false, data };
  return { ok: true, data: { ...data, items: data.items.toSpliced(index, 0, item) } };
}

/**
 * 완료를 취소하고, 완료 직후 이어서 등록한 일정(added)도 지운다.
 * 그 일정이 그 사이에 바뀌었으면 지우지 않고 notice로 알린다.
 * original은 완료하기 전의 일정이다. 있으면 완료하면서 바꾼 금액과 메모, 병원비도 되돌린다.
 * taken은 완료하면서 목록에서 뺀 물어본 것이다. 제자리에 돌려놓는다.
 * measured는 완료하면서 함께 넣은 혈압과 혈당이다. 그 사이에 고친 것은 남긴다.
 * isNew이면 다녀온 방문을 새로 등록한 것이므로 그 방문도 지운다.
 */
export function undoCompleteAndAdded(data, id, added, original = null, isNew = false, taken = [], measured = []) {
  const result = undoOne(data, id, added, original, isNew);
  if (!result.ok) return result;
  const texts = measured.map((entry) => JSON.stringify(entry));
  const measures = result.data.measures.filter((entry) => !texts.includes(JSON.stringify(entry)));
  return { ...result, data: { ...taken.reduce((restored, one) => restoreQuestion(restored, one).data, result.data), measures } };
}

function undoOne(data, id, added, original, isNew) {
  let result = undoComplete(data, id);
  if (result.ok && original) {
    const keys = { payment: ['amount', 'memo'], visit: ['treatmentCost', 'medicineCost', 'treatmentMethod', 'medicineMethod', 'advice'] }[original.type] ?? [];
    const before = Object.fromEntries(keys.map((key) => [key, original[key]]));
    result = { ...result, data: { ...result.data, items: result.data.items.map((item) => (item.id === id ? { ...item, ...before } : item)) } };
  }
  if (result.ok && isNew && !result.notice) {
    // 그 사이에 고쳤으면 고친 것이 사라지지 않게 남긴다.
    const same = JSON.stringify(result.data.items.find((item) => item.id === id)) === JSON.stringify(original);
    result = same
      ? { ...result, data: removeItem(result.data, id).data }
      : { ...result, notice: { code: 'new-edited', message: '등록한 방문은 내용이 바뀌어 지우지 않았습니다.' } };
  }
  if (!result.ok || !added) return result;
  const current = result.data.items.find((item) => item.id === added.id);
  if (!current) return result;
  if (JSON.stringify(current) !== JSON.stringify(added)) {
    return { ...result, notice: { code: 'added-edited', message: '이어서 등록한 일정은 내용이 바뀌어 지우지 않았습니다.' } };
  }
  return { ...result, data: removeItem(result.data, added.id).data };
}
