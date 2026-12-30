// 병원에서 보여 줄 것: 알레르기·부작용, 약 구분, 지금 먹는 약.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseBackup, serializeBackup } from '../js/rules/backup.js';
import { allergyCatalog, currentMedicines, parseAllergyForm } from '../js/rules/hospital.js';
import { createItem, emptyData, upgradeData, validateData } from '../js/rules/items.js';
import { parseMedicineForm } from '../js/rules/medicines.js';

const TODAY = '2026-12-27';
const medicine = (id, name, extra = {}) => ({
  id, name, condition: null, directions: null, manufacturer: null, effects: null, dosage: null, memo: '',
  slots: [], schedule: { kind: 'daily' }, look: null, photo: null, ray: null, must: false, prescribed: true, ...extra,
});
const item = (id, medicineId, startDate, days, extra = {}) => ({ ...createItem({ type: 'medicine', medicineId, startDate, days }, id), ...extra });

test('버전 16의 약은 모두 처방약으로, 알레르기·부작용은 빈 것으로 읽는다', () => {
  // 버전 16 형식 그대로의 데이터. 고치지 않는다.
  const version16 = () => {
    const { allergies, ...rest } = emptyData();
    const { prescribed, ...old } = medicine('a', '가짜 약 가');
    return { ...rest, schemaVersion: 16, medicines: [old], items: [item('i', 'a', '2026-12-20', 30)] };
  };
  const before = version16();
  const data = upgradeData(before);
  assert.deepEqual(before, version16());
  assert.equal(validateData(data), null);
  assert.deepEqual(data, { ...before, schemaVersion: 19, allergies: [], medicines: [medicine('a', '가짜 약 가')] });
  assert.deepEqual(parseBackup(JSON.stringify(before)).data, data);
});

test('알레르기·부작용을 넣고 고치고 지우고 되돌리며 백업에도 남긴다', () => {
  assert.deepEqual(parseAllergyForm({ name: ' 가짜 조영제 ', symptom: ' ' }).fields, { name: '가짜 조영제', symptom: null });
  assert.deepEqual(Object.keys(parseAllergyForm({ name: ' ', symptom: '두드러기' }).errors), ['name']);
  const { data } = allergyCatalog.add({ ...emptyData(), items: [createItem({ type: 'visit', clinicId: null, dueDate: TODAY }, 'v')] }, { name: '가짜 조영제', symptom: '두드러기' }, 'x');
  assert.deepEqual(data.allergies, [{ id: 'x', name: '가짜 조영제', symptom: '두드러기' }]);
  assert.equal(allergyCatalog.add(data, { name: '가짜 조영제', symptom: null }).error.code, 'duplicate-name');
  assert.equal(allergyCatalog.update(data, 'x', { name: '가짜 땅콩', symptom: null }).data.allergies[0].name, '가짜 땅콩');
  const removed = allergyCatalog.remove(data, 'x');
  assert.deepEqual(removed.data.allergies, []);
  assert.deepEqual(allergyCatalog.restore(removed.data, removed).data, data);
  const saved = { ...data, items: [] };
  assert.deepEqual(parseBackup(serializeBackup(saved)).data, saved);
  for (const patch of [{ name: ' ' }, { symptom: '' }, { extra: 1 }, { id: '' }]) {
    assert.notEqual(validateData({ ...saved, allergies: [{ ...saved.allergies[0], ...patch }] }), null);
  }
  assert.notEqual(validateData({ ...saved, medicines: [medicine('a', '가짜 약', { prescribed: null })] }), null);
});

test('약 구분을 저장한다', () => {
  const values = { ...medicine('a', '가짜 약'), condition: '', directions: '', manufacturer: '', effects: '', dosage: '' };
  assert.equal(parseMedicineForm({ ...values, prescribed: false }, TODAY).fields.prescribed, false);
});

test('지금 먹는 약은 시작했고 다 먹었다고 기록하지 않은 약이다', () => {
  const data = {
    ...emptyData(),
    medicines: ['다', '가', '나', '라', '마', '바'].map((name) => medicine(name, `가짜 약 ${name}`)),
    items: [
      item('1', '다', '2026-11-01', 30), item('2', '다', '2026-12-01', 60), // 앞의 것을 완료하지 않아도 한 번만 나온다
      item('3', '가', TODAY, 7, { sensitive: true }), // 오늘 시작, 이름 숨김
      item('4', '나', '2026-12-28', 7), // 아직 시작 전
      item('5', '라', '2026-12-01', 60, { completedAt: '2026-12-10' }), // 다 먹음
      item('6', '마', '2026-12-01', 10), // 기간이 지났지만 완료하지 않음
    ],
  };
  const before = structuredClone(data);
  assert.deepEqual(currentMedicines(data, TODAY).map(({ medicine: { id }, hidden, startDate, ended }) => [id, hidden, startDate, ended]), [
    ['가', true, TODAY, false], ['다', false, '2026-12-01', false], ['마', false, '2026-12-01', true],
  ]);
  assert.deepEqual(data, before);
  assert.deepEqual(currentMedicines(emptyData(), TODAY), []);
});
