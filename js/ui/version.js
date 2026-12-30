// 버전 화면: 지금 쓰는 버전, 새 버전 확인, 바뀐 내용, 저작권 표시.

import { CURRENT, VERSIONS } from '../data/versions.js';
import { button, h } from './dom.js';
import { createFoldState, foldDetails, foldGroup } from './fold.js';
import { formatDay, formatLongDay, formatTime } from './format.js';
import { appIcon } from './heading.js';
import { page } from './settings-pages.js';

/** 전체의 버전 줄에 보일 글자. */
export const versionLabel = () => `버전 ${CURRENT.number} · ${formatLongDay(CURRENT.date)}`;

const RESULT = {
  checking: '확인하고 있습니다…',
  latest: '✓ 최신 버전입니다',
  ready: '새 버전이 있습니다. 기록은 그대로입니다.',
  failed: '확인하지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.',
};

export function createVersionPage({ actions }) {
  const status = h('p', { class: 'version-status', role: 'status' });
  const check = button('새 버전 확인', async () => {
    if (state === 'checking') return;
    show('checking');
    show(await actions.checkUpdate());
  });
  const reopen = button('새로 열기', actions.openUpdate, { class: 'primary' });
  let state = null;

  function show(next) {
    state = next;
    status.textContent = RESULT[next] ?? '';
    status.hidden = !next;
    status.classList.toggle('is-failed', next === 'failed');
    check.hidden = next === 'ready';
    reopen.hidden = next !== 'ready';
  }

  return {
    element: page(['info', 'visit'], '버전', actions,
      h('div', { class: 'sheet' }, h('div', { class: 'sheet-body version' },
        h('p', { class: 'version-number' }, `버전 ${CURRENT.number}`),
        h('p', { class: 'hint' }, `${formatLongDay(CURRENT.date)} `, h('span', { class: 'keep' }, `${formatTime(CURRENT.time)}에 고침`)),
        status, check, reopen)),
      foldGroup(createFoldState(), 'versions', { picture: 'list', tone: 'visit', title: '바뀐 내용', count: `${VERSIONS.length}개`, line: '최근 버전마다 고친 것' },
        h('div', { class: 'fold-box help' }, VERSIONS.map(({ number, date, time, title, text }) => foldDetails([`버전 ${number} · ${formatDay(date)} `, h('span', { class: 'keep' }, formatTime(time)), h('span', { class: 'row-note' }, title)], h('p', {}, text))))),
      h('p', { class: 'hint copyright' }, '© 2026 ', appIcon(), ' 하루챙김 ', h('span', { lang: 'en' }, 'Life Board'))),
    // 앞서 확인한 결과는 오래된 것일 수 있어 다시 들어오면 지운다. 확인하는 중이면 그대로 둔다.
    refresh() {
      if (actions.isUpdateReady()) show('ready');
      else if (state !== 'checking') show(null);
    },
  };
}
