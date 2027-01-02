import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBackup, serializeBackup } from '../js/rules/backup.js';
import {
  clinicCatalog, formatPhone, latestVisitDate, parseClinicForm,
} from '../js/rules/clinics.js';
import { completeItem } from '../js/rules/completion.js';
import { parseForm } from '../js/rules/form.js';
import { createItem, emptyData, upgradeData, validateData } from '../js/rules/items.js';
import { isHidden, itemTitle } from '../js/rules/names.js';
import { DATA_KEY, createStore } from '../js/storage/store.js';

const values = (extra = {}) => ({ name: '가짜 의원', phone: '', address: '', aliases: '', memo: '', sensitive: false, ...extra });
const fields = (extra) => parseClinicForm(values(extra)).fields;
const visit = (id, dueDate, extra = {}) => ({ ...createItem({ type: 'visit', clinicId: 'c', dueDate }, id), ...extra });

// 버전 2 형식 그대로의 데이터. 고치지 않는다.
const version2 = () => {
  const common = { sensitive: false, memo: '', completedAt: null, nextId: null };
  const medicine = { ...common, type: 'medicine', dueDate: '2027-01-10', startDate: '2027-01-01', days: 10, months: null };
  return {
    schemaVersion: 2,
    items: [
      { ...common, id: 'v1', type: 'visit', title: '가 의원', dueDate: '2027-01-01', time: null, repeat: { kind: 'monthly', anchorDate: '2027-01-01' } },
      { ...common, id: 'v2', type: 'visit', title: '나 의원', dueDate: '2027-01-02', time: '09:30', repeat: null, sensitive: true },
      { ...medicine, id: 'm1', title: '가짜 약 1', clinic: '가 의원' },
      { ...medicine, id: 'm2', title: '다 의원-가짜 약 2', clinic: '다 의원' },
      { ...medicine, id: 'm3', title: '가짜 약 3', clinic: null },
      { ...common, id: 'p', type: 'payment', title: '가짜 납부', dueDate: '2027-01-31', amount: 1, repeat: null },
    ],
  };
};

test('버전 2 데이터에서 병원 목록을 만들고 일정을 잇는다', () => {
  const before = version2();
  const data = upgradeData(before);
  assert.deepEqual(before, version2());
  assert.equal(validateData(data), null);
  assert.deepEqual(data.clinics.map(({ id, name }) => [id, name]), [['clinic-1', '가 의원'], ['clinic-2', '나 의원'], ['clinic-3', '다 의원']]);
  assert.deepEqual(data.items.map((item) => [item.id, item.title, item.clinicId]), [
    ['v1', '', 'clinic-1'], ['v2', '', 'clinic-2'], ['m1', '', 'clinic-1'],
    ['m2', '', 'clinic-3'], ['m3', '', null], ['p', '', undefined],
  ]);
  const { title, ...original } = version2().items[1];
  assert.deepEqual(data.items[1], { ...original, title: '', clinicId: 'clinic-2', treatmentCost: null, medicineCost: null, treatmentMethod: null, medicineMethod: null, advice: '' });
  assert.deepEqual(data.items[5], { ...version2().items[5], title: '', payeeId: 'payee-1', skipped: false });
});

test('버전 2 저장본은 읽을 때마다 같은 결과이고, 백업 파일도 읽는다', () => {
  const raw = JSON.stringify(version2());
  const store = createStore({ getItem: (key) => (key === DATA_KEY ? raw : null) });
  assert.deepEqual(store.load(), store.load());
  assert.deepEqual(parseBackup(raw).data, store.load().data);
  assert.deepEqual(parseBackup(serializeBackup(store.load().data)).data, store.load().data);
});

test('버전 2의 잘못된 일정은 거부한다', () => {
  for (const [index, patch] of [[0, { title: ' ' }], [2, { clinic: '' }], [2, { clinic: 1 }], [4, { days: 9 }]]) {
    const data = version2();
    Object.assign(data.items[index], patch);
    assert.equal(parseBackup(JSON.stringify(data)).ok, false, JSON.stringify(patch));
  }
});

