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
  assert.equal(spokenText('• 1일 1~2정, 80mg(최대 160 mg)까지'), '1일 1에서 2정, 80밀리그램(최대 160밀리그램)까지');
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
