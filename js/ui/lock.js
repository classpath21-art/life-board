// 잠긴 화면. 켜 두면 앱을 새로 열 때와 정한 시간 넘게 벗어났다 돌아올 때 내용을 가린다. 쓰던 내용은 그대로 둔다.
// 화면을 가리는 잠금이며 저장된 내용을 암호로 바꾸지는 않는다.

import { cleanCode, isAway } from '../rules/lock.js';
import { button, h, labeled } from './dom.js';
import { createField, numberInput, textInput } from './field.js';
import { isAskingFinger } from './fingerprint.js';
import { appIcon, backTo } from './heading.js';
import { icon } from './icon.js';
import { createPinPad, createPinSetup, waitText } from './pin-pad.js';

const RESET_WORD = '초기화';
const lockedTitle = () => [appIcon(), h('span', {}, '하루챙김이 잠겨 있습니다')];
const root = document.documentElement;

let opening = null; // 잠겨 있는 동안의 { promise, resolve }

/** 잠긴 동안 다른 창이 위에 뜨지 않게, 열릴 때까지 기다린다. 잠겨 있지 않으면 null. */
export const untilOpen = () => opening?.promise ?? null;

const focused = () => (document.hasFocus() ? null : new Promise((resolve) => { window.addEventListener('focus', resolve, { once: true }); }));

