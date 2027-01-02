import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_BACKUP_BYTES, backupFileDate, backupFileName, checkBackupSize, countData, countLost, needsBackup, parseBackup, serializeBackup,
} from '../js/rules/backup.js';
import { completeItem } from '../js/rules/completion.js';
import { createItem } from '../js/rules/items.js';
import { BACKUP_CYCLE_KEY, BACKUP_KEY, DATA_KEY, LAST_BACKUP_KEY, createStore } from '../js/storage/store.js';

const payee = { id: 'p', name: '가짜 납부', kindId: null, organization: null, method: null, varies: false, endDate: null, aliases: [], memo: '', sensitive: false };
const doseDefaults = { doseTimes: { morning: '08:00', noon: '12:30', evening: '19:00', bedtime: '22:00' }, doses: [], questions: [], measures: [], measureRanges: { high: null, low: null, before: null, after: null }, claims: [], labTests: [], labs: [], meterReadings: [], lifeKinds: [], notes: [], allergies: [], payees: [payee], payKinds: [], pensions: [], deposits: [] };

const medicineEntry = { id: 'x', name: '가짜 약', condition: null, directions: null, manufacturer: null, effects: null, dosage: null, memo: '', slots: [], schedule: { kind: 'daily' }, look: null, photo: null, ray: null, must: false, prescribed: true };

function fakeBackend(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    failWrites: false,
    getItem: (key) => values.get(key) ?? null,
    setItem(key, value) {
      if (this.failWrites) throw new Error('QuotaExceededError');
      values.set(key, value);
    },
    removeItem: (key) => values.delete(key),
  };
}

const clinic = { id: 'c', name: '가짜 의원', phone: '02-000-0000', address: '가짜 주소', aliases: [], memo: '', sensitive: false };

function sample() {
  const items = [
    createItem({ type: 'payment', payeeId: 'p', dueDate: '2027-01-31', amount: 1000, repeat: { kind: 'monthly' }, memo: '줄\n바꿈 "따옴표"' }, 'a'),
    createItem({ type: 'visit', title: '가짜 방문', clinicId: 'c', dueDate: '2027-02-01', time: '09:30', sensitive: true }, 'b'),
    createItem({ type: 'medicine', medicineId: 'x', startDate: '2027-01-01', days: 10 }, 'c'),
  ];
  return completeItem({ schemaVersion: 28, ...doseDefaults, medicines: [medicineEntry], clinics: [clinic], items }, 'a', { today: '2027-01-31', createId: () => 'd' }).data;
}

const other = () => ({ schemaVersion: 28, ...doseDefaults, medicines: [medicineEntry], clinics: [clinic], items: [createItem({ type: 'visit', title: '다른 방문', clinicId: 'c', dueDate: '2027-03-01' }, 'z')] });

test('백업하고 전체 삭제한 뒤 복원하면 내용이 같다', () => {
  const backend = fakeBackend({ 'other-app': '1' });
  const store = createStore(backend);
  store.save(other());
  store.save(sample());
  store.saveLastBackup('2027-02-01');
  const text = serializeBackup(store.load().data);

  assert.equal(store.clearAll().ok, true);
  assert.deepEqual([...backend.values.keys()], ['other-app']);
  assert.deepEqual(store.load().data.items, []);
  assert.equal(store.loadLastBackup(), null);

  assert.equal(store.replaceAll(parseBackup(text).data).ok, true);
  assert.deepEqual(store.load().data, sample());
});

test('잘못된 파일은 거부한다', () => {
  const good = sample();
  const withItem = (patch) => JSON.stringify({ ...good, items: [good.items[0], { ...good.items[1], ...patch }] });
  const bad = [
    '', '{', 'null', '[]', '1', '{}', '{"schemaVersion":28}', '{"schemaVersion":"1","items":[]}',
    '{"schemaVersion":0,"items":[]}', '{"schemaVersion":29,"items":[]}', '{"schemaVersion":28,"doseTimes":{"morning":"08:00","noon":"12:30","evening":"19:00","bedtime":"22:00"},"doses":[],"questions":[],"measures":[],"measureRanges":{"high":null,"low":null,"before":null,"after":null},"claims":[],"labTests":[],"labs":[],"meterReadings":[],"lifeKinds":[],"notes":[],"allergies":[],"payees":[],"payKinds":[],"medicines":[],"clinics":[],"items":[],"extra":1}',
    '{"schemaVersion":28,"doseTimes":{"morning":"08:00","noon":"12:30","evening":"19:00","bedtime":"22:00"},"doses":[],"questions":[],"measures":[],"measureRanges":{"high":null,"low":null,"before":null,"after":null},"claims":[],"labTests":[],"labs":[],"meterReadings":[],"lifeKinds":[],"notes":[],"allergies":[],"payees":[],"payKinds":[],"medicines":[],"clinics":[],"items":[null]}', withItem({ dueDate: '2027-02-30' }), withItem({ id: 'a' }), withItem({ extra: 1 }), withItem({ clinicId: 'x' }), withItem({ clinicId: null }),
  ];
  for (const text of bad) assert.equal(parseBackup(text).error?.code, 'invalid-file', text);
  assert.match(parseBackup(withItem({ dueDate: '' })).error.message, /2번째 일정/);
  assert.match(parseBackup('{"schemaVersion":29,"items":[]}').error.message, /새로운 버전/);
});

