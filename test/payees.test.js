import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBackup, serializeBackup } from '../js/rules/backup.js';
import { addItem } from '../js/rules/changes.js';
import { completeItem, isLastPayment, undoComplete } from '../js/rules/completion.js';
import { PAY_CATEGORIES, createItem, emptyData, upgradeData, validateData } from '../js/rules/items.js';
import { isHidden, itemTitle } from '../js/rules/names.js';
import { nextPayment, parsePayKindForm, parsePayeeForm, payKindCatalog, payKindOf, payeeCatalog } from '../js/rules/payees.js';
import { particle } from '../js/rules/words.js';

const values = (extra = {}) => ({
  name: '가짜 가스비', kindId: 'gas', organization: '', method: '', varies: 'no', endDate: '', aliases: '', memo: '', sensitive: false,
  amount: '', dueDate: '', repeat: 'monthly', months: '', ...extra,
});
const fields = (extra) => {
  const result = parsePayeeForm(values(extra));
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  return result.fields;
};
const errorsOf = (extra, hasNext) => parsePayeeForm(values(extra), hasNext).errors ?? {};
const add = (extra, id = 'p') => payeeCatalog.add(emptyData(), fields(extra), id).data;

// 버전 9 형식 그대로의 데이터. 고치지 않는다.
const version9 = () => {
  const common = { sensitive: false, memo: '', completedAt: null, nextId: null, type: 'payment', repeat: null };
  return {
    schemaVersion: 9, clinics: [], medicines: [],
    items: [
      { ...common, id: 'a', title: '가짜 관리비', dueDate: '2027-01-31', amount: 1000, repeat: { kind: 'monthly', anchorDate: '2026-12-31' }, memo: '메모', sensitive: true },
      { ...common, id: 'b', title: '가짜 보험', dueDate: '2027-01-10', amount: null },
      { ...common, id: 'c', title: ' 가짜 관리비'.normalize('NFD'), dueDate: '2026-12-31', amount: 900, completedAt: '2026-12-30', nextId: 'a' },
    ],
    doseTimes: { morning: '08:00', noon: '12:30', evening: '19:00', bedtime: '22:00' }, doses: [],
  };
};

test('버전 9 납부의 이름으로 납부 대상을 만들고 금액, 날짜, 완료 이력은 그대로 둔다', () => {
  const before = version9();
  const data = upgradeData(before);
  assert.deepEqual(before, version9());
  assert.equal(validateData(data), null);
  const entry = { kindId: null, organization: null, method: null, varies: false, endDate: null, aliases: [], memo: '', sensitive: false };
  assert.deepEqual(data.payees, [{ id: 'payee-1', name: '가짜 관리비', ...entry }, { id: 'payee-2', name: '가짜 보험', ...entry }]);
  assert.deepEqual(data.payKinds, emptyData().payKinds);
  const ids = ['payee-1', 'payee-2', 'payee-1'];
  assert.deepEqual(data.items, before.items.map((item, index) => ({ ...item, title: '', payeeId: ids[index], skipped: false })));
  assert.deepEqual(data.items.map((item) => itemTitle(item, data)), ['가짜 관리비', '가짜 보험', '가짜 관리비']);
  assert.deepEqual(upgradeData(version9()), data);
  assert.deepEqual(parseBackup(JSON.stringify(before)).data, data);
  assert.deepEqual(parseBackup(serializeBackup(data)).data, data);
  const nameless = version9();
  nameless.items[1].title = ' ';
  assert.equal(parseBackup(JSON.stringify(nameless)).ok, false);
});

test('처음 종류는 모든 분류에 하나 이상 있고 겹치지 않는다', () => {
  const { payKinds } = emptyData();
  assert.equal(validateData(emptyData()), null);
  assert.deepEqual([...new Set(payKinds.map((kind) => kind.category))], PAY_CATEGORIES);
  assert.equal(new Set(payKinds.map((kind) => kind.name)).size, payKinds.length);
  assert.notEqual(emptyData().payKinds, payKinds);
});

test('납부 대상의 잘못된 칸마다 설명을 돌려준다', () => {
  assert.deepEqual(Object.keys(errorsOf({ name: ' ', kindId: '' })), ['name', 'kindId']);
  assert.deepEqual(Object.keys(errorsOf({ amount: '100' })), ['dueDate']);
  assert.deepEqual(Object.keys(errorsOf({}, true)), ['dueDate']);
  assert.deepEqual(Object.keys(errorsOf({ dueDate: '2027-01-31', amount: 'x', repeat: 'everyNMonths' })), ['amount', 'months']);
  assert.deepEqual(Object.keys(errorsOf({ dueDate: '2027-01-31', endDate: '2027-01-30' })), ['endDate']);
  assert.deepEqual(errorsOf({ dueDate: '2027-01-31', endDate: '2027-01-31' }), {});
  // 납부를 등록하다 여는 창에는 다음 납부 칸이 없다.
  const { amount, dueDate, repeat, months, ...short } = values();
  assert.equal(parsePayeeForm(short).fields.payment, null);
});

