import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBackup } from '../js/rules/backup.js';
import { removeItem } from '../js/rules/changes.js';
import { addClaim, claimGroups, dropVisits, parseClaimForm, parseReceiptForm, partTotal, pickPart, removeClaim, restoreClaims, setReceipt, unclaimedVisits } from '../js/rules/claims.js';
import { createItem, emptyData, upgradeData, validateData } from '../js/rules/items.js';

const TODAY = '2026-12-27';
const clinic = { id: 'a', name: '가짜 의원', phone: null, address: null, aliases: [], memo: '', sensitive: false };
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
const ids = (entries) => entries.map(({ visit }) => visit.id);
/** 청구할 것에서 그 방문들을 고른다. */
const pick = (from, ...names) => unclaimedVisits(from, TODAY).filter(({ visit }) => names.includes(visit.id));

test('버전 19 데이터에 청구 표시를 더하고 나머지는 그대로 둔다', () => {
  const { claims, ...rest } = data;
  const before = { ...rest, schemaVersion: 19 };
  assert.deepEqual(upgradeData(before), data);
  assert.deepEqual(parseBackup(JSON.stringify(before)).data, data);
});

test('버전 20의 청구는 진료비와 약값을 모두 청구한 것으로 옮긴다', () => {
  const rest = { claimedDate: '2026-12-10', receivedDate: null, amount: null };
  const before = { ...data, schemaVersion: 20, claims: [{ id: 'c1', visitIds: ['v1', 'v2'], ...rest }] };
  const { data: upgraded } = parseBackup(JSON.stringify(before));
  assert.deepEqual(upgraded.claims, [{ id: 'c1', ...rest, visits: ['v1', 'v2'].map((id) => ({ id, parts: ['treatment', 'medicine'] })) }]);
  assert.deepEqual(ids(unclaimedVisits(upgraded, TODAY)), ['edge']);
  assert.equal(claimGroups(upgraded, TODAY).waiting[0].total, 80000);
  for (const claims of [null, [null], [{ id: 'c1' }]]) assert.equal(parseBackup(JSON.stringify({ ...before, claims })).ok, false);
});

test('진료비와 약값을 따로 청구한다', () => {
  const [entry] = pick(data, 'v2');
  assert.deepEqual([partTotal([entry], 'treatment'), partTotal([entry], 'medicine')], [42000, 8000]);
  const first = addClaim(data, pickPart([entry], 'treatment'), '2026-12-10', 'c1').data;
  assert.equal(validateData(first), null);
  const [left] = pick(first, 'v2');
  assert.deepEqual([left.parts, left.total, left.handled], [['medicine'], 8000, [{ part: 'treatment', isClaimed: true }]]);
  assert.deepEqual(claimGroups(first, TODAY).waiting.map(({ total, entries }) => [total, entries[0].isPart]), [[42000, true]]);

  const second = addClaim(first, [left], '2026-12-20', 'c2').data;
  assert.equal(validateData(second), null);
  assert.deepEqual(pick(second, 'v2'), []);
  assert.equal(claimGroups(second, TODAY).waiting.length, 2);
  // 하나를 취소하면 그것만 돌아온다.
  assert.deepEqual(pick(removeClaim(second, 'c1').data, 'v2')[0].parts, ['treatment']);
  // 뺀 것과 청구한 것을 나누어 알린다.
  assert.deepEqual(pick(dropVisits(data, pickPart([entry], 'medicine')).data, 'v2')[0].handled, [{ part: 'medicine', isClaimed: false }]);
});

test('약값만 고르면 약값이 없는 방문은 청구할 것에 남는다', () => {
  const picked = pickPart(pick(data, 'v1', 'v2'), 'medicine');
  assert.deepEqual(ids(picked), ['v2']);
  assert.deepEqual(pickPart(pick(data, 'v1', 'v2'), 'all'), pick(data, 'v1', 'v2'));
});