/** backupInfo()는 { place, last }로 백업 파일이 있는 곳과 마지막 백업을 알려 준다. onReset()은 모두 지운 결과를 돌려준다. */
export function createLock({ loadLock, keys, backupInfo, onReset, onOpen }) {
  let leftAt = null;
  let leftForFinger = false;
  let dialog = null;

  /** back은 앞 화면으로 돌아가는 버튼이다. 처음 화면에는 없다. */
  function show(title, back, ...children) {
    const heading = h('h1', { tabindex: '-1' }, title);
    dialog.replaceChildren(h('div', { class: 'lock-body' }, back, heading, children));
    dialog.scrollTo(0, 0);
    heading.focus();
  }

  function open() {
    if (!opening) return;
    const { resolve } = opening;
    opening = null;
    root.classList.remove('locked');
    dialog.close();
    dialog.remove();
    dialog = null;
    onOpen();
    resolve();
  }

  /** 지문이 켜져 있으면 지문부터, 아니면 숫자부터 보여준다. */
  function showFirst(message = '') {
    if (!loadLock()?.fingerId) {
      showPad();
      return;
    }
    const error = h('p', { class: 'field-error', role: 'alert' }, message);
    show(lockedTitle(), null,
      h('p', { class: 'hint' }, '지문이나 숫자로 열어 주세요.'),
      error,
      button([icon('finger'), '지문으로 열기'], () => askFinger((text) => { error.textContent = text; }), { class: 'primary' }),
      button('숫자로 열기', showPad));
  }

  async function askFinger(onProblem) {
    if (isAskingFinger()) return;
    const result = await keys.finger();
    if (result.ok) open();
    else if (opening) onProblem(result.error.message);
  }

  function showPad() {
    const hasFinger = Boolean(loadLock()?.fingerId);
    const pad = createPinPad({
      note: '숫자 6자리를 눌러 주세요.',
      isShuffled: loadLock()?.shuffle,
      getWait: () => keys.wait('pin'),
      onFinger: hasFinger ? () => askFinger(pad.setError) : null,
      async onPin(pin) {
        const result = await keys.check('pin', pin);
        if (result.ok) open();
        return result.ok ? null : result.error.message;
      },
    });
    show(lockedTitle(), null, pad.element, button('숫자를 잊었어요', showForgot));
    pad.element.focus({ preventScroll: true });
  }

  function showForgot() {
    const hasFinger = Boolean(loadLock()?.fingerId);
    const error = h('p', { class: 'field-error', role: 'alert' });
    show('숫자를 잊었어요', backTo('잠긴 화면', () => showFirst()),
      h('p', {}, '기록은 그대로 있습니다. 여러 번 틀려도 지워지지 않으니 천천히 떠올려 보세요.'),
      error,
      hasFinger ? button([icon('finger'), '지문으로 열기'], () => askFinger((text) => { error.textContent = text; }), { class: 'primary' }) : null,
      hasFinger ? h('p', { class: 'hint' }, '지문으로 연 뒤 전체 → 환경 설정 → 앱 잠금에서 숫자를 새로 정할 수 있습니다.') : null,
      button('복구 번호로 열기', showCode, { class: hasFinger ? '' : 'primary' }),
      h('p', { class: 'hint' }, '잠금을 켤 때 종이에 적어 둔 8자리 번호입니다. 기록은 지워지지 않습니다.'),
      button('모두 지우고 초기화', showReset, { class: 'danger' }),
      h('p', { class: 'hint' }, '다른 방법이 모두 안 될 때만 쓰세요. 백업 파일이 있으면 그때까지의 기록을 되살릴 수 있습니다.'));
  }

  function showCode() {
    const field = createField('recovery-code', '복구 번호 8자리', numberInput());
    const submit = h('button', { type: 'submit', class: 'primary' }, '확인');
    show('복구 번호로 열기', backTo('숫자를 잊었어요', showForgot),
      h('form', { novalidate: true, async onsubmit(event) {
        event.preventDefault();
        if (submit.disabled) return;
        submit.disabled = true;
        const result = await keys.check('code', cleanCode(field.control.value));
        submit.disabled = false;
        if (result.ok) showNewPin();
        else field.setError(result.error.code === 'wait' ? `여러 번 틀려 ${waitText(keys.wait('code'))} 뒤에 다시 할 수 있습니다.` : result.error.message);
      } }, field.element, h('div', { class: 'form-actions' }, submit)));
    field.control.focus();
  }

  // 복구 번호를 쓴 뒤에는 숫자와 복구 번호를 모두 새로 정하고 연다.
  function showNewPin() {
    const setup = createPinSetup({ make: (pin) => keys.makePin(pin, true), onDone: open });
    show('숫자를 새로 정해 주세요', null, setup.element);
    setup.focus();
  }

  function showReset() {
    const { place, last } = backupInfo();
    const field = createField('reset-word', `계속하려면 아래 칸에 "${RESET_WORD}"라고 적어 주세요`, textInput());
    const error = h('p', { class: 'field-error', role: 'alert' });
    const accept = button('모두 지우고 초기화', async () => {
      accept.disabled = true;
      const result = await onReset();
      if (result.ok) open();
      else {
        accept.disabled = false;
        error.textContent = result.error.message;
      }
    }, { class: 'danger', disabled: true });
    field.control.addEventListener('input', () => { accept.disabled = field.control.value.trim() !== RESET_WORD; });
    show('모두 지우고 초기화할까요?', backTo('숫자를 잊었어요', showForgot),
      h('p', {}, labeled('지워지는 것', '이 앱의 모든 기록과 앱 잠금')),
      h('p', {}, labeled('남는 것', `전에 저장한 백업 파일 (${place})`)),
      h('p', {}, labeled('마지막 백업', last ?? '없음')),
      h('p', { class: 'warning' }, last ? '주의: 되돌릴 수 없습니다. 마지막 백업 뒤에 적은 내용은 되살릴 수 없습니다.' : '주의: 백업한 적이 없어 지우면 아무것도 되살릴 수 없습니다.'),
      field.element, error,
      h('div', { class: 'form-actions' }, accept));
  }

  function lock() {
    if (opening) return;
    opening = {};
    opening.promise = new Promise((resolve) => { opening.resolve = resolve; });
    root.classList.add('locked');
    dialog = h('dialog', { class: 'lock', 'aria-label': '앱 잠금' });
    // 뒤로 가기나 Esc로 닫히지 않게 한다. 브라우저가 닫아 버리면 다시 연다.
    dialog.addEventListener('cancel', (event) => event.preventDefault());
    dialog.addEventListener('close', (event) => {
      if (event.target !== dialog || !opening) return;
      dialog.showModal();
      dialog.querySelector('.pin-pad')?.focus({ preventScroll: true });
    });
    document.body.append(dialog);
    dialog.showModal();
    showFirst();
    if (loadLock().fingerId) askAtOnce();
  }

  // 잠기면 바로 지문을 묻는다. 그만두면 버튼으로 다시 할 수 있다.
  async function askAtOnce() {
    await focused();
    if (opening) await askFinger(() => {});
  }

  return {
    /** 앱을 새로 열 때. */
    start() { if (loadLock()) lock(); },
    /** 앱을 벗어날 때. 돌아왔을 때 내용이 잠깐 보이지 않게 미리 가린다. */
    leave() {
      if (opening || !loadLock()) return;
      leftAt = Date.now();
      leftForFinger = isAskingFinger();
      root.classList.add('covered');
    },
    /** 앱으로 돌아올 때. 지문 창 때문에 벗어난 것이면 1분까지는 잠그지 않는다. */
    back() {
      const minutes = loadLock()?.minutes;
      if (leftAt !== null && minutes !== undefined && isAway(leftAt, Date.now(), leftForFinger ? Math.max(minutes, 1) : minutes)) lock();
      leftAt = null;
      root.classList.remove('covered');
    },
  };
}
