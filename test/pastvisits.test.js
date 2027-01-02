import assert from 'node:assert/strict';
import test from 'node:test';
import { readRecords } from '../js/paste/records.js';
import { createItem, emptyData, validateData } from '../js/rules/items.js';
import { addPastVisits, parsePastVisits, pastVisitState, removePastVisits, visitedElsewhere } from '../js/rules/pastvisits.js';

const TODAY = '2027-01-01';
const DAYS = ['2026.12.17', '2026.11.05', '2026.10.08'];
const MONEY = ['10,000원', '10,500원', '9,000원'];
const TOP = '2:14\n가맹점 검색결과\n예시\n직접입력 | 최신순\n총 3건\n2026.01.01~2026.12.31\n';
const EXPECTED = [['2026-12-17', 10000], ['2026-11-05', 10500], ['2026-10-08', 9000]];
const read = (text) => readRecords(text, TODAY);
const pairs = (text) => read(text).rows.map(({ date, amount }) => [date, amount]);

test('카드 내역은 글자가 놓인 차례가 달라도 날짜와 금액을 짝짓는다', () => {
  const layouts = {
    '날짜 아래에 금액': DAYS.map((day, index) => `${day}\n예시의원 ${MONEY[index]} >\n예시카드 | 10:20:30 | 일시불`).join('\n'),
    '금액이 아랫줄': DAYS.map((day, index) => `${day}\n예시의원\n예시카드 10:20:30 일시불\n${MONEY[index]}`).join('\n'),
    '왼쪽을 다 읽고 오른쪽': `${DAYS.map((day) => `${day}\n예시의원\n예시카드 10:20:30 일시불`).join('\n')}\n${MONEY.join('\n')}`,
    '한 줄로 이어짐': DAYS.map((day, index) => `${day} 예시의원 ${MONEY[index]} 예시카드 10:20:30 일시불`).join(' '),
    '금액이 날짜보다 먼저': DAYS.map((day, index) => `예시의원 ${MONEY[index]}\n${day} 10:20`).join('\n'),
    '두 자리 연도': DAYS.map((day, index) => `${day.slice(2)} 10:20\n예시의원 ${MONEY[index]}`).join('\n'),
    '한글 날짜': DAYS.map((day, index) => `${day.replace('.', '년 ').replace('.', '월 ')}일\n예시의원 ${MONEY[index]}`).join('\n'),
    '원이 없는 금액': DAYS.map((day, index) => `${day}\n예시의원 ${MONEY[index].replace('원', '')}`).join('\n'),
  };
  for (const [name, text] of Object.entries(layouts)) assert.deepEqual(pairs(TOP + text), EXPECTED, name);
  assert.deepEqual(pairs('12.17\n예시의원 10,000원\n1.6\n예시의원 9,000원'), [['2026-12-17', 10000], ['2026-01-06', 9000]]);
  assert.deepEqual(pairs('12월 17일 10:20\n예시의원 10,000원'), [['2026-12-17', 10000]]);
});

test('기간, 합계, 시각은 세지 않고 적힌 건수와 견준다', () => {
  const text = `${TOP}합계 29,500원\n${DAYS.map((day, index) => `${day}\n예시의원 ${MONEY[index]}`).join('\n')}`;
  assert.deepEqual(pairs(text), EXPECTED);
  assert.deepEqual([read(text).expected, read(text).found], [3, 3]);
  assert.equal(read('2026.12.17 예시의원 10,000원').expected, null);
  assert.deepEqual(read('안녕하세요').rows, []);
});

test('짝을 정하지 못하면 금액을 비우고, 취소를 알리며, 같은 날의 두 건은 더하지 않고 묻는다', () => {
  assert.deepEqual(pairs('2026.12.17\n2026.11.05\n2026.10.08\n10,000원\n9,000원'), [['2026-12-17', null], ['2026-11-05', null], ['2026-10-08', null]]);
  const [first, second] = read('2026.12.17\n예시의원 10,000원\n예시의원 -10,000원 취소\n2026.11.05\n예시의원 9,000원').rows;
  assert.deepEqual([first.isCancelled, second.isCancelled], [true, false]);
  assert.deepEqual(read('2026.12.17\n예시의원 10,000원\n예시의원 2,000원').rows, [{ date: '2026-12-17', amount: null, isCancelled: false, count: 2, choices: [10000, 2000] }]);
});