test('청구한 뒤에 약값을 적으면 약값만 청구할 것에 나온다', () => {
  const claimed = addClaim(data, pick(data, 'v1'), '2026-12-10', 'c1').data;
  const typed = { ...claimed, items: claimed.items.map((item) => (item.id === 'v1' ? { ...item, medicineCost: 7000 } : item)) };
  assert.deepEqual(pick(typed, 'v1').map(({ parts, total }) => [parts, total]), [[['medicine'], 7000]]);
  assert.equal(claimGroups(typed, TODAY).waiting[0].total, 30000);
});

test('병원비가 있는 다녀온 방문 가운데 3년 안의 것만 청구할 것이다', () => {
  assert.deepEqual(ids(unclaimedVisits(data, TODAY)), ['v2', 'v1', 'edge']);
});

test('청구하고 입금을 적고 하나씩 취소한다', () => {
  const claimed = addClaim(data, pick(data, 'v1', 'v2'), '2026-12-10', 'c1').data;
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
  const dropped = dropVisits(data, pick(data, 'v1', 'v2'), () => `d${next += 1}`).data;
  assert.equal(validateData(dropped), null);
  const groups = claimGroups(dropped, TODAY);
  assert.deepEqual([ids(groups.todo), groups.dropped.map((entry) => entry.visit.id), groups.waiting.length], [['edge'], ['v2', 'v1'], 0]);
  assert.deepEqual(ids(unclaimedVisits(removeClaim(dropped, 'd1').data, TODAY)), ['v2', 'edge']);
  assert.equal(setReceipt(dropped, 'd1', { receivedDate: TODAY, amount: 1 }).error.code, 'not-found');
});

test('이미 청구했거나 없는 방문은 다시 청구하지 않는다', () => {
  const claimed = addClaim(data, pick(data, 'v1'), '2026-12-10', 'c1').data;
  const [gone] = pick(data, 'v2').map((entry) => ({ ...entry, visit: { ...entry.visit, id: '없음' } }));
  for (const picked of [pick(data, 'v1'), pick(data, 'v2', 'v1'), [gone], []]) {
    assert.equal(addClaim(claimed, picked, TODAY).error.code, 'changed');
    assert.equal(dropVisits(claimed, picked).error.code, 'changed');
  }
});

test('방문을 지워도 청구한 기록은 남고 금액에서 뺀다', () => {
  const claimed = addClaim(data, pick(data, 'v1', 'v2'), '2026-12-10', 'c1').data;
  const removed = removeItem(claimed, 'v1').data;
  assert.equal(validateData(removed), null);
  const [entry] = claimGroups(removed, TODAY).waiting;
  assert.deepEqual([entry.total, entry.missing, ids(entry.entries)], [50000, 1, ['v2']]);
});

test('그 사이에 바뀌지 않았을 때만 되돌린다', () => {
  const after = addClaim(data, pick(data, 'v1'), TODAY, 'c1').data;
  assert.deepEqual(restoreClaims(after, data.claims, after.claims).data, data);
  assert.equal(restoreClaims(addClaim(after, pick(after, 'v2'), TODAY, 'c2').data, data.claims, after.claims).error.code, 'changed');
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
  const visits = (id, ...parts) => [{ id, parts }];
  const good = { id: 'c', visits: visits('v1', 'treatment'), claimedDate: '2026-12-10', receivedDate: '2026-12-15', amount: 1000 };
  const check = (...claims) => validateData({ ...data, claims });
  assert.equal(check(good), null);
  for (const patch of [{ id: '' }, { visits: [] }, { visits: 'v1' }, { visits: visits('v1') }, { visits: visits('v1', '치료') }, { visits: visits('v1', 'treatment', 'treatment') }, { claimedDate: '2026-02-30' }, { claimedDate: null }, { receivedDate: '2026-12-09' }, { receivedDate: null }, { amount: -1 }, { amount: 1.5 }, { extra: 1 }]) {
    assert.equal(typeof check({ ...good, ...patch }), 'string', JSON.stringify(patch));
  }
  assert.equal(typeof check(good, { ...good, id: 'd' }), 'string');
  assert.equal(check(good, { ...good, id: 'd', visits: visits('v1', 'medicine') }), null);
  assert.equal(typeof check(good, { ...good, visits: visits('v2', 'treatment') }), 'string');
  assert.equal(typeof validateData({ ...data, claims: null }), 'string');
});
