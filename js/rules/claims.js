// 실손보험 청구 표시: 병원비를 적은 방문을 청구했는지, 보험금이 들어왔는지. 실제 청구는 하지 않고 했는지만 적는다.

import { visitDate } from './clinics.js';
import { addMonths, isValidDate } from './dates.js';
import { parseAmount } from './form.js';
import { newId } from './items.js';
import { medicalTotal, visitCost } from './medical.js';

/** 이보다 오래된 방문은 청구할 것에 넣지 않는다. */
const CLAIM_MONTHS = 36;

const failure = (code, message) => ({ ok: false, error: { code, message } });
const notFound = () => failure('not-found', '청구한 기록을 찾을 수 없습니다.');
const newest = (a, b) => (visitDate(a) < visitDate(b) ? 1 : -1);
const later = (key) => (a, b) => (a[key] < b[key] ? 1 : -1);

/** 병원비를 적었고 아직 청구하지도 목록에서 빼지도 않은, 다녀온 지 3년이 지나지 않은 방문. 최근 것이 앞이다. */
export function unclaimedVisits(data, today) {
  const used = new Set(data.claims.flatMap(({ visitIds }) => visitIds));
  const from = addMonths(today, -CLAIM_MONTHS);
  return data.items.filter((item) => item.type === 'visit' && item.completedAt !== null && visitCost(item) > 0 && visitDate(item) >= from && !used.has(item.id))
    .sort(newest);
}

/** 청구 하나에 든 방문과 병원비의 합계. 그 뒤에 지운 방문은 수만 missing으로 알린다. */
function describe(data, claim) {
  const visits = data.items.filter(({ id }) => claim.visitIds.includes(id)).sort(newest);
  return { claim, visits, total: medicalTotal(visits), missing: claim.visitIds.length - visits.length };
}

/**
 * 화면에 보일 묶음. waiting은 입금을 기다리는 청구, done은 입금된 청구, dropped는 목록에서 뺀 방문이다.
 * received는 올해 받은 보험금의 합계이고, 올해 받은 것 가운데 금액을 적은 것이 없으면 null이다.
 */
export function claimGroups(data, today) {
  const claims = data.claims.map((claim) => describe(data, claim));
  const sent = claims.filter(({ claim }) => claim.claimedDate !== null);
  const by = (key) => (a, b) => later(key)(a.claim, b.claim);
  const done = sent.filter(({ claim }) => claim.receivedDate !== null).sort(by('receivedDate'));
  const amounts = done.filter(({ claim }) => claim.receivedDate.startsWith(today.slice(0, 4)) && claim.amount !== null).map(({ claim }) => claim.amount);
  return {
    todo: unclaimedVisits(data, today),
    waiting: sent.filter(({ claim }) => claim.receivedDate === null).sort(by('claimedDate')),
    done,
    dropped: claims.filter(({ claim, visits }) => claim.claimedDate === null && visits.length > 0).map(({ claim, visits }) => ({ claim, visit: visits[0] }))
      .sort((a, b) => newest(a.visit, b.visit)),
    received: amounts.length > 0 ? amounts.reduce((sum, amount) => sum + amount, 0) : null,
  };
}

const withClaims = (data, claims) => ({ ok: true, data: { ...data, claims } });

// 다른 탭에서 이미 청구했거나 뺀 방문이 섞여 있으면 아무것도 바꾸지 않는다.
function isTaken(data, visitIds) {
  const used = new Set(data.claims.flatMap((claim) => claim.visitIds));
  return visitIds.length === 0 || visitIds.some((id) => used.has(id) || !data.items.some((item) => item.id === id));
}
const taken = () => failure('changed', '그 사이에 목록이 바뀌었습니다. 다시 골라 주세요.');

/** 고른 방문을 한 번에 청구한 것으로 적는다. */
export function addClaim(data, visitIds, claimedDate, id = newId()) {
  if (isTaken(data, visitIds)) return taken();
  return withClaims(data, [...data.claims, { id, visitIds, claimedDate, receivedDate: null, amount: null }]);
}

/** 고른 방문을 청구할 것에서 뺀다. 하나씩 다시 넣을 수 있게 방문마다 따로 적는다. */
export function dropVisits(data, visitIds, createId = newId) {
  if (isTaken(data, visitIds)) return taken();
  return withClaims(data, [...data.claims, ...visitIds.map((visitId) => ({ id: createId(), visitIds: [visitId], claimedDate: null, receivedDate: null, amount: null }))]);
}

/** 입금을 적거나 고친다. 받은 날이 null이면 입금을 취소하고 다시 기다리는 것으로 둔다. */
export function setReceipt(data, id, { receivedDate, amount }) {
  if (!data.claims.some((claim) => claim.id === id && claim.claimedDate !== null)) return notFound();
  return withClaims(data, data.claims.map((claim) => (claim.id === id ? { ...claim, receivedDate, amount } : claim)));
}

/** 청구나 목록에서 뺀 것을 취소한다. 그 방문은 청구할 것에 다시 나온다. */
export function removeClaim(data, id) {
  if (!data.claims.some((claim) => claim.id === id)) return notFound();
  return withClaims(data, data.claims.filter((claim) => claim.id !== id));
}

/** 바꾼 직후(after)와 같을 때만 바꾸기 전(before)으로 되돌린다. */
export function restoreClaims(data, before, after) {
  if (JSON.stringify(data.claims) !== JSON.stringify(after)) return failure('changed', '그 사이에 청구한 기록이 바뀌어 되돌리지 않았습니다.');
  return withClaims(data, before);
}

const finish = (errors, fields) => (Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, fields });

/** latest는 고른 방문 가운데 마지막으로 다녀온 날이다. */
export function parseClaimForm({ claimedDate }, latest, today) {
  const errors = {};
  if (!isValidDate(claimedDate)) errors.claimedDate = '청구한 날을 골라 주세요.';
  else if (claimedDate > today) errors.claimedDate = '청구한 날은 오늘이나 지난 날짜여야 합니다.';
  else if (claimedDate < latest) errors.claimedDate = '고른 병원에 다녀온 날보다 빠를 수 없습니다.';
  return finish(errors, { claimedDate });
}

export function parseReceiptForm(values, claimedDate, today) {
  const errors = {};
  const amount = parseAmount(values.amount);
  if (amount.error) errors.amount = amount.error;
  if (!isValidDate(values.receivedDate)) errors.receivedDate = '받은 날을 골라 주세요.';
  else if (values.receivedDate > today) errors.receivedDate = '받은 날은 오늘이나 지난 날짜여야 합니다.';
  else if (values.receivedDate < claimedDate) errors.receivedDate = '청구한 날보다 빠를 수 없습니다.';
  return finish(errors, { receivedDate: values.receivedDate, amount: amount.value });
}
