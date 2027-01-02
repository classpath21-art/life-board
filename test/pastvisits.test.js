import assert from 'node:assert/strict';
import test from 'node:test';
import { createItem, emptyData, validateData } from '../js/rules/items.js';
import { addPastVisits, parsePastVisits, pastVisitState, readCardText, removePastVisits } from '../js/rules/pastvisits.js';

const TODAY = '2027-01-01';
const DAYS = ['2026.12.19', '2026.11.07', '2026.10.10'];
const MONEY = ['10,000원', '10,500원', '9,000원'];
const TOP = '2:14\n가맹점 검색결과\n예시\n직접입력 | 최신순\n총 3건\n2026.01.01~2026.12.31\n';
const EXPECTED = [['2026-12-19', 10000], ['2026-11-07', 10500], ['2026-10-10', 9000]];
const read = (text) => readCardText(text, TODAY);
const pairs = (text) => read(text).rows.map(({ date, amount }) => [date, amount]);

test('카드 내역은 글자가 놓인 차례가 달라도 날짜와 금액을 짝짓는다', () => {
  const layouts = {
    '날짜 아래에 금액': DAYS.map((day, index) => `${day}\n예시의원 ${MONEY[index]} >\n예시카드 | 09:18:03 | 일시불`).join('\n'),
    '금액이 아랫줄': DAYS.map((day, index) => `${day}\n예시의원\n예시카드 09:18:03 일시불\n${MONEY[index]}`).join('\n'),
    '왼쪽을 다 읽고 오른쪽': `${DAYS.map((day) => `${day}\n예시의원\n예시카드 09:18:03 일시불`).join('\n')}\n${MONEY.join('\n')}`,
    '한 줄로 이어짐': DAYS.map((day, index) => `${day} 예시의원 ${MONEY[index]} 예시카드 09:18:03 일시불`).join(' '),
    '금액이 날짜보다 먼저': DAYS.map((day, index) => `예시의원 ${MONEY[index]}\n${day} 09:18`).join('\n'),
    '두 자리 연도': DAYS.map((day, index) => `${day.slice(2)} 09:18\n예시의원 ${MONEY[index]}`).join('\n'),
    '한글 날짜': DAYS.map((day, index) => `${day.replace('.', '년 ').replace('.', '월 ')}일\n예시의원 ${MONEY[index]}`).join('\n'),
    '원이 없는 금액': DAYS.map((day, index) => `${day}\n예시의원 ${MONEY[index].replace('원', '')}`).join('\n'),
  };
  for (const [name, text] of Object.entries(layouts)) assert.deepEqual(pairs(TOP + text), EXPECTED, name);
  assert.deepEqual(pairs('12.19\n예시의원 10,000원\n1.3\n예시의원 9,000원'), [['2026-12-19', 10000], ['2026-01-03', 9000]]);
  assert.deepEqual(pairs('12월 19일 09:18\n예시의원 10,000원'), [['2026-12-19', 10000]]);
});

test('기간, 합계, 시각은 세지 않고 적힌 건수와 견준다', () => {
  const text = `${TOP}합계 29,500원\n${DAYS.map((day, index) => `${day}\n예시의원 ${MONEY[index]}`).join('\n')}`;
  assert.deepEqual(pairs(text), EXPECTED);
  assert.deepEqual([read(text).expected, read(text).found], [3, 3]);
  assert.equal(read('2026.12.19 예시의원 10,000원').expected, null);
  assert.deepEqual(read('안녕하세요').rows, []);
});

test('짝을 정하지 못하면 금액을 비우고, 취소와 같은 날의 두 건을 알린다', () => {
  assert.deepEqual(pairs('2026.12.19\n2026.11.07\n2026.10.10\n10,000원\n9,000원'), [['2026-12-19', null], ['2026-11-07', null], ['2026-10-10', null]]);
  const [first, second] = read('2026.12.19\n예시의원 10,000원\n예시의원 -10,000원 취소\n2026.11.07\n예시의원 9,000원').rows;
  assert.deepEqual([first.isCancelled, second.isCancelled], [true, false]);
  assert.deepEqual(read('2026.12.19\n예시의원 10,000원\n예시의원 2,000원').rows, [{ date: '2026-12-19', amount: 12000, isCancelled: false, count: 2 }]);
});

