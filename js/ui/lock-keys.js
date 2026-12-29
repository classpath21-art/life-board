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
    /**
     * 새 숫자를 만든다. withCode이면 복구 번호도 만들고, 그 번호는 이때 한 번만 알 수 있다.
     * 만들기만 하고 바꾸지는 않는다. save()를 불러야 바뀐다.
     */
    async makePin(pin, withCode) {
      const code = withCode ? randomDigits(CODE_LENGTH) : null;
      const secrets = { pin: await makeSecret(pin), ...(code ? { code: await makeSecret(code) } : {}) };
      return { code, save: () => saveLock({ ...NEW_LOCK, ...loadLock(), ...secrets, tries: FRESH }) };
    },
    /** 새 복구 번호를 만든다. save()를 불러야 바뀐다. */
    async makeCode() {
      const code = randomDigits(CODE_LENGTH);
      const secret = await makeSecret(code);
      return { code, save: () => patch({ code: secret }) };
    },
  };
}
