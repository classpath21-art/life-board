// 지난 방문 한꺼번에 넣기: 붙여넣은 글에서 찾은 날짜와 금액(js/paste/)을 이미 있는 방문과 견주어 넣을 것을 가린다.
// 병원에 낸 돈은 진료비로, 약국에 낸 돈은 같은 날 방문의 약값으로 넣는다.

import { visitDate } from './clinics.js';
import { isValidDate } from './dates.js';
import { parseAmount } from './form.js';
import { createItem } from './items.js';
import { removeUnchanged } from './pastpayments.js';

const COST_OF = { clinic: 'treatmentCost', pharmacy: 'medicineCost' };
const METHOD_OF = { clinic: 'treatmentMethod', pharmacy: 'medicineMethod' };

/**
 * 그 날짜에 넣을 수 있는지. kind는 clinic(병원에 낸 돈)이나 pharmacy(약국에 낸 돈), joined는 함께 새로 넣을 방문의 날짜들이다.
 * amount는 적은 금액(모르면 null)이다.
 * 이 병원에 그날 방문이 없으면 alone이고, 사용자가 고르면 약값만 있는 방문을 새로 만들 수 있다.
 * new 새 방문, fill 이미 있는 방문의 빈 금액 채우기, mark 같은 금액이 이미 있고 낸 방법만 비어 있음, saved 이미 금액이 있음, waiting 아직 다녀왔다고 기록하지 않은 방문이 있음, alone 약값을 붙일 방문이 없음, future 오지 않은 날.
 */
export function pastVisitState(data, clinicId, kind, date, today, { joined = [], amount = null } = {}) {
  if (date > today) return 'future';
  const own = data.items.filter((item) => item.type === 'visit' && item.clinicId === clinicId);
  const visited = own.filter((item) => item.completedAt !== null && visitDate(item) === date);
  if (visited.some((item) => item[COST_OF[kind]] === null)) return 'fill';
  if (visited.some((item) => item[COST_OF[kind]] === amount && item[METHOD_OF[kind]] === null)) return 'mark';
  if (visited.length > 0) return 'saved';
  if (kind === 'pharmacy' && joined.includes(date)) return 'fill';
  if (own.some((item) => item.completedAt === null && item.dueDate === date)) return 'waiting';
  return kind === 'pharmacy' ? 'alone' : 'new';
}

/** 그날 다녀온 다른 병원들. 약국에 낸 돈을 다른 병원에 넣으려는 것인지 알려 줄 때 쓴다. */
export function visitedElsewhere(data, clinicId, date) {
  const ids = new Set(data.items.filter((item) => item.type === 'visit' && item.clinicId !== clinicId && item.completedAt !== null && visitDate(item) === date).map((item) => item.clinicId));
  return data.clinics.filter(({ id }) => ids.has(id));
}

/** rows는 [{ id, date, amount: 적은 글자 }]. 성공: { ok: true, rows: [{ id, date, amount }] }, 실패: { ok: false, errors: { id: { date나 amount: 쉬운 설명 } } } */
export function parsePastVisits(rows, today) {
  const errors = {};
  const parsed = [];
  const dates = new Set();
  for (const { id, date, amount: text } of rows) {
    const wrong = {};
    const amount = parseAmount(text);
    if (amount.error) wrong.amount = amount.error;
    else if (amount.value === null) wrong.amount = '금액을 적거나 체크를 빼 주세요.';
    if (!isValidDate(date)) wrong.date = '다녀온 날을 골라 주세요.';
    else if (date > today) wrong.date = '아직 오지 않은 날입니다.';
    else if (dates.has(date)) wrong.date = '같은 날이 두 번 있습니다.';
    dates.add(date);
    if (Object.keys(wrong).length > 0) errors[id] = wrong;
    else parsed.push({ id, date, amount: amount.value });
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, rows: parsed };
}

/**
 * entries는 [{ kind, date, amount, method: 낸 방법이나 null, makesVisit: 약값만 있는 방문을 만들지 }]. 이미 다녀온 방문이 있으면 빈 금액과 낸 방법만 채우고, 없으면 그날 다녀온 방문을 새로 만든다.
 * 적혀 있는 금액은 바꾸지 않는다. 하나라도 넣을 수 없으면 아무것도 바꾸지 않는다.
 * added는 되돌릴 때 쓰는 { items: 새로 만든 방문, filled: [{ id, before, after: 채운 항목 }] }이다. 최근 등록에 지난 것이 나오지 않게 목록의 앞에 넣는다.
 */
export function addPastVisits(data, clinicId, entries, today, createId) {
  if (!data.clinics.some(({ id }) => id === clinicId)) return { ok: false, error: { code: 'not-found', message: '병원을 찾을 수 없습니다.' } };
  let items = data.items;
  const made = new Set();
  const filled = [];
  // 약값은 같은 때 새로 만든 방문에도 붙으므로 병원에 낸 돈을 먼저 넣는다.
  for (const { kind, date, amount, method = null, makesVisit = false } of entries.toSorted((a, b) => (a.kind === b.kind ? 0 : a.kind === 'clinic' ? -1 : 1))) {
    const [key, methodKey] = [COST_OF[kind], METHOD_OF[kind]];
    const state = pastVisitState({ ...data, items }, clinicId, kind, date, today, { amount });
    if (state === 'new' || (state === 'alone' && makesVisit)) {
      const item = { ...createItem({ type: 'visit', clinicId, dueDate: date }, createId?.()), completedAt: date, [key]: amount, [methodKey]: method };
      made.add(item.id);
      items = [item, ...items];
    } else if (state === 'fill' || state === 'mark') {
      const visit = items.find((item) => item.type === 'visit' && item.clinicId === clinicId && item.completedAt !== null && visitDate(item) === date
        && (state === 'fill' ? item[key] === null : item[key] === amount && item[methodKey] === null));
      const after = { [key]: amount, [methodKey]: method };
      items = items.map((item) => (item === visit ? { ...item, ...after } : item));
      if (!made.has(visit.id)) filled.push({ id: visit.id, before: { [key]: visit[key], [methodKey]: null }, after });
    } else return { ok: false, error: { code: state, message: '이미 넣었거나 넣을 수 없는 날이 있어 넣지 않았습니다.' } };
  }
  return { ok: true, data: { ...data, items }, added: { items: items.filter(({ id }) => made.has(id)), filled } };
}

/** 한꺼번에 넣은 것을 되돌린다. 그 사이에 고친 것은 남기고 kept로 건수를 알린다. */
export function removePastVisits(data, added) {
  const { list, kept } = removeUnchanged(data.items, added.items);
  let changed = 0;
  const items = added.filled.reduce((rest, { id, before, after }) => {
    const visit = rest.find((item) => item.id === id);
    if (visit && Object.entries(after).every(([key, value]) => visit[key] === value)) return rest.map((item) => (item === visit ? { ...item, ...before } : item));
    if (visit) changed += 1;
    return rest;
  }, list);
  return { ok: true, data: { ...data, items }, kept: kept + changed };
}
