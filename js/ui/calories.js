// 칼로리·당 찾기 화면. 음식 이름으로 찾아 담고 칼로리, 탄수화물, 당류의 합계와 하루 기준의 몇 %인지를 본다. 기록하지 않으며 화면을 나가면 사라진다.

import { DAILY, FOOD_SOURCES, PORTIONS, dailyPercent, findFoods, portionOf, readFoods, totalOf } from '../rules/foods.js';
import { button, h, svg } from './dom.js';
import { createField, textInput } from './field.js';
import { createFoldState, foldLine, foldText } from './fold.js';
import { page } from './settings-pages.js';

const SHOWN = 30;
const PORTION_LABEL = { 0.25: '¼', 0.5: '반', 1: '1', 1.5: '1.5', 2: '2' };
const PORTION_NAME = { 0.25: '4분의 1', 0.5: '반', 1: '적힌 분량 그대로', 1.5: '1.5배', 2: '2배' };
const formatKcal = (kcal) => `${kcal.toLocaleString('ko-KR')}kcal`;
const formatMonth = (date) => `${Number(date.slice(0, 4))}년 ${Number(date.slice(5, 7))}월`;
const formatGram = (gram) => `${gram.toLocaleString('ko-KR')}g`;
const about = ({ source, size, maker }) => `${source} · ${size} 기준 · ${maker}`;
const NUTRIENTS = [['kcal', '칼로리', formatKcal], ['carb', '탄수화물', formatGram], ['sugar', '당류', formatGram]];

/** 탄수화물과 당류. 자료에 없는 값을 0으로 쓰지 않는다. */
const nutrients = (pick) => h('span', { class: 'food-nutrients' }, NUTRIENTS.slice(1).map(([key, label], index) => {
  const value = portionOf(pick, key);
  return [index > 0 ? ' · ' : null, `${label} `, value === null ? '자료 없음' : h('strong', {}, formatGram(value))];
}));

/** 합계 한 줄. 막대는 하루 기준을 넘으면 끝까지 차고, 넘은 만큼은 %로만 쓴다. */
function totalLine(picks, [key, label, format]) {
  const { value, missing } = totalOf(picks, key);
  if (value === null) return h('div', { class: 'daily' }, h('span', {}, `${label} `, h('strong', {}, '자료 없음')));
  const percent = dailyPercent(value, key);
  return h('div', { class: 'daily' },
    h('span', {}, `${label} `, h('strong', {}, format(value))), h('span', { class: 'row-note' }, `하루 기준의 ${percent}%`),
    svg('svg', { 'aria-hidden': 'true' }, svg('rect', { width: '100%', height: '100%', rx: '4', class: 'daily-all' }), svg('rect', { width: `${Math.min(percent, 100)}%`, height: '100%', rx: '4', class: 'daily-part' })),
    missing > 0 ? h('span', { class: 'daily-missing' }, `자료 없는 ${missing}가지는 뺐습니다.`) : null);
}

const fromSource = ({ name }) => h('p', { class: 'row-note' }, `출처: ${name}`);

/** 하루 기준의 뜻과 다른 권장량. 처음에는 접어 둔다. */
const dailyGuide = () => createFoldState().fold('daily', foldText('하루 기준이란?', foldLine('뜻과 공식 권장량')), h('div', { class: 'fold-box daily-guide' },
  h('h3', {}, '이 화면의 하루 기준'),
  h('p', {}, `칼로리 ${formatKcal(DAILY.kcal)}, 탄수화물 ${DAILY.carb}g, 당류 ${DAILY.sugar}g입니다. 탄수화물과 당류는 식품 포장지의 %와 같은 기준이고, 포장지의 %가 하루 ${formatKcal(DAILY.kcal)}을 바탕으로 하므로 칼로리는 그 값과 비교합니다. 채워야 할 목표가 아니라 비교하는 기준입니다.`),
  fromSource(FOOD_SOURCES.daily),
  h('h3', {}, '정부 권장 비율'),
  h('p', {}, '하루 칼로리 가운데 탄수화물은 50~65%, 당류는 20% 이내, 그중 음식에 더한 당(첨가당)은 10% 이내입니다. 2,000kcal이면 탄수화물 250~325g, 당류 100g 이내, 첨가당 50g 이내입니다.'),
  fromSource(FOOD_SOURCES.korea),
  h('h3', {}, '세계보건기구 권고'),
  h('p', {}, '음식에 더한 당과 꿀, 과일주스의 당을 하루 칼로리의 10% 미만으로 줄이고, 가능하면 5% 미만을 권합니다. 2,000kcal이면 50g과 25g입니다. 이 화면의 당류에는 과일과 우유에 원래 든 당도 들어 있어 바로 비교할 수 없습니다.'),
  fromSource(FOOD_SOURCES.who),
  h('p', {}, '필요한 양은 나이, 성별, 활동, 건강에 따라 다릅니다. 병원에서 들은 양이 있으면 그 양이 먼저입니다.')), { level: 'h2' });

