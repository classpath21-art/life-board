import test from 'node:test';
import assert from 'node:assert/strict';
import { splitSentences, spokenText } from '../js/rules/reading.js';

test('줄바꿈과 문장 끝에서 나누고 모두 이으면 원래 글과 같다', () => {
  const text = '첫 문장입니다. 둘째입니다! (셋째입니다.) 넷째\n\n• 다섯째: 1.5mg씩 먹습니다.\n1. 번호가 붙은 줄입니다.';
  const parts = splitSentences(text);
  assert.equal(parts.join(''), text);
  assert.deepEqual(parts.map((part) => part.trim()).filter(Boolean),
    ['첫 문장입니다.', '둘째입니다!', '(셋째입니다.)', '넷째', '• 다섯째: 1.5mg씩 먹습니다.', '1. 번호가 붙은 줄입니다.']);
  assert.deepEqual(splitSentences(''), []);
});

test('단위와 물결표를 말로 바꾸고 숫자는 그대로 둔다', () => {
  assert.equal(spokenText('• 1일 1~2정, 80mg(최대 160 mg)까지'), '1일 1에서 2정, 80밀리그램, 최대 160밀리그램까지');
  assert.equal(spokenText('0.5mL 또는 25㎍, 25mcg'), '0.5밀리리터 또는 25마이크로그램, 25마이크로그램');
  assert.equal(spokenText('1일 5/2.5mg~5/20mg 범위'), '1일 5, 2.5밀리그램에서 5, 20밀리그램 범위');
  assert.equal(spokenText('5mg/160mg, 5/160/12.5 mg'), '5밀리그램, 160밀리그램, 5, 160, 12.5밀리그램');
  // 분수와 농도는 뜻이 달라지므로 끊지 않는다.
  for (const same of ['1/2정', '1회 1/4포']) assert.equal(spokenText(same), same);
  assert.equal(spokenText('1/2mg'), '1/2밀리그램');
  assert.equal(spokenText('5mg/1mL'), '5밀리그램/1밀리리터');
  assert.equal(spokenText('10mg/kg'), '10밀리그램/kg');
  assert.equal(spokenText('ACE억제제 mg'), 'ACE억제제 mg');
  assert.equal(spokenText(' • \n'), '');
  assert.equal(spokenText('---'), '');
});

test('쉬는 곳은 쉼표로, 붙은 영어 약자는 띄어 바꾸고 말은 빼지 않는다', () => {
  const pairs = {
    '• 대상: 가형·나형(다형) 또는 혼합형': '대상, 가형, 나형, 다형, 또는 혼합형',
    '예시 수치(total-X), ABC-성분, 가짜지방(가짜글리, TG), non-ABC-성분을 낮춤': '예시 수치, total X, ABC 성분, 가짜지방, 가짜글리, TG, non ABC 성분을 낮춤',
    '예시지방(TG)을 낮춥니다.': '예시지방, TG을 낮춥니다.',
    '예시입니다(가짜).': '예시입니다, 가짜.',
    '(예시) 하루 1회(식후)': '예시, 하루 1회, 식후',
    '예시(가형(나형) 포함) 끝': '예시, 가형, 나형, 포함, 끝',
    '1회 양: 5/20mg(1정)': '1회 양, 5, 20밀리그램, 1정',
    '가짜 · 예시': '가짜, 예시',
  };
  for (const [text, spoken] of Object.entries(pairs)) assert.equal(spokenText(text), spoken);
  // 바꾸면 뜻이 달라질 수 있는 것은 그대로 둔다.
  for (const same of ['오전 8:30', '1:1로 섞음', '1,000번', '-5도', '2-3회', '예시-5', '3·1', '약을(를) 먹음']) assert.equal(spokenText(same), same);
});
