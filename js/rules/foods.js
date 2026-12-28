// 칼로리 찾기: 음식 자료 읽기, 이름으로 찾기, 고른 양의 칼로리와 합계. 저장하지 않는다.

export const PORTIONS = [0.25, 0.5, 1, 1.5, 2];
const SOURCE_LABEL = { H: '집밥', R: '음식점', C: '단체 급식', F: '과일', N: '견과', M: '우유' };

// 흔히 다르게 적는 말. 찾는 말과 음식 이름에 똑같이 적용해 어느 쪽으로 적어도 찾는다.
const SAME_WORDS = [
  [/공기밥|공깃밥|흰쌀밥|흰밥/g, '쌀밥'], [/짜장/g, '자장'], [/달걀/g, '계란'], [/까스/g, '가스'], [/찌게/g, '찌개'],
  [/쭈꾸미/g, '주꾸미'], [/육계장/g, '육개장'], [/떡볶기|떡복이/g, '떡볶이'], [/쥬스/g, '주스'], [/돈까쓰|돈가쓰/g, '돈가스'],
  [/머스캣/g, '머스켓'], [/골드키위/g, '키위골드'], [/그린키위/g, '키위그린'], [/양념치킨/g, '닭튀김양념'], [/후라이드치킨|프라이드치킨|치킨/g, '닭튀김'],
];
const simplify = (text) => SAME_WORDS.reduce((result, [pattern, word]) => result.replace(pattern, word), text.toLowerCase().replace(/[^0-9a-z가-힣]/g, ''));

/** "된장찌개_두부_호박"을 "된장찌개 (두부, 호박)"으로 바꾼다. */
function readable(name) {
  const [main, ...rest] = name.split('_');
  return rest.length > 0 ? `${main} (${rest.join(', ')})` : main;
}

/** 자료의 글자를 음식 목록으로 바꾼다. kcal은 적힌 분량 전체의 값이다. */
export function readFoods(text) {
  return text.split('\n').map((line, id) => {
    const [name, kcal, size, sources] = line.split('|');
    return {
      id, name: readable(name), size, kcal: Number(kcal) * Number.parseFloat(size) / 100,
      source: [...sources].map((letter) => SOURCE_LABEL[letter]).join('·'), key: simplify(name), mainKey: simplify(name.split('_')[0]),
    };
  });
}

/** 띄어 쓴 말이 모두 든 음식을 찾는다. 메뉴판에서 붙여넣은 가격은 뺀다. 이름이 꼭 같은 것, 그 말로 시작하는 것, 이름이 짧은 것부터이다. */
export function findFoods(foods, query) {
  const words = query.replace(/\d[\d,.]*\s*원/g, ' ').split(/\s+/).map(simplify).filter(Boolean);
  if (words.length === 0) return [];
  const whole = words.join('');
  const rank = ({ key, mainKey }) => {
    if (key === whole) return 0;
    if (mainKey === whole) return 1;
    if (key.startsWith(whole)) return 2;
    return key.includes(whole) ? 3 : 4;
  };
  return foods.filter(({ key }) => key.includes(whole) || words.every((word) => key.includes(word)))
    .map((food) => ({ food, rank: rank(food) }))
    .sort((a, b) => a.rank - b.rank || a.food.key.length - b.food.key.length || a.food.id - b.food.id)
    .map(({ food }) => food);
}

/** 고른 양의 kcal. 보이는 값을 더한 것이 합계와 같도록 먼저 반올림한다. */
export const portionKcal = ({ food, portion }) => Math.round(food.kcal * portion);
export const totalKcal = (picks) => picks.reduce((sum, pick) => sum + portionKcal(pick), 0);