const visit = (date, extra = {}) => ({ ...createItem({ type: 'visit', clinicId: 'a', dueDate: date }, `v-${date}`), ...extra });
const data = () => ({
  ...emptyData(),
  clinics: [{ id: 'a', name: '예시 의원', phone: null, address: null, memo: '', sensitive: false, aliases: [] }],
  items: [visit('2026-11-07', { completedAt: '2026-11-07', treatmentCost: 5000 }), visit('2026-10-10', { completedAt: '2026-10-10' }), visit('2026-12-30'), visit('2027-01-20')],
});

test('이미 넣은 날, 기록을 기다리는 날, 약값을 붙일 수 없는 날을 가린다', () => {
  const state = (kind, date, joined) => pastVisitState(data(), 'a', kind, date, TODAY, { joined });
  assert.deepEqual(['2026-12-19', '2026-11-07', '2026-10-10', '2026-12-30', '2027-01-02'].map((date) => state('clinic', date)), ['new', 'saved', 'fill', 'waiting', 'future']);
  assert.deepEqual(['2026-12-19', '2026-11-07'].map((date) => state('pharmacy', date)), ['alone', 'fill']);
  assert.equal(state('pharmacy', '2026-12-19', ['2026-12-19']), 'fill');
});

test('새 방문을 만들고 빈 금액만 채우며, 모두 되돌린다', () => {
  const before = data();
  const result = addPastVisits(before, 'a', [
    { kind: 'pharmacy', date: '2026-12-19', amount: 3000 }, { kind: 'clinic', date: '2026-12-19', amount: 10000 },
    { kind: 'clinic', date: '2026-10-10', amount: 9000 }, { kind: 'pharmacy', date: '2026-11-07', amount: 2000 },
  ], TODAY);
  assert.ok(result.ok);
  assert.equal(validateData(result.data), null);
  assert.deepEqual(before, data());
  const made = result.data.items.filter(({ dueDate }) => dueDate === '2026-12-19');
  assert.deepEqual(made.map((item) => [item.completedAt, item.treatmentCost, item.medicineCost, item.repeat, item.nextId]), [['2026-12-19', 10000, 3000, null, null]]);
  const at = (date) => result.data.items.find(({ dueDate }) => dueDate === date);
  assert.deepEqual([at('2026-10-10').treatmentCost, at('2026-11-07').treatmentCost, at('2026-11-07').medicineCost], [9000, 5000, 2000]);
  assert.deepEqual(removePastVisits(result.data, result.added), { ok: true, data: before, kept: 0 });
  const edited = { ...result.data, items: result.data.items.map((item) => (item.dueDate === '2026-12-19' || item.dueDate === '2026-10-10' ? { ...item, treatmentCost: 1 } : item)) };
  assert.equal(removePastVisits(edited, result.added).kept, 2);
});

test('낸 방법을 함께 넣고, 같은 금액이 이미 있으면 낸 방법만 더한다', () => {
  const before = data();
  const at = (kind, date, amount) => pastVisitState(before, 'a', kind, date, TODAY, { amount });
  assert.deepEqual([at('clinic', '2026-11-07', 5000), at('clinic', '2026-11-07', 6000), at('clinic', '2026-11-07', null)], ['mark', 'saved', 'saved']);
  const result = addPastVisits(before, 'a', [
    { kind: 'clinic', date: '2026-12-19', amount: 10000, method: 'card' }, { kind: 'pharmacy', date: '2026-12-19', amount: 3000, method: 'cash' },
    { kind: 'clinic', date: '2026-11-07', amount: 5000, method: 'transfer' },
  ], TODAY);
  assert.equal(validateData(result.data), null);
  const by = (date) => result.data.items.find(({ dueDate }) => dueDate === date);
  assert.deepEqual([by('2026-12-19').treatmentMethod, by('2026-12-19').medicineMethod, by('2026-11-07').treatmentMethod, by('2026-11-07').treatmentCost], ['card', 'cash', 'transfer', 5000]);
  assert.deepEqual(removePastVisits(result.data, result.added), { ok: true, data: before, kept: 0 });
});

