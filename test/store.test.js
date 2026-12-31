import test from 'node:test';
import assert from 'node:assert/strict';
import { BACKUP_KEY, DATA_KEY, createKeeper, createStore } from '../js/storage/store.js';
import { createItem, emptyData, validateData } from '../js/rules/items.js';

const payee = { id: 'p', name: '가짜 납부', kindId: null, organization: null, method: null, varies: false, endDate: null, aliases: [], memo: '', sensitive: false };
const doseDefaults = { doseTimes: { morning: '08:00', noon: '12:30', evening: '19:00', bedtime: '22:00' }, doses: [], questions: [], measures: [], measureRanges: { high: null, low: null, before: null, after: null }, claims: [], labTests: [], labs: [], meterReadings: [], lifeKinds: [], notes: [], allergies: [], payees: [payee], payKinds: [], pensions: [], deposits: [] };

const medicineEntry = { id: 'x', name: '가짜 약', condition: null, directions: null, manufacturer: null, effects: null, dosage: null, memo: '', slots: [], schedule: { kind: 'daily' }, look: null, photo: null, ray: null, must: false, prescribed: true };

function fakeBackend(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    failOn: null,
    getItem: (key) => values.get(key) ?? null,
    setItem(key, value) {
      if (this.failOn === key) throw new Error('QuotaExceededError');
      values.set(key, value);
    },
    removeItem: (key) => values.delete(key),
  };
}

function sample(title) {
  return { schemaVersion: 26, ...doseDefaults, payees: [{ ...payee, name: title }], medicines: [], clinics: [], items: [createItem({ type: 'payment', payeeId: 'p', dueDate: '2027-01-31', amount: 1000 }, 'a')] };
}

const raw = (title) => JSON.stringify(sample(title));

test('처음에는 빈 데이터를 읽고 아무것도 쓰지 않는다', () => {
  const backend = fakeBackend();
  assert.deepEqual(createStore(backend).load(), { ok: true, data: emptyData() });
  assert.equal(backend.values.size, 0);
});

test('저장하면 직전 저장본 하나를 보관한다', () => {
  const backend = fakeBackend();
  const store = createStore(backend);
  for (const title of ['가', '나', '다', '다']) assert.equal(store.save(sample(title)).ok, true);
  assert.deepEqual(store.load().data, sample('다'));
  assert.deepEqual([...backend.values], [[DATA_KEY, raw('다')], [BACKUP_KEY, raw('나')]]);
  assert.ok([...backend.values.keys()].every((key) => key.startsWith('lifeboard:')));
});

test('형식이 틀리면 저장하지 않는다', () => {
  const backend = fakeBackend({ [DATA_KEY]: raw('가') });
  const item = sample('나').items[0];
  const bad = [
    null, {}, { schemaVersion: 26, clinics: [], items: [] }, { schemaVersion: 26, items: [] }, { schemaVersion: 26, ...doseDefaults, medicines: [], clinics: [], items: [item, item] },
    ...[{ title: '이름' }, { payeeId: null }, { payeeId: '없음' }, { dueDate: '2027-02-29' }, { amount: 1.5 }, { amount: -1 }, { amount: '1000' },
      { type: 'other' }, { type: 'toString' }, { extra: 1 }, { sensitive: 'no' }, { memo: null },
      { completedAt: 'x' }, { nextId: '' }, { repeat: undefined },
      { repeat: { kind: 'daily', anchorDate: '2027-01-31' } },
      { repeat: { kind: 'monthly', anchorDate: '2027-01-30' } },
      { repeat: { kind: 'everyNMonths', anchorDate: '2027-01-31', months: 0 } },
    ].map((patch) => ({ schemaVersion: 26, ...doseDefaults, medicines: [], clinics: [], items: [{ ...item, ...patch }] })),
  ];
  for (const data of bad) assert.equal(createStore(backend).save(data).error?.code, 'invalid', JSON.stringify(data));
  assert.deepEqual([...backend.values], [[DATA_KEY, raw('가')]]);
});

test('병원 시간과 약 일수, 소진일을 검사한다', () => {
  const wrap = (item) => validateData({ schemaVersion: 26, ...doseDefaults, medicines: [medicineEntry], clinics: [{ id: 'c', name: '가짜 의원', phone: '02-000-0000', address: '가짜 주소', aliases: [], memo: '', sensitive: false }], items: [item] });
  const visit = (time) => createItem({ type: 'visit', title: '가짜 방문', clinicId: 'c', dueDate: '2027-01-01', time });
  const medicine = (days) => createItem({ type: 'medicine', medicineId: 'x', startDate: '2027-01-01', days });
  assert.equal(wrap(visit('23:59')), null);
  assert.equal(wrap(visit(undefined)), null);
  assert.ok(wrap(visit('24:00')));
  assert.equal(wrap(medicine(1)), null);
  for (const days of [0, 1.5, '3', undefined, 1e15]) assert.ok(wrap(medicine(days)), String(days));
  assert.ok(wrap({ ...medicine(3), dueDate: '2027-01-04' }));
});

