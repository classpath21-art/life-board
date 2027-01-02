import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBackup } from '../js/rules/backup.js';
import { finishItem, undoCompleteAndAdded, updateItem } from '../js/rules/changes.js';
import { completeItem, undoComplete } from '../js/rules/completion.js';
import { parseCosts, parseForm } from '../js/rules/form.js';
import { createItem, emptyData, upgradeData, validateData } from '../js/rules/items.js';
import { clinicLog, medicalByClinic, medicalCsv, medicalYear, visitedIn } from '../js/rules/medical.js';
import { monthPayments } from '../js/rules/payments.js';
import { categoryTrend, yearPayments } from '../js/rules/paystats.js';

const clinic = (id, sensitive = false) => ({ id, name: `가짜 의원 ${id}`, phone: null, address: null, aliases: [], memo: '', sensitive });
const visit = (id, clinicId, dueDate, treatmentCost = null, medicineCost = null, patch = {}) => ({
  ...createItem({ type: 'visit', clinicId, dueDate, treatmentCost, medicineCost }, id), completedAt: dueDate, ...patch,
});
const payee = { id: 'p', name: '가짜 관리비', kindId: 'maintenance', organization: null, method: null, varies: true, endDate: null, aliases: [], memo: '', sensitive: false };
const pay = (id, dueDate, amount, completedAt) => ({ ...createItem({ type: 'payment', payeeId: 'p', dueDate, amount }, id), completedAt });
const dataWith = (...items) => ({ ...emptyData(), clinics: [clinic('a'), clinic('b'), clinic('s', true)], payees: [payee], items });

const data = dataWith(
  visit('1', 'a', '2027-01-10', 5000, 7000), visit('2', 'a', '2027-03-10', 6000), visit('3', 'b', '2027-01-20', null, 30000),
  visit('4', 'b', '2027-01-25'), visit('5', 's', '2027-02-01', 100, 200), visit('6', 'b', '2027-03-20', 900, null, { sensitive: true }),
  visit('7', 'a', '2027-04-01', 9999, 9999, { completedAt: null }), visit('8', 'a', '2027-02-03', 10, null, { completedAt: '2027-01-31' }),
  pay('9', '2027-01-31', 1000, '2027-02-01'), pay('10', '2027-01-31', 400, null),
);

test('버전 11 방문에 병원비 항목을 더하고 나머지는 그대로 둔다', () => {
  const { treatmentCost, medicineCost, ...old } = visit('v', 'a', '2027-01-10');
  const before = { ...dataWith(old), schemaVersion: 11 };
  const upgraded = upgradeData(before);
  assert.deepEqual(upgraded, { ...before, schemaVersion: 30, items: [{ ...old, treatmentCost: null, medicineCost: null, advice: '' }] });
  assert.equal(validateData(upgraded), null);
  assert.deepEqual(parseBackup(JSON.stringify(before)).data, upgraded);
  assert.equal('treatmentCost' in before.items[0], false);
});

test('병원비는 0 이상의 정수나 null이다', () => {
  assert.equal(validateData(dataWith(visit('v', 'a', '2027-01-10', 0, null))), null);
  for (const cost of [-1, 1.5, '1000', NaN]) {
    assert.equal(typeof validateData(dataWith(visit('v', 'a', '2027-01-10', cost))), 'string');
    assert.equal(typeof validateData(dataWith(visit('v', 'a', '2027-01-10', null, cost))), 'string');
  }
});

test('다녀온 방문의 병원비를 다녀온 달에 더하고, 아직 가지 않은 방문은 세지 않는다', () => {
  const january = monthPayments(data.items, '2027-01', '2027-01-31');
  assert.equal(january.paid, 1000 + 12000 + 30000 + 10);
  assert.equal(january.left, 400);
  assert.deepEqual(january.visits.map(({ id }) => id), ['8', '4', '3', '1']);
  assert.equal(january.missing, 0);
  const year = yearPayments(data.items, '2027');
  assert.deepEqual(year.months.slice(0, 4).map(({ paid }) => paid), [43010, 300, 6900, 0]);
  assert.equal(year.paid, 50210);
  assert.equal(year.average, Math.round(50210 / 3));
  assert.equal(yearPayments([visit('v', 'a', '2027-01-10')], '2027').count, 0);
  assert.equal(yearPayments([visit('v', 'a', '2027-01-10', 0)], '2027').count, 1);
});

test('의료비를 병원별로 묶고 숨긴 병원과 방문은 하나로 모은다', () => {
  const medical = medicalByClinic(data, visitedIn(data.items, '2027'));
  assert.deepEqual([medical.total, medical.treatment, medical.medicine], [49210, 12010, 37200]);
  assert.deepEqual(medical.clinics.map(({ clinic: found, total, visits }) => [found?.id ?? null, total, visits.map(({ id }) => id)]), [
    ['b', 30000, ['3']], ['a', 18010, ['2', '8', '1']], [null, 1200, ['6', '5']],
  ]);
  assert.equal(medicalByClinic(data, visitedIn(data.items, '2026')), null);
  const trend = categoryTrend(data, 'medical', '2027', '2028-01-01');
  assert.deepEqual([trend.total, trend.parts.map(({ key }) => key), trend.medical], [49210, ['treatment', 'medicine'], medical]);
  assert.equal(trend.months.reduce((sum, { paid }) => sum + paid, 0), 49210);
  assert.deepEqual([categoryTrend(data, 'medical', '2026', '2028-01-01').medical, categoryTrend(data, 'medical', '2026', '2028-01-01').total], [null, 0]);
});

