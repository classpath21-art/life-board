import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBackup, serializeBackup } from '../js/rules/backup.js';
import { MAX_PHOTOS_LENGTH, MAX_PHOTO_LENGTH, createItem, emptyData, upgradeData, validateData } from '../js/rules/items.js';
import { medicineCatalog, parseMedicineForm, pasteLines } from '../js/rules/medicines.js';
import { itemTitle } from '../js/rules/names.js';

const values = (extra = {}) => ({ name: '가짜 약', condition: '', directions: '', manufacturer: '', effects: '', dosage: '', memo: '', slots: [], schedule: { kind: 'daily' }, look: null, photo: null, ray: null, must: false, prescribed: true, ...extra });
const fields = (extra) => parseMedicineForm(values(extra)).fields;

// 버전 3 형식 그대로의 데이터. 고치지 않는다.
const version3 = () => {
  const common = { sensitive: false, memo: '', completedAt: null, nextId: null };
  const medicine = { ...common, type: 'medicine', dueDate: '2027-01-10', startDate: '2027-01-01', days: 10, months: null, clinicId: null };
  return {
    schemaVersion: 3,
    clinics: [{ id: 'c', name: '가짜 의원', phone: null, address: null, aliases: [], memo: '', sensitive: false }],
    items: [
      { ...medicine, id: 'm1', title: '가짜 약 가', clinicId: 'c', memo: '메모', sensitive: true },
      { ...medicine, id: 'm2', title: '가짜 약 나' },
      { ...medicine, id: 'm3', title: ' 가짜 약 가'.normalize('NFD'), completedAt: '2027-01-10' },
      { ...common, id: 'v', type: 'visit', title: '검진', clinicId: 'c', dueDate: '2027-01-01', time: null, repeat: null },
      { ...common, id: 'p', type: 'payment', title: '가짜 납부', dueDate: '2027-01-31', amount: 1, repeat: null },
    ],
  };
};

test('버전 3 데이터에서 약 목록을 만들고 나머지는 그대로 둔다', () => {
  const before = version3();
  const data = upgradeData(before);
  assert.deepEqual(before, version3());
  assert.equal(validateData(data), null);
  const entry = { condition: null, directions: null, manufacturer: null, effects: null, dosage: null, memo: '', slots: [], schedule: { kind: 'daily' }, look: null, photo: null, ray: null, must: false, prescribed: true };
  assert.deepEqual(data.medicines, [{ id: 'medicine-1', name: '가짜 약 가', ...entry }, { id: 'medicine-2', name: '가짜 약 나', ...entry }]);
  assert.deepEqual(data.clinics, before.clinics);
  const ids = ['medicine-1', 'medicine-2', 'medicine-1'];
  assert.deepEqual(data.items, before.items.map((item, index) => (index < 3 ? { ...item, title: '', medicineId: ids[index] } : { ...item, ...(item.type === 'payment' && { title: '', payeeId: 'payee-1', skipped: false }), ...(item.type === 'visit' && { treatmentCost: null, medicineCost: null, treatmentMethod: null, medicineMethod: null, advice: '' }) })));
  assert.deepEqual(upgradeData(version3()), data);
  assert.deepEqual(parseBackup(JSON.stringify(before)).data, data);
  assert.deepEqual(parseBackup(serializeBackup(data)).data, data);
});

test('버전 4 약의 설명을 효능·효과로 옮기고 나머지는 그대로 둔다', () => {
  // 버전 4 형식 그대로의 데이터. 고치지 않는다.
  const version4 = () => ({
    schemaVersion: 4, clinics: [], items: [],
    medicines: [
      { id: 'a', name: '가짜 약', condition: '가짜 병명', description: '설명\n둘째 줄', memo: '메모' },
      { id: 'b', name: '다른 약', condition: null, description: null, memo: '' },
    ],
  });
  const before = version4();
  const data = upgradeData(before);
  assert.deepEqual(before, version4());
  assert.equal(validateData(data), null);
  const added = { directions: null, manufacturer: null, dosage: null, slots: [], schedule: { kind: 'daily' }, look: null, photo: null, ray: null, must: false, prescribed: true };
  assert.deepEqual(data.medicines, [
    { id: 'a', name: '가짜 약', condition: '가짜 병명', effects: '설명\n둘째 줄', memo: '메모', ...added },
    { id: 'b', name: '다른 약', condition: null, effects: null, memo: '', ...added },
  ]);
  assert.deepEqual(parseBackup(JSON.stringify(before)).data, data);
  for (const medicines of [undefined, [null], [{ id: 'a', name: '가짜 약', condition: null, memo: '' }], [{ ...before.medicines[0], description: ' ' }]]) {
    assert.ok(validateData(upgradeData({ ...before, medicines })));
  }
});