const visit = (date, extra = {}) => ({ ...createItem({ type: 'visit', clinicId: 'a', dueDate: date }, `v-${date}`), ...extra });
const data = () => ({
  ...emptyData(),
  clinics: [{ id: 'a', name: '예시 의원', phone: null, address: null, memo: '', sensitive: false, aliases: [] }],
  items: [visit('2026-11-05', { completedAt: '2026-11-05', treatmentCost: 5000 }), visit('2026-10-08', { completedAt: '2026-10-08' }), visit('2026-12-30'), visit('2027-01-20')],
});

test('이미 넣은 날, 기록을 기다리는 날, 약값을 붙일 수 없는 날을 가린다', () => {
  const state = (kind, date, joined) => pastVisitState(data(), 'a', kind, date, TODAY, { joined });
  assert.deepEqual(['2026-12-17', '2026-11-05', '2026-10-08', '2026-12-30', '2027-01-02'].map((date) => state('clinic', date)), ['new', 'saved', 'fill', 'waiting', 'future']);
  assert.deepEqual(['2026-12-17', '2026-11-05'].map((date) => state('pharmacy', date)), ['alone', 'fill']);
  assert.equal(state('pharmacy', '2026-12-17', ['2026-12-17']), 'fill');
});

test('새 방문을 만들고 빈 금액만 채우며, 모두 되돌린다', () => {
  const before = data();
  const result = addPastVisits(before, 'a', [
    { kind: 'pharmacy', date: '2026-12-17', amount: 3000 }, { kind: 'clinic', date: '2026-12-17', amount: 10000 },
    { kind: 'clinic', date: '2026-10-08', amount: 9000 }, { kind: 'pharmacy', date: '2026-11-05', amount: 2000 },
  ], TODAY);
  assert.ok(result.ok);
  assert.equal(validateData(result.data), null);
  assert.deepEqual(before, data());
  const made = result.data.items.filter(({ dueDate }) => dueDate === '2026-12-17');
  assert.deepEqual(made.map((item) => [item.completedAt, item.treatmentCost, item.medicineCost, item.repeat, item.nextId]), [['2026-12-17', 10000, 3000, null, null]]);
  const at = (date) => result.data.items.find(({ dueDate }) => dueDate === date);
  assert.deepEqual([at('2026-10-08').treatmentCost, at('2026-11-05').treatmentCost, at('2026-11-05').medicineCost], [9000, 5000, 2000]);
  assert.deepEqual(removePastVisits(result.data, result.added), { ok: true, data: before, kept: 0 });
  const edited = { ...result.data, items: result.data.items.map((item) => (item.dueDate === '2026-12-17' || item.dueDate === '2026-10-08' ? { ...item, treatmentCost: 1 } : item)) };
  assert.equal(removePastVisits(edited, result.added).kept, 2);
});

test('낸 방법을 함께 넣고, 같은 금액이 이미 있으면 낸 방법만 더한다', () => {
  const before = data();
  const at = (kind, date, amount) => pastVisitState(before, 'a', kind, date, TODAY, { amount });
  assert.deepEqual([at('clinic', '2026-11-05', 5000), at('clinic', '2026-11-05', 6000), at('clinic', '2026-11-05', null)], ['mark', 'saved', 'saved']);
  const result = addPastVisits(before, 'a', [
    { kind: 'clinic', date: '2026-12-17', amount: 10000, method: 'card' }, { kind: 'pharmacy', date: '2026-12-17', amount: 3000, method: 'cash' },
    { kind: 'clinic', date: '2026-11-05', amount: 5000, method: 'transfer' },
  ], TODAY);
  assert.equal(validateData(result.data), null);
  const by = (date) => result.data.items.find(({ dueDate }) => dueDate === date);
  assert.deepEqual([by('2026-12-17').treatmentMethod, by('2026-12-17').medicineMethod, by('2026-11-05').treatmentMethod, by('2026-11-05').treatmentCost], ['card', 'cash', 'transfer', 5000]);
  assert.deepEqual(removePastVisits(result.data, result.added), { ok: true, data: before, kept: 0 });
});