test('병원비 칸을 검사한다', () => {
  assert.deepEqual(parseCosts({ treatmentCost: '12,000원', medicineCost: '' }), { ok: true, fields: { treatmentCost: 12000, medicineCost: null } });
  assert.deepEqual(Object.keys(parseCosts({ treatmentCost: '만원', medicineCost: '-1' }).errors), ['treatmentCost', 'medicineCost']);
  const form = { type: 'visit', title: '', clinicId: 'a', dueDate: '2027-01-10', time: '', repeat: 'none', memo: '', sensitive: false };
  assert.equal('treatmentCost' in parseForm(form).fields, false);
  assert.equal(parseForm({ ...form, treatmentCost: '3,000', medicineCost: '' }).fields.treatmentCost, 3000);
  assert.deepEqual(Object.keys(parseForm({ ...form, treatmentCost: 'x', medicineCost: '' }).errors), ['treatmentCost']);
});

test('병원비를 고치며, 칸이 없던 수정에서는 그대로 둔다', () => {
  const fields = { type: 'visit', title: '', clinicId: 'a', dueDate: '2027-01-10', time: null, repeat: null, memo: '메모', sensitive: false };
  const kept = updateItem(data, '1', fields).data.items[0];
  assert.deepEqual([kept.treatmentCost, kept.medicineCost, kept.memo], [5000, 7000, '메모']);
  const cleared = updateItem(data, '1', { ...fields, treatmentCost: null, medicineCost: 1 }).data.items[0];
  assert.deepEqual([cleared.treatmentCost, cleared.medicineCost], [null, 1]);
});

test('다음 회차에는 병원비를 잇지 않고, 실행 취소하면 병원비도 되돌린다', () => {
  const planned = createItem({ type: 'visit', clinicId: 'a', dueDate: '2027-01-31', repeat: { kind: 'monthly' } }, 'v');
  const start = dataWith(planned);
  const paid = finishItem(start, planned, { changes: { treatmentCost: 100, medicineCost: 200 }, today: '2027-01-31', createId: () => 'n' }).data;
  assert.deepEqual(paid.items.map((item) => [item.completedAt, item.treatmentCost]), [['2027-01-31', 100], [null, null]]);
  assert.deepEqual(undoCompleteAndAdded(paid, 'v', null, planned).data, start);
  const kept = undoComplete(paid, 'v');
  assert.equal(kept.notice, null);
  assert.equal(kept.data.items[0].treatmentCost, 100);
  const again = completeItem(kept.data, 'v', { today: '2027-01-31', createId: () => 'n' }).data;
  assert.deepEqual([again.items[1].treatmentCost, again.items[1].medicineCost], [null, null]);
  assert.equal(validateData(again), null);
});

test('한 해의 의료비를 병원별, 달마다로 정리하고 받은 보험금은 따로 센다', () => {
  const claim = (id, visitId, receivedDate, amount) => ({ id, visits: [{ id: visitId, parts: ['treatment'] }], claimedDate: '2026-12-31', receivedDate, amount });
  const own = { ...data, claims: [claim('c1', '1', '2027-02-01', 3000), claim('c2', '2', '2027-12-31', 500), claim('c3', '3', '2028-01-02', 9), claim('c4', '6', '2027-03-01', null)] };
  assert.equal(validateData(own), null);
  const year = medicalYear(own, '2027');
  assert.deepEqual([year.total, year.treatment, year.medicine, year.received], [49210, 12010, 37200, 3500]);
  assert.deepEqual(year.clinics.map(({ clinic: found, total, treatment, medicine }) => [found?.id ?? null, total, treatment, medicine]), [['b', 30000, 0, 30000], ['a', 18010, 11010, 7000], [null, 1200, 1000, 200]]);
  assert.deepEqual(year.months.map(({ month, total, visits }) => [month, total, visits.length]), [['2027-01', 42010, 3], ['2027-02', 300, 1], ['2027-03', 6900, 2]]);
  assert.deepEqual(year.missing.map(({ id }) => id), ['4']);
  for (const list of [year.clinics, year.months]) assert.equal(list.reduce((sum, { total }) => sum + total, 0), year.total);
  const empty = medicalYear(own, '2026');
  assert.deepEqual([empty.total, empty.clinics, empty.months, empty.missing, empty.received], [0, [], [], [], null]);
});

