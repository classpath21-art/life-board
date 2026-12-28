// 전체의 앱 잠금 화면. 켜기, 끄기, 숫자와 복구 번호 바꾸기, 지문, 다시 잠그는 때.

import { LOCK_MINUTES } from '../rules/lock.js';
import { confirmFinger, confirmLock, confirmUnlock, open } from './dialogs.js';
import { button, h } from './dom.js';
import { canUseFinger, isAskingFinger } from './fingerprint.js';
import { codeNote, createPinPad, createPinSetup } from './pin-pad.js';
import { row } from './row.js';
import { canHash } from './secret.js';
import { page } from './settings-pages.js';

const MINUTE_LABEL = { 0: '바로', 1: '1분 뒤', 5: '5분 뒤' };
export const lockLabel = (lock) => (lock ? (lock.fingerId ? '켜짐 · 숫자와 지문' : '켜짐 · 숫자') : '꺼짐');

export function createLockPage({ loadLock, saveLock, keys, loadLastBackup, actions }) {
  let hasFinger = false;
  const error = h('p', { class: 'field-error', role: 'alert', hidden: true });
  const fingerNote = h('span');
  const turnOn = button('앱 잠금 켜기', () => act(start), { class: 'primary' });
  const offNote = h('p', { class: 'hint' });
  const off = h('div', { class: 'lock-off' }, h('p', {}, '앱을 열 때 숫자 6자리나 지문을 묻습니다. 처음에는 꺼져 있습니다.'), turnOn, offNote);
  const fingerRow = row('finger', 'medicine', '지문으로 열기', fingerNote, () => act(toggleFinger));
  const shuffles = [false, true].map((value) => button(value ? '섞기' : '그대로', () => act(async () => keys.patch({ shuffle: value }))));
  const minutes = LOCK_MINUTES.map((value) => button(MINUTE_LABEL[value], () => act(async () => keys.patch({ minutes: value }))));
  const on = h('div', { class: 'settings' },
    h('div', { class: 'sheet' },
      row('lock', 'bedtime', '숫자 바꾸기', '숫자 6자리를 새로 정합니다', () => act(changePin)),
      fingerRow,
      row('note', 'morning', '복구 번호 새로 받기', '종이를 잃어버렸을 때', () => act(changeCode)),
      row('trash', 'danger', '앱 잠금 끄기', '기록은 그대로 남습니다', () => act(stop))),
    h('section', {}, h('h2', { class: 'section-title' }, '다시 잠그는 때'),
      h('div', { class: 'choices', role: 'group', 'aria-label': '다시 잠그는 때' }, minutes),
      h('p', { class: 'hint' }, '앱을 벗어난 지 이만큼 지나 돌아오면 잠급니다. 앱을 새로 열면 늘 잠겨 있습니다. 바로를 고르면 사진이나 파일을 고르고 와도 잠깁니다.')),
    h('section', {}, h('h2', { class: 'section-title' }, '숫자 위치'),
      h('div', { class: 'choices', role: 'group', 'aria-label': '숫자 위치' }, shuffles),
      h('p', { class: 'hint' }, '섞기를 고르면 숫자 자판을 열 때마다 숫자의 위치가 달라집니다. 손가락 위치나 손자국으로 짐작하기 어려워지는 대신, 누를 때마다 숫자를 찾아야 합니다. 새 숫자를 정할 때는 섞지 않습니다.')));

  /** 하는 일은 { ok, message }나 오류를, 그만두면 null을 돌려준다. */
  async function act(task) {
    if (isAskingFinger()) return;
    const result = await task();
    error.hidden = result?.ok !== false;
    error.textContent = error.hidden ? '' : `확인: ${result.error.message}`;
    if (result?.message) actions.notify(result.message);
    else refresh();
  }

  /** 열려 있는 휴대폰을 집어 든 사람이 바꾸지 못하게 먼저 확인한다. 숫자를 잊었으면 지문으로도 된다. */
  const verify = () => open('먼저 확인할게요', (close) => {
    const pad = createPinPad({
      note: '지금 쓰는 숫자 6자리를 눌러 주세요.',
      isShuffled: loadLock()?.shuffle,
      getWait: () => keys.wait('pin'),
      onFinger: loadLock()?.fingerId ? async () => {
        if (isAskingFinger()) return;
        const result = await keys.finger();
        if (result.ok) close(true);
        else pad.setError(result.error.message);
      } : null,
      async onPin(pin) {
        const result = await keys.check('pin', pin);
        if (result.ok) close(true);
        return result.ok ? null : result.error.message;
      },
    });
    return h('div', {}, pad.element, h('div', { class: 'form-actions' }, button('취소', () => close(false))));
  });

  const askPin = (withCode) => {
    let isSaved = false; // 복구 번호를 보다가 뒤로 가도 숫자는 이미 바뀌어 있다.
    return open(withCode ? '앱 잠금 켜기' : '숫자 바꾸기', (close) => createPinSetup({
      async onSave(pin) {
        const result = await keys.setPin(pin, withCode);
        isSaved = result.ok;
        return result;
      },
      onDone: () => close(true),
    }).element).then(() => isSaved);
  };

  async function start() {
    if (!await confirmLock({ lastBackup: loadLastBackup(), onBackup: actions.saveBackup })) return null;
    return await askPin(true) ? { ok: true, message: '앱 잠금을 켰습니다. 앱을 새로 열면 숫자를 묻습니다.' } : null;
  }

  async function changePin() {
    if (!await verify()) return null;
    return await askPin(false) ? { ok: true, message: '숫자를 바꿨습니다.' } : null;
  }

  async function changeCode() {
    if (!await verify()) return null;
    const result = await keys.newCode();
    if (!result.ok) return result;
    await open('새 복구 번호', (close) => codeNote(result.code, () => close(true)));
    return { ok: true, message: '복구 번호를 바꿨습니다.' };
  }

  async function toggleFinger() {
    const isOn = Boolean(loadLock()?.fingerId);
    if (!await verify()) return null;
    if (isOn) {
      const saved = keys.patch({ fingerId: null });
      return saved.ok ? { ok: true, message: '지문으로 열기를 껐습니다. 남은 열쇠는 휴대폰의 비밀번호 관리에서 "하루챙김"을 찾아 지울 수 있습니다.' } : saved;
    }
    if (!await confirmFinger()) return null;
    const result = await keys.addFinger();
    if (result.ok) return { ok: true, message: '지문으로 열기를 켰습니다. 지문이 안 되면 숫자로 열 수 있습니다.' };
    return { ok: false, error: { message: result.error.code === 'cancelled' ? '지문을 등록하지 않았습니다. 숫자로는 그대로 열 수 있습니다.' : '이 기기에서 지문을 켜지 못했습니다. 숫자로는 그대로 열 수 있습니다.' } };
  }

  async function stop() {
    const hadFinger = Boolean(loadLock()?.fingerId);
    if (!await verify() || !await confirmUnlock(hadFinger)) return null;
    const saved = saveLock(null);
    return saved.ok ? { ok: true, message: '앱 잠금을 껐습니다.' } : saved;
  }

  function refresh() {
    const lock = loadLock();
    off.hidden = Boolean(lock);
    on.hidden = !lock;
    turnOn.disabled = !canHash();
    offNote.textContent = canHash() ? '' : '이 브라우저에서는 앱 잠금을 쓸 수 없습니다.';
    fingerRow.disabled = !hasFinger && !lock?.fingerId;
    fingerNote.textContent = lock?.fingerId ? '켜짐' : hasFinger ? '꺼짐' : '이 기기에서는 쓸 수 없습니다';
    shuffles.forEach((element, index) => element.setAttribute('aria-pressed', String(Boolean(lock?.shuffle) === (index === 1))));
    LOCK_MINUTES.forEach((value, index) => minutes[index].setAttribute('aria-pressed', String(value === lock?.minutes)));
  }

  canUseFinger().then((value) => {
    hasFinger = value;
    refresh();
  });

  return {
    element: page(['lock', 'medicine'], '앱 잠금', actions, off, on, error,
      h('section', { class: 'panel' }, h('h2', {}, '알아 두세요'),
        h('p', {}, '화면을 가리는 잠금입니다. 기록과 백업 파일을 암호로 바꾸지는 않습니다.'),
        h('p', {}, '숫자를 잊으면 지문이나 복구 번호로 엽니다. 셋 다 안 되면 모두 지우고 백업 파일로 되살려야 하니 백업을 자주 해 주세요.'),
        h('p', {}, '휴대폰을 잃어버렸으면 이 잠금만 믿지 말고, 다른 기기에서 구글이나 삼성의 휴대폰 찾기로 잠그거나 지우세요.'),
        h('div', { class: 'form-actions' }, button('백업과 복원', actions.backup)))),
    refresh,
  };
}
