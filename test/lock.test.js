// 앱 잠금: 숫자 검사, 다시 잠글 때, 기다리는 시간, 저장, 숫자와 복구 번호 확인.
import test from 'node:test';
import assert from 'node:assert/strict';
import { NO_TRIES, addFailure, cleanCode, formatCode, isAway, pinProblem, triesLeft, waitLeft } from '../js/rules/lock.js';
import { DATA_KEY, LOCK_KEY, createStore } from '../js/storage/store.js';
import { createLockKeys } from '../js/ui/lock-keys.js';
import { matchesSecret, randomDigits, shuffled } from '../js/ui/secret.js';

function memoryStore() {
  const saved = new Map();
  return { saved, store: createStore({ getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: (key) => saved.delete(key) }) };
}

// 숫자를 만들고 저장한다. 저장하기 전에는 아무것도 바뀌지 않는다.
async function setPin(keys, pin, withCode) {
  const made = await keys.makePin(pin, withCode);
  assert.equal(made.save().ok, true);
  return made;
}

test('여섯 자리가 아니거나 맞히기 쉬운 숫자는 받지 않는다', () => {
  for (const pin of ['', '12345', '1234567', '12a456', '000000', '777777', '123456', '654321']) assert.ok(pinProblem(pin), pin);
  for (const pin of ['135790', '112233', '246802', '890123']) assert.equal(pinProblem(pin), null, pin);
});

test('정한 시간이 지나거나 시계가 거꾸로 가면 다시 잠근다', () => {
  assert.equal(isAway(1000, 1000, 0), true);
  assert.equal(isAway(1000, 60999, 1), false);
  assert.equal(isAway(1000, 61000, 1), true);
  assert.equal(isAway(1000, 999, 5), true);
});

test('다섯 번째 틀릴 때부터 점점 오래 기다린다', () => {
  let tries = NO_TRIES;
  const waits = Array.from({ length: 9 }, () => {
    tries = addFailure(tries, 1000);
    return waitLeft(tries, 1000) / 1000;
  });
  assert.deepEqual(waits, [0, 0, 0, 0, 30, 60, 300, 900, 900]);
  assert.equal(triesLeft({ count: 3 }), 2);
  const fifth = { count: 5, until: 31000 };
  assert.equal(waitLeft(fifth, 31000), 0);
  // 시계를 뒤로 돌려도 30초보다 길어지지 않는다.
  assert.equal(waitLeft(fifth, -9e9), 30000);
});

test('복구 번호는 띄어 보여주고 숫자만 읽는다', () => {
  assert.equal(formatCode('12345678'), '1234 5678');
  assert.equal(cleanCode(' 1234-5678 '), '12345678');
  assert.match(randomDigits(8), /^\d{8}$/);
});

test('숫자를 정하고 확인한다. 숫자와 복구 번호는 저장하지 않는다', async () => {
  const { saved, store } = memoryStore();
  const keys = createLockKeys(store);
  const { code } = await setPin(keys, '135790', true);
  assert.match(code, /^\d{8}$/);
  const raw = saved.get(LOCK_KEY);
  assert.ok(!raw.includes('135790') && !raw.includes(code));
  assert.equal((await keys.check('pin', '135791')).error.code, 'wrong');
  assert.equal(store.loadLock().tries.pin.count, 1);
  assert.equal((await keys.check('pin', '135790')).ok, true);
  assert.equal(store.loadLock().tries.pin.count, 0);
  assert.equal((await keys.check('code', code)).ok, true);
  // 숫자만 바꾸면 복구 번호와 다른 설정은 남는다.
  keys.patch({ minutes: 5 });
  assert.equal((await setPin(keys, '246802', false)).code, null);
  assert.equal(store.loadLock().minutes, 5);
  assert.equal(await matchesSecret(code, store.loadLock().code), true);
  // 새 번호를 만들기만 하면 예전 번호가 그대로이고, 저장해야 바뀐다.
  const renewed = await keys.makeCode();
  assert.equal((await keys.check('code', code)).ok, true);
  assert.equal(renewed.save().ok, true);
  assert.equal((await keys.check('code', code)).ok, false);
  assert.equal((await keys.check('code', renewed.code)).ok, true);
});

test('기다리는 동안에는 맞는 숫자도 받지 않고, 복구 번호는 따로 센다', async () => {
  const { store } = memoryStore();
  const keys = createLockKeys(store);
  const { code } = await setPin(keys, '135790', true);
  keys.patch({ tries: { pin: { count: 5, until: Date.now() + 20000 }, code: NO_TRIES } });
  assert.equal((await keys.check('pin', '135790')).error.code, 'wait');
  assert.equal((await keys.check('code', code)).ok, true);
  assert.equal((await keys.check('pin', '135790')).ok, true);
});

test('숫자 위치를 섞어도 숫자가 빠지거나 겹치지 않고, 예전 설정은 섞지 않는다', async () => {
  const places = [...'1234567890'];
  const results = Array.from({ length: 200 }, () => shuffled(places));
  for (const result of results) assert.deepEqual([...result].sort(), [...places].sort());
  assert.deepEqual(places, [...'1234567890']);
  // 어느 자리에나 모든 숫자가 올 수 있다.
  assert.equal(new Set(results.map(([first]) => first)).size, 10);
  const { store } = memoryStore();
  const keys = createLockKeys(store);
  await setPin(keys, '135790', true);
  assert.ok(!store.loadLock().shuffle);
  keys.patch({ shuffle: true });
  await setPin(keys, '246802', false);
  assert.equal(store.loadLock().shuffle, true);
  assert.equal(store.saveLock({ ...store.loadLock(), shuffle: 'on' }).ok, false);
});

test('잠금이 꺼져 있으면 일부만 바꿀 수 없고, 잘못된 설정은 꺼진 것으로 본다', async () => {
  const { saved, store } = memoryStore();
  const keys = createLockKeys(store);
  assert.equal(keys.patch({ minutes: 5 }).ok, false);
  assert.equal(store.loadLock(), null);
  await setPin(keys, '135790', true);
  const good = store.loadLock();
  for (const broken of ['{', 'null', '{}', JSON.stringify({ ...good, minutes: 3 }), JSON.stringify({ ...good, pin: {} }), JSON.stringify({ ...good, fingerId: '' })]) {
    saved.set(LOCK_KEY, broken);
    assert.equal(store.loadLock(), null);
  }
  assert.equal(store.saveLock({ ...good, tries: null }).ok, false);
});

test('전체 삭제하면 잠금도 꺼지되, 내용을 지우지 못하면 잠금이 남는다', async () => {
  const { saved, store } = memoryStore();
  await setPin(createLockKeys(store), '135790', true);
  store.clearAll();
  assert.equal(saved.size, 0);

  const blocked = new Map([[DATA_KEY, '{}'], [LOCK_KEY, 'x']]);
  const failing = createStore({ getItem: (key) => blocked.get(key) ?? null, setItem() {}, removeItem(key) { if (key === DATA_KEY) throw new Error('막힘'); blocked.delete(key); } });
  assert.equal(failing.clearAll().ok, false);
  assert.ok(blocked.has(LOCK_KEY));
});