test('전화번호에 하이픈을 넣고 다른 모양은 그대로 둔다', () => {
  const cases = {
    '020000000': '02-000-0000', '0200000000': '02-0000-0000', '0310000000': '031-000-0000', '01000000000': '010-0000-0000',
    '05000000000': '0500-000-0000', '050000000000': '0500-0000-0000', '15000000': '1500-0000',
    '02-000-0000': '02-000-0000', '+82 2 000 0000': '+82 2 000 0000', '119': '119',
  };
  for (const [input, expected] of Object.entries(cases)) assert.equal(formatPhone(input), expected);
});

test('병원 입력을 검사한다', () => {
  assert.deepEqual(fields({ name: ' 가짜 의원 ', phone: ' 020000000 ', address: ' 가짜 주소 ' }),
    { name: '가짜 의원', phone: '02-000-0000', address: '가짜 주소', aliases: [], memo: '', sensitive: false });
  assert.deepEqual([fields().phone, fields().address], [null, null]);
  assert.deepEqual(Object.keys(parseClinicForm(values({ name: ' ', phone: '전화' })).errors), ['name', 'phone']);
  assert.ok(parseClinicForm(values({ phone: '--' })).errors.phone);
});

test('병원 이름은 겹치지 않고, 고치면 방문에 바로 반영된다', () => {
  let { data } = clinicCatalog.add(emptyData(), fields(), 'c');
  ({ data } = clinicCatalog.add(data, fields({ name: '다른 의원' }), 'd'));
  data = { ...data, items: [visit('a', '2027-01-01')] };
  assert.equal(clinicCatalog.add(data, fields()).error.code, 'duplicate-name');
  assert.equal(clinicCatalog.update(data, 'c', fields({ name: '다른 의원' })).error.code, 'duplicate-name');
  assert.equal(clinicCatalog.update(data, 'x', fields()).error.code, 'not-found');
  const renamed = clinicCatalog.update(data, 'c', fields({ name: '새 이름', sensitive: true })).data;
  assert.equal(validateData(renamed), null);
  assert.equal(itemTitle(renamed.items[0], renamed), '새 이름');
  assert.deepEqual([isHidden(data.items[0], data), isHidden(renamed.items[0], renamed)], [false, true]);
});

test('쓰는 병원은 지우지 않고, 지운 병원은 되돌린다', () => {
  const { data } = clinicCatalog.add(emptyData(), fields(), 'c');
  const done = visit('a', '2027-01-01', { completedAt: '2027-01-01' });
  assert.equal(clinicCatalog.remove({ ...data, items: [done] }, 'c').error.code, 'in-use');
  assert.equal(clinicCatalog.remove(data, 'x').error.code, 'not-found');
  const removed = clinicCatalog.remove(data, 'c');
  assert.deepEqual(removed.data.clinics, []);
  assert.deepEqual(clinicCatalog.restore(removed.data, removed).data, data);
});

test('최근 방문일은 오늘까지의 방문만 본다', () => {
  const items = [
    visit('a', '2026-12-01', { completedAt: '2026-12-05' }), visit('b', '2026-12-19'), visit('c', '2027-01-20'),
    visit('d', '2026-12-25', { clinicId: 'd' }),
  ];
  assert.equal(latestVisitDate(items, 'c', '2026-12-26'), '2026-12-19');
  assert.equal(latestVisitDate(items, 'c', '2026-12-19'), '2026-12-19');
  assert.equal(latestVisitDate(items, 'c', '2026-11-30'), null);
  // 예정보다 먼저 다녀왔으면 완료한 날
  assert.equal(latestVisitDate([visit('a', '2027-01-20', { completedAt: '2026-12-24' })], 'c', '2026-12-26'), '2026-12-24');
});

test('방문은 병원이 꼭 필요하고 목적은 비울 수 있다', () => {
  const form = { type: 'visit', title: '', clinicId: 'c', dueDate: '2027-01-01', time: '', repeat: 'none', sensitive: false, memo: '' };
  assert.equal(parseForm(form).ok, true);
  assert.ok(parseForm({ ...form, clinicId: '' }).errors.clinicId);
});

test('반복 방문의 다음 회차는 같은 병원을 쓴다', () => {
  const data = upgradeData(version2());
  const result = completeItem(data, 'v1', { today: '2027-01-01', createId: () => 'n' }).data;
  assert.equal(validateData(result), null);
  assert.equal(result.items.at(-1).clinicId, 'clinic-1');
});
