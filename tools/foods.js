// 칼로리 찾기의 음식 자료(js/data/foods.js)를 새로 만든다. 앱에는 쓰이지 않는다.
// 사용법: node tools/foods.js 내려받은.json [더 있으면 이어서]
// 자료: 공공데이터포털 "전국통합식품영양성분정보(음식)표준데이터"(식품의약품안전처, 번호 15100070)의 JSON 파일.
// 학교 급식과 업체별 메뉴는 넣지 않는다. 바꾼 뒤 node --test로 크기와 형식을 확인한다.

import { readFileSync, writeFileSync } from 'node:fs';

const OUTPUT = new URL('../js/data/foods.js', import.meta.url);
const SOURCES = [['가정식', 'H'], ['외식', 'R'], ['산업체급식', 'C']];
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

const foods = new Map(); // 이름, 칼로리, 분량이 같으면 한 줄로 합친다.
let date = '';
for (const record of records) {
  const origin = field(record, 'FOOD_ORIGIN_NM', '식품기원명');
  const source = SOURCES.find(([start]) => origin.startsWith(start))?.[1];
  if (!source || origin.includes('프랜차이즈') || !NONE.includes(field(record, 'REST_NM', '업체명'))) continue;
  const name = field(record, 'FOOD_NM', '식품명').replaceAll('|', ' ');
  const kcal = Number(field(record, 'ENERC', '에너지(kcal)') || NaN);
  const base = field(record, 'NUT_CON_SRTR_QUA', '영양성분함량기준량');
  const size = (field(record, 'FOOD_SIZE', '식품중량') || base).match(/^(\d+(?:\.\d+)?)(g|ml)$/);
  // 100g(100ml)의 칼로리에 분량을 곱하므로 단위가 다르면 넣지 않는다.
  if (!name || !Number.isFinite(kcal) || !size || base !== `100${size[2]}`) {
    console.log(`넣지 않음: ${name}`);
    continue;
  }
  const key = [name, kcal, Math.round(Number(size[1])) + size[2]].join('|');
  foods.set(key, (foods.get(key) ?? new Set()).add(source));
  const day = field(record, 'CRTR_YMD', '데이터기준일자');
  if (day > date) date = day;
}

const lines = [...foods].map(([key, sources]) => `${key}|${SOURCES.map(([, letter]) => letter).filter((letter) => sources.has(letter)).join('')}`).sort();
writeFileSync(OUTPUT, `// 음식 자료. 손으로 고치지 않고 tools/foods.js로 만든다. 출처: 식품의약품안전처, 전국통합식품영양성분정보(음식)표준데이터.
// 한 줄은 이름|100g(100ml)의 kcal|분량|어디 음식(H 집밥, R 음식점, C 단체 급식)이다.

export const FOODS_DATE = '${date}';
export const FOODS = ${JSON.stringify(lines.join('\n')).replaceAll('\\n', '\n').replace(/^"|"$/g, '`')};
`);
console.log(`${records.length}건 가운데 ${lines.length}가지, 기준일 ${date}`);
