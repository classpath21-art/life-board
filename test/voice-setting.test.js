import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { emptyData } from '../js/rules/items.js';
import { serializeBackup } from '../js/rules/backup.js';
import { DIRECT_VOICE_KEY, READ_ALOUD_KEY, VOICE_WAIT_KEY, createStore } from '../js/storage/store.js';

function memory() {
  const saved = new Map();
  return { saved, store: createStore({ getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: (key) => saved.delete(key) }) };
}

test('구글 음성 인식은 처음에 꺼져 있고, 고른 값만 켜진 것으로 본다', () => {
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

test('말이 끊긴 뒤 기다리는 시간은 처음에 3초이고 정한 것만 저장한다', () => {
  const { saved, store } = memory();
  assert.equal(store.loadVoiceWait(), 3);
  for (const seconds of [0, 6, 3]) {
    assert.equal(store.saveVoiceWait(seconds).ok, true);
    assert.equal(store.loadVoiceWait(), seconds);
  }
  assert.equal(store.saveVoiceWait(30).ok, false);
  for (const broken of ['', '오래', '30']) {
    saved.set(VOICE_WAIT_KEY, broken);
    assert.equal(store.loadVoiceWait(), 3, broken);
  }
});

test('저장소를 쓸 수 없으면 꺼진 것으로 본다', () => {
  const fail = () => { throw new Error('막힘'); };
  const store = createStore({ getItem: fail, setItem: fail, removeItem: fail });
  assert.equal(store.loadDirectVoice(), false);
  assert.equal(store.saveDirectVoice(true).error.code, 'write-failed');
});

test('읽어 주기도 동의해야 켜지고, 데이터와 백업에 들어가지 않으며, 전체 삭제하면 꺼진다', () => {
  const { saved, store } = memory();
  assert.equal(store.loadReadAloud(), false);
  saved.set(READ_ALOUD_KEY, 'true');
  assert.equal(store.loadReadAloud(), false);
  store.saveReadAloud(true);
  assert.equal(store.loadReadAloud(), true);
  store.save(emptyData());
  assert.doesNotMatch(serializeBackup(store.load().data), /read-?aloud/i);
  store.clearAll();
  assert.equal(store.loadReadAloud(), false);
});

test('음성 기능은 listen.js와 speak.js만 쓰고, 그 밖에 밖으로 보내는 기능은 없다', () => {
  const root = new URL('../js/', import.meta.url);
  const files = readdirSync(root, { recursive: true }).filter((file) => file.endsWith('.js'));
  const using = (pattern) => files.filter((file) => pattern.test(readFileSync(new URL(file, root), 'utf8'))).map((file) => file.replaceAll('\\', '/'));
  assert.deepEqual(using(/SpeechRecognition/), ['voice/listen.js']);
  assert.deepEqual(using(/globalThis\.speechSynthesis|SpeechSynthesisUtterance/), ['ui/speak.js']);
  assert.deepEqual(using(/\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|getUserMedia|RTCPeerConnection/), []);
});
