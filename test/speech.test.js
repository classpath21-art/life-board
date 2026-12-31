import test from 'node:test';
import assert from 'node:assert/strict';
import { speechPlan } from '../js/rules/speech-plan.js';
import { readSentence } from '../js/voice/sentence.js';
import { readField } from '../js/voice/values.js';

/** 하루챙김의 칸 목록으로 읽은 것을 시험에서 보기 쉽게 편다. */
function readSpeech(text, data, day) {
  const { kind, isRefused, choices, rests, money, ...read } = readSentence(text, speechPlan(data), day);
  return { type: kind, isMedicine: isRefused, clinic: choices.visit.clinicId, payee: choices.payment.payeeId, lifeKindId: choices.life.lifeKindId.id, title: rests.life, amount: money, ...read };
}

// 2026-12-28은 월요일이다.
const today = '2026-12-28';
const data = {
  clinics: [{ id: 'a', name: '예시의원' }, { id: 'b', name: '가짜 정형외과의원' }, { id: 'c', name: '샘플치과' }, { id: 'd', name: '예시삼일한의원' }],
  payees: [{ id: 'p', name: '예시 관리비', kindId: 'care' }, { id: 'q', name: '예시도시가스', kindId: 'gas' }, { id: 'r', name: '가짜 보험', kindId: null }, { id: 's', name: '샘플 보험', kindId: null }],
  payKinds: [{ id: 'care', name: '관리비' }, { id: 'gas', name: '가스비' }],
  lifeKinds: [{ id: 'birthday', name: '생일' }, { id: 'supplies', name: '필터·소모품 교체' }, { id: 'car', name: '자동차 검사' }, { id: 'care-car', name: '자동차 정비' }, { id: 'book', name: '책 반납' }],
};
const read = (text, day = today) => readSpeech(text, data, day);
const date = (text, day) => read(text, day).date;
const time = (text) => read(text).time;
const amount = (text) => read(text).amount;
const repeat = (text) => read(text).repeat;

test('방문을 한 문장으로 말하면 병원, 날짜, 시간, 반복을 찾는다', () => {
  assert.deepEqual(read('다음 주 화요일 오후 2시 30분 예시의원 두 달에 한번'), {
    type: 'visit', isMedicine: false, lifeKindId: null, title: '예시의원', memo: null, memoGuessed: false, clinic: { id: 'a', isMany: false }, payee: { id: null, isMany: false },
    date: '2027-01-05', weekdayDiffers: false, time: '14:30', timeGuessed: false, amount: null, repeat: { kind: 'everyNMonths', months: 2 },
  });
});

test('납부를 한 문장으로 말하면 납부 대상, 금액, 납부기한을 찾는다', () => {
  const result = read('관리비 31만 2500원 30일까지');
  assert.deepEqual([result.type, result.payee.id, result.amount, result.date, result.time], ['payment', 'p', 312500, '2026-12-30', null]);
});

test('숫자와 한글로 온 날짜를 읽고, 연도와 달이 없으면 다가오는 날로 본다', () => {
  for (const text of ['1월 15일', '일월 십오일', '일월십오일 오전 열 시', '2027년 1월 15일', '내년 1월 15일']) assert.equal(date(text), '2027-01-15', text);
  assert.equal(date('유월 육일'), '2027-06-06');
  assert.equal(date('시월 이십일일'), '2027-10-21');
  assert.equal(date('십이월 삼십일일'), '2026-12-31');
  assert.equal(date('28일까지'), '2026-12-28');
  assert.equal(date('27일까지'), '2027-01-27');
  assert.equal(date('이십칠일까지'), '2027-01-27');
  assert.equal(date('31일', '2027-02-10'), '2027-03-31');
  assert.equal(date('2월 29일'), '2028-02-29');
  assert.equal(date('다음 달 5일'), '2027-01-05');
  assert.equal(date('이번 달 말일까지'), '2026-12-31');
  assert.equal(date('다음 달 말일'), '2027-01-31');
  assert.equal(date('2월 30일'), null);
  assert.equal(date('다음 달 31일', '2027-01-15'), null);
  assert.equal(date('다음 주에 예시의원'), null);
  assert.deepEqual([date('5일 화요일'), read('5일 수요일').weekdayDiffers], ['2027-01-05', true]);
});

