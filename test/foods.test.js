// 칼로리·당 찾기: 자료의 크기와 형식, 이름으로 찾기, 양과 합계, 하루 기준.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { FOODS, FOODS_DATE, RAW_DATE } from '../js/data/foods.js';
import { isValidDate } from '../js/rules/dates.js';
import { DAILY, FOOD_SOURCES, dailyPercent, findFoods, portionOf, readFoods, totalOf } from '../js/rules/foods.js';

const sample = readFoods(['된장찌개_두부|40|4|0.5|300g|H', '된장찌개|30|4||400ml|RC', '강된장|100|9|2|50g|H', '쌀밥|166|37.3|0|100g|R', '찹쌀밥|150|33|0|200g|H', '자장면|140|20|2|650ml|R', '계란말이|150|3|1|100g|HA', '두부 된장찌개|35|4|1|300ml|C'].join('\n'));
const names = (query) => findFoods(sample, query).map(({ name }) => name);

test('자료 파일은 500KB를 넘지 않고 모든 줄의 형식이 맞다', () => {
  assert.ok(statSync(new URL('../js/data/foods.js', import.meta.url)).size <= 500 * 1024);
  for (const date of [FOODS_DATE, RAW_DATE]) assert.equal(isValidDate(date), true);
  const lines = FOODS.split('\n');
  assert.ok(lines.length > 2000);
  assert.deepEqual(lines.filter((line) => !/^[^|]+\|\d+(\.\d+)?(\|(\d+(\.\d+)?)?){2}\|\d+(g|ml)\|(HR?C?|RC?|C|[FNM])A?$/.test(line)), []);
  assert.equal(new Set(lines).size, lines.length);
  // 과일, 견과, 우유는 모두 농촌진흥청이 만든 값이다.
  assert.ok(lines.filter((line) => /[FNM]A?$/.test(line)).every((line) => line.endsWith('A')));
  assert.ok(lines.some((line) => line.endsWith('RA')));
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

test('적힌 분량의 값과 읽기 쉬운 이름으로 바꾼다', () => {
  const [tofu, plain] = sample;
  assert.equal(tofu.name, '된장찌개 (두부)');
  assert.deepEqual([tofu.kcal, tofu.carb, tofu.sugar], [120, 12, 1.5]);
  assert.equal(plain.sugar, null);
  assert.equal(plain.maker, '식약처');
  assert.deepEqual([sample[6].source, sample[6].maker], ['집밥', '농촌진흥청']);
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
  const chicken = readFoods('닭튀김_양념|284|20|5|768g|R\n치킨가스|296|20|1|200g|R');
  assert.equal(findFoods(chicken, '치킨').length, 2);
  assert.equal(findFoods(chicken, '양념치킨')[0].name, '닭튀김 (양념)');
  assert.equal(names('된장찌개 9,000원')[0], '된장찌개');
});

test('보이는 값을 더한 것과 합계가 같다', () => {
  const picks = [{ food: { kcal: 100.6, carb: 10.06, sugar: 0.14 }, portion: 0.5 }, { food: { kcal: 33, carb: 0.2, sugar: 0.1 }, portion: 1.5 }, { food: { kcal: 10, carb: 0.1, sugar: null }, portion: 2 }];
  assert.deepEqual(picks.map((pick) => portionOf(pick, 'kcal')), [50, 50, 20]);
  assert.deepEqual(totalOf(picks, 'kcal'), { value: 120, missing: 0 });
  assert.deepEqual(picks.map((pick) => portionOf(pick, 'carb')), [5, 0.3, 0.2]);
  assert.deepEqual(totalOf(picks, 'carb'), { value: 5.5, missing: 0 });
});

test('자료에 없는 값은 0으로 세지 않고 뺀 수를 알린다', () => {
  const known = { food: { sugar: 3 }, portion: 1 };
  const unknown = { food: { sugar: null }, portion: 2 };
  assert.equal(portionOf(unknown, 'sugar'), null);
  assert.deepEqual(totalOf([known, unknown], 'sugar'), { value: 3, missing: 1 });
  assert.deepEqual(totalOf([unknown], 'sugar'), { value: null, missing: 1 });
});

test('하루 기준의 몇 %인지 계산한다', () => {
  assert.deepEqual(DAILY, { kcal: 2000, carb: 324, sugar: 100 });
  assert.deepEqual([dailyPercent(891, 'kcal'), dailyPercent(143, 'carb'), dailyPercent(11, 'sugar'), dailyPercent(250, 'sugar')], [45, 44, 11, 250]);
});

test('출처의 원문 주소가 README에도 있다', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  for (const { name, address } of Object.values(FOOD_SOURCES)) {
    assert.ok(name && !/^https?:/.test(address), name);
    assert.ok(readme.includes(`https://${address}`), address);
  }
});
