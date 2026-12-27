import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_THEME, themeAt, themeProblem } from '../js/rules/theme.js';
import { THEME_KEY, createStore } from '../js/storage/store.js';

test('기본은 휴대폰 설정을 따르고, 밝게와 어둡게는 시간과 관계없다', () => {
  assert.equal(themeAt(DEFAULT_THEME, '12:00'), null);
  for (const mode of ['light', 'dark']) assert.equal(themeAt({ ...DEFAULT_THEME, mode }, '23:00'), mode);
});

test('시간에 따라 바꾸고 자정을 넘는 시간도 다룬다', () => {
  const at = (extra) => ['00:00', '06:59', '07:00', '18:59', '19:00', '23:59'].map((time) => themeAt({ ...DEFAULT_THEME, mode: 'time', ...extra }, time));
  assert.deepEqual(at({}), ['dark', 'dark', 'light', 'light', 'dark', 'dark']);
  assert.deepEqual(at({ lightFrom: '19:00', darkFrom: '07:00' }), ['light', 'light', 'dark', 'dark', 'light', 'light']);
});

test('잘못된 밝기 설정은 설명하고 저장하지 않는다', () => {
  const saved = new Map();
  const store = createStore({ getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: (key) => saved.delete(key) });
  assert.deepEqual(store.loadTheme(), DEFAULT_THEME);
  for (const patch of [{ mode: 'blue' }, { darkFrom: '' }, { darkFrom: '24:00' }, { darkFrom: '07:00' }]) {
    assert.ok(themeProblem({ ...DEFAULT_THEME, ...patch }));
    assert.equal(store.saveTheme({ ...DEFAULT_THEME, ...patch }).ok, false);
  }
  assert.equal(saved.size, 0);
  const theme = { mode: 'time', lightFrom: '06:30', darkFrom: '20:00' };
  assert.equal(store.saveTheme(theme).ok, true);
  assert.deepEqual(store.loadTheme(), theme);
  // 보기 설정이라 전체 삭제에도 남는다.
  store.clearAll();
  assert.deepEqual(store.loadTheme(), theme);
  for (const broken of ['{', 'null', '{"mode":"time"}']) {
    saved.set(THEME_KEY, broken);
    assert.deepEqual(store.loadTheme(), DEFAULT_THEME);
  }
});

test('밝기 설정을 읽거나 쓸 수 없어도 앱은 기본으로 열린다', () => {
  const fail = () => { throw new Error('막힘'); };
  const store = createStore({ getItem: fail, setItem: fail, removeItem: fail });
  assert.deepEqual(store.loadTheme(), DEFAULT_THEME);
  assert.equal(store.saveTheme(DEFAULT_THEME).error.code, 'write-failed');
});
