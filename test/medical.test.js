import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBackup } from '../js/rules/backup.js';
import { saveVisitCosts, undoCompleteAndAdded, updateItem } from '../js/rules/changes.js';
import { completeItem, undoComplete } from '../js/rules/completion.js';
import { parseCosts, parseForm } from '../js/rules/form.js';
import { createItem, emptyData, upgradeData, validateData } from '../js/rules/items.js';
import { medicalByClinic, visitedIn } from '../js/rules/medical.js';
import { monthPayments } from '../js/rules/payments.js';
import { categoryTrend, yearPayments } from '../js/rules/paystats.js';

const clinic = (id, sensitive = false) => ({ id, name: `가짜 의원 ${id}`, phone: null, address: null, memo: '', sensitive });
const visit = (id, clinicId, dueDate, treatmentCost = null, medicineCost = null, patch = {}) => ({
  ...createItem({ type: 'visit', clinicId, dueDate, treatmentCost, medicineCost }, id), completedAt: dueDate, ...patch,
});
const payee = { id: 'p', name: '가짜 관리비', kindId: 'maintenance', organization: null, method: null, varies: true, endDate: null, memo: '', sensitive: false };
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
  assert.deepEqual(upgraded, { ...before, schemaVersion: 12, items: [{ ...old, treatmentCost: null, medicineCost: null }] });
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

test('병원비를 적고 고치며, 칸이 없던 수정에서는 그대로 둔다', () => {
  const saved = saveVisitCosts(data, '4', { treatmentCost: 1, medicineCost: null }).data;
  assert.equal(saved.items[3].treatmentCost, 1);
  assert.equal(data.items[3].treatmentCost, null);
  assert.equal(saveVisitCosts(data, '9', { treatmentCost: 1, medicineCost: 1 }).ok, false);
  const fields = { type: 'visit', title: '', clinicId: 'a', dueDate: '2027-01-10', time: null, repeat: null, memo: '메모', sensitive: false };
  const kept = updateItem(data, '1', fields).data.items[0];
  assert.deepEqual([kept.treatmentCost, kept.medicineCost, kept.memo], [5000, 7000, '메모']);
  const cleared = updateItem(data, '1', { ...fields, treatmentCost: null, medicineCost: 1 }).data.items[0];
  assert.deepEqual([cleared.treatmentCost, cleared.medicineCost], [null, 1]);
});

test('다음 회차에는 병원비를 잇지 않고, 실행 취소하면 병원비도 되돌린다', () => {
  const planned = createItem({ type: 'visit', clinicId: 'a', dueDate: '2027-01-31', repeat: { kind: 'monthly' } }, 'v');
  const start = dataWith(planned);
  const done = completeItem(start, 'v', { today: '2027-01-31', createId: () => 'n' }).data;
  const paid = saveVisitCosts(done, 'v', { treatmentCost: 100, medicineCost: 200 }).data;
  assert.deepEqual(undoCompleteAndAdded(paid, 'v', null, planned).data, start);
  const kept = undoComplete(paid, 'v');
  assert.equal(kept.notice, null);
  assert.equal(kept.data.items[0].treatmentCost, 100);
  const again = completeItem(kept.data, 'v', { today: '2027-01-31', createId: () => 'n' }).data;
  assert.deepEqual([again.items[1].treatmentCost, again.items[1].medicineCost], [null, null]);
  assert.equal(validateData(again), null);
});