test('표 파일에는 숨긴 이름을 쓰지 않고, 이름을 계산식으로 읽지 않게 한다', () => {
  const named = dataWith(visit('1', 'a', '2027-01-10', 5000, 7000, { treatmentMethod: 'card', medicineMethod: 'cash' }), visit('2', 'b', '2027-02-10', null, 0), visit('3', 's', '2027-03-10', 100));
  named.clinics = [{ ...clinic('a'), name: '=가짜 "의원", 하나' }, { ...clinic('b'), name: '가짜 의원 b' }, clinic('s', true)];
  assert.equal(medicalCsv(named, medicalYear(named, '2027'), { card: '카드', cash: '현금' }), [
    '\ufeff"다녀온 날","병원","진료비","약값","합계","진료비 낸 방법","약값 낸 방법"',
    `"2027-01-10","'=가짜 ""의원"", 하나",5000,7000,12000,"카드","현금"`,
    '"2027-02-10","가짜 의원 b","",0,0,"",""',
    '"2027-03-10","병원 (이름 숨김)",100,"",100,"",""',
    '"합계","",5100,7000,12100,"",""', '',
  ].join('\r\n'));
});

test('버전 27 방문에 낸 방법을 더하고, 금액이 있을 때만 적는다', () => {
  const { treatmentMethod, medicineMethod, ...old } = visit('v', 'a', '2027-01-10', 5000);
  const before = { ...dataWith(old), schemaVersion: 27 };
  const upgraded = upgradeData(before);
  assert.deepEqual(upgraded, { ...before, schemaVersion: 30, items: [{ ...old, treatmentMethod: null, medicineMethod: null }] });
  assert.equal(validateData(upgraded), null);
  assert.deepEqual(parseBackup(JSON.stringify(before)).data, upgraded);
  const valid = (...rest) => validateData(dataWith(visit('v', 'a', '2027-01-10', 5000, null, ...rest))) === null;
  assert.deepEqual([valid({ treatmentMethod: 'card' }), valid({ treatmentMethod: 'check' }), valid({ medicineMethod: 'cash' })], [true, false, false]);
  const costs = { treatmentCost: '5,000', medicineCost: '', treatmentMethod: 'transfer', medicineMethod: 'cash' };
  assert.deepEqual(parseCosts(costs).fields, { treatmentCost: 5000, treatmentMethod: 'transfer', medicineCost: null, medicineMethod: null });
  assert.equal(parseCosts({ ...costs, treatmentMethod: '' }).fields.treatmentMethod, null);
});

test('낸 방법은 다음 방문에 이어지지 않고, 금액을 지우면 함께 지워지며, 고치지 않으면 남는다', () => {
  const planned = visit('1', 'a', '2027-01-31', null, null, { completedAt: null, repeat: { kind: 'monthly', anchorDate: '2027-01-31' } });
  const before = dataWith(planned);
  const done = finishItem(before, planned, { changes: { treatmentCost: 100, medicineCost: null, treatmentMethod: 'card', medicineMethod: null }, today: '2027-01-31', createId: () => 'n' });
  assert.deepEqual(done.data.items.map((item) => item.treatmentMethod), ['card', null]);
  const fields = { type: 'visit', clinicId: 'a', dueDate: '2027-01-31', title: '', memo: '', sensitive: false, time: null, repeat: null };
  const edit = (more) => updateItem(done.data, '1', { ...fields, ...more }).data.items[0].treatmentMethod;
  assert.deepEqual([edit({}), edit({ treatmentCost: 200 }), edit({ treatmentCost: null }), edit({ treatmentCost: 200, treatmentMethod: 'cash' })], ['card', 'card', null, 'cash']);
});

test('한 해의 낸 방법별 합계는 적지 않은 것을 따로 두고, 하나도 없으면 비운다', () => {
  const own = dataWith(visit('1', 'a', '2027-01-10', 5000, 7000, { treatmentMethod: 'card', medicineMethod: 'cash' }), visit('2', 'a', '2027-02-10', 300, 40, { treatmentMethod: 'card' }));
  const { methods, total } = medicalYear(own, '2027');
  assert.deepEqual(methods, [{ method: 'card', total: 5300 }, { method: 'cash', total: 7000 }, { method: null, total: 40 }]);
  assert.equal(methods.reduce((sum, entry) => sum + entry.total, 0), total);
  assert.deepEqual(medicalYear(dataWith(visit('1', 'a', '2027-01-10', 5000)), '2027').methods, []);
});

test('병원 하나의 내역은 다녀온 것만 기간으로 거르고, 금액을 적지 않은 것도 센다', () => {
  const ids = (range) => clinicLog(data, 'a', range).visits.map(({ id }) => id);
  assert.deepEqual(ids(), ['2', '8', '1']); // 7은 아직 다녀오지 않았고, 8은 예정보다 먼저 다녀와 1월이다.
  assert.deepEqual([ids({ from: '2027-02' }), ids({ to: '2027-01' }), ids({ from: '2027-01', to: '2027-01' }), ids({ from: '2026-01', to: '2026-12' })], [['2'], ['8', '1'], ['8', '1'], []]);
  const { total, treatment, medicine, missing } = clinicLog(data, 'b', {});
  assert.deepEqual([total, treatment, medicine, missing], [30900, 900, 30000, 1]);
});
