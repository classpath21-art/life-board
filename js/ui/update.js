// 새 버전 알림. 서비스 워커가 새 파일을 다 받으면 화면 맨 위에 알리고, 누르면 앱을 새로 연다. 저절로 바꾸지 않는다.

import { button, h } from './dom.js';

const CHECK_MS = 10 * 60 * 1000; // 앱으로 돌아왔을 때 다시 확인하는 간격

/** main의 앞에 알림을 둔다. canReload()는 쓰던 내용이 있으면 묻고, 새로 열어도 되는지 돌려준다. */
export function startUpdates(main, canReload) {
  const worker = navigator.serviceWorker;
  if (!worker) return;
  const text = h('p');
  const notice = h('div', { class: 'update', role: 'status' });
  main.before(notice);

  worker.addEventListener('message', ({ data }) => {
    if (data !== 'update-ready' || notice.childElementCount > 0) return;
    text.textContent = '새 버전이 있습니다. 기록은 그대로입니다.';
    notice.append(text, button('새로 열기', async () => { if (await canReload()) location.reload(); }, { class: 'primary' }));
  });

  // 알림을 받을 준비가 되기 전에 다 받았을 수 있어 한 번 묻는다.
  let checked = Date.now();
  worker.ready.then(({ active }) => active.postMessage('is-update-ready'));
  // 앱을 닫지 않고 계속 쓰면 새로 여는 때가 없으므로, 돌아왔을 때 새 버전을 찾는다.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || Date.now() - checked < CHECK_MS) return;
    checked = Date.now();
    worker.ready.then(({ active }) => active.postMessage('check-update'));
  });
}
