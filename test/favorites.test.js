// 자주 쓰는 것 고르기.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_FAVORITES, FAVORITES, MAX_FAVORITES, favoritesProblem, isDefaultFavorites, toggleFavorite } from '../js/rules/favorites.js';
import { FAVORITES_KEY, createStore } from '../js/storage/store.js';

test('고른 차례대로 더하고, 다시 고르면 빼고, 네 개를 넘기지 않는다', () => {
  assert.equal(favoritesProblem(DEFAULT_FAVORITES), null);
  assert.equal(DEFAULT_FAVORITES.length, MAX_FAVORITES);
  assert.deepEqual(toggleFavorite(['help'], 'medicines').names, ['help', 'medicines']);
  assert.deepEqual(toggleFavorite(['help', 'medicines'], 'help').names, ['medicines']);
  const before = [...DEFAULT_FAVORITES];
  assert.equal(toggleFavorite(DEFAULT_FAVORITES, 'medicines').error.code, 'full');
  assert.deepEqual(DEFAULT_FAVORITES, before);
  assert.equal(isDefaultFavorites(before), true);
  assert.equal(isDefaultFavorites(before.toReversed()), false, '차례가 다르면 처음 모습이 아니다');
});

test('자주 쓰는 것은 이 기기에 남고, 잘못되었으면 처음 모습이다', () => {
  const saved = new Map();
  const backend = { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: (key) => saved.delete(key) };
  const store = createStore(backend);
  assert.deepEqual(store.loadFavorites(), DEFAULT_FAVORITES);
  assert.equal(store.saveFavorites(['clinics']).ok, true);
  store.clearAll();
  assert.deepEqual(store.loadFavorites(), ['clinics'], '모두 지워도 보기 설정은 남는다');
  assert.equal(store.saveFavorites([]).ok, true);
  assert.deepEqual(store.loadFavorites(), []);
  for (const wrong of [FAVORITES, ['help', 'help'], ['없는 것'], 'help', null]) assert.equal(store.saveFavorites(wrong).error.code, 'invalid');
  for (const text of ['["없는 것"]', '{', '1']) {
    saved.set(FAVORITES_KEY, text);
    assert.deepEqual(store.loadFavorites(), DEFAULT_FAVORITES);
  }
  assert.equal(createStore({ ...backend, setItem() { throw new Error('가득 참'); } }).saveFavorites(['help']).error.code, 'write-failed');
});
