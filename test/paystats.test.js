import test from 'node:test';
import assert from 'node:assert/strict';
import { createItem, emptyData, validateData } from '../js/rules/items.js';
import { barParts, categoryTrend, kindTrend, monthCompare, paidBySeries, paidExtremes, rankSpending, seriesOf, yearCompare, yearPayments, yearSplit, yearTotals } from '../js/rules/paystats.js';
import { parseForm } from '../js/rules/form.js';
import { groupDigits } from '../js/ui/format.js';

const payee = (id, kindId, patch) => ({ id, name: `가짜 ${id}`, kindId, organization: null, method: null, varies: false, endDate: null, aliases: [], memo: '', sensitive: false, ...patch });
const pay = (id, payeeId, dueDate, amount, patch) => ({ ...createItem({ type: 'payment', payeeId, dueDate, amount }, id), completedAt: dueDate, ...patch });

const data = {
  ...emptyData(),
  payKinds: [{ id: 'gas', category: 'housing', name: '가스비' }, { id: 'care', category: 'housing', name: '관리비' }, { id: 'car', category: 'insurance', name: '자동차보험' }],
  payees: [payee('a', 'gas'), payee('b', 'gas'), payee('c', 'care'), payee('d', 'car'), payee('e', null), payee('s', 'care', { sensitive: true })],
  items: [
    pay('1', 'a', '2027-01-31', 100), pay('2', 'a', '2027-03-01', 200), pay('3', 'b', '2027-01-05', 1000),
    pay('4', 'c', '2027-01-10', 50, { completedAt: '2028-01-02' }), pay('5', 'd', '2027-12-31', 5000), pay('6', 'e', '2027-02-01', 7),
    pay('7', 's', '2027-01-01', 30), pay('8', 'a', '2027-04-01', 99, { skipped: true }), pay('9', 'c', '2027-03-10', 60, { completedAt: null }),
    pay('10', 'a', '2026-12-31', 9), pay('11', 'c', '2027-05-10', null), pay('12', 'c', '2027-06-10', 40, { sensitive: true }),
  ],
};

test('한 해의 지출 금액과 납부할 금액을 납부기한의 달로 나눈다', () => {
  assert.equal(validateData(data), null);
  const year = yearPayments(data.items, '2027');
  assert.deepEqual(year.months.map(({ paid }) => paid), [1180, 7, 200, 0, 0, 40, 0, 0, 0, 0, 0, 5000]);
  assert.deepEqual(year.months.map(({ left }) => left).filter(Boolean), [60]);
  assert.equal(year.months[2].month, '2027-03');
  assert.deepEqual([year.paid, year.left, year.paidMonths, year.average, year.missing, year.count], [6427, 60, 5, 1285, 1, 10]);
  assert.deepEqual([yearPayments([], '2027').average, yearPayments([], '2027').count], [0, 0]);
});

test('분류 하나의 12개월을 종류로 나누고 순위와 합계를 맞춘다', () => {
  const housing = categoryTrend(data, 'housing', '2027', '2028-02-01');
  assert.deepEqual(housing.kinds.map(({ kind, hidden, total, left }) => [kind?.name ?? null, hidden, total, left]), [['가스비', false, 1300, 0], ['관리비', false, 110, 60], [null, true, 70, 0]]);
  assert.deepEqual([housing.total, housing.left, housing.missing, housing.payees, housing.medical], [1480, 60, 1, [], null]);
  assert.equal(housing.total, rankSpending(data, '2027', '2028-02-01', 'category').find(({ category }) => category === 'housing').total);
  assert.deepEqual(housing.months[0].parts.map(({ paid }) => paid), [1100, 50, 30]);
  assert.deepEqual(housing.months[2].parts.map(({ paid, left }) => [paid, left]), [[200, 0], [0, 60], [0, 0]]);
  assert.deepEqual([housing.months[4].count, housing.months[4].missing, housing.months[4].paid], [1, 1, 0]);
  // 이름을 숨긴 납부는 종류와 대상을 알려주지 않는다.
  assert.deepEqual([housing.hidden.payee, housing.hidden.items.map((item) => item.id)], [null, ['12', '7']]);
  assert.deepEqual(housing.parts.map(({ kind }) => kind?.name ?? null), ['가스비', '관리비', null]);
  const none = categoryTrend(data, null, '2027', '2028-02-01');
  assert.deepEqual([none.total, none.payees.map(({ payee: { id } }) => id), none.hidden], [7, ['e'], null]);
  assert.deepEqual(categoryTrend(data, 'tax', '2027', '2028-02-01').parts, []);
  const back = categoryTrend(data, 'housing', '2027-01', '2028-02-01');
  assert.deepEqual([back.months[0].month, back.months[10].paid + back.months[10].left, back.months[11].month, back.total], ['2026-02', 9, '2027-01', 1189]);
});