test('잘못된 약은 거부한다', () => {
  const blank = version3();
  blank.items[0].title = ' ';
  assert.ok(validateData(upgradeData(blank)));
  const patches = [{ name: ' ' }, { id: '' }, { condition: '' }, { directions: ' ' }, { manufacturer: 1 }, { effects: '' }, { dosage: undefined }, { description: null }, { slots: null }, { schedule: null }, { schedule: { kind: 'hourly' } }, { schedule: { kind: 'daily', days: 1 } },
    { schedule: { kind: 'everyNDays', days: 1, anchorDate: null } }, { schedule: { kind: 'everyNDays', days: 2, anchorDate: '어제' } }, { schedule: { kind: 'everyNDays', days: 91, anchorDate: null } },
    { schedule: { kind: 'weekdays', weekdays: [] } }, { schedule: { kind: 'weekdays', weekdays: [3, 1] } }, { schedule: { kind: 'weekdays', weekdays: [7] } }, { slots: ['아침'] }, { slots: ['evening', 'morning'] }, { slots: ['noon', 'noon'] }, { photo: undefined }, { photo: '' }, { photo: 'data:image/jpeg;base64,/9j/AAAA' }, { photo: 'iVBORw0K' }, { photo: '/9j/AAA' }, { photo: `/9j/${'A'.repeat(MAX_PHOTO_LENGTH)}` }, { look: undefined }, { look: 'capsule' }, { look: {} }, { look: { shape: 'star', color: 'red' } }, { look: { shape: 'oval', color: '빨강' } }, { look: { shape: 'oval', color: 'red', size: 1 } }, { memo: null }, { extra: 1 }, { id: 'medicine-2' }, { id: 'z' }];
  for (const patch of patches) {
    const data = upgradeData(version3());
    Object.assign(data.medicines[0], patch);
    assert.ok(validateData(data), JSON.stringify(patch));
  }
});

test('버전 7 약은 모양을 고르지 않은 것으로 읽고, 고른 모양과 색은 백업에도 남는다', () => {
  const version7 = () => {
    const data = { ...emptyData(), schemaVersion: 7 };
    return { ...data, medicines: [{ id: 'a', name: '가짜 약', condition: null, directions: null, manufacturer: null, effects: null, dosage: null, memo: '', slots: ['morning'], schedule: { kind: 'weekdays', weekdays: [1] } }] };
  };
  const before = version7();
  const data = upgradeData(before);
  assert.deepEqual(before, version7());
  assert.equal(validateData(data), null);
  assert.deepEqual(data, { ...before, schemaVersion: 30, medicines: [{ ...before.medicines[0], look: null, photo: null, ray: null, must: false, prescribed: true }] });
  assert.deepEqual(parseBackup(JSON.stringify(before)).data, data);

  const look = { shape: 'capsule', color: 'yellow' };
  const added = medicineCatalog.add(emptyData(), fields({ look }), 'x').data;
  assert.deepEqual(added.medicines[0].look, look);
  assert.deepEqual(parseBackup(serializeBackup(added)).data, added);
});

test('버전 8 약은 사진이 없는 것으로 읽고, 넣은 사진은 백업에도 남는다', () => {
  const version8 = () => {
    const { data } = medicineCatalog.add(emptyData(), fields({ look: { shape: 'oval', color: 'red' } }), 'x');
    const { photo, ...entry } = data.medicines[0];
    return { ...data, schemaVersion: 8, medicines: [entry] };
  };
  const before = version8();
  const data = upgradeData(before);
  assert.deepEqual(before, version8());
  assert.equal(validateData(data), null);
  assert.deepEqual(data, { ...before, schemaVersion: 30, medicines: [{ ...before.medicines[0], photo: null }] });

  const added = medicineCatalog.add(emptyData(), fields({ photo: '/9j/AAAA' }), 'x').data;
  assert.equal(added.medicines[0].photo, '/9j/AAAA');
  assert.deepEqual(parseBackup(serializeBackup(added)).data, added);
});

test('사진이 모두 합쳐 너무 크면 저장하지 않는다', () => {
  const photo = `/9j/${'A'.repeat(MAX_PHOTO_LENGTH - 4)}`;
  const medicines = (count) => Array.from({ length: count }, (_, index) => ({ id: `m${index}`, ...fields({ name: `가짜 약 ${index}`, photo }) }));
  const most = MAX_PHOTOS_LENGTH / MAX_PHOTO_LENGTH;
  assert.equal(validateData({ ...emptyData(), medicines: medicines(most) }), null);
  assert.match(validateData({ ...emptyData(), medicines: medicines(most + 1) }), /사진이 너무 많/);
});

test('약 입력을 검사한다', () => {
  assert.deepEqual(fields({ name: ' 가짜 약 ', condition: ' 가짜 병명 ', directions: ' 1일 1회 ', manufacturer: ' 가짜 제약 ', effects: ' ', dosage: '가\n나 ' }),
    { name: '가짜 약', condition: '가짜 병명', directions: '1일 1회', manufacturer: '가짜 제약', effects: null, dosage: '가\n나', memo: '', slots: [], schedule: { kind: 'daily' }, look: null, photo: null, ray: null, must: false, prescribed: true });
  assert.deepEqual(Object.keys(parseMedicineForm(values({ name: ' ' })).errors), ['name']);
});

test('약 이름을 고치면 일정에 반영되고, 쓰는 약은 지우지 않는다', () => {
  const { data, entry } = medicineCatalog.add(emptyData(), fields(), 'x');
  assert.equal(entry.id, 'x');
  assert.equal(medicineCatalog.add(data, fields()).error.code, 'duplicate-name');
  const removed = medicineCatalog.remove(data, 'x');
  assert.deepEqual(medicineCatalog.restore(removed.data, removed).data, data);
  const item = createItem({ type: 'medicine', medicineId: 'x', startDate: '2027-01-01', days: 1 });
  const used = { ...data, items: [{ ...item, completedAt: '2027-01-01' }] };
  assert.equal(medicineCatalog.remove(used, 'x').error.code, 'in-use');
  const renamed = medicineCatalog.update(used, 'x', fields({ name: '새 이름' })).data;
  assert.equal(validateData(renamed), null);
  assert.equal(itemTitle(renamed.items[0], renamed), '새 이름');
});

test('붙여넣은 글자를 줄로 나눈다', () => {
  assert.deepEqual(pasteLines(' 가짜  약 5mg \r\n\n1일 3회\n가짜 약 5mg\n'), ['가짜 약 5mg', '1일 3회']);
  assert.deepEqual(pasteLines(' \n '), []);
});