test('요일과 며칠 뒤를 읽고 한 주는 월요일부터 센다', () => {
  assert.equal(date('화요일'), '2026-12-29');
  assert.equal(date('월요일'), '2026-12-28');
  assert.equal(date('이번 주 일요일'), '2027-01-03');
  assert.equal(date('다음 주 일요일'), '2027-01-10');
  assert.equal(date('다음 주 월요일', '2027-01-03'), '2027-01-04');
  assert.equal(date('다다음 주 금요일'), '2027-01-15');
  assert.equal(date('내일'), '2026-12-29');
  assert.equal(date('내일모레'), '2026-12-30');
  assert.equal(date('3일 뒤'), '2026-12-31');
  assert.equal(date('일주일 뒤'), '2027-01-04');
  assert.equal(date('한 달 뒤'), '2027-01-28');
});

test('다녀왔다고 하면 지난날로 본다', () => {
  assert.equal(date('12월 19일 예시의원 다녀왔어'), '2026-12-19');
  assert.equal(date('어제 예시의원 다녀왔어'), '2026-12-27');
  assert.equal(date('금요일에 예시의원 다녀왔어'), '2026-12-25');
  assert.equal(date('지난주 금요일'), '2026-12-25');
});

test('날짜와 요일이 서로 다르면 알린다', () => {
  assert.equal(read('1월 5일 화요일').weekdayDiffers, false);
  assert.deepEqual([read('1월 5일 수요일').date, read('1월 5일 수요일').weekdayDiffers], ['2027-01-05', true]);
});

test('시간을 읽고 오전과 오후를 말하지 않은 1~6시는 오후로 짐작한다', () => {
  assert.equal(time('오후 두 시 삼십 분'), '14:30');
  assert.equal(time('오후 두시 반'), '14:30');
  assert.equal(time('오전 10시'), '10:00');
  assert.equal(time('오전 열한 시 오 분'), '11:05');
  assert.equal(time('낮 12시'), '12:00');
  assert.equal(time('오전 12시'), '00:00');
  assert.equal(time('저녁 7시'), '19:00');
  assert.equal(time('14시 20분'), '14:20');
  assert.equal(time('오후 2:05'), '14:05');
  assert.deepEqual([time('3시'), read('3시').timeGuessed], ['15:00', true]);
  assert.deepEqual([time('9시'), read('9시').timeGuessed], ['09:00', false]);
  assert.equal(time('예시의원'), null);
  assert.equal(time('두 시간 걸림'), null);
  assert.equal(time('25시'), null);
});

test('만 단위가 섞인 금액을 읽고 날짜와 섞지 않는다', () => {
  for (const text of ['31만 2500원', '31만2,500원', '삼십일만 이천오백 원', '312,500원', '312500원', '31만 2천 5백원', '관리비 31만 2500']) assert.equal(amount(text), 312500, text);
  assert.equal(amount('만 원'), 10000);
  assert.equal(amount('오만원'), 50000);
  assert.deepEqual([date('30일 3만원'), amount('30일 3만원')], ['2026-12-30', 30000]);
  assert.deepEqual([date('이만 원 삼십일까지'), amount('이만 원 삼십일까지')], ['2026-12-30', 20000]);
  assert.equal(amount('1월 5일 2시 예시의원'), null);
  assert.equal(amount('전화 1234'), null);
});