test('납부 대상을 추가하면 다음 납부도 등록하고, 고치면 그 납부만 바뀐다', () => {
  const data = add({ organization: ' 가짜 가스 ', method: 'auto', varies: 'yes', dueDate: '2026-12-31', amount: '64,000' });
  assert.equal(validateData(data), null);
  assert.deepEqual(data.payees, [{
    id: 'p', name: '가짜 가스비', kindId: 'gas', organization: '가짜 가스', method: 'auto', varies: true, endDate: null, aliases: [], memo: '', sensitive: false,
  }]);
  const [item] = data.items;
  assert.deepEqual([item.payeeId, item.dueDate, item.amount, item.repeat], ['p', '2026-12-31', 64000, { kind: 'monthly', anchorDate: '2026-12-31' }]);

  const paid = completeItem(data, item.id, { today: '2026-12-30' }).data;
  const before = structuredClone(paid);
  const same = payeeCatalog.update(paid, 'p', fields({ dueDate: '2027-01-31', amount: '70000' })).data;
  assert.deepEqual(paid, before);
  assert.deepEqual(same.items[0], paid.items[0], '지난 기록은 그대로다');
  assert.deepEqual(same.items[1], { ...paid.items[1], amount: 70000 });
  const moved = payeeCatalog.update(paid, 'p', fields({ dueDate: '2027-01-25' })).data;
  assert.deepEqual(moved.items[1].repeat, { kind: 'monthly', anchorDate: '2027-01-25' });
  assert.equal(validateData(moved), null);
  assert.equal(add({}).items.length, 0);
  assert.equal(payeeCatalog.add(data, fields({ dueDate: '2027-01-01' })).error.code, 'duplicate-name');
});

test('다음 납부는 반복하는 미완료 납부 중 가장 이른 것이다', () => {
  const pay = (id, dueDate, extra = {}) => ({ ...createItem({ type: 'payment', payeeId: 'p', dueDate }, id), ...extra });
  const repeat = { kind: 'monthly', anchorDate: '2027-02-01' };
  const items = [pay('a', '2027-01-05'), pay('b', '2027-03-01', { repeat }), pay('c', '2027-02-01', { repeat }), pay('d', '2027-01-01', { repeat, completedAt: '2027-01-01' })];
  assert.equal(nextPayment(items, 'p').id, 'c');
  assert.equal(nextPayment([items[0], items[3]], 'p').id, 'a');
  assert.equal(nextPayment(items, 'x'), null);
});

test('납입 만기 뒤의 다음 납부는 만들지 않는다', () => {
  const data = add({ dueDate: '2026-12-31', endDate: '2027-01-31' });
  const first = completeItem(data, data.items[0].id, { today: '2026-12-31', createId: () => 'n' }).data;
  assert.equal(isLastPayment(data, data.items[0]), false);
  assert.equal(first.items[1].dueDate, '2027-01-31');
  assert.equal(isLastPayment(first, first.items[1]), true);
  const last = completeItem(first, 'n', { today: '2027-01-31' }).data;
  assert.equal(last.items.length, 2);
  assert.equal(last.items[1].nextId, null);
  assert.deepEqual(undoComplete(last, 'n').data, first);
  assert.equal(validateData(last), null);
});

test('종류는 추가하고 고칠 수 있고, 쓰는 종류와 납부 대상은 지울 수 없다', () => {
  assert.deepEqual(Object.keys(parsePayKindForm({ name: ' ', category: '' }).errors), ['name', 'category']);
  const added = payKindCatalog.add(emptyData(), parsePayKindForm({ name: ' 월세 ', category: 'housing' }).fields, 'rent').data;
  assert.deepEqual(added.payKinds.at(-1), { id: 'rent', name: '월세', category: 'housing' });
  assert.equal(validateData(added), null);
  assert.match(payKindCatalog.add(added, { name: '월세', category: 'other' }).error.message, /납부 종류가 이미/);
  const data = payeeCatalog.add(added, fields({ kindId: 'rent', dueDate: '2027-01-01' }), 'p').data;
  assert.equal(payKindOf(data, data.payees[0]).name, '월세');
  assert.equal(payKindOf(data, null), null);
  assert.equal(payKindCatalog.remove(data, 'rent').error.message, '이 납부 종류를 쓰는 납부 대상 1개가 있어 삭제할 수 없습니다.');
  assert.match(payeeCatalog.remove(data, 'p').error.message, /납부 1건이 있어 .*완료 이력도/);
  const removal = payKindCatalog.remove(data, 'gas');
  assert.deepEqual(payKindCatalog.restore(removal.data, removal).data, data);
});

test('이름 숨기기와 잘못된 납부 대상', () => {
  const data = add({ sensitive: true, dueDate: '2027-01-01' });
  assert.equal(isHidden(data.items[0], data), true);
  const open = add({ dueDate: '2027-01-01' });
  assert.equal(isHidden(open.items[0], open), false);
  for (const patch of [{ name: ' ' }, { kindId: '없음' }, { kindId: '' }, { method: 'cash' }, { varies: null }, { endDate: '2027-02-30' }, { organization: '' }, { extra: 1 }]) {
    assert.ok(validateData({ ...open, payees: [{ ...open.payees[0], ...patch }] }), JSON.stringify(patch));
  }
  assert.ok(validateData({ ...open, payKinds: [...open.payKinds, open.payKinds[0]] }));
  assert.ok(validateData({ ...open, payKinds: [...open.payKinds, { id: 'x', category: 'food', name: '가짜' }] }));
  assert.ok(validateData(addItem(open, createItem({ type: 'payment', payeeId: '없음', dueDate: '2027-01-01' })).data));
});

test('조사는 받침에 맞춘다', () => {
  assert.deepEqual([particle('병원', '을', '를'), particle('종류', '을', '를'), particle('납부 1건', '이', '가')], ['병원을', '종류를', '납부 1건이']);
});

test('내는 방법은 자동이체, 카드 납부, 직접 납부이고 버전 26 데이터는 그대로 옮긴다', () => {
  const data = add({ method: 'card' });
  assert.equal(validateData(data), null);
  assert.notEqual(validateData({ ...data, payees: [{ ...data.payees[0], method: 'cash' }] }), null);
  const old = { ...add({ method: 'auto' }), schemaVersion: 26 };
  assert.deepEqual(upgradeData(old), { ...old, schemaVersion: 27 });
});