test('넣을 수 없는 날이 섞이면 아무것도 바꾸지 않는다', () => {
  for (const entry of [{ kind: 'clinic', date: '2026-11-05' }, { kind: 'clinic', date: '2026-12-30' }, { kind: 'pharmacy', date: '2026-12-17' }]) {
    assert.equal(addPastVisits(data(), 'a', [{ kind: 'clinic', date: '2026-09-01', amount: 1 }, { ...entry, amount: 1 }], TODAY).ok, false);
  }
  assert.equal(addPastVisits(data(), '없음', [], TODAY).error.code, 'not-found');
});

test('빈 금액, 같은 날, 오지 않은 날을 칸 옆에 알린다', () => {
  const row = (id, date, amount = '1,000원') => ({ id, date, amount });
  const { errors } = parsePastVisits([row(1, '2026-12-17', ''), row(2, '2026-12-01'), row(3, '2026-12-01'), row(4, '2027-01-02'), row(5, ''), row(6, '2026-11-01', '만원')], TODAY);
  assert.deepEqual(Object.keys(errors), ['1', '3', '4', '5', '6']);
  assert.deepEqual(parsePastVisits([row(1, '2026-12-17')], TODAY), { ok: true, rows: [{ id: 1, date: '2026-12-17', amount: 1000 }] });
});

test('사진에서 잘못 읽은 연도는 기간과 앞뒤의 차례로 찾아 추천하고, 날짜는 바꾸지 않는다', () => {
  const list = (days) => days.map((day) => `${day}\n예시의원 10,000원\n예시카드 10:20:30 일시불`).join('\n');
  const found = (text) => read(text).rows.map(({ date, suggested, isDoubtful }) => [date, suggested ?? null, isDoubtful ?? false]);
  const days = ['2026.06.18', '2026.05.14', '2020.04.09', '2026.03.05', '2026.01.06'];
  const mended = [['2026-06-18', null, false], ['2026-05-14', null, false], ['2020-04-09', '2026-04-09', false], ['2026-03-05', null, false], ['2026-01-06', null, false]];
  assert.deepEqual(found(TOP + list(days)), mended, '기간이 있을 때');
  assert.deepEqual(found(list(days)), mended, '기간이 없을 때');
  assert.deepEqual(found(list(days.toReversed())), mended, '오래된 것부터일 때');
  assert.deepEqual(found(list(['2026.12.17', '2020.11.05', '2026.10.08']))[1], ['2020-11-05', '2026-11-05', false]);
  // 맨 끝의 날짜는 기간이 있어야 추천할 수 있고, 없으면 멀리 떨어진 것만 알린다.
  assert.deepEqual(found(`${TOP}${list(['2026.03.05', '2026.02.05', '2020.01.06'])}`).at(-1), ['2020-01-06', '2026-01-06', false]);
  assert.deepEqual(found(list(['2026.03.05', '2026.02.05', '2020.01.06'])).at(-1), ['2020-01-06', null, true]);
  assert.deepEqual(found(list(['2026.06.18', '2020.05.14', '2026.04.09', '2026.03.05']))[0], ['2026-06-18', null, false]);
  // 오지 않은 해로 읽은 것도 추천한다.
  assert.deepEqual(found(list(['2026.06.18', '2028.05.14', '2026.04.09']))[1], ['2028-05-14', '2026-05-14', false]);
  // 달을 잘못 읽어 차례가 틀리면 연도로는 고칠 수 없다.
  assert.deepEqual(found(list(['2026.06.18', '2026.05.14', '2026.11.11', '2026.03.05'])).filter(([, , isDoubtful]) => isDoubtful), [['2026-11-11', null, true]]);
});

test('여러 해에 걸친 내역과 차례가 없는 글은 그대로 둔다', () => {
  const list = (days) => days.map((day) => `${day}\n예시의원 10,000원`).join('\n');
  for (const days of [['2026.12.17', '2025.11.05', '2024.10.08', '2023.01.05'], ['2026.12.17', '2026.01.06'], ['2026.12.17', '2026.12.17', '2026.11.05'], ['2026.03.05', '2026.09.03', '2026.01.06', '2026.12.17', '2026.05.14']]) {
    assert.ok(read(list(days)).rows.every(({ suggested, isDoubtful }) => !suggested && !isDoubtful), days.join());
  }
});