test('반복을 읽고 앱에 없는 반복은 알린다', () => {
  assert.deepEqual(repeat('두 달에 한 번'), { kind: 'everyNMonths', months: 2 });
  assert.deepEqual(repeat('3개월마다'), { kind: 'everyNMonths', months: 3 });
  assert.deepEqual(repeat('한 달에 한 번'), { kind: 'monthly' });
  assert.deepEqual([repeat('매월 25일'), date('매월 25일')], [{ kind: 'monthly' }, '2027-01-25']);
  assert.deepEqual([repeat('매주 목요일'), date('매주 목요일')], [{ kind: 'weekly' }, '2026-12-31']);
  assert.deepEqual([repeat('목요일마다'), date('목요일마다')], [{ kind: 'weekly' }, '2026-12-31']);
  assert.deepEqual(repeat('일 년에 한 번'), { kind: 'yearly' });
  assert.deepEqual(repeat('2주마다'), { kind: 'unsupported' });
  assert.equal(repeat('두 달 뒤'), null);
});

test('등록해 둔 이름을 띄어쓰기와 관계없이 찾고, 일부만 말해도 하나뿐이면 고른다', () => {
  const clinic = (text) => read(text).clinic;
  assert.equal(clinic('가짜정형외과 의원 예약').id, 'b');
  assert.equal(clinic('정형외과에 예약').id, 'b');
  assert.equal(clinic('샘플 치과').id, 'c');
  assert.equal(clinic('없는병원 예약').id, null);
  assert.equal(read('도시가스 3만원').payee.id, 'q');
  assert.equal(read('가스비 3만원').payee.id, 'q');
  assert.deepEqual(read('보험 3만원').payee, { id: null, isMany: true });
});

test('이름에 든 숫자를 날짜로 읽지 않는다', () => {
  assert.deepEqual([read('예시삼일한의원 예약').clinic.id, date('예시삼일한의원 예약')], ['d', null]);
});

test('종류를 알 수 없으면 비우고, 약은 약이라고 알린다', () => {
  assert.equal(read('내일 오후 2시').type, null);
  assert.equal(read('없는병원 내일').type, 'visit');
  assert.equal(read('재산세 5만원').type, 'payment');
  assert.equal(read('혈압약 처방').isMedicine, true);
  assert.equal(read('내일 예약').isMedicine, false);
  assert.deepEqual([read('').type, read('').date], [null, null]);
});

test('달의 마지막 날과 우리말 날수를 읽는다', () => {
  for (const text of ['1월 말일', '1월 말일까지 관리비', '1월 말까지', '일월 말에 예시의원', '1월 말 예시의원', '1월 마지막 날', '다음 달 말']) assert.equal(date(text), '2027-01-31', text);
  assert.deepEqual([date('12월 말일'), date('이번 달 말'), date('월말까지')], ['2026-12-31', '2026-12-31', '2026-12-31']);
  assert.deepEqual([date('내년 2월 말일'), date('2028년 2월 말일'), date('2월 말일', '2028-01-05')], ['2027-02-28', '2028-02-29', '2028-02-29']);
  assert.deepEqual([date('11월 말일에 예시의원 다녀왔어'), date('작년 12월 말일에 예시의원 다녀왔어')], ['2026-11-30', '2025-12-31']);
  assert.equal(date('1월 말고 2월 5일'), '2027-02-05');
  assert.deepEqual(['이틀 뒤', '사흘 후', '열흘 뒤', '보름 뒤', '반년 뒤', '1년 뒤', '일 년 뒤'].map((text) => date(text)), ['2026-12-30', '2026-12-31', '2027-01-07', '2027-01-12', '2027-06-28', '2027-12-28', '2027-12-28']);
  assert.deepEqual(repeat('격월로'), { kind: 'everyNMonths', months: 2 });
  assert.deepEqual([amount('이십만'), amount('십이만 삼천')], [200000, 123000]);
});