test('한 해의 막대를 순위의 차례로 나누고 다섯째부터 하나로 모은다', () => {
  const today = '2028-02-01';
  for (const by of ['kind', 'category']) {
    const split = yearSplit(data, '2027', today, by);
    assert.deepEqual(split.parts.map(({ key }) => key), rankSpending(data, '2027', today, by).slice(0, 5).map(({ key }) => key));
    const year = yearPayments(data.items, '2027');
    assert.deepEqual(split.months.map(({ month, paid, left }) => ({ month, paid, left })), year.months);
    for (const { paid, left, parts } of split.months) {
      assert.deepEqual([parts.reduce((sum, part) => sum + part.paid, 0), parts.reduce((sum, part) => sum + part.left, 0)], [paid, left]);
    }
  }
  assert.deepEqual(yearSplit(data, '2027', today, 'kind').parts.map(({ others }) => others), [0, 0, 0, 0, 0]);
  const kinds = Array.from({ length: 6 }, (_, index) => ({ id: `k${index}`, category: 'other', name: `가짜 종류 ${index}` }));
  const many = { ...emptyData(), payKinds: kinds, payees: kinds.map(({ id }) => payee(id, id)), items: kinds.map(({ id }, index) => pay(id, id, '2027-01-05', 60 - index)) };
  const split = yearSplit(many, '2027', today, 'kind');
  assert.deepEqual(split.parts.map(({ others }) => others), [0, 0, 0, 0, 2]);
  assert.deepEqual(split.months[0].parts.map(({ paid }) => paid), [60, 59, 58, 57, 111]);
});

test('금액에 천 단위 쉼표를 넣고 그대로 저장할 수 있다', () => {
  const cases = { '': '', 0: '0', 999: '999', 1000: '1,000', 312340: '312,340', '1234567': '1,234,567', '12,34': '1,234', '0012': '12', 삼만: '삼만', '1000원': '1000원', '-1': '-1' };
  for (const [text, shown] of Object.entries(cases)) assert.equal(groupDigits(text), shown);
  const parsed = parseForm({ type: 'payment', payeeId: 'p', dueDate: '2027-01-01', amount: groupDigits(312340), repeat: 'none', memo: '', sensitive: false });
  assert.equal(parsed.fields.amount, 312340);
});

const repeat = { kind: 'monthly', anchorDate: '2027-01-31' };
const visit = (id, dueDate, treatmentCost) => ({ ...createItem({ type: 'visit', title: '가짜 방문', clinicId: 'x', dueDate }, id), completedAt: dueDate, treatmentCost, medicineCost: null });
const rankOf = (items, period, today, by = 'kind') => rankSpending({ ...data, items }, period, today, by)
  .map(({ key, total, left, change }) => [key, total, left, change && [change.state, change.change].filter((value) => value !== undefined)]);