// 카드 문자를 사진에서 읽은 글. 시각이 잘리고, 다른 카드의 안내와 문자 화면의 날짜 구분선이 섞인다.
const message = (amount, date, rest = '10:25') => `예시카드 [Web발신] 금액 ${amount}원 카드 예시12* 손님명 홍*동 거래종류 신용 거래구분 일시불 사용처 예시약국 거래시간 ${date} ${rest}`;

test('카드 문자는 낸 날만 읽고, 연도는 놓인 차례로 추천한다', () => {
  const text = [message('31,000', '11/14', '10:25\n다른카드 이용안내 다른카드(1234)'), message('41,000', '09/03', '10:35'), message('32,000', '07/02', '10..'), message('52,000', '04/23', '0..'),
    message('37,000', '01/29', '0.. 2026년 1칠 29일\n20280년 1 8일'), message('33,000', '11/20', '11. 2025년 1월 5일').replace('금액 ', '금액')].join('\n');
  const found = (own) => read(own).rows.map(({ date, amount, suggested, noYear }) => [date, amount, suggested ?? null, noYear]);
  assert.deepEqual(found(text), [['2026-11-14', 31000, null, true], ['2026-09-03', 41000, null, true], ['2026-07-02', 32000, null, true], ['2026-04-23', 52000, null, true], ['2026-01-29', 37000, null, true], ['2026-11-20', 33000, '2025-11-20', true]]);
  // 오래된 것부터 놓여도 같다.
  const days = ['11/20', '12/16', '01/29', '04/23', '07/02', '09/03'];
  assert.deepEqual(found(days.map((day) => message('1,000', day)).join('\n')).map(([date, , suggested]) => suggested ?? date).sort(), ['2025-11-20', '2025-12-16', '2026-01-29', '2026-04-23', '2026-07-02', '2026-09-03']);
  // 둘뿐이면 차례를 알 수 없어 추천하지 않는다.
  assert.deepEqual(found([message('1,000', '01/29'), message('2,000', '11/20')].join('\n')), [['2026-11-20', 2000, null, true], ['2026-01-29', 1000, null, true]]);
  // 누적 금액과 잔액은 낸 돈이 아니고, 짧은 승인 문자도 읽는다.
  assert.deepEqual(found('예시카드 승인 홍*동 12,000원 일시불 11/14 10:25 예시약국 누적1,234,567원\n예시카드 승인 홍*동 결제금액 9,000원 일시불 10/03 09:05 예시약국 잔액 500,000원'), [['2026-11-14', 12000, null, true], ['2026-10-03', 9000, null, true]]);
});

test('그날 방문이 없는 약값은 고른 것만 새 방문으로 만들고, 다른 병원에 다녀온 날을 알린다', () => {
  const before = data();
  const entry = { kind: 'pharmacy', date: '2026-09-03', amount: 3000, method: 'card' };
  assert.equal(addPastVisits(before, 'a', [entry], TODAY).ok, false);
  const result = addPastVisits(before, 'a', [{ ...entry, makesVisit: true }], TODAY);
  const [made] = result.data.items;
  assert.deepEqual([made.dueDate, made.completedAt, made.treatmentCost, made.medicineCost, made.medicineMethod], ['2026-09-03', '2026-09-03', null, 3000, 'card']);
  assert.equal(validateData(result.data), null);
  assert.deepEqual(removePastVisits(result.data, result.added).data, before);
  assert.equal(pastVisitState(before, 'a', 'pharmacy', '2026-12-30', TODAY), 'waiting');
  const two = { ...before, clinics: [...before.clinics, { ...before.clinics[0], id: 'b', name: '둘째 의원' }], items: [...before.items, { ...visit('2026-09-03', { completedAt: '2026-09-03' }), id: 'other', clinicId: 'b' }] };
  assert.deepEqual([visitedElsewhere(two, 'a', '2026-09-03').map(({ name }) => name), visitedElsewhere(two, 'b', '2026-09-03'), visitedElsewhere(two, 'a', '2026-09-06')], [['둘째 의원'], [], []]);
});
