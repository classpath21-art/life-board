// 칼로리 찾기 화면. 음식 이름으로 찾아 담고 합계를 본다. 기록하지 않으며 화면을 나가면 사라진다.

import { PORTIONS, findFoods, portionKcal, readFoods, totalKcal } from '../rules/foods.js';
import { button, h } from './dom.js';
import { createField, textInput } from './field.js';
import { page } from './settings-pages.js';

const SHOWN = 30;
const PORTION_LABEL = { 0.25: '¼', 0.5: '반', 1: '1', 1.5: '1.5', 2: '2' };
const PORTION_NAME = { 0.25: '4분의 1', 0.5: '반', 1: '적힌 분량 그대로', 1.5: '1.5배', 2: '2배' };
const formatKcal = (kcal) => `${kcal.toLocaleString('ko-KR')}kcal`;
const formatMonth = (date) => `${Number(date.slice(0, 4))}년 ${Number(date.slice(5, 7))}월`;
const about = ({ source, size }) => `${source} · ${size} 기준`;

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
      h('span', { class: 'row-note' }, about(food)),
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
      h('section', { class: 'sheet food-total' }, h('h2', { tabindex: '-1' }, `담은 음식 ${picks.length}가지`), h('p', { class: 'pay-total', role: 'status' }, `약 ${formatKcal(totalKcal(picks))}`)),
      h('div', { class: 'sheet food-picks' }, picks.map((pick, index) => h('div', { class: 'food' },
        h('strong', {}, pick.food.name), h('strong', { class: 'food-kcal' }, formatKcal(portionKcal(pick))),
        h('span', { class: 'row-note' }, about(pick.food)),
        button('빼기', () => remove(index), { 'aria-label': `${pick.food.name} 빼기` }),
        h('div', { class: 'choices', role: 'group', 'aria-label': `${pick.food.name}의 양` }, PORTIONS.map((value) => button(PORTION_LABEL[value], () => change(index, value),
          { 'aria-label': PORTION_NAME[value], 'aria-pressed': String(value === pick.portion) })))))),
      h('p', { class: 'hint food-picks' }, '1은 적힌 분량 그대로입니다. 화면을 나가면 사라지며 기록하지 않습니다.'),
    ]));
  }

  // 자료는 이 화면을 처음 열 때만 읽어 앱을 여는 속도에 영향을 주지 않는다.
  import('../data/foods.js').then(({ FOODS, FOODS_DATE, RAW_DATE }) => {
    foods = readFoods(FOODS);
    source.textContent = `자료: 식품의약품안전처, 음식은 ${formatMonth(FOODS_DATE)}, 과일·견과·우유는 ${formatMonth(RAW_DATE)} 기준. 모두 ${foods.length.toLocaleString('ko-KR')}가지. 술, 과자 같은 포장 식품, 업체별 메뉴는 거의 없습니다.`;
    drawFound();
  }).catch(() => { status.textContent = '음식 자료를 열지 못했습니다. 인터넷에 연결한 뒤 앱을 닫았다가 다시 열어 주세요.'; });

  return {
    element: page(['food', 'noon'], '칼로리 찾기', actions,
      h('div', { class: 'food-search' }, field.element, status),
      found, picked,
      h('div', { class: 'backup-tips' },
        h('p', {}, '어림값입니다. 같은 음식도 재료와 양에 따라 두 배 넘게 다를 수 있습니다.'),
        h('p', {}, '100g(100ml) 기준은 1인분이 아닐 수 있습니다. 치킨이나 피자는 한 마리, 한 판의 양일 수 있으니 적힌 분량을 보세요.'),
        h('p', {}, '과일, 견과, 우유는 100g 기준이라 ¼은 25g, 2는 200g입니다.'),
        source)),
  };
}