test('요금, 세, 비, 료를 붙여 말해도 등록한 납부 대상을 찾는다', () => {
  const own = { ...data, payees: ['예시 보험', '예시 휴대폰', '예시 전기', '예시 관리비', '예시도시가스'].map((name, index) => ({ id: String(index), name, kindId: null })) };
  const payee = (text) => readSpeech(text, own, today).payee.id;
  for (const text of ['보험료 5만 원', '보험료를 5만 원', '보험비 5만 원', '보험 5만 원']) assert.equal(payee(text), '0', text);
  for (const text of ['핸드폰 요금 5만 원', '휴대폰 요금 5만 원', '휴대 전화 요금 5만 원']) assert.equal(payee(text), '1', text);
  for (const text of ['전기세 3만 원', '전기료 3만 원', '전기 요금 3만 원']) assert.equal(payee(text), '2', text);
  assert.deepEqual([payee('관리비 20만 원'), payee('가스 요금 2만 원'), payee('가스비 2만 원')], ['3', '4', '4']);
  assert.equal(payee('요금 3만 원'), null);
  // 뗀 말로 병원을 찾지는 않는다.
  assert.equal(readSpeech('샘플비 3만 원', data, today).clinic.id, null);
});

test('병원도 납부도 아닌 말은 생활로 보고, 직접 만든 종류와 뜻이 비슷한 말도 찾는다', () => {
  const life = (text) => { const { type, lifeKindId, title } = read(text); return [type, lifeKindId, title]; };
  assert.deepEqual([...life('책 반납 이번 주 일요일 예시도서관'), date('책 반납 이번 주 일요일 예시도서관')], ['life', 'book', '예시도서관', '2027-01-03']);
  assert.deepEqual(life('어머니 생신 3월 9일에 등록해 줘'), ['life', 'birthday', '어머니']);
  assert.deepEqual(life('정수기 필터 교체 1월 15일'), ['life', 'supplies', '정수기']);
  // 무엇인지 알려 주는 말은 남긴다.
  assert.deepEqual(life('엔진오일 교체 내일'), ['life', 'care-car', '엔진오일 교체']);
  assert.deepEqual(life('우체국 가기 내일 오후 3시'), ['life', null, '우체국 가기']);
  // 이름의 일부만 같은 납부 대상보다 종류의 이름이 먼저이고, 이름을 모두 말한 것은 그대로다.
  const own = { ...data, payees: [{ id: 'tax', name: '자동차세', kindId: null }] };
  assert.deepEqual([readSpeech('자동차 검사 다음 달 10일', own, today).type, readSpeech('자동차세 5만 원', own, today).type], ['life', 'payment']);
  assert.equal(life('예시의원 예약 내일')[0], 'visit');
  assert.equal(life('혈압약 처방')[0], null);
});

test('메모라고 말한 뒤의 말은 메모에 넣는다', () => {
  const parts = (text) => { const { type, title, date: day, memo } = read(text); return [type, title, day, memo]; };
  assert.deepEqual(parts('책 반납 이번 주 일요일 예시도서관 메모는 가족 책'), ['life', '예시도서관', '2027-01-03', '가족 책']);
  // 메모의 날짜와 금액은 읽지 않는다.
  assert.deepEqual(parts('책 반납 내일 메모 1월 5일에 빌린 책이라고 적어 줘'), ['life', '', '2026-12-29', '1월 5일에 빌린 책']);
  assert.deepEqual([read('예시의원 내일 메모에 신분증 챙기기').clinic.id, read('예시의원 내일 메모에 신분증 챙기기').memo], ['a', '신분증 챙기기']);
  // 메모를 뒤에 말하면 바로 앞의 낱말 하나만 메모이고 그렇다고 알린다.
  const after = (text) => { const { title, memo, memoGuessed } = read(text); return [title, memo, memoGuessed]; };
  for (const text of ['책 반납 일요일 예시도서관 가족 으로 메모해 줘', '책 반납 일요일 예시도서관 가족으로 메모해 줘', '책 반납 일요일 예시도서관 가족이라고 메모', '책 반납 일요일 예시도서관 가족 메모해 줘']) assert.deepEqual(after(text), ['예시도서관', '가족', true], text);
  assert.deepEqual(after('책 반납 일요일 예시도서관 메모해 줘 가족 책'), ['예시도서관', '가족 책', false]);
  assert.deepEqual([read('일요일 예시도서관 메모').memo, read('우유라고 메모해 줘').memo], [null, null]);
  assert.deepEqual([read('관리비 10만 원 메모는 2만 원 더 나옴').amount, read('메모장 사기 내일').memo, read('메모 정리 내일').memo], [100000, null, null]);
});