test('저장에 실패하면 오류를 돌려주고 저장본과 직전 저장본을 유지한다', () => {
  for (const initial of [
    {}, { [DATA_KEY]: raw('나') }, { [DATA_KEY]: raw('나'), [BACKUP_KEY]: raw('가') },
  ]) {
    for (const key of [DATA_KEY, BACKUP_KEY]) {
      if (key === BACKUP_KEY && !initial[DATA_KEY]) continue; // 첫 저장은 직전 저장본을 쓰지 않는다.
      const backend = fakeBackend(initial);
      backend.failOn = key;
      assert.equal(createStore(backend).save(sample('다')).error.code, 'write-failed');
      assert.deepEqual(Object.fromEntries(backend.values), initial);
    }
  }
});

test('손상 데이터는 덮어쓰지 않고 직전 저장본으로 복구한다', () => {
  for (const broken of ['{"schemaVersion":26,', 'null', '[]', '{"schemaVersion":26,"doseTimes":{"morning":"08:00","noon":"12:30","evening":"19:00","bedtime":"22:00"},"doses":[],"questions":[],"measures":[],"measureRanges":{"high":null,"low":null,"before":null,"after":null},"claims":[],"labTests":[],"labs":[],"meterReadings":[],"lifeKinds":[],"notes":[],"allergies":[],"payees":[],"payKinds":[],"medicines":[],"clinics":[],"items":[{}]}', '']) {
    const backend = fakeBackend({ [DATA_KEY]: broken, [BACKUP_KEY]: raw('가') });
    const store = createStore(backend);
    const loaded = store.load();
    assert.equal(loaded.error.code, 'corrupt');
    assert.equal(loaded.canRestore, true);
    assert.equal(store.save(sample('나')).error.code, 'corrupt');
    assert.equal(backend.values.get(DATA_KEY), broken);
    assert.equal(backend.values.get(BACKUP_KEY), raw('가'));
    assert.deepEqual(store.restoreBackup(), { ok: true, data: sample('가') });
    assert.deepEqual(store.load().data, sample('가'));
  }
});

test('원본만 사라졌으면 빈 데이터로 보지 않는다', () => {
  const store = createStore(fakeBackend({ [BACKUP_KEY]: raw('가') }));
  assert.equal(store.load().canRestore, true);
  assert.equal(store.save(sample('나')).error.code, 'corrupt');
});

test('복구할 수 없거나 복구에 실패하면 손상 데이터도 그대로 둔다', () => {
  for (const backup of [undefined, '깨짐']) {
    const backend = fakeBackend({ [DATA_KEY]: '깨짐', ...(backup && { [BACKUP_KEY]: backup }) });
    const store = createStore(backend);
    assert.equal(store.load().canRestore, false);
    assert.equal(store.restoreBackup().error.code, 'no-backup');
    assert.equal(backend.values.get(DATA_KEY), '깨짐');
  }
  const backend = fakeBackend({ [DATA_KEY]: '깨짐', [BACKUP_KEY]: raw('가') });
  backend.failOn = DATA_KEY;
  assert.equal(createStore(backend).restoreBackup().error.code, 'write-failed');
  assert.equal(backend.values.get(DATA_KEY), '깨짐');
});

test('정상 데이터와 더 새로운 버전은 복구로 덮어쓰지 않는다', () => {
  const normal = createStore(fakeBackend({ [DATA_KEY]: raw('나'), [BACKUP_KEY]: raw('가') }));
  assert.equal(normal.restoreBackup().error.code, 'not-needed');
  const newer = createStore(fakeBackend({ [DATA_KEY]: '{"schemaVersion":27,"items":[]}', [BACKUP_KEY]: raw('가') }));
  assert.equal(newer.load().canRestore, false);
  assert.equal(newer.save(sample('다')).error.code, 'newer-version');
  assert.equal(newer.restoreBackup().error.code, 'newer-version');
});

test('저장소를 읽을 수 없으면 예외 대신 오류를 돌려준다', () => {
  const store = createStore({ getItem() { throw new Error('SecurityError'); } });
  assert.equal(store.load().error.code, 'read-failed');
  assert.equal(store.save(sample('가')).error.code, 'read-failed');
  assert.equal(store.restoreBackup().error.code, 'read-failed');
});

test('저장 보호는 켜져 있지 않을 때만 요청하고 답을 알려 준다', async () => {
  const fake = (kept, answer) => {
    const asked = [];
    return { asked, keeper: createKeeper(() => ({ persisted: async () => kept, persist: async () => { asked.push(1); return answer; } })) };
  };
  const already = fake(true, false);
  assert.deepEqual([await already.keeper.request(), already.asked.length], ['on', 0]);
  const agreed = fake(false, true);
  assert.deepEqual([await agreed.keeper.state(), agreed.asked.length], ['off', 0]);
  assert.deepEqual([await agreed.keeper.request(), agreed.asked.length], ['on', 1]);
  assert.equal(await fake(false, false).keeper.request(), 'off');
});

test('저장 보호를 모르는 브라우저에서도 실패하지 않는다', async () => {
  assert.equal(await createKeeper(() => undefined).request(), 'unknown');
  assert.equal(await createKeeper(() => ({ persisted: async () => { throw new Error('막힘'); } })).state(), 'unknown');
});
