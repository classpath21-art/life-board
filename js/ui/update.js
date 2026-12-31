// 새 버전 알림. 서비스 워커가 새 파일을 다 받으면 화면 맨 위에 알리고, 누르면 앱을 새로 연다. 저절로 바꾸지 않는다.

import { button, h } from './dom.js';

const CHECK_MS = 10 * 60 * 1000; // 앱으로 돌아왔을 때 다시 확인하는 간격
const ANSWER_LIMIT_MS = 30 * 1000; // 눌러서 확인할 때 기다리는 시간

/**
 * 지금 도는 서비스 워커는 예전 파일 목록만 안다. 새 버전에서 파일을 옮기거나 지웠으면 그 목록으로는 받을 수 없으므로,
 * 서비스 워커부터 새것이 있는지 보고 있으면 바뀔 때까지 기다린다. 답을 할 서비스 워커를 돌려준다.
 */
async function newestWorker(worker) {
  const registration = await worker.ready;
  await registration.update();
  const coming = registration.installing ?? registration.waiting;
  if (coming) {
    await new Promise((resolve, reject) => {
      const look = () => {
        if (coming.state === 'activated') resolve();
        else if (coming.state === 'redundant') reject(new Error('새 파일을 다 받지 못했습니다.'));
      };
      coming.addEventListener('statechange', look);
      look();
    });
  }
  return registration.active;
}

/**
 * main의 앞에 알림을 둔다. canReload()는 쓰던 내용이 있으면 묻고 새로 열어도 되는지 돌려준다. onReady()는 새 버전을 다 받으면 부른다.
 * check()는 지금 확인해 'latest', 'ready', 'failed' 중 하나를 약속으로 돌려준다.
 */
export function startUpdates(main, { canReload, onReady }) {
  const worker = navigator.serviceWorker;
  const notice = h('div', { class: 'update', role: 'status' });
  let isReady = false;
  let checked = Date.now();
  main.before(notice);

  async function open() {
    if (await canReload()) location.reload();
  }

  function showReady() {
    if (isReady) return;
    isReady = true;
    notice.append(h('p', {}, '새 버전이 있습니다. 기록은 그대로입니다.'), button('새로 열기', open, { class: 'primary' }));
    onReady();
  }

  function check() {
    if (!worker) return Promise.resolve('failed');
    checked = Date.now();
    return new Promise((resolve) => {
      const { port1, port2 } = new MessageChannel();
      const finish = (answer) => {
        clearTimeout(timer);
        port1.close();
        if (answer === 'ready') showReady();
        resolve(isReady ? 'ready' : answer);
      };
      const timer = setTimeout(() => finish('failed'), ANSWER_LIMIT_MS);
      port1.onmessage = ({ data }) => finish(data);
      newestWorker(worker).then((active) => active.postMessage('check-update', [port2])).catch(() => finish('failed'));
    });
  }

  worker?.addEventListener('message', ({ data }) => { if (data === 'update-ready') showReady(); });
  // 알림을 받을 준비가 되기 전에 다 받았을 수 있어 한 번 묻는다.
  worker?.ready.then(({ active }) => active.postMessage('is-update-ready'));
  // 앱을 닫지 않고 계속 쓰면 새로 여는 때가 없으므로, 돌아왔을 때 새 버전을 찾는다.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - checked >= CHECK_MS) check();
  });
  return { check, open, isReady: () => isReady };
}