const field = (kind, text, options) => readField(kind, text, { today, ...options })?.value ?? null;

// 새로 알아듣게 한 말은 이 표에 더한다. [말, 종류, 생활 종류, 누구·무엇, 날짜]
test('말의 순서와 말투가 달라도 같은 칸에 넣는다', () => {
  const book = ['life', 'book', '예시도서관', '2027-01-03'];
  const sunday = '2027-01-03';
  for (const [text, ...expected] of [
    ['책 반납 일요일 예시도서관', ...book],
    ['이번 주 일요일에 예시도서관에 책 반납', ...book],
    ['일요일까지 책 반납해야 해 예시도서관', ...book],
    ['예시도서관에 책 반납하는 거 이번 주 일요일이야', ...book],
    ['음 그러니까 일요일에 예시도서관 책 반납', ...book],
    ['책을 일요일에 반납해야 돼', 'life', 'book', '', sunday],
    ['책 반납하는 날 일요일이에요 꼭', 'life', 'book', '', sunday],
    ['엄마 생일이 1월 3일이야', 'life', 'birthday', '엄마', sunday],
    ['일요일에 우체국 가야 돼', 'life', null, '우체국', sunday],
    ['일요일에 우산 수선 있어', 'life', null, '우산 수선', sunday],
    ['아이 학교 상담 일요일', 'life', null, '아이 학교 상담', sunday],
    ['일요일에 친구 만나기로 했어', 'life', null, '친구 만나기', sunday],
    ['담 주 일요일 친구 만나기', 'life', null, '친구 만나기', '2027-01-10'],
    ['일요일 이야기 모임 추가해 줘', 'life', null, '이야기 모임', sunday],
  ]) {
    const { type, lifeKindId, title, date: day } = read(text);
    assert.deepEqual([type, lifeKindId, title, day], expected, text);
  }
  assert.deepEqual(['어 관리비가 십만 원 나왔어 30일까지 내야 돼', '30일까지 관리비 십만 원 내야 돼'].map((text) => { const { payee, amount: money, date: day } = read(text); return [payee.id, money, day]; }), [['p', 100000, '2026-12-30'], ['p', 100000, '2026-12-30']]);
});

test('칸 하나에 말한 숫자를 읽는다', () => {
  for (const text of ['만 이천 원', '1만 2천원', '12,000원', '12000']) assert.equal(field('number', text), '12000', text);
  for (const text of ['백이십팔', '음 백이십팔 나왔어', '약 128 정도', '128이요', '백이십팔이요', '128 입니다.']) assert.equal(field('number', text), '128', text);
  for (const text of ['사구이공', '4 9 2 0', '4920']) assert.equal(field('number', text), '4920', text);
  assert.deepEqual([field('number', '팔십일'), field('number', '30일'), field('number', '삼십일', { isDays: true })], ['81', '30', '30']);
  assert.deepEqual(['칠 점 일', '7.1', '7.1%', '오점칠 퍼센트'].map((text) => field('decimal', text)), ['7.1', '7.1', '7.1', '5.7']);
  // 숫자가 둘이거나, 알 수 없거나, 소수점을 받지 않는 칸이면 넣지 않는다.
  for (const text of ['128에 82', '128 82', '육십이요', '7.1', '안녕', '']) assert.equal(field('number', text), null, text);
});

test('칸 하나에 말한 날짜, 시간, 전화번호를 읽는다', () => {
  assert.deepEqual([field('date', '25일'), field('date', '25일', { isPast: true }), field('date', '다음 주 금요일'), field('date', '안녕')], ['2027-01-25', '2026-12-25', '2027-01-08', null]);
  assert.deepEqual([field('time', '오후 두 시 반'), readField('time', '세 시').guessed, field('time', '안녕')], ['14:30', true, null]);
  assert.deepEqual([field('phone', '공이 공공공 공공공공'), field('phone', '02-000-0000'), field('phone', '예시')], ['020000000', '020000000', null]);
});
