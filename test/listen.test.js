// 가짜 음성 인식으로 듣기의 순서를 확인한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../js/storage/store.js';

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
const { cancelListening, listen, useWait } = await import('../js/voice/listen.js');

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

/** 말이 끊긴 뒤 wait초를 기다리게 하고 시계를 손으로 넘긴다. */
function hear(context, wait) {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  made.length = 0;
  useWait(() => wait);
  const log = { text: '', ends: [], more: 0, retries: 0 };
  const stop = listen({ onListening() {}, onRetry() { log.retries += 1; }, onMore() { log.more += 1; }, onText(text) { log.text = text; }, onEnd: (...end) => log.ends.push(end) });
  const last = () => ({
    open: () => made.at(-1).onstart(), say: (text) => made.at(-1).hear(text), isAborted: made.at(-1).aborted,
    end: (error = null) => { if (error) made.at(-1).fail(error); else made.at(-1).onend(); },
  });
  return { log, stop, last, pass: (seconds) => context.mock.timers.tick(seconds * 1000) };
}

test('바로를 고르면 브라우저가 멈출 때 끝난다', (context) => {
  const { log, last } = hear(context, 0);
  last().open(); last().say('책 반납'); last().end();
  assert.deepEqual([made.length, log.text, log.ends], [1, '책 반납', [[null, false]]]);
});

test('쉬었다 이어 말하면 앞의 말에 붙이고, 정한 시간 동안 말이 없으면 끝난다', (context) => {
  const { log, last, pass } = hear(context, 3);
  last().open(); last().say('책 반납'); last().end();
  assert.deepEqual([made.length, log.ends], [2, []]);
  pass(2);
  last().open(); last().say('일요일');
  pass(5); // 말하는 동안에는 끝내지 않는다.
  assert.deepEqual(log.ends, []);
  last().end();
  pass(1);
  // 기다리는 사이에 브라우저가 또 멈춰도 기다린 시간은 이어진다.
  last().open(); last().end('no-speech');
  pass(1.9);
  assert.deepEqual(log.ends, []);
  pass(0.2);
  assert.deepEqual([log.text, log.ends, last().isAborted], ['책 반납 일요일', [[null, false]], true]);
});

test('기다리는 사이에 멈추면 들은 말로 마치고, 화면을 옮기면 버린다', (context) => {
  const first = hear(context, 6);
  first.last().open(); first.last().say('만 이천 원'); first.last().end();
  first.stop();
  assert.deepEqual([first.log.text, first.log.ends], ['만 이천 원', [[null, false]]]);
  context.mock.timers.reset();
  const second = hear(context, 6);
  second.last().open(); second.last().say('만 이천 원'); second.last().end();
  cancelListening();
  assert.deepEqual(second.log.ends, [[null, true]]);
});

test('이어 듣다가 생긴 문제는 앞의 말을 버리지 않고, 말이 없으면 한 번만 더 듣고, 1분을 넘기지 않는다', (context) => {
  const lost = hear(context, 3);
  lost.last().open(); lost.last().say('책 반납'); lost.last().end(); lost.last().end('network');
  assert.deepEqual([lost.log.text, lost.log.ends], ['책 반납', [[null, false]]]);
  context.mock.timers.reset();
  const silent = hear(context, 3);
  silent.last().open(); silent.last().end('no-speech'); silent.last().open(); silent.last().end('no-speech');
  assert.deepEqual([silent.log.retries, silent.log.ends.length, silent.log.ends[0][0]], [1, 1, '들린 말이 없습니다. 다시 말해 주세요.']);
  context.mock.timers.reset();
  const long = hear(context, 6);
  long.last().open(); long.last().say('길게 하는 말');
  long.pass(59);
  assert.deepEqual(long.log.ends, []);
  long.pass(1);
  assert.deepEqual([long.log.text, long.log.ends], ['길게 하는 말', [[null, false]]]);
});

test('마이크 설명은 한 번 보면 다시 보이지 않고, 전체 삭제하면 다시 한 번 보인다', () => {
  const values = new Map();
  const store = createStore({ getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) });
  assert.equal(store.loadMicTipSeen(), false);
  store.saveMicTipSeen();
  assert.equal(store.loadMicTipSeen(), true);
  store.clearAll();
  assert.equal(store.loadMicTipSeen(), false);
  // 저장소를 읽을 수 없으면 열 때마다 나오지 않게 한다.
  assert.equal(createStore({ getItem() { throw new Error('막힘'); } }).loadMicTipSeen(), true);
});
