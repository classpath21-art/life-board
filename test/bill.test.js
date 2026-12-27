import test from 'node:test';
import assert from 'node:assert/strict';
import { readBill } from '../js/rules/bill.js';

const today = '2026-12-27';
const amounts = (text) => readBill(text, today).amounts.map(({ amount, label }) => [amount, label]);
const dates = (text) => readBill(text, today).dates.map(({ date, label }) => [date, label]);

test('여러 금액 중 납기 내 금액을 먼저 권하고 나머지는 이름을 붙여 보여준다', () => {
  const bill = '가짜 아파트 관리비 12월분\n당월 부과액 248,950원\n미납액 0원\n납기내 금액 250,950원\n납기후 금액 255,960원\n납부기한 2026.12.28\n가짜은행 123-456-789012';
  assert.deepEqual(amounts(bill), [[250950, '납기 내 금액'], [248950, '당월 부과액'], [255960, '납기 후 금액']]);
  assert.deepEqual(dates(bill), [['2026-12-28', '납부기한']]);
});

test('표를 읽어 이름과 값이 다른 줄에 있어도 차례로 잇는다', () => {
  assert.deepEqual(amounts('납기내금액 납기후금액\n250,950 255,960'), [[250950, '납기 내 금액'], [255960, '납기 후 금액']]);
  assert.deepEqual(amounts('납기내\n납기후\n250,950원\n255,960원'), [[250950, '납기 내 금액'], [255960, '납기 후 금액']]);
  assert.deepEqual(dates('납부기한\n2027년 1월 5일'), [['2027-01-05', '납부기한']]);
});

test('문자로 온 안내에서 금액과 날짜를 찾는다', () => {
  assert.deepEqual(amounts('[가짜통신] 12월 청구금액 47000원, 12월 30일까지 내 주세요.'), [[47000, '청구금액']]);
  assert.deepEqual(dates('[가짜통신] 12월 청구금액 47000원, 12월 30일(수)까지 내 주세요.'), [['2026-12-30', '납부기한']]);
  assert.deepEqual(dates('출금일 1/5'), [['2027-01-05', '납부기한']]);
  assert.deepEqual(dates('26.12.28(월)까지'), [['2026-12-28', '납부기한']]);
});

test('계좌번호, 전화번호, 사용량, 없는 날짜는 고를 것으로 내놓지 않는다', () => {
  const result = readBill('가짜은행 110-123-456789\n문의 02-000-0000\n전기 1,234 kWh 수도 12.5\n면적 84.99\n2026.13.40\n고객번호 1234567890\n작성 2019.12.28', today);
  assert.deepEqual(result, { amounts: [], dates: [] });
  assert.deepEqual(readBill('', today), { amounts: [], dates: [] });
});

test('사용 기간과 작성일보다 납부기한을 먼저 보여준다', () => {
  assert.deepEqual(dates('납기내(12/28) 250,950원\n납기후(27.1.5) 255,960원'), [['2026-12-28', '납부기한'], ['2027-01-05', '납기 후']]);
  assert.deepEqual(dates('납기후(1/5) 255,960원'), []);
  const found = dates('작성일 2026.12.10\n사용기간 2026.11.01 ~ 2026.11.30\n납부마감일 : 2026-12-28');
  assert.deepEqual(found[0], ['2026-12-28', '납부기한']);
  assert.deepEqual(found.slice(1).map(([, label]) => label), ['다른 날짜', '기간', '기간']);
});

test('같은 값은 하나만 보여주고, 띄어 읽은 쉼표도 금액으로 본다', () => {
  assert.deepEqual(amounts('합계 250, 950원\n납부하실 금액 250,950원'), [[250950, '납부하실 금액']]);
  assert.deepEqual(amounts('일반관리비 81,230\n청소비 20,110'), [[81230, null], [20110, null]]);
});