export function createCalories({ actions }) {
  let foods = null;
  let picks = [];
  const field = createField('food', '음식 이름', textInput({ placeholder: '예: 된장찌개', enterkeyhint: 'search' }), 'search');
  const status = h('p', { class: 'hint', role: 'status' }, '음식 자료를 여는 중입니다.');
  const found = h('div', { class: 'foods' });
  const picked = h('div', { class: 'foods' });
  const source = h('p', {});
  field.control.addEventListener('input', drawFound);

  function add(food) {
    picks = [...picks, { food, portion: 1 }];
    field.control.value = '';
    drawFound();
    drawPicked();
    picked.querySelector('h2').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  function drawFound() {
    const query = field.control.value.trim();
    if (!foods) return;
    const results = findFoods(foods, query);
    if (query === '') status.textContent = picks.length > 0 ? '더할 음식이 있으면 이름을 적어 이어서 담으세요.' : '이름을 적거나 키보드의 마이크로 말하세요. 메뉴판에서 복사한 이름을 붙여넣어도 됩니다. 한 번에 한 가지씩 찾습니다.';
    else if (results.length === 0) status.textContent = '찾은 음식이 없습니다. "두부 된장찌개" 대신 "된장찌개"처럼 짧게 적어 보세요. 술, 과자 같은 포장 식품, 가게 이름이 붙은 메뉴는 거의 없습니다.';
    else status.textContent = `찾은 음식 ${results.length}가지${results.length > SHOWN ? ` 가운데 ${SHOWN}가지입니다. 이름을 더 적으면 줄어듭니다.` : ''}`;
    found.replaceChildren(...(results.length === 0 ? [] : [h('div', { class: 'sheet' }, results.slice(0, SHOWN).map((food) => h('div', { class: 'food' },
      h('strong', {}, food.name), h('strong', { class: 'food-kcal' }, formatKcal(Math.round(food.kcal))),
      h('span', { class: 'row-note' }, about(food)), nutrients({ food, portion: 1 }),
      button('담기', () => add(food), { 'aria-label': `${food.name} ${food.source} 담기` }))))]));
    // 찾는 동안에는 찾은 것을 먼저 보이게 담은 것은 합계만 남긴다.
    picked.classList.toggle('only-total', results.length > 0);
  }

  function drawPicked() {
    const change = (index, value) => {
      picks = picks.map((pick, at) => (at === index ? { ...pick, portion: value } : pick));
      drawPicked();
      picked.querySelectorAll('.food')[index].querySelector('[aria-pressed="true"]').focus();
    };
    const remove = (index) => {
      picks = picks.filter((_, at) => at !== index);
      drawPicked();
      drawFound();
      (picked.querySelector('h2') ?? field.control).focus();
    };
    picked.replaceChildren(...(picks.length === 0 ? [] : [
      h('section', { class: 'sheet food-total' }, h('h2', { tabindex: '-1' }, `담은 음식 ${picks.length}가지`), 
        h('div', { role: 'status' }, NUTRIENTS.map((nutrient) => totalLine(picks, nutrient))),
        h('p', { class: 'row-note' }, `하루 기준은 식품 포장지와 같은 ${formatKcal(DAILY.kcal)}, 탄수화물 ${DAILY.carb}g, 당류 ${DAILY.sugar}g입니다(식약처). 필요한 양은 사람마다 다릅니다.`)),
      h('div', { class: 'sheet food-picks' }, picks.map((pick, index) => h('div', { class: 'food' },
        h('strong', {}, pick.food.name), h('strong', { class: 'food-kcal' }, formatKcal(portionOf(pick, 'kcal'))),
        h('span', { class: 'row-note' }, about(pick.food)), nutrients(pick),
        button('빼기', () => remove(index), { 'aria-label': `${pick.food.name} 빼기` }),
        h('div', { class: 'choices', role: 'group', 'aria-label': `${pick.food.name}의 양` }, PORTIONS.map((value) => button(PORTION_LABEL[value], () => change(index, value),
          { 'aria-label': PORTION_NAME[value], 'aria-pressed': String(value === pick.portion) })))))),
      h('p', { class: 'hint food-picks' }, '1은 적힌 분량 그대로입니다. 화면을 나가면 사라지며 기록하지 않습니다.'),
    ]));
  }

  // 자료는 이 화면을 처음 열 때만 읽어 앱을 여는 속도에 영향을 주지 않는다.
  import('../data/foods.js').then(({ FOODS, FOODS_DATE, RAW_DATE }) => {
    foods = readFoods(FOODS);
    source.textContent = `자료: 식품의약품안전처(식약처)의 식품영양성분 자료, 음식은 ${formatMonth(FOODS_DATE)}, 과일·견과·우유는 ${formatMonth(RAW_DATE)} 기준. 농촌진흥청이라고 적힌 값은 국가표준식품성분표의 값입니다. 모두 ${foods.length.toLocaleString('ko-KR')}가지. 술, 과자 같은 포장 식품, 업체별 메뉴는 거의 없습니다. 원문 주소는 사용 방법에 있습니다.`;
    drawFound();
  }).catch(() => { status.textContent = '음식 자료를 열지 못했습니다. 인터넷에 연결한 뒤 앱을 닫았다가 다시 열어 주세요.'; });

  return {
    element: page(['food', 'noon'], '칼로리·당 찾기', actions,
      h('div', { class: 'food-search' }, field.element, status),
      found, picked,
      h('div', { class: 'sheet' }, dailyGuide()),
      h('div', { class: 'backup-tips' },
        h('p', {}, '어림값입니다. 떡과 밥처럼 당류가 적어도 탄수화물이 많은 음식이 있습니다. 탄수화물은 몸에서 당으로 바뀝니다.'),
        h('p', {}, '같은 음식도 재료와 양에 따라 두 배 넘게 다를 수 있습니다.'),
        h('p', {}, '100g(100ml) 기준은 1인분이 아닐 수 있습니다. 치킨이나 피자는 한 마리, 한 판의 양일 수 있으니 적힌 분량을 보세요.'),
        h('p', {}, '과일, 견과, 우유는 100g 기준이라 ¼은 25g, 2는 200g입니다.'),
        source)),
  };
}