test('이번 달은 납부 예정 금액까지 넣어 큰 순서로 보여주고 지난달과 견준다', () => {
  const items = [
    pay('1', 'a', '2027-01-31', 50), pay('2', 'a', '2027-02-28', 80, { completedAt: null }), pay('3', 'b', '2027-02-10', 5),
    pay('4', 'c', '2027-01-10', 200), pay('5', 'c', '2027-02-10', 190), pay('6', 'd', '2027-02-05', 10), pay('7', 'd', '2027-03-05', 999),
    pay('8', 's', '2027-01-05', 7), pay('9', 's', '2027-02-05', 7), pay('10', 'c', '2027-02-11', 500, { skipped: true }), visit('v', '2027-02-03', 6), visit('w', '2027-01-03', 9),
  ];
  assert.deepEqual(rankOf(items, '2027-02', '2027-02-15'), [
    ['kind-care', 190, 0, ['less', 10]], ['kind-gas', 85, 80, ['more', 35]], ['kind-car', 10, 0, ['none']], ['hidden', 7, 0, ['same']], ['medical', 6, 0, null],
  ]);
  assert.deepEqual(rankOf(items, '2027-02', '2027-02-15', 'category'), [
    ['category-housing', 282, 80, ['more', 25]], ['category-insurance', 10, 0, ['none']], ['medical', 6, 0, null],
  ]);
  assert.deepEqual(rankOf(items, '2027-02', '2027-03-15').at(-1), ['medical', 6, 0, ['less', 3]]);
  assert.deepEqual(rankOf(items, '2027-03', '2027-02-15'), [['kind-car', 999, 0, null]]);
  const [, , , hidden] = rankSpending({ ...data, items }, '2027-02', '2027-02-15', 'kind');
  assert.deepEqual([hidden.hidden, hidden.kind, hidden.category], [true, null, null]);
});

test('잘못 읽히기 쉬운 때는 견주지 않는 까닭을 알린다', () => {
  const missing = [pay('1', 'c', '2027-01-10', null), pay('2', 'c', '2027-02-10', 60)];
  assert.deepEqual(rankOf(missing, '2027-02', '2027-02-15')[0][3], ['missing']);
  const overdue = [pay('1', 'a', '2027-01-31', 50, { completedAt: null, repeat }), pay('2', 'b', '2027-01-10', 40), pay('3', 'b', '2027-02-10', 40)];
  assert.deepEqual(rankOf(overdue, '2027-02', '2027-02-15')[0][3], ['overdue']);
});

test('올해는 이번 달까지를 지난해 같은 기간과 견준다', () => {
  const items = [
    pay('1', 'c', '2026-01-10', 100), pay('2', 'c', '2026-02-10', 100), pay('3', 'c', '2026-12-10', 900),
    pay('4', 'c', '2027-01-10', 110), pay('5', 'c', '2027-02-10', 120), pay('6', 'c', '2027-06-10', 1000, { completedAt: null }),
    pay('7', 'a', '2026-02-10', 10), pay('8', 'a', '2027-01-10', 10), pay('9', 'a', '2027-02-10', 10),
  ];
  assert.deepEqual(rankOf(items, '2027', '2027-02-15'), [['kind-care', 1230, 1000, ['more', 30]], ['kind-gas', 20, 0, ['few']]]);
  assert.deepEqual(rankOf(items, '2026', '2027-02-15').map(([key, , , change]) => [key, change]), [['kind-care', ['none']], ['kind-gas', ['none']]]);
  assert.deepEqual(rankSpending(data, '2027-09', '2027-09-01', 'kind'), []);
});

