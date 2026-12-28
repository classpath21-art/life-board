// 앱 잠금을 여는 세 가지(숫자, 복구 번호, 지문)를 만들고 확인한다. 잠긴 화면과 앱 잠금 설정이 함께 쓴다.

import { CODE_LENGTH, DEFAULT_MINUTES, NO_TRIES, addFailure, triesLeft, waitLeft } from '../rules/lock.js';
import { checkFinger, createFinger } from './fingerprint.js';
import { makeSecret, matchesSecret, randomDigits } from './secret.js';

const NEW_LOCK = { minutes: DEFAULT_MINUTES, fingerId: null };
const FRESH = { pin: NO_TRIES, code: NO_TRIES };

export function createLockKeys({ loadLock, saveLock }) {
  const wait = (kind) => {
    const lock = loadLock();
    return lock ? waitLeft(lock.tries[kind], Date.now()) : 0;
  };

  /** 켜져 있을 때만 일부를 바꾼다. */
  function patch(changes) {
    const lock = loadLock();
    return lock ? saveLock({ ...lock, ...changes }) : { ok: false, error: { code: 'off', message: '앱 잠금이 꺼져 있습니다.' } };
  }

  return {
    wait,
    patch,
    /** kind는 'pin'이나 'code'이다. 맞으면 틀린 횟수를 지운다. */
    async check(kind, text) {
      const lock = loadLock();
      if (!lock) return { ok: true };
      if (wait(kind) > 0) return { ok: false, error: { code: 'wait', message: '잠시 기다린 뒤 다시 해 주세요.' } };
      if (await matchesSecret(text, lock[kind])) {
        patch({ tries: FRESH });
        return { ok: true };
      }
      const tries = addFailure(lock.tries[kind], Date.now());
      patch({ tries: { ...lock.tries, [kind]: tries } });
      const left = triesLeft(tries);
      const name = kind === 'pin' ? '숫자가' : '복구 번호가';
      return { ok: false, error: { code: 'wrong', message: `${name} 맞지 않습니다.${left > 0 ? ` ${left}번 더 틀리면 잠시 기다려야 합니다.` : ''}` } };
    },
    async finger() {
      const lock = loadLock();
      if (!lock) return { ok: true };
      const result = await checkFinger(lock.fingerId);
      if (result.ok) patch({ tries: FRESH });
      return result;
    },
    async addFinger() {
      const made = await createFinger();
      return made.ok ? patch({ fingerId: made.id }) : made;
    },
    /** 숫자를 정한다. withCode이면 복구 번호도 새로 만들어 { ok, code }로 돌려준다. 번호는 이때 한 번만 알 수 있다. */
    async setPin(pin, withCode) {
      const code = withCode ? randomDigits(CODE_LENGTH) : null;
      const secrets = { pin: await makeSecret(pin), ...(code ? { code: await makeSecret(code) } : {}) };
      const saved = saveLock({ ...NEW_LOCK, ...loadLock(), ...secrets, tries: FRESH });
      return saved.ok ? { ok: true, code } : saved;
    },
    async newCode() {
      const code = randomDigits(CODE_LENGTH);
      const saved = patch({ code: await makeSecret(code) });
      return saved.ok ? { ok: true, code } : saved;
    },
  };
}
