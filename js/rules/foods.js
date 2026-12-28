// 칼로리·당 찾기: 음식 자료 읽기, 이름으로 찾기, 고른 양의 칼로리·탄수화물·당류와 합계, 하루 기준의 몇 %인지. 저장하지 않는다.

export const PORTIONS = [0.25, 0.5, 1, 1.5, 2];
const SOURCE_LABEL = { H: '집밥', R: '음식점', C: '단체 급식', F: '과일', N: '견과', M: '우유' };

// 자료의 끝 글자. 값을 만든 기관이다.
const RURAL = 'A';

/** 식품 포장지의 %와 같은 하루 기준. 포장지의 %는 하루 2,000kcal을 바탕으로 한다. 사람마다의 목표가 아니다. */
export const DAILY = { kcal: 2000, carb: 324, sugar: 100 };

/** 화면에 쓰는 자료의 출처와 원문 주소. 앱은 이 주소에 연결하지 않고 글자로만 보여준다. */
export const FOOD_SOURCES = {
  foods: { label: '음식', name: '식품의약품안전처, 전국통합식품영양성분정보(음식)표준데이터', address: 'www.data.go.kr/data/15100070/standard.do' },
  raw: { label: '과일, 견과, 우유', name: '농촌진흥청, 국가표준식품성분표. 식품의약품안전처의 전국통합식품영양성분정보(원재료성식품)표준데이터에서 가져왔습니다.', address: 'www.data.go.kr/data/15100065/standard.do' },
  daily: { label: '하루 기준', name: '식품의약품안전처, 식품 등의 표시·광고에 관한 법률 시행규칙 별표\u00a05', address: 'www.law.go.kr/법령/식품등의표시ㆍ광고에관한법률시행규칙' },
  korea: { label: '정부 권장 비율', name: '보건복지부, 2025 한국인 영양소 섭취기준', address: 'www.mohw.go.kr/board.es?mid=a10503010100&bid=0027&act=view&list_no=1488441' },
  who: { label: '세계보건기구 권고', name: '세계보건기구(WHO), 2015년 당류 섭취 지침', address: 'www.who.int/publications/i/item/9789241549028' },
};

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

/** 자료의 글자를 음식 목록으로 바꾼다. kcal, carb, sugar는 적힌 분량 전체의 값이고, 자료에 값이 없으면 null이다. */
export function readFoods(text) {
  return text.split('\n').map((line, id) => {
    const [name, kcal, carb, sugar, size, sources] = line.split('|');
    const whole = (value) => (value === '' ? null : Number(value) * Number.parseFloat(size) / 100);
    return {
      id, name: readable(name), size, kcal: whole(kcal), carb: whole(carb), sugar: whole(sugar),
      source: [...sources].filter((letter) => letter !== RURAL).map((letter) => SOURCE_LABEL[letter]).join('·'), maker: sources.endsWith(RURAL) ? '농촌진흥청' : '식약처',
      key: simplify(name), mainKey: simplify(name.split('_')[0]),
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

const DIGITS = { kcal: 1, carb: 10, sugar: 10 };
const roundTo = (value, key) => Math.round(value * DIGITS[key]) / DIGITS[key];

/** 고른 양의 값. key는 kcal, carb, sugar이다. 보이는 값을 더한 것이 합계와 같도록 먼저 반올림한다. */
export const portionOf = ({ food, portion }, key) => (food[key] === null ? null : roundTo(food[key] * portion, key));

/** 담은 것의 합계와 값이 없어 뺀 음식의 수. 모두 값이 없으면 합계는 null이다. */
export function totalOf(picks, key) {
  const values = picks.map((pick) => portionOf(pick, key)).filter((value) => value !== null);
  return { value: values.length === 0 ? null : roundTo(values.reduce((sum, value) => sum + value, 0), key), missing: picks.length - values.length };
}

/** 하루 기준의 몇 %인지. */
export const dailyPercent = (value, key) => Math.round(value / DAILY[key] * 100);