test('종류 하나의 12개월을 지난해 같은 달과 견준다', () => {
  const items = [
    pay('0', 'a', '2026-01-31', 7), pay('1', 'a', '2026-02-28', 60), pay('2', 'a', '2026-03-31', 10), pay('3', 'b', '2026-12-05', 30),
    pay('4', 'a', '2027-02-28', 80, { completedAt: null }), pay('5', 'a', '2027-01-31', null), pay('6', 'c', '2027-02-10', 500),
    pay('7', 'a', '2027-02-01', 900, { skipped: true }), pay('8', 'b', '2027-02-02', 900, { sensitive: true }), pay('9', 'a', '2027-03-31', 40, { completedAt: null }),
  ];
  const trend = (period, today = '2027-02-15', own = items) => kindTrend({ ...data, items: own }, 'gas', period, today);
  const now = trend('2027-02');
  assert.deepEqual([now.months.length, now.months[0].month, now.months[11].month], [12, '2026-03', '2027-02']);
  assert.deepEqual(now.months.filter(({ count }) => count > 0), [
    { month: '2026-03', paid: 10, left: 0, count: 1, missing: 0 }, { month: '2026-12', paid: 30, left: 0, count: 1, missing: 0 },
    { month: '2027-01', paid: 0, left: 0, count: 1, missing: 1 }, { month: '2027-02', paid: 0, left: 80, count: 1, missing: 0 },
  ]);
  assert.deepEqual([now.total, now.left, now.missing, now.average, now.averageMonths], [120, 80, 1, 40, 3]);
  // 아직 내지 않은 2월의 80원은 가장 많은 달로 고르지 않는다.
  assert.deepEqual([now.most, now.least], [{ month: '2026-12', amount: 30 }, { month: '2026-03', amount: 10 }]);
  assert.deepEqual(now.yearChange, { month: '2027-02', before: '2026-02', state: 'more', change: 20 });
  assert.deepEqual(now.payees.map(({ payee: { id }, total, items: own }) => [id, total, own.map((item) => item.id)]), [['a', 90, ['4', '5', '2']], ['b', 30, ['3']]]);
  // 올해는 이번 달까지, 지난해는 12월까지다.
  assert.equal(trend('2027').months[11].month, '2027-02');
  const last = trend('2026');
  assert.deepEqual([last.months[0].month, last.months[11].month, last.yearChange.month, last.yearChange.state], ['2026-01', '2026-12', '2026-12', 'none']);
  assert.equal(trend('2027-03').yearChange, null);
});

test('낸 것 가운데 가장 많은 것과 적은 것을 고른다', () => {
  const ids = (items) => { const found = paidExtremes(items); return found && [found.most.id, found.least.id]; };
  const items = [
    pay('7', 'a', '2027-07-31', 999, { completedAt: null }), pay('6', 'a', '2027-06-30', null), pay('5', 'a', '2027-05-31', 50), pay('4', 'a', '2027-04-30', 10),
    pay('3', 'a', '2027-03-31', 50), pay('2', 'a', '2027-02-28', 10), pay('1', 'a', '2027-01-31', 30),
  ];
  assert.deepEqual(ids(items), ['5', '4'], '내지 않은 것과 금액이 없는 것은 빼고, 같으면 가까운 것');
  assert.equal(ids(items.slice(0, 4)), null, '낸 것이 두 번뿐이다');
  assert.equal(ids(['1', '2', '3'].map((id) => pay(id, 'a', '2027-01-31', 20))), null, '모두 같다');
  assert.equal(ids([]), null);
});

test('종류 하나의 기록이 적거나 막혔으면 평균과 비교를 만들지 않는다', () => {
  const trend = (items) => kindTrend({ ...data, items }, 'gas', '2027-02', '2027-02-15');
  const one = trend([pay('1', 'a', '2027-02-28', 80)]);
  assert.deepEqual([one.average, one.most, one.least, one.yearChange.state], [null, null, null, 'none']);
  const none = trend([]);
  assert.deepEqual([none.total, none.yearChange, none.payees], [0, null, []]);
  const waiting = trend([pay('1', 'a', '2026-02-28', 80), pay('2', 'a', '2027-01-31', 80, { completedAt: null, repeat }), pay('3', 'b', '2027-02-10', 5)]);
  assert.equal(waiting.yearChange.state, 'overdue');
  const missing = trend([pay('1', 'a', '2026-02-28', null), pay('2', 'a', '2027-02-28', 80)]);
  assert.equal(missing.yearChange.state, 'missing');
});