test('넣을 수 없는 날이 섞이면 아무것도 바꾸지 않는다', () => {
  for (const entry of [{ kind: 'clinic', date: '2026-11-07' }, { kind: 'clinic', date: '2026-12-30' }, { kind: 'pharmacy', date: '2026-12-19' }]) {
    assert.equal(addPastVisits(data(), 'a', [{ kind: 'clinic', date: '2026-09-01', amount: 1 }, { ...entry, amount: 1 }], TODAY).ok, false);
  }
  assert.equal(addPastVisits(data(), '없음', [], TODAY).error.code, 'not-found');
});

test('빈 금액, 같은 날, 오지 않은 날을 칸 옆에 알린다', () => {
  const row = (id, date, amount = '1,000원') => ({ id, date, amount });
  const { errors } = parsePastVisits([row(1, '2026-12-19', ''), row(2, '2026-12-01'), row(3, '2026-12-01'), row(4, '2027-01-02'), row(5, ''), row(6, '2026-11-01', '만원')], TODAY);
  assert.deepEqual(Object.keys(errors), ['1', '3', '4', '5', '6']);
  assert.deepEqual(parsePastVisits([row(1, '2026-12-19')], TODAY), { ok: true, rows: [{ id: 1, date: '2026-12-19', amount: 1000 }] });
});

test('사진에서 잘못 읽은 연도는 기간과 앞뒤의 차례로 찾아 추천하고, 날짜는 바꾸지 않는다', () => {
  const list = (days) => days.map((day) => `${day}\n예시의원 10,000원\n예시카드 09:18:03 일시불`).join('\n');
  const found = (text) => read(text).rows.map(({ date, suggested, isDoubtful }) => [date, suggested ?? null, isDoubtful ?? false]);
  const days = ['2026.06.20', '2026.05.16', '2020.04.11', '2026.03.07', '2026.01.03'];
  const mended = [['2026-06-20', null, false], ['2026-05-16', null, false], ['2020-04-11', '2026-04-11', false], ['2026-03-07', null, false], ['2026-01-03', null, false]];
  assert.deepEqual(found(TOP + list(days)), mended, '기간이 있을 때');
  assert.deepEqual(found(list(days)), mended, '기간이 없을 때');
  assert.deepEqual(found(list(days.toReversed())), mended, '오래된 것부터일 때');
  assert.deepEqual(found(list(['2026.12.19', '2020.11.07', '2026.10.10']))[1], ['2020-11-07', '2026-11-07', false]);
  // 맨 끝의 날짜는 기간이 있어야 추천할 수 있고, 없으면 멀리 떨어진 것만 알린다.
  assert.deepEqual(found(`${TOP}${list(['2026.03.07', '2026.02.07', '2020.01.03'])}`).at(-1), ['2020-01-03', '2026-01-03', false]);
  assert.deepEqual(found(list(['2026.03.07', '2026.02.07', '2020.01.03'])).at(-1), ['2020-01-03', null, true]);
  assert.deepEqual(found(list(['2026.06.20', '2020.05.16', '2026.04.11', '2026.03.07']))[0], ['2026-06-20', null, false]);
  // 오지 않은 해로 읽은 것도 추천한다.
  assert.deepEqual(found(list(['2026.06.20', '2028.05.16', '2026.04.11']))[1], ['2028-05-16', '2026-05-16', false]);
  // 달을 잘못 읽어 차례가 틀리면 연도로는 고칠 수 없다.
  assert.deepEqual(found(list(['2026.06.20', '2026.05.16', '2026.11.11', '2026.03.07'])).filter(([, , isDoubtful]) => isDoubtful), [['2026-11-11', null, true]]);
});

test('여러 해에 걸친 내역과 차례가 없는 글은 그대로 둔다', () => {
  const list = (days) => days.map((day) => `${day}\n예시의원 10,000원`).join('\n');
  for (const days of [['2026.12.19', '2025.11.07', '2024.10.10', '2023.01.05'], ['2026.12.19', '2026.01.03'], ['2026.12.19', '2026.12.19', '2026.11.07'], ['2026.03.07', '2026.09.05', '2026.01.03', '2026.12.19', '2026.05.16']]) {
    assert.ok(read(list(days)).rows.every(({ suggested, isDoubtful }) => !suggested && !isDoubtful), days.join());
  }
});
