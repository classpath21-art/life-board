// 말로 칸 채우기 모듈(js/voice/)이 하루챙김을 모르고 혼자 움직이는지 본다. 가짜 도서 대여 앱의 칸 목록으로 시험한다.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { readForm } from '../js/voice/form.js';
import { fillKind, readSentence } from '../js/voice/sentence.js';

const root = new URL('../js/voice/', import.meta.url);
const files = readdirSync(root).filter((file) => file.endsWith('.js'));
const today = '2027-01-01'; // 금요일

test('모듈은 하루챙김의 파일을 가져다 쓰지 않는다', () => {
  assert.deepEqual(files, ['field.js', 'fill.js', 'form.js', 'listen.js', 'sentence.js', 'values.js', 'words.js']);
  for (const file of files) {
    const code = readFileSync(new URL(file, root), 'utf8');
    const imports = [...code.matchAll(/from '([^']+)'/g)].map(([, path]) => path);
    // 날짜 계산만 함께 쓴다. 다른 앱으로 옮길 때는 dates.js도 옮긴다.
    assert.deepEqual(imports.filter((path) => !/^\.\/[a-z]+\.js$/.test(path) && path !== '../rules/dates.js'), [], file);
    const words = code.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    assert.doesNotMatch(words, /병원|납부|생활|생일|자동차|하루챙김|clinic|payee|medicine|lifeKind/i, `${file}에 앱의 말이 있다`);
  }
});

const books = { name: 'book', type: 'choice', isRequired: true, options: [{ id: 'b1', name: '가짜 요리책' }, { id: 'b2', name: '예시 여행기', also: '기행문' }] };
const people = { name: 'person', type: 'choice', isRequired: true, options: [{ id: 'p1', name: '홍길동' }, { id: 'p2', name: '성춘향' }] };
const fine = { key: 'fine', hints: /연체|벌금/, fields: [people, { name: 'amount', type: 'money', isRequired: true }] };
const lend = { key: 'lend', hints: /빌려|대여|반납/, fields: [books, people, { name: 'until', type: 'date', isRequired: true }, { name: 'note', type: 'memo' }] };
const todo = { key: 'todo', isRest: true, fields: [{ name: 'what', type: 'rest', isRequired: true }, { name: 'when', type: 'date' }, { name: 'at', type: 'time' }] };
const shop = { kinds: [lend, fine, todo] };
const said = (text, plan = shop) => {
  const read = readSentence(text, plan, today);
  const kind = plan.kinds.find(({ key }) => key === read.kind);
  return [read.kind, kind ? fillKind(read, kind) : null];
};

test('칸 목록만 바꾸면 다른 앱의 칸을 채운다', () => {
  assert.deepEqual(said('홍길동 님이 가짜 요리책 다음 주 금요일까지 빌려 갔어 메모는 표지 찢어짐'), ['lend', { values: { book: 'b1', person: 'p1', until: '2027-01-08', note: '표지 찢어짐' }, missing: {} }]);
  assert.deepEqual(said('성춘향 연체료 이천 원'), ['fine', { values: { person: 'p2', amount: 2000 }, missing: {} }]);
  assert.deepEqual(said('음 내일 오후 두 시에 서가 정리해야 돼'), ['todo', { values: { what: '서가 정리', when: '2027-01-02', at: '14:00' }, missing: {} }]);
  assert.deepEqual(said('기행문 대여 내일까지'), ['lend', { values: { book: 'b2', until: '2027-01-02' }, missing: { person: 'none' } }]);
});

test('종류가 하나뿐인 앱은 늘 그 종류로 보고, 넣지 않을 말은 거절한다', () => {
  assert.deepEqual(said('홍길동 요리책', { kinds: [lend] }), ['lend', { values: { book: 'b1', person: 'p1' }, missing: { until: 'none' } }]);
  assert.equal(readSentence('비밀번호 바꾸기', { kinds: [lend], refuse: /비밀번호/ }, today).isRefused, true);
  // 같은 낱말이 든 것이 여럿이면 고르지 않는다.
  const twins = { ...lend, fields: [{ ...books, options: [{ id: '1', name: '가짜 시집 상' }, { id: '2', name: '가짜 시집 하' }] }] };
  assert.deepEqual(said('시집 빌려', { kinds: [twins] }), ['lend', { values: {}, missing: { book: 'many' } }]);
});

test('이름을 붙인 숫자와 차례로 말한 숫자를 창의 칸에 나눈다', () => {
  const box = { numbers: [{ labels: ['크기'], names: ['width', 'height'], isDefault: true }, { labels: ['무게'], names: ['weight'], isDecimal: true }, { labels: ['값'], names: ['price'], isMoney: true }], memo: 'note' };
  assert.deepEqual(readForm('30에 20 무게는 1.5킬로 값은 만 이천 원 메모는 깨지기 쉬움', box, today), { values: { note: '깨지기 쉬움', width: '30', height: '20', weight: '1.5', price: '12000' }, unclear: [], timeGuessed: false });
  assert.deepEqual(readForm('무게 이 점 오', box, today).values, { weight: '2.5' });
  assert.deepEqual(readForm('무게는 1.5근', box, today), { values: {}, unclear: ['무게'], timeGuessed: false });
  assert.deepEqual(readForm('30 무게는 무거워', box, today), { values: {}, unclear: ['크기', '무게'], timeGuessed: false });
});
