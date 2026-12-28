// 앱 잠금: 숫자와 복구 번호의 형식, 다시 잠글 때, 여러 번 틀렸을 때 기다리는 시간. 이 기기의 설정이라 일정 데이터에 넣지 않는다.

export const PIN_LENGTH = 6;
export const CODE_LENGTH = 8;
export const LOCK_MINUTES = [0, 1, 5];
export const DEFAULT_MINUTES = 1;
export const NO_TRIES = { count: 0, until: 0 };

const FREE_TRIES = 5; // 이만큼 틀리면 기다리기 시작한다.
const WAITS_MS = [30000, 60000, 300000, 900000]; // 틀릴 때마다 길어지고 마지막에서 멈춘다.

/** 처음에 정하는 숫자의 문제. 없으면 null. */
export function pinProblem(pin) {
  if (!new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin)) return `숫자 ${PIN_LENGTH}자리를 눌러 주세요.`;
  const steps = new Set([...pin].slice(1).map((digit, index) => Number(digit) - Number(pin[index])));
  const [step] = steps;
  return steps.size === 1 && Math.abs(step) <= 1 ? '같은 숫자나 이어지는 숫자는 맞히기 쉽습니다. 다른 숫자로 정해 주세요.' : null;
}

/** 적은 글자에서 숫자만 남긴다. 띄어 적어도 된다. */
export const cleanCode = (text) => text.replace(/\D/g, '');
/** 옮겨 적기 쉽게 네 자리씩 띄운다. */
export const formatCode = (code) => code.replace(/(\d{4})(?=\d)/g, '$1 ');

/** 앱을 벗어난 때와 지금으로 다시 잠글지 정한다. 시계가 거꾸로 갔으면 잠근다. */
export const isAway = (leftAt, now, minutes) => now < leftAt || now - leftAt >= minutes * 60000;

const waitFor = ({ count }) => (count < FREE_TRIES ? 0 : WAITS_MS[Math.min(count - FREE_TRIES, WAITS_MS.length - 1)]);

/** 한 번 틀린 뒤의 기록. */
export function addFailure(tries, now) {
  const next = { count: tries.count + 1, until: 0 };
  return { ...next, until: waitFor(next) === 0 ? 0 : now + waitFor(next) };
}

/** 더 기다려야 하는 시간(밀리초). 시계가 바뀌어도 정한 시간보다 오래 기다리게 하지 않는다. */
export const waitLeft = (tries, now) => Math.min(Math.max(tries.until - now, 0), waitFor(tries));

/** 기다리기 전에 더 틀려도 되는 횟수. */
export const triesLeft = ({ count }) => Math.max(FREE_TRIES - count, 0);

const isText = (value) => typeof value === 'string' && value !== '';
const isSecret = (value) => isText(value?.salt) && isText(value.hash) && Number.isInteger(value.rounds) && value.rounds > 0 && value.rounds <= 5000000;
const isTries = (value) => Number.isInteger(value?.count) && value.count >= 0 && Number.isFinite(value.until);

/** 저장된 잠금 설정이 올바른지. shuffle(숫자 위치 섞기)은 나중에 생겨 없을 수 있고, 없으면 섞지 않는다. */
export function isLock(lock) {
  return isSecret(lock?.pin) && isSecret(lock.code) && LOCK_MINUTES.includes(lock.minutes) && (lock.fingerId === null || isText(lock.fingerId))
    && [undefined, true, false].includes(lock.shuffle) && isTries(lock.tries?.pin) && isTries(lock.tries.code);
}
