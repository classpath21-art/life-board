// 숫자 6자리를 누르는 칸과, 새 숫자와 복구 번호를 정하는 차례.

import { PIN_LENGTH, formatCode, pinProblem } from '../rules/lock.js';
import { button, h } from './dom.js';
import { shuffled } from './secret.js';

export const waitText = (ms) => (ms > 60000 ? `${Math.ceil(ms / 60000)}분` : `${Math.ceil(ms / 1000)}초`);

/**
 * onPin(숫자)는 틀렸으면 설명을, 맞으면 null을 돌려준다. getWait()는 기다려야 하는 밀리초이다.
 * onFinger가 있으면 왼쪽 아래에 지문 버튼을 둔다. isShuffled이면 숫자의 위치를 섞고, 이 칸을 쓰는 동안에는 그대로 둔다.
 */
export function createPinPad({ note, onPin, getWait = () => 0, onFinger = null, isShuffled = false }) {
  let pin = '';
  let isBusy = false;
  let timer = null;
  const dots = h('div', { class: 'pin-dots', 'aria-hidden': 'true' }, Array.from({ length: PIN_LENGTH }, () => h('span')));
  const count = h('p', { class: 'visually-hidden', role: 'status' });
  const guide = h('p', {}, note);
  const error = h('p', { class: 'field-error', role: 'alert' });
  const places = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
  const digits = (isShuffled ? shuffled(places) : places).map((value) => button(value, () => press(value)));
  const erase = button('지움', () => { if (!isBusy) show(pin.slice(0, -1)); });
  const element = h('div', { class: 'pin-pad', role: 'group', 'aria-label': `숫자 ${PIN_LENGTH}자리`, tabindex: '-1', onkeydown },
    guide, dots, count, error,
    h('div', { class: 'pin-keys' }, digits.slice(0, 9), onFinger ? button('지문', onFinger) : h('span'), digits[9], erase));

  function show(value) {
    pin = value;
    [...dots.children].forEach((dot, index) => dot.classList.toggle('on', index < pin.length));
    count.textContent = `${PIN_LENGTH}자리 가운데 ${pin.length}자리`;
  }

  // 기다리는 동안 남은 시간을 세고, 끝나면 다시 누를 수 있게 한다.
  function countDown() {
    const left = getWait();
    for (const key of [...digits, erase]) key.disabled = left > 0;
    if (left > 0) {
      error.textContent = `여러 번 틀려 ${waitText(left)} 뒤에 다시 할 수 있습니다.`;
      timer ??= setInterval(() => (element.isConnected ? countDown() : stop()), 1000);
    } else if (timer !== null) {
      error.textContent = '';
      stop();
    }
  }

  function stop() {
    clearInterval(timer);
    timer = null;
  }

  async function press(value) {
    if (isBusy || getWait() > 0 || pin.length >= PIN_LENGTH) return;
    error.textContent = '';
    show(pin + value);
    if (pin.length < PIN_LENGTH) return;
    isBusy = true;
    const problem = await onPin(pin);
    isBusy = false;
    show('');
    if (problem) error.textContent = problem;
    countDown();
    if (getWait() > 0) element.focus({ preventScroll: true });
  }

  function onkeydown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (/^\d$/.test(event.key)) press(event.key);
    else if (event.key === 'Backspace') erase.click();
    else return;
    event.preventDefault();
  }

  countDown();
  return {
    element,
    setNote(text) { guide.textContent = text; },
    setError(text) { error.textContent = text; },
  };
}

/** 복구 번호를 한 번 보여준다. 적었다고 눌러야 save()로 바꾸고 onDone을 부른다. */
export function codeNote({ code, save }, onDone) {
  const error = h('p', { class: 'field-error', role: 'alert' });
  return h('div', { class: 'recovery' },
    h('p', {}, '숫자를 잊었을 때 기록을 지우지 않고 여는 번호입니다. 지금 한 번만 보여 드립니다.'),
    h('p', { class: 'recovery-code' }, formatCode(code)),
    h('p', {}, '종이에 적어 집 안의 안전한 곳에 두세요. 이 번호를 아는 사람은 앱을 열 수 있습니다.'),
    h('p', {}, '아래를 눌러야 저장됩니다. 그때부터 예전 번호는 쓸 수 없습니다.'),
    error,
    h('div', { class: 'form-actions' }, button('종이에 적었습니다', () => {
      const saved = save();
      if (saved.ok) onDone();
      else error.textContent = saved.error.message;
    }, { class: 'primary' })));
}

/** 새 숫자를 두 번 누르게 한다. make(숫자)는 { code, save }를 돌려준다. code가 있으면 보여준 뒤, 없으면 바로 저장하고 onDone을 부른다. */
export function createPinSetup({ make, onDone }) {
  const FIRST = '새로 쓸 숫자 6자리를 눌러 주세요.';
  let first = null;
  const element = h('div');
  const pad = createPinPad({
    note: FIRST,
    async onPin(pin) {
      if (first === null) {
        const problem = pinProblem(pin);
        if (problem) return problem;
        first = pin;
        pad.setNote('확인을 위해 같은 숫자를 한 번 더 눌러 주세요.');
        return null;
      }
      if (pin !== first) {
        first = null;
        pad.setNote(FIRST);
        return '두 숫자가 다릅니다. 처음부터 다시 정해 주세요.';
      }
      const made = await make(pin);
      if (made.code) {
        element.replaceChildren(codeNote(made, onDone));
        element.querySelector('button').focus();
        return null;
      }
      const saved = made.save();
      if (!saved.ok) return saved.error.message;
      onDone();
      return null;
    },
  });
  element.append(pad.element);
  return { element, focus: () => pad.element.focus({ preventScroll: true }) };
}
