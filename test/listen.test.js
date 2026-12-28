// 가짜 음성 인식으로 듣기의 순서를 확인한다.
import test from 'node:test';
import assert from 'node:assert/strict';

const made = [];
globalThis.SpeechRecognition = class {
  constructor() { made.push(this); }
  start() {}
  stop() { this.stopped = true; }
  abort() { this.aborted = true; }
  hear(text) { this.onresult({ results: [[{ transcript: text }]] }); }
  fail(error) {
    this.onerror({ error });
    this.onend();
  }
};
const { cancelListening, listen } = await import('../js/ui/listen.js');

function begin() {
  made.length = 0;
  const log = [];
  const stop = listen({ onListening: () => log.push('듣기'), onRetry: () => log.push('다시'), onText: (text) => log.push(text), onEnd: (problem) => log.push(problem === null ? '끝' : problem) });
  return { log, stop };
}

test('허락을 받고 듣기 시작해야 듣는다고 알린다', () => {
  const { log } = begin();
  assert.deepEqual(log, []);
  made[0].onstart();
  made[0].hear('가짜 관리비');
  made[0].onend();
  assert.deepEqual(log, ['듣기', '가짜 관리비', '끝']);
  assert.equal(made.length, 1);
});

test('말이 없으면 한 번만 더 듣고 멈춘다', () => {
  const { log } = begin();
  made[0].onstart();
  made[0].fail('no-speech');
  made[1].onstart();
  made[1].onend();
  assert.deepEqual(log.slice(0, 3), ['듣기', '다시', '듣기']);
  assert.match(log[3], /들린 말이 없습니다/);
  assert.equal(made.length, 2);
});

test('허락하지 않거나 연결하지 못하면 다시 듣지 않는다', () => {
  for (const [error, message] of [['not-allowed', /허용/], ['network', /인터넷/], ['처음 보는 오류', /멈췄습니다/]]) {
    const { log } = begin();
    made[0].fail(error);
    assert.equal(made.length, 1);
    assert.match(log.at(-1), message);
  }
});

test('직접 멈추면 다시 듣지 않고, 듣기 전이면 바로 그만둔다', () => {
  const first = begin();
  made[0].onstart();
  first.stop();
  assert.equal(made[0].stopped, true);
  made[0].onend();
  assert.equal(made.length, 1);

  const second = begin();
  second.stop();
  assert.equal(made[0].aborted, true);
  assert.deepEqual(second.log, ['끝']);
});

test('화면을 옮기면 다시 듣는 중에도 마이크를 끄고 늦은 결과를 버린다', () => {
  const { log } = begin();
  made[0].onstart();
  made[0].onend();
  cancelListening();
  assert.equal(made[1].aborted, true);
  made[1].onstart();
  made[1].hear('늦은 말');
  made[1].onend();
  assert.deepEqual(log, ['듣기', '다시', '끝']);
  assert.equal(made.length, 2);
});