test('월별과 해마다의 막대는 보는 해의 그래프와 같은 색으로 나눈다', () => {
  const today = '2028-02-01';
  const slots = seriesOf(data, '2027', today, 'kind');
  assert.deepEqual(yearSplit(data, '2027', today, 'kind').parts.map(({ key }) => slots.get(key)), [0, 1, 2, 3, 4]);
  const { months, paid } = yearPayments(data.items, '2027');
  const year = paidBySeries(data, '2027', slots, 'kind');
  assert.equal(year.reduce((sum, row) => sum + row.paid, 0), paid);
  assert.deepEqual(year.map(({ series }) => series), [0, 1, 2, 3, 4]);
  const january = paidBySeries(data, '2027-01', slots, 'kind');
  assert.deepEqual(january, yearSplit(data, '2027', today, 'kind').months[0].parts.map((part, series) => ({ series, paid: part.paid })).filter((row) => row.paid > 0));
  assert.equal(january.reduce((sum, row) => sum + row.paid, 0), months[0].paid);
  // 아직 내지 않은 것은 넣지 않고, 보는 해에 없는 종류는 그 밖이다.
  assert.deepEqual(paidBySeries(data, '2027-03', slots, 'kind'), [{ series: slots.get('kind-gas'), paid: 200 }]);
  assert.deepEqual(paidBySeries(data, '2026', new Map(), 'kind'), [{ series: 4, paid: 9 }]);
});

