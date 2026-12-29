// 글자체와 글자 크기: 값 검사와 저장.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LETTERS, LETTER_FACES, LETTER_SIZES, isDefaultLetters, lettersProblem } from '../js/rules/letters.js';
import { LETTERS_KEY, createStore } from '../js/storage/store.js';

function fakeBackend() {
  const values = new Map();
  return { values, getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) };
}

test('고를 수 있는 글자체와 크기만 받는다', () => {
  for (const face of LETTER_FACES) for (const size of LETTER_SIZES) assert.equal(lettersProblem({ face, size }), null);
  for (const wrong of [null, {}, { face: 'gothic' }, { face: '없는것', size: 'normal' }, { face: 'system', size: '200%' }]) assert.ok(lettersProblem(wrong));
});

test('처음은 기본이고, 둘 다 기본일 때만 기본으로 본다', () => {
  assert.deepEqual(DEFAULT_LETTERS, { face: 'system', size: 'normal' });
  assert.equal(isDefaultLetters(DEFAULT_LETTERS), true);
  assert.equal(isDefaultLetters({ ...DEFAULT_LETTERS, size: 'large' }), false);
  assert.equal(isDefaultLetters({ ...DEFAULT_LETTERS, face: 'round' }), false);
});

test('저장한 것을 읽고, 잘못된 값이면 기본으로 연다. 전체 삭제를 해도 보기 설정은 남는다', () => {
  const backend = fakeBackend();
  const store = createStore(backend);
  assert.deepEqual(store.loadLetters(), DEFAULT_LETTERS);
  const letters = { face: 'gothic', size: 'larger' };
  assert.equal(store.saveLetters(letters).ok, true);
  assert.deepEqual(store.loadLetters(), letters);
  assert.equal(store.saveLetters({ face: 'gothic', size: '아주' }).ok, false);
  store.clearAll();
  assert.deepEqual(store.loadLetters(), letters);
  for (const broken of ['{', 'null', '{"face":"x","size":"large"}']) {
    backend.setItem(LETTERS_KEY, broken);
    assert.deepEqual(store.loadLetters(), DEFAULT_LETTERS);
  }
});
