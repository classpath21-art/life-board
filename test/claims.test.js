import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBackup } from '../js/rules/backup.js';
import { removeItem } from '../js/rules/changes.js';
import { addClaim, claimGroups, dropVisits, parseClaimForm, parseReceiptForm, removeClaim, restoreClaims, setReceipt, unclaimedVisits } from '../js/rules/claims.js';
import { createItem, emptyData, upgradeData, validateData } from '../js/rules/items.js';

const TODAY = '2026-12-27';
const clinic = { id: 'a', name: '가짜 의원', phone: null, address: null, memo: '', sensitive: false };
const visit = (id, dueDate, treatmentCost, medicineCost = null, patch = {}) => ({
  ...createItem({ type: 'visit', clinicId: 'a', dueDate, treatmentCost, medicineCost }, id), completedAt: dueDate, ...patch,
});
const data = {
  ...emptyData(), clinics: [clinic],
  items: [
    visit('old', '2023-12-26', 5000), visit('edge', '2023-12-27', 5000), visit('v1', '2026-09-02', 30000), visit('v2', '2026-12-05', 42000, 8000),
    visit('zero', '2026-12-06', 0), visit('none', '2026-12-07', null), visit('plan', '2026-12-20', 7000, null, { completedAt: null }),
  ],
};
const ids = (visits) => visits.map(({ id }) => id);

test('버전 19 데이터에 청구 표시를 더하고 나머지는 그대로 둔다', () => {
  const { claims, ...rest } = data;
  const before = { ...rest, schemaVersion: 19 };
  assert.deepEqual(upgradeData(before), data);
  assert.deepEqual(parseBackup(JSON.stringify(before)).data, data);
});

test('병원비가 있는 다녀온 방문 가운데 3년 안의 것만 청구할 것이다', () => {
  assert.deepEqual(ids(unclaimedVisits(data, TODAY)), ['v2', 'v1', 'edge']);
});

test('청구하고 입금을 적고 하나씩 취소한다', () => {
  const claimed = addClaim(data, ['v1', 'v2'], '2026-12-10', 'c1').data;
  assert.equal(validateData(claimed), null);
  let groups = claimGroups(claimed, TODAY);
  assert.deepEqual([ids(groups.todo), groups.waiting.length, groups.waiting[0].total, groups.received], [['edge'], 1, 80000, null]);

  const received = setReceipt(claimed, 'c1', { receivedDate: '2026-12-15', amount: 61000 }).data;
  assert.equal(validateData(received), null);
  groups = claimGroups(received, TODAY);
  assert.deepEqual([groups.waiting.length, groups.done.length, groups.received], [0, 1, 61000]);
  assert.equal(claimGroups(received, '2027-01-02').received, null);

  assert.deepEqual(setReceipt(received, 'c1', { receivedDate: null, amount: null }).data, claimed);
  assert.deepEqual(removeClaim(claimed, 'c1').data, data);
  assert.equal(setReceipt(data, 'c1', { receivedDate: null, amount: null }).error.code, 'not-found');
  assert.equal(removeClaim(data, 'c1').error.code, 'not-found');
});

test('목록에서 뺀 방문은 하나씩 다시 넣는다', () => {
  let next = 0;
  const dropped = dropVisits(data, ['v1', 'v2'], () => `d${next += 1}`).data;
  assert.equal(validateData(dropped), null);
  const groups = claimGroups(dropped, TODAY);
  assert.deepEqual([ids(groups.todo), groups.dropped.map((entry) => entry.visit.id), groups.waiting.length], [['edge'], ['v2', 'v1'], 0]);
  assert.deepEqual(ids(unclaimedVisits(removeClaim(dropped, 'd1').data, TODAY)), ['v1', 'edge']);
  assert.equal(setReceipt(dropped, 'd1', { receivedDate: TODAY, amount: 1 }).error.code, 'not-found');
});

test('이미 청구했거나 없는 방문은 다시 청구하지 않는다', () => {
  const claimed = addClaim(data, ['v1'], '2026-12-10', 'c1').data;
  for (const picked of [['v1'], ['v2', 'v1'], ['없음'], []]) {
    assert.equal(addClaim(claimed, picked, TODAY).error.code, 'changed');
    assert.equal(dropVisits(claimed, picked).error.code, 'changed');
  }
});

test('방문을 지워도 청구한 기록은 남고 금액에서 뺀다', () => {
  const claimed = addClaim(data, ['v1', 'v2'], '2026-12-10', 'c1').data;
  const removed = removeItem(claimed, 'v1').data;
  assert.equal(validateData(removed), null);
  const [entry] = claimGroups(removed, TODAY).waiting;
  assert.deepEqual([entry.total, entry.missing, ids(entry.visits)], [50000, 1, ['v2']]);
});

test('그 사이에 바뀌지 않았을 때만 되돌린다', () => {
  const after = addClaim(data, ['v1'], TODAY, 'c1').data;
  assert.deepEqual(restoreClaims(after, data.claims, after.claims).data, data);
  assert.equal(restoreClaims(addClaim(after, ['v2'], TODAY, 'c2').data, data.claims, after.claims).error.code, 'changed');
});

test('날짜와 금액을 검사한다', () => {
  assert.deepEqual(parseClaimForm({ claimedDate: '2026-12-05' }, '2026-12-05', TODAY).fields, { claimedDate: '2026-12-05' });
  for (const claimedDate of ['', '2026-12-28', '2026-12-04']) assert.ok(parseClaimForm({ claimedDate }, '2026-12-05', TODAY).errors.claimedDate);
  assert.deepEqual(parseReceiptForm({ receivedDate: TODAY, amount: '13,000' }, '2026-12-10', TODAY).fields, { receivedDate: TODAY, amount: 13000 });
  assert.equal(parseReceiptForm({ receivedDate: TODAY, amount: '' }, '2026-12-10', TODAY).fields.amount, null);
  assert.equal(parseReceiptForm({ receivedDate: TODAY, amount: '0' }, '2026-12-10', TODAY).fields.amount, 0);
  assert.deepEqual(Object.keys(parseReceiptForm({ receivedDate: '2026-12-09', amount: '만원' }, '2026-12-10', TODAY).errors), ['amount', 'receivedDate']);
});

test('잘못된 청구 표시는 거부한다', () => {
  const good = { id: 'c', visitIds: ['v1'], claimedDate: '2026-12-10', receivedDate: '2026-12-15', amount: 1000 };
  const check = (...claims) => validateData({ ...data, claims });
  assert.equal(check(good), null);
  for (const patch of [{ id: '' }, { visitIds: [] }, { visitIds: 'v1' }, { claimedDate: '2026-02-30' }, { claimedDate: null }, { receivedDate: '2026-12-09' }, { receivedDate: null }, { amount: -1 }, { amount: 1.5 }, { extra: 1 }]) {
    assert.equal(typeof check({ ...good, ...patch }), 'string', JSON.stringify(patch));
  }
  assert.equal(typeof check(good, { ...good, id: 'd' }), 'string');
  assert.equal(typeof check(good, { ...good, visitIds: ['v2'] }), 'string');
  assert.equal(typeof validateData({ ...data, claims: null }), 'string');
});
