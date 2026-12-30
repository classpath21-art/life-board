// 휴대폰에 설치하는 방법과 안내를 보일 곳.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { installWay } from '../js/rules/install.js';
import { INSTALL_KEY, createStore } from '../js/storage/store.js';

const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
const at = (extra) => {
  const { way, onBoard } = installWay({ isApp: false, canAsk: false, userAgent: ANDROID, mark: null, ...extra });
  return `${way} ${onBoard}`;
};

test('설치하기 전에만, 되는 방법으로 안내한다', () => {
  assert.equal(at({ canAsk: true }), 'ask true');
  assert.equal(at({ canAsk: true, mark: 'closed' }), 'ask false');
  assert.equal(at({ canAsk: true, isApp: true }), 'null false');
  assert.equal(at({}), 'menu false', '될지 모르면 현황판에 두지 않는다');
  assert.equal(at({ mark: 'installed' }), 'null false');
  assert.equal(at({ canAsk: true, mark: 'installed' }), 'ask false', '지웠으면 다시 설치할 수 있다');
  assert.equal(at({ userAgent: `${ANDROID} KAKAOTALK 25.1.0`, canAsk: true }), 'kakao true');
  assert.equal(at({ userAgent: `${IPHONE} KAKAOTALK 25.1.0` }), 'kakao true');
  assert.equal(at({ userAgent: IPHONE }), 'ios true');
  assert.equal(at({ userAgent: IPHONE, mark: 'closed' }), 'ios false');
});

test('닫은 것과 설치한 것을 이 기기에 남긴다', () => {
  const saved = new Map();
  const store = createStore({ getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: (key) => saved.delete(key) });
  assert.equal(store.loadInstall(), null);
  assert.equal(store.saveInstall('closed').ok, true);
  assert.equal(store.loadInstall(), 'closed');
  assert.equal(store.saveInstall('x').error.code, 'invalid');
  saved.set(INSTALL_KEY, 'x');
  assert.equal(store.loadInstall(), null);
});
