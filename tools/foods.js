// 칼로리·당 찾기의 음식 자료(js/data/foods.js)를 새로 만든다. 앱에는 쓰이지 않는다.
// 사용법: node tools/foods.js 내려받은.json [더 있으면 이어서]
// 자료: 공공데이터포털(식품의약품안전처)의 JSON 파일 두 가지. 함께 적어야 한다.
//   전국통합식품영양성분정보(음식)표준데이터 15100070: 학교 급식과 업체별 메뉴는 넣지 않는다.
//   전국통합식품영양성분정보(원재료성식품)표준데이터 15100065: 과일, 견과, 우유만 넣는다.
// 바꾼 뒤 node --test로 크기와 형식을 확인한다.

import { readFileSync, writeFileSync } from 'node:fs';

const OUTPUT = new URL('../js/data/foods.js', import.meta.url);
const SOURCES = [['가정식', 'H'], ['외식', 'R'], ['산업체급식', 'C']];
const RAW = { 과일류: 'F', '견과 및 종실류': 'N', 우유류: 'M' };
const LETTERS = [...SOURCES.map(([, letter]) => letter), ...Object.values(RAW)];
// 먹지 않는 것, 우유류의 분유와 모유, 이름이 잘못 적힌 것(밤을 밥으로)은 넣지 않는다.
const SKIP = /^(때죽|목화씨|분유|모유|산양유|밥)/;
// 자료를 만든 곳. 식약처가 모은 자료에는 농촌진흥청의 국가표준식품성분표에서 가져온 값도 있다.
const RURAL = 'A';
const NONE = ['', '해당없음'];
const field = (record, code, name) => String(record[code] ?? record[name] ?? '').trim();

const records = process.argv.slice(2).flatMap((path) => {
  const content = JSON.parse(readFileSync(path, 'utf8'));
  return content.records ?? content;
});
if (records.length === 0) {
  console.error('내려받은 JSON 파일을 적어 주세요. 방법은 이 파일의 맨 위에 있습니다.');
  process.exit(1);
}

const foods = new Map(); // 이름, 값, 분량, 만든 기관이 같으면 한 줄로 합친다.
const dates = { foods: '', raw: '' };
for (const record of records) {
  const origin = field(record, 'FOOD_ORIGIN_NM', '식품기원명');
  const raw = RAW[field(record, 'FOOD_LV3_NM', '식품대분류명')];
  const source = raw ?? SOURCES.find(([start]) => origin.startsWith(start))?.[1];
  if (!source || origin.includes('프랜차이즈') || !NONE.includes(field(record, 'REST_NM', '업체명'))) continue;
  const written = field(record, 'FOOD_NM', '식품명').replaceAll('|', ' ');
  if (raw && SKIP.test(written)) continue;
  // "사과_부사_생것"은 "사과_부사"로, "호두_볶은것"은 "호두_볶은 것"으로 읽기 쉽게 한다.
  const name = raw ? written.split('_').map((part) => part.trim().replaceAll('+', '·')).filter((part) => part !== '생것').map((part) => part.replace(/(?<=[가-힣])것/g, ' 것')).join('_') : written;
  const kcal = Number(field(record, 'ENERC', '에너지(kcal)') || NaN);
  const base = field(record, 'NUT_CON_SRTR_QUA', '영양성분함량기준량');
  const size = (field(record, 'FOOD_SIZE', '식품중량') || base).match(/^(\d+(?:\.\d+)?)(g|ml)$/);
  // 100g(100ml)의 칼로리에 분량을 곱하므로 단위가 다르면 넣지 않는다.
  if (!name || !Number.isFinite(kcal) || !size || base !== `100${size[2]}`) {
    console.log(`넣지 않음: ${name}`);
    continue;
  }
  // 비어 있는 값은 0으로 바꾸지 않고 빈 채로 둔다.
  const amount = (code, label) => { const text = field(record, code, label); return text === '' || !Number.isFinite(Number(text)) ? '' : Math.round(Number(text) * 100) / 100; };
  const carb = amount('CHOCDF', '탄수화물(g)');
  const sugar = amount('SUGAR', '당류(g)');
  const rural = field(record, 'SRC_NM', '출처명').startsWith('농촌진흥청') ? RURAL : '';
  const key = [name, kcal, carb, sugar, Math.round(Number(size[1])) + size[2], rural].join('|');
  foods.set(key, (foods.get(key) ?? new Set()).add(source));
  const day = field(record, 'CRTR_YMD', '데이터기준일자');
  const kind = raw ? 'raw' : 'foods';
  if (day > dates[kind]) dates[kind] = day;
}

if (!dates.foods || !dates.raw) {
  console.error('음식과 원재료성식품 자료를 모두 적어 주세요. 하나라도 없으면 그쪽 음식이 빠집니다.');
  process.exit(1);
}

const lines = [...foods].map(([key, sources]) => `${key.slice(0, key.lastIndexOf('|'))}|${LETTERS.filter((letter) => sources.has(letter)).join('')}${key.slice(key.lastIndexOf('|') + 1)}`).sort();
writeFileSync(OUTPUT, `// 음식 자료. 손으로 고치지 않고 tools/foods.js로 만든다. 출처: 식품의약품안전처, 전국통합식품영양성분정보(음식, 원재료성식품)표준데이터.
// 한 줄은 이름|100g(100ml)의 kcal|탄수화물 g|당류 g|분량|어디 음식(H 집밥, R 음식점, C 단체 급식) 또는 무엇(F 과일, N 견과, M 우유)인지이다.
// 끝의 A는 농촌진흥청이 만든 값이고, 없으면 식품의약품안전처가 만든 값이다. 빈칸은 자료에 값이 없는 것이다.

export const FOODS_DATE = '${dates.foods}';
export const RAW_DATE = '${dates.raw}'; // 과일, 견과, 우유
export const FOODS = ${JSON.stringify(lines.join('\n')).replaceAll('\\n', '\n').replace(/^"|"$/g, '`')};
`);
console.log(`${records.length}건 가운데 ${lines.length}가지, 기준일 ${dates.foods}, ${dates.raw}`);
