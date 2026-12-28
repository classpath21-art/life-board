import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { emptyData } from '../js/rules/items.js';
import { serializeBackup } from '../js/rules/backup.js';
import { DIRECT_VOICE_KEY, createStore } from '../js/storage/store.js';

function memory() {
  const saved = new Map();
  return { saved, store: createStore({ getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: (key) => saved.delete(key) }) };
}

test('한 번 눌러 말하기는 처음에 꺼져 있고, 켠 값만 켜진 것으로 본다', () => {
  const { saved, store } = memory();
  assert.equal(store.loadDirectVoice(), false);
  assert.equal(store.saveDirectVoice(true).ok, true);
  assert.equal(store.loadDirectVoice(), true);
  assert.equal(store.saveDirectVoice(false).ok, true);
  assert.equal(store.loadDirectVoice(), false);
  for (const broken of ['', 'true', '1', 'null']) {
    saved.set(DIRECT_VOICE_KEY, broken);
    assert.equal(store.loadDirectVoice(), false);
  }
});

test('동의는 데이터와 백업에 들어가지 않고 전체 삭제하면 꺼진다', () => {
  const { store } = memory();
  store.saveDirectVoice(true);
  store.save(emptyData());
  assert.doesNotMatch(JSON.stringify(store.load().data) + serializeBackup(store.load().data), /voice/i);
  store.clearAll();
  assert.equal(store.loadDirectVoice(), false);
});

test('저장소를 쓸 수 없으면 꺼진 것으로 본다', () => {
  const fail = () => { throw new Error('막힘'); };
  const store = createStore({ getItem: fail, setItem: fail, removeItem: fail });
  assert.equal(store.loadDirectVoice(), false);
  assert.equal(store.saveDirectVoice(true).error.code, 'write-failed');
});

test('밖으로 보내는 기능은 listen.js의 음성 인식뿐이다', () => {
  const root = new URL('../js/', import.meta.url);
  const files = readdirSync(root, { recursive: true }).filter((file) => file.endsWith('.js'));
  const using = (pattern) => files.filter((file) => pattern.test(readFileSync(new URL(file, root), 'utf8'))).map((file) => file.replaceAll('\\', '/'));
  assert.deepEqual(using(/SpeechRecognition/), ['ui/listen.js']);
  assert.deepEqual(using(/\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|getUserMedia|RTCPeerConnection/), []);
});