test('파일 크기를 검사한다', () => {
  assert.ok(checkBackupSize(0));
  assert.equal(checkBackupSize(1), null);
  assert.equal(checkBackupSize(MAX_BACKUP_BYTES), null);
  assert.ok(checkBackupSize(MAX_BACKUP_BYTES + 1));
});

test('교체 직전 데이터를 보관하고, 실패하면 기존 데이터를 유지한다', () => {
  const backend = fakeBackend();
  const store = createStore(backend);
  store.save(sample());
  assert.equal(store.replaceAll(other()).ok, true);
  assert.deepEqual(JSON.parse(backend.values.get(BACKUP_KEY)), sample());

  const before = [...backend.values];
  assert.equal(store.replaceAll({ schemaVersion: 28, ...doseDefaults, medicines: [], clinics: [], items: [{}] }).error.code, 'invalid');
  backend.failWrites = true;
  assert.equal(store.replaceAll(sample()).error.code, 'write-failed');
  assert.deepEqual([...backend.values], before);
});

test('손상된 상태에서도 파일로 복원하거나 전체 삭제로 새로 시작할 수 있다', () => {
  for (const backup of ['깨짐', JSON.stringify(sample())]) {
    const backend = fakeBackend({ [DATA_KEY]: '깨짐', [BACKUP_KEY]: backup });
    const store = createStore(backend);
    assert.equal(store.replaceAll({ schemaVersion: 28, ...doseDefaults, medicines: [], clinics: [], items: [{}] }).error.code, 'invalid');
    assert.equal(backend.values.get(DATA_KEY), '깨짐');
    assert.equal(store.replaceAll(other()).ok, true);
    assert.deepEqual(store.load().data, other());
    assert.equal(backend.values.get(BACKUP_KEY), backup);
  }
  const store = createStore(fakeBackend({ [DATA_KEY]: '깨짐', [BACKUP_KEY]: '깨짐' }));
  store.clearAll();
  assert.equal(store.save(sample()).ok, true);
});

test('더 새로운 버전의 데이터는 파일 복원으로 덮어쓰지 않는다', () => {
  const store = createStore(fakeBackend({ [DATA_KEY]: '{"schemaVersion":29,"items":[]}' }));
  assert.equal(store.replaceAll(sample()).error.code, 'newer-version');
});

test('일정이 있고 백업한 지 14일을 넘으면 안내한다', () => {
  const { items } = sample();
  assert.equal(needsBackup(items, '2026-12-20', '2027-01-03'), false);
  assert.equal(needsBackup(items, '2026-12-20', '2027-01-04'), true);
  assert.equal(needsBackup(items, null, '2027-01-04'), true);
  assert.equal(needsBackup([], null, '2027-01-04'), false);
  assert.equal(backupFileName('2027-01-04', '09:05'), 'life-board-backup-2027-01-04-0905.json');
});

test('백업 안내는 고른 주기를 따르고, 고른 것은 백업과 전체 삭제에 상관없이 남는다', () => {
  const { items } = sample();
  assert.deepEqual([7, 14, 30].map((days) => [needsBackup(items, '2026-12-01', '2026-12-09', days), needsBackup(items, '2026-12-01', '2026-12-31', days), needsBackup(items, '2026-12-01', '2027-01-01', days)]),
    [[true, true, true], [false, true, true], [false, false, true]]);
  assert.equal(needsBackup(items, null, '2026-12-09', 30), true);

  const backend = fakeBackend();
  const store = createStore(backend);
  assert.equal(store.loadBackupCycle(), 14);
  assert.equal(store.saveBackupCycle(30).ok, true);
  assert.equal(store.saveBackupCycle(90).ok, false);
  store.saveReminded('2026-12-27');
  assert.equal(store.loadReminded(), '2026-12-27');
  store.clearAll();
  assert.equal(store.loadBackupCycle(), 30);
  assert.equal(store.loadReminded(), null);
  backend.setItem(BACKUP_CYCLE_KEY, '많이');
  assert.equal(store.loadBackupCycle(), 14);
  const full = createStore({ ...backend, getItem: () => null, setItem() { throw new Error('가득 참'); } });
  assert.equal(full.saveBackupCycle(7).error.code, 'write-failed');
  full.saveReminded('2026-12-27');
});

test('마지막 백업일이 잘못되었으면 없는 것으로 본다', () => {
  assert.equal(createStore(fakeBackend({ [LAST_BACKUP_KEY]: 'x' })).loadLastBackup(), null);
});

test('백업 파일 이름에서 저장한 날을 읽는다', () => {
  assert.equal(backupFileDate(backupFileName('2027-02-01', '16:14')), '2027-02-01');
  assert.equal(backupFileDate('life-board-backup-2027-02-01.json'), '2027-02-01');
  assert.equal(backupFileDate('life-board-backup-2027-02-01 (1).json'), '2027-02-01');
  assert.equal(backupFileDate('life-board-backup-2027-02-31.json'), null);
  assert.equal(backupFileDate('다른 이름.json'), null);
});

test('복원하면 줄어드는 것만 센다', () => {
  assert.deepEqual(countData(sample()), { items: 4, clinics: 1, medicines: 1, allergies: 0, payees: 1, pensions: 0, deposits: 0, doses: 0, questions: 0, measures: 0, claims: 0, labs: 0, meterReadings: 0, notes: 0 });
  assert.deepEqual(countLost(sample(), other()), { items: 3 });
  assert.deepEqual(countLost(other(), sample()), {});
});