test('이어 붙인 막대는 아주 작은 금액도 막대 안에 보인다', () => {
  const ends = (parts) => parts.at(-1).start + parts.at(-1).width;
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ${b}`);
  const parts = barParts([{ series: 0, paid: 9950 }, { series: 1, paid: 0 }, { series: 2, paid: 50 }], 10000);
  assert.deepEqual(parts.map(({ series }) => series), [0, 2]);
  assert.equal(parts[1].width, 1);
  near(ends(parts), 100);
  near(ends(barParts([{ series: 0, paid: 1 }, { series: 1, paid: 60 }, { series: 2, paid: 19 }], 100)), 80);
  assert.deepEqual(barParts([{ series: 3, paid: 25 }], 100), [{ series: 3, start: 0, width: 25 }]);
  for (const part of barParts([{ series: 0, paid: 1 }, { series: 1, paid: 1 }], 1000)) assert.ok(part.width >= 1);
  assert.deepEqual([barParts([], 100), barParts([{ series: 0, paid: 0 }], 0)], [[], []]);
});

test('해마다의 지출 금액을 가까운 해부터 보여준다', () => {
  const items = [...data.items, visit('v', '2025-03-02', 40), visit('w', '2024-03-02', null), pay('x', 'a', '2028-01-31', 5, { completedAt: null })];
  assert.deepEqual(yearTotals(items), [
    { year: '2027', paid: 6427, paidMonths: 5, average: 1285 }, { year: '2026', paid: 9, paidMonths: 1, average: 9 }, { year: '2025', paid: 40, paidMonths: 1, average: 40 },
  ]);
  assert.deepEqual(yearTotals([]), []);
});

const brief = ({ state, change }) => (change === undefined ? [state] : [state, change]);

test('고른 달을 이전 달과 지난해 같은 달과 견준다', () => {
  const items = [
    pay('1', 'a', '2026-12-31', 90), pay('2', 'd', '2026-12-05', 40), pay('3', 'a', '2027-01-31', 100), pay('4', 'c', '2027-01-10', 50),
    pay('5', 'a', '2027-02-28', 70, { completedAt: null }), pay('6', 'c', '2027-02-10', 50), pay('7', 'a', '2026-02-28', 60),
    pay('8', 'c', '2027-03-10', null), pay('9', 's', '2027-02-05', 8), visit('v', '2027-01-03', 9), visit('w', '2027-02-03', 6),
  ];
  const split = yearSplit({ ...data, items }, '2027', '2027-02-15', 'kind');
  const february = monthCompare(split, 1, 'previous', '2027-02-15');
  assert.deepEqual([february.now.month, february.before.month, ...brief(february)], ['2027-02', '2027-01', 'less', 25]);
  assert.deepEqual(february.rows.map((row) => [row.part.key, ...brief(row)]), [['kind-gas', 'less', 30], ['kind-care', 'same'], ['medical', 'open'], ['hidden', 'none']]);
  // 해가 넘어가도 견주고, 이 해에 없는 종류는 이름 없이 모은다.
  const january = monthCompare(split, 0, 'previous', '2027-02-15');
  assert.deepEqual([january.before.month, ...brief(january)], ['2026-12', 'more', 29]);
  assert.deepEqual(january.rows.map((row) => [row.part?.key ?? null, ...brief(row)]), [['kind-gas', 'more', 10], ['kind-care', 'none'], ['medical', 'none'], [null, 'gone']]);
  assert.equal(january.rows.at(-1).before.paid, 40);
  assert.deepEqual([monthCompare(split, 1, 'lastYear', '2027-02-15').before.month, ...brief(monthCompare(split, 1, 'lastYear', '2027-02-15'))], ['2026-02', 'more', 74]);
  assert.deepEqual(brief(monthCompare(split, 0, 'lastYear', '2027-02-15')), ['none']);
  assert.deepEqual(brief(monthCompare(split, 2, 'previous', '2027-02-15')), ['future']);
  assert.deepEqual(brief(monthCompare(split, 2, 'previous', '2027-03-15')), ['missing']);
  assert.deepEqual(brief(monthCompare(split, 3, 'previous', '2027-04-15')), ['gone']);
});

test('종류와 분류의 열두 달 밖에 있는 달과도 견준다', () => {
  const items = [pay('1', 'a', '2026-02-28', 60), pay('2', 'a', '2027-02-28', 70), pay('3', 'c', '2026-02-10', 5), visit('v', '2026-02-03', 9), visit('w', '2027-02-03', 6)];
  const own = { ...data, items };
  assert.deepEqual(brief(monthCompare(kindTrend(own, 'gas', '2027-02', '2027-02-15').split, 11, 'lastYear', '2027-02-15')), ['more', 10]);
  const category = monthCompare(categoryTrend(own, 'housing', '2027-02', '2027-02-15'), 11, 'lastYear', '2027-02-15');
  assert.deepEqual([...brief(category), category.rows.length], ['more', 5, 2]);
  const medical = categoryTrend(own, 'medical', '2027-02', '2027-02-15');
  assert.deepEqual([medical.total, ...brief(monthCompare(medical, 11, 'lastYear', '2027-02-15'))], [6, 'open']);
  assert.deepEqual(brief(monthCompare(medical, 11, 'lastYear', '2027-03-15')), ['less', 3]);
  const waiting = [pay('1', 'a', '2026-12-31', 60, { completedAt: null, repeat }), pay('2', 'b', '2027-01-31', 70)];
  assert.deepEqual(brief(monthCompare(yearSplit({ ...data, items: waiting }, '2027', '2027-02-15', 'kind'), 0, 'previous', '2027-02-15')), ['overdue']);
});

test('한 해를 지난해와 견주고 올해는 같은 달까지만 센다', () => {
  const items = [
    pay('1', 'a', '2026-01-31', 60), pay('2', 'a', '2026-02-28', 60), pay('3', 'a', '2026-06-30', 900), pay('4', 'd', '2026-01-05', 5),
    pay('5', 'a', '2027-01-31', 50), pay('6', 'a', '2027-02-28', 90, { completedAt: null }), pay('7', 'a', '2027-06-30', 700, { completedAt: null }),
  ];
  const year = yearCompare({ ...data, items }, '2027', '2027-02-15', 'kind');
  assert.deepEqual([year.before, year.until, year.now.paid, year.now.left, year.old.paid, ...brief(year)], ['2026', 2, 50, 90, 125, 'more', 15]);
  assert.deepEqual(year.rows.map((row) => [row.part?.key ?? null, ...brief(row)]), [['kind-gas', 'more', 20], [null, 'gone']]);
  assert.deepEqual([yearCompare({ ...data, items }, '2026', '2027-02-15', 'kind').until, ...brief(yearCompare({ ...data, items }, '2026', '2027-02-15', 'kind'))], [12, 'none']);
  assert.equal(yearCompare({ ...data, items }, '2028', '2027-02-15', 'kind'), null);
  assert.deepEqual(brief(yearCompare({ ...data, items: items.slice(1) }, '2027', '2027-02-15', 'kind')), ['more', 15 + 60]);
  assert.deepEqual(brief(yearCompare({ ...data, items: items.filter(({ id }) => id !== '2') }, '2027', '2027-02-15', 'kind')), ['few']);
});
