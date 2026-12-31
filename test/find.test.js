import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FEATURES, findFeatures } from '../js/rules/find.js';
import { readField } from '../js/voice/values.js';
import { FAVORITES } from '../js/rules/favorites.js';

const questions = [
  { question: '낸 돈이 다른 달에 보여요', text: '납부기한이 있는 달로 셉니다. 백업과는 상관이 없습니다.' },
  { question: '백업은 언제 하나요?', text: '가끔 하세요.' },
];
const first = (query) => findFeatures(query, questions).features[0]?.name ?? null;

test('평소 부르는 말로 찾는다', () => {
  const said = {
    글씨: '글자체와 크기', '글씨 크게': '글자체와 크기', 폰트: '글자체와 크기', 실비: '실손보험 청구', 실비보험: '실손보험 청구', 보험금: '실손보험 청구',
    비번: '앱 잠금', 지문: '앱 잠금', 다크모드: '화면 밝기', '다크 모드': '화면 밝기', 어두운: '화면 밝기', 당화혈색소: '병원 검사 수치', 콜레스테롤: '병원 검사 수치',
    혈압: '혈압·혈당 적기', 당뇨: '혈압·혈당 적기', 연말정산: '한 해 의료비 정리', 음식: '칼로리·당 찾기', 칼로리: '칼로리·당 찾기', 즐겨찾기: '자주 쓰는 것',
    백업하기: '백업과 복원', '백업을': '백업과 복원', '새 휴대폰': '백업과 복원', 도움말: '사용 방법', 업데이트: '버전', 영양제: '약 관리', 알레르기: '약 관리', 전화번호: '병원 관리', 초기화: '백업과 복원', 달력: '일정 흐름', 마이크: '말로 등록', 홈: '현황판',
  };
  for (const [query, name] of Object.entries(said)) assert.equal(first(query), name, query);
});

test('이름이 맞는 것이 앞이고, 여러 말이면 모두 맞는 것만 남긴다', () => {
  assert.deepEqual(findFeatures('연금 관리', []).features.map(({ name }) => name), ['연금 관리']);
  assert.equal(findFeatures('잠금', []).features.length, 2);
  // 모두 맞는 것이 없으면 하나라도 맞는 것을 보여준다.
  assert.equal(first('글씨 우주선'), '글자체와 크기');
  assert.equal(first('ldl'), '병원 검사 수치');
});

test('찾을 말이 없으면 null이고, 맞는 것이 없으면 비어 있다', () => {
  for (const query of ['', '   ', ' ,. ']) assert.equal(findFeatures(query, questions), null);
  assert.deepEqual(findFeatures('우주선', questions), { features: [], questions: [] });
});

test('사용 방법은 질문에 맞는 것이 앞이고 한 글자로는 찾지 않는다', () => {
  assert.deepEqual(findFeatures('백업', questions).questions.map(({ question }) => question), ['백업은 언제 하나요?', '낸 돈이 다른 달에 보여요']);
  assert.deepEqual(findFeatures('달', questions).questions, []);
});

test('기능마다 이름이 하나이고 여는 방법이 있으며, 전체에 있는 줄이 빠지지 않는다', () => {
  assert.equal(new Set(FEATURES.map(({ key }) => key)).size, FEATURES.length);
  assert.equal(new Set(FEATURES.map(({ name }) => name)).size, FEATURES.length);
  const read = (path) => readFileSync(new URL(`../js/ui/${path}`, import.meta.url), 'utf8');
  const views = [...read('find.js').matchAll(/^ {2}(\w+): \[/gm)].map((match) => match[1]);
  assert.deepEqual(views.sort(), FEATURES.map(({ key }) => key).sort());
  const keys = new Set(FEATURES.map(({ key }) => key));
  for (const name of FAVORITES) assert.ok(keys.has(name), name);
  // 전체 화면의 줄이 부르는 동작은 모두 찾을 수 있어야 한다. 새 줄을 더하고 찾기에 빠뜨리지 않게 한다.
  const rows = [...read('settings.js').matchAll(/row\([^\n]*actions\.(\w+)\)/g)].map((match) => match[1]);
  assert.ok(rows.length >= 20);
  for (const name of rows) assert.ok(keys.has(name), name);
});

test('말로 찾을 때 끝에 붙인 말은 빼고 찾는다', () => {
  const said = {
    '혈압 찾아 줘': '혈압·혈당 적기', '혈압 적고 싶어': '혈압·혈당 적기', '글씨 크게 해 줘': '글자체와 크기', '백업하고 싶어': '백업과 복원', '백업 어떻게 해': '백업과 복원', '백업하려고': '백업과 복원',
    '가스비 보여 줘': '가스비와 지침', '실비 청구하려고요': '실손보험 청구', '밥 칼로리 알려 줘': '칼로리·당 찾기', '약 관리 열어 줘': '약 관리', '화면 어둡게': '화면 밝기', '비밀번호 바꾸기': '앱 잠금', '연금 언제 들어와': '연금 입금', '병원 추가': '병원 방문 등록',
  };
  for (const [text, name] of Object.entries(said)) assert.equal(first(readField('search', text, {}).value), name, text);
  assert.ok(findFeatures('병원 추가', []).features.some(({ name }) => name === '병원 관리'));
  // 이름의 끝을 잘라내지 않는다.
  for (const text of ['한 해', '올해', '전체', '예시 의원']) assert.equal(readField('search', text, {}).value, text);
});
