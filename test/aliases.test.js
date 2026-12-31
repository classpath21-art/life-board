// 부르는 다른 말: 나누기, 겹침 막기, 말로 찾기와 일정에서 찾기, 예전 데이터 바꾸기.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aliasText, parseAliases } from '../js/rules/aliases.js';
import { parseBackup, serializeBackup } from '../js/rules/backup.js';
import { clinicCatalog } from '../js/rules/clinics.js';
import { createItem, emptyData, upgradeData, validateData } from '../js/rules/items.js';
import { lifeKindCatalog, parseLifeKind } from '../js/rules/life.js';
import { filterItems } from '../js/rules/lists.js';
import { payeeCatalog } from '../js/rules/payees.js';
import { speechPlan } from '../js/rules/speech-plan.js';
import { fillKind, readSentence } from '../js/voice/sentence.js';

const today = '2027-01-01';
const clinic = (id, name, aliases = []) => ({ id, name, aliases, phone: null, address: null, memo: '', sensitive: false });
const payee = (id, name, aliases = []) => ({ id, name, aliases, kindId: 'gas', organization: null, method: null, varies: false, endDate: null, memo: '', sensitive: false });
const make = () => ({
  ...emptyData(), clinics: [clinic('c', '예시 의원', ['동네 내과']), clinic('d', '가짜 치과')], payees: [payee('p', '예시 가스비', ['난방비'])],
  lifeKinds: [...emptyData().lifeKinds, { id: 'book', group: 'other', name: '책 반납', aliases: ['책 돌려주기', '도서 반납'] }],
});

test('쉼표로 나누고 원래 이름과 되풀이한 말은 뺀다', () => {
  assert.deepEqual(parseAliases(' 책  돌려주기, 도서 반납,책 반납,, 도서반납', '책 반납').value, ['책 돌려주기', '도서 반납']);
  assert.deepEqual([parseAliases('').value, parseAliases(undefined).value], [[], []]);
  for (const [text, message] of [['책', /두 글자/], ['가나다라마바사아자차카타파하가나다라마바사', /20자/], ['가가, 나나, 다다, 라라, 마마, 바바', /5개/]]) assert.match(parseAliases(text).error, message);
  assert.equal(aliasText(make().payees[0]), '난방비');
});

test('다른 것의 이름이나 부르는 말과 겹치면 저장하지 않고 어느 칸인지 알린다', () => {
  const data = make();
  const error = (result) => [result.error.code, result.error.field];
  assert.equal(validateData(data), null);
  assert.deepEqual(error(clinicCatalog.add(data, clinic('x', '새 의원', ['가짜치과']))), ['duplicate-alias', 'aliases']);
  assert.deepEqual(error(payeeCatalog.add(data, payee('x', '새 납부', ['동네 내과']))), ['duplicate-alias', 'aliases']);
  assert.deepEqual(error(lifeKindCatalog.update(data, 'birthday', { group: 'family', name: '도서 반납', aliases: [] })), ['duplicate-alias', 'name']);
  assert.match(payeeCatalog.update(data, 'p', payee('p', '예시 가스비', ['책 반납'])).error.message, /책 반납은 생활 종류 책 반납의 이름입니다/);
  // 자기 것은 그대로 고칠 수 있고, 병원과 납부 대상의 이름끼리는 같아도 된다.
  assert.equal(clinicCatalog.update(data, 'c', clinic('c', '예시 의원', ['동네 내과', '동네 의원'])).ok, true);
  assert.equal(payeeCatalog.add(data, payee('x', '가짜 치과')).ok, true);
  // 지운 사이에 다른 것에 적었으면 되돌리지 않는다.
  const removed = clinicCatalog.remove(data, 'c');
  const taken = clinicCatalog.update(removed.data, 'd', clinic('d', '가짜 치과', ['동네 내과'])).data;
  assert.equal(clinicCatalog.restore(taken, removed).error.code, 'duplicate-alias');
  // 앱이 이미 다른 종류로 아는 말은 막는다.
  assert.match(parseLifeKind({ name: '책 반납', group: 'other', aliases: '생신' }, data.lifeKinds, 'book').errors.aliases, /생신은 이미 생일을 찾는 말입니다/);
});

test('부르는 다른 말로 말해도 찾고, 일정에서도 찾는다', () => {
  const data = make();
  const plan = speechPlan(data);
  const said = (text) => {
    const read = readSentence(text, plan, today);
    return [read.kind, fillKind(read, plan.kinds.find(({ key }) => key === read.kind)).values];
  };
  for (const text of ['책 돌려주기 일요일 예시도서관', '일요일에 예시도서관에 도서 반납해야 돼']) assert.deepEqual(said(text), ['life', { lifeKindId: 'book', title: '예시도서관', dueDate: '2027-01-03' }], text);
  assert.deepEqual(said('동네 내과 화요일 오후 두 시'), ['visit', { clinicId: 'c', dueDate: '2027-01-05', time: '14:00' }]);
  assert.deepEqual(said('난방비 3만 원 말일까지'), ['payment', { payeeId: 'p', dueDate: '2027-01-31', amount: 30000 }]);
  const items = [createItem({ type: 'visit', clinicId: 'c', dueDate: '2027-01-05', repeat: null }, 'v'), createItem({ type: 'life', lifeKindId: 'book', dueDate: '2027-01-05', repeat: null }, 'l'), createItem({ type: 'payment', payeeId: 'p', dueDate: '2027-01-05', repeat: null }, 'g')];
  const find = (query) => filterItems({ ...data, items }, { state: 'active', type: 'all', query }, today).map(({ id }) => id);
  assert.deepEqual([find('동네'), find('돌려'), find('난방')], [['v'], ['l'], ['g']]);
});

test('버전 25 데이터에 빈 말을 더하고, 백업에 남기며, 잘못된 말은 거부한다', () => {
  const data = make();
  const without = (list) => list.map(({ aliases, ...entry }) => entry);
  const old = { ...data, schemaVersion: 25, clinics: without(data.clinics), payees: without(data.payees), lifeKinds: without(data.lifeKinds) };
  const upgraded = upgradeData(old);
  assert.equal(validateData(upgraded), null);
  assert.ok([...upgraded.clinics, ...upgraded.payees, ...upgraded.lifeKinds].every(({ aliases }) => aliases.length === 0));
  assert.deepEqual(parseBackup(serializeBackup(data)).data, data);
  for (const aliases of [null, [''], ['가가', '가가'], ['가가', '나나', '다다', '라라', '마마', '바바'], ['가'.repeat(21)]]) assert.notEqual(validateData({ ...data, clinics: [clinic('c', '예시 의원', aliases)] }), null);
});
