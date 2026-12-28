// 칼로리 찾기: 자료의 크기와 형식, 이름으로 찾기, 양과 합계.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { FOODS, FOODS_DATE, RAW_DATE } from '../js/data/foods.js';
import { isValidDate } from '../js/rules/dates.js';
import { findFoods, portionKcal, readFoods, totalKcal } from '../js/rules/foods.js';

const sample = readFoods(['된장찌개_두부|40|300g|H', '된장찌개|30|400ml|RC', '강된장|100|50g|H', '쌀밥|166|100g|R', '찹쌀밥|150|200g|H', '자장면|140|650ml|R', '계란말이|150|100g|H', '두부 된장찌개|35|300ml|C'].join('\n'));
const names = (query) => findFoods(sample, query).map(({ name }) => name);

test('자료 파일은 500KB를 넘지 않고 모든 줄의 형식이 맞다', () => {
  assert.ok(statSync(new URL('../js/data/foods.js', import.meta.url)).size <= 500 * 1024);
  for (const date of [FOODS_DATE, RAW_DATE]) assert.equal(isValidDate(date), true);
  const lines = FOODS.split('\n');
  assert.ok(lines.length > 2000);
  assert.deepEqual(lines.filter((line) => !/^[^|]+\|\d+(\.\d+)?\|\d+(g|ml)\|(H?R?C?|[FNM])$/.test(line) || line.endsWith('|')), []);
  assert.equal(new Set(lines).size, lines.length);
});

test('과일, 견과, 우유를 찾으면 그것이 먼저 나온다', () => {
  const foods = readFoods(FOODS);
  for (const [query, name, source] of [['사과', '사과', '과일'], ['배', '배', '과일'], ['포도', /^포도/, '과일'], ['호두', /^호두/, '견과'], ['우유', '우유', '우유'], ['샤인머스캣', /샤인머스켓/, '과일'], ['골드키위', '키위 (골드)', '과일']]) {
    const [first] = findFoods(foods, query);
    assert.match(first.name, name instanceof RegExp ? name : new RegExp(`^${name.replace(/[()]/g, '\\$&')}$`), query);
    assert.equal(first.source, source, query);
    assert.equal(first.size, '100g', query);
  }
  for (const word of ['생것', '모유', '분유', '때죽']) assert.ok(!FOODS.includes(word), word);
});

test('자료는 화면을 열 때만 읽는다', () => {
  assert.match(readFileSync(new URL('../js/ui/calories.js', import.meta.url), 'utf8'), /import\('\.\.\/data\/foods\.js'\)/);
  assert.doesNotMatch(readFileSync(new URL('../js/rules/foods.js', import.meta.url), 'utf8'), /data\/foods/);
});

test('적힌 분량의 칼로리와 읽기 쉬운 이름으로 바꾼다', () => {
  const [tofu, plain] = sample;
  assert.equal(tofu.name, '된장찌개 (두부)');
  assert.equal(tofu.kcal, 120);
  assert.equal(plain.source, '음식점·단체 급식');
});

test('꼭 같은 이름부터 찾고, 띄어쓰기와 차례가 달라도 찾는다', () => {
  assert.deepEqual(names('된장찌개'), ['된장찌개', '된장찌개 (두부)', '두부 된장찌개']);
  assert.deepEqual(names('된장 찌개'), names('된장찌개'));
  assert.deepEqual(names('두부 된장찌개').sort(), ['두부 된장찌개', '된장찌개 (두부)'].sort());
  assert.deepEqual(names('된장'), ['된장찌개', '된장찌개 (두부)', '강된장', '두부 된장찌개']);
  for (const query of ['', '  ', '!!', '없는음식']) assert.deepEqual(names(query), []);
});

test('다르게 적는 말도 찾는다', () => {
  assert.deepEqual(names('짜장면'), ['자장면']);
  assert.deepEqual(names('달걀말이'), ['계란말이']);
  assert.equal(names('공깃밥')[0], '쌀밥');
  assert.equal(names('된장찌게')[0], '된장찌개');
  const chicken = readFoods('닭튀김_양념|284|768g|R\n치킨가스|296|200g|R');
  assert.equal(findFoods(chicken, '치킨').length, 2);
  assert.equal(findFoods(chicken, '양념치킨')[0].name, '닭튀김 (양념)');
  assert.equal(names('된장찌개 9,000원')[0], '된장찌개');
});

test('보이는 값을 더한 것과 합계가 같다', () => {
  const picks = [{ food: { kcal: 100.6 }, portion: 0.5 }, { food: { kcal: 33 }, portion: 0.5 }, { food: { kcal: 10 }, portion: 2 }];
  assert.deepEqual(picks.map(portionKcal), [50, 17, 20]);
  assert.equal(totalKcal(picks), 87);
});
