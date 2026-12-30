import test from 'node:test';
import assert from 'node:assert/strict';
import { createItem, emptyData, upgradeData, validateData } from '../js/rules/items.js';
import { medicineCatalog } from '../js/rules/medicines.js';
import { rayColors, sunRays } from '../js/rules/rays.js';

const medicine = (id, color = null, ray = null) => ({
  id, name: `가짜 약 ${id}`, condition: null, directions: null, manufacturer: null, effects: null, dosage: null, memo: '', slots: ['morning'],
  schedule: { kind: 'daily' }, look: color && { shape: 'tablet', color }, photo: null, ray, must: false,
});
const item = (medicineId, extra = {}) => ({ ...createItem({ type: 'medicine', medicineId, startDate: '2026-12-01', days: 60 }), ...extra });
const make = (medicines, items = medicines.map(({ id }) => item(id))) => ({ ...emptyData(), medicines, items });
const colorsOf = (data, draft) => [...rayColors(data, draft).values()].map(({ color }) => color);

test('해의 햇살을 약끼리 나누고 기록한 약의 것만 켠다', () => {
  const lit = (recorded) => sunRays(recorded).rays.map(({ index, isOn }) => `${index}${isOn ? '+' : '-'}`).join(' ');
  assert.equal(lit([false, true]), '0- 0- 0- 0- 1+ 1+ 1+ 1+');
  assert.equal(lit([true, false, true]), '0+ 0+ 0+ 1- 1- 1- 2+ 2+ 2+');
  for (let count = 1; count <= 8; count += 1) assert.ok(sunRays(Array(count).fill(true)).rays.length >= 8);
  assert.deepEqual(sunRays([]), { rays: [], isWide: false });
  const on = (done, count) => sunRays(Array.from({ length: count }, (_, index) => index < done)).rays.filter(({ isOn }) => isOn).length;
  assert.deepEqual([on(0, 9), on(1, 20), on(19, 20), on(20, 20)], [0, 1, 11, 12]);
});

test('약 색을 먼저 추천하고 다른 약이 쓰는 색이면 구분되는 색을 추천한다', () => {
  assert.deepEqual(colorsOf(make([medicine('a', 'white'), medicine('b', 'white'), medicine('c', 'white')])), ['white', 'blue', 'pink']);
  assert.deepEqual(colorsOf(make([medicine('a', 'red'), medicine('b')])), ['red', 'blue']);
  assert.deepEqual(colorsOf(make([medicine('a', 'red'), medicine('b', 'blue'), medicine('c')])), ['red', 'blue', 'yellow'], '빨강과 비슷한 분홍은 피한다');
  const eight = Array.from({ length: 8 }, (_, index) => medicine(String(index), 'white'));
  assert.equal(new Set(colorsOf(make(eight))).size, 8, '여덟까지는 겹치지 않는다');
  assert.equal(rayColors(make([...eight, medicine('x', 'green')])).get('x').isShared, true);
  assert.equal(colorsOf(make([...eight, medicine('x', 'green')])).at(-1), 'green');
});

test('새 약을 더하거나 색을 직접 골라도 앞의 약의 추천은 그대로다', () => {
  const before = [medicine('a', 'white'), medicine('b', 'white')];
  const chosen = rayColors(make([...before, medicine('c', 'blue', 'blue')]));
  assert.deepEqual([...chosen.values()].map(({ color }) => color), ['white', 'blue', 'blue']);
  assert.deepEqual(chosen.get('b'), { color: 'blue', isOwn: false, isShared: true });
  assert.deepEqual(chosen.get('a'), { color: 'white', isOwn: true, isShared: false });
});

test('다 먹은 약의 색은 다시 쓰고, 이름을 숨긴 약은 노란색으로 센다', () => {
  const medicines = [medicine('a', 'white'), medicine('b', 'white')];
  assert.deepEqual([...rayColors(make(medicines, [item('a', { completedAt: '2026-12-20' }), item('b')]))], [['b', { color: 'white', isOwn: true, isShared: false }]]);
  assert.equal(rayColors(make([medicine('a', 'white'), medicine('b', 'yellow')], [item('a', { sensitive: true }), item('b')])).get('b').color, 'blue');
});

test('입력 중인 약의 색도 추천한다', () => {
  const data = make([medicine('a', 'white'), medicine('b', 'white')]);
  assert.equal(rayColors(data, { id: null, look: { shape: 'oval', color: 'white' }, ray: null }).get(null).color, 'pink');
  assert.equal(rayColors(data, { id: 'b', look: null, ray: 'white' }).get('b').isShared, true);
  assert.equal(rayColors({ ...data, items: [] }, { id: 'b', look: null, ray: null }).get('b').color, 'blue');
});

test('버전 15 약은 햇살 색을 추천으로, 꼭 챙길 약 표시를 끈 것으로 읽는다', () => {
  const data = make([medicine('a', 'white')]);
  const old = { ...data, schemaVersion: 15, medicines: data.medicines.map(({ ray, must, ...entry }) => entry) };
  assert.deepEqual(upgradeData(old), data);
  assert.equal(validateData(data), null);
  for (const patch of [{ ray: 'black' }, { ray: undefined }, { must: null }]) assert.ok(validateData({ ...data, medicines: [{ ...data.medicines[0], ...patch }] }));
  const changed = medicineCatalog.setMust(data, 'a', true);
  assert.deepEqual(changed.data.medicines, [{ ...data.medicines[0], must: true }]);
  assert.equal(validateData(changed.data), null);
  assert.equal(medicineCatalog.setMust(data, 'x', true).ok, false);
});
