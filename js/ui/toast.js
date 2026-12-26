// 아래쪽 알림과 실행 취소. 한 번에 하나만 보인다.

import { button, h } from './dom.js';

const UNDO_MS = 10000;
const NOTICE_MS = 4000;
let timer;

export function hideToast() {
  clearTimeout(timer);
  document.getElementById('toast').hidden = true;
}

/** 오류와 keep인 알림은 직접 닫거나 다른 알림이 나올 때까지 남는다. */
export function showToast(message, { onUndo = null, isError = false, keep = false } = {}) {
  clearTimeout(timer);
  const toast = document.getElementById('toast');
  toast.classList.toggle('error', isError);
  toast.setAttribute('role', isError ? 'alert' : 'status');
  toast.replaceChildren(
    h('p', {}, message),
    h('div', { class: 'toast-actions' },
      onUndo ? button('실행 취소', () => { hideToast(); onUndo(); }) : null,
      button('닫기', hideToast)));
  toast.hidden = false;
  if (!isError && !keep) timer = setTimeout(hideToast, onUndo ? UNDO_MS : NOTICE_MS);
}
