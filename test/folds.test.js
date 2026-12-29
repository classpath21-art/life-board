// 접고 펼친 모습의 기억: 값 검사, 바꾸기, 저장.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_FOLDS, foldsProblem, rememberedFold, withFold, withRemember } from '../js/rules/folds.js';
import { FOLDS_KEY, createStore } from '../js/storage/store.js';

function fakeBackend() {
  const values = new Map();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) };
}

test('묶음마다 마지막 모습을 따로 기억하고, 받은 값은 바꾸지 않는다', () => {
  assert.equal(rememberedFold(DEFAULT_FOLDS, 'payments-years'), undefined);
  const opened = withFold(DEFAULT_FOLDS, 'payments-years', true);
  const both = withFold(opened, 'pensions-years', false);
  assert.deepEqual([rememberedFold(both, 'payments-years'), rememberedFold(both, 'pensions-years'), rememberedFold(both, 'board-visits')], [true, false, undefined]);
  assert.equal(rememberedFold(both, 'toString'), undefined);
  assert.deepEqual(DEFAULT_FOLDS, { remember: true, open: {} });
});

test('기억하지 않기로 하면 기억한 것을 지우고 새로 적지 않는다', () => {
  const off = withRemember(withFold(DEFAULT_FOLDS, 'payments-years', true), false);
  assert.deepEqual(off, { remember: false, open: {} });
  assert.deepEqual(withFold(off, 'payments-years', true), off);
  assert.equal(rememberedFold({ remember: false, open: { a: true } }, 'a'), undefined);
  assert.deepEqual(withRemember(off, true), DEFAULT_FOLDS);
});

test('저장한 것을 읽고, 잘못된 값이면 처음 모습으로 연다. 전체 삭제를 해도 남는다', () => {
  const backend = fakeBackend();
  const store = createStore(backend);
  assert.deepEqual(store.loadFolds(), DEFAULT_FOLDS);
  const folds = withFold(DEFAULT_FOLDS, 'settings-manage', true);
  assert.equal(store.saveFolds(folds).ok, true);
  store.clearAll();
  assert.deepEqual(store.loadFolds(), folds);
  for (const wrong of [null, {}, { remember: true }, { remember: 'on', open: {} }, { remember: true, open: [] }, { remember: true, open: { a: 'true' } }]) {
    assert.ok(foldsProblem(wrong));
    assert.equal(store.saveFolds(wrong).ok, false);
    backend.setItem(FOLDS_KEY, JSON.stringify(wrong));
    assert.deepEqual(store.loadFolds(), DEFAULT_FOLDS);
  }
  backend.setItem(FOLDS_KEY, '{');
  assert.deepEqual(store.loadFolds(), DEFAULT_FOLDS);
});
