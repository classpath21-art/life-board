// 현황판 화면.

import { BACKUP_REMIND_DAYS, needsBackup } from '../rules/backup.js';
import { remainingPaymentTotal, todayLocal } from '../rules/dates.js';
import { groupPending } from '../rules/lists.js';
import { boardCard } from './card.js';
import { button, h } from './dom.js';
import { GROUP_LABEL, formatFullDate, formatMoney } from './format.js';
import { storageProblem } from './problem.js';

function goTo(group) {
  const heading = document.getElementById(`group-${group}`);
  heading.focus({ preventScroll: true });
  heading.scrollIntoView({ block: 'start' });
}

export function createBoard({ load, loadLastBackup, actions }) {
  const element = h('div', { class: 'board' });

  function refresh() {
    const today = todayLocal();
    const header = h('header', { class: 'page-head' },
      h('h1', { tabindex: '-1' }, '현황판'),
      h('p', { class: 'today-date' }, `오늘 ${formatFullDate(today)}`));
    const result = load();
    if (!result.ok) {
      element.replaceChildren(header, storageProblem(result, actions));
      return;
    }
    const { clinics, items } = result.data;
    const groups = groupPending(items, today);

    const lastBackup = loadLastBackup();
    const reminder = needsBackup(items, lastBackup, today)
      ? h('section', { class: 'reminder', 'aria-label': '백업 안내' },
        h('p', {}, lastBackup === null
          ? '아직 백업한 적이 없습니다. 브라우저 데이터를 지우면 일정도 사라집니다.'
          : `백업한 지 ${BACKUP_REMIND_DAYS}일이 넘었습니다. 마지막 백업: ${formatFullDate(lastBackup)}`),
        button('설정에서 백업하기', actions.settings))
      : null;

    const summary = h('section', { class: 'summary', 'aria-label': '요약' },
      h('div', { class: 'counts' },
        ['overdue', 'today', 'within7'].map((group) => h('button',
          { type: 'button', class: `count ${group}`, onclick: () => goTo(group) },
          h('span', {}, GROUP_LABEL[group]),
          h('strong', {}, `${groups[group].length}건`)))),
      h('div', { class: 'total' },
        h('span', {}, '이번 달 남은 납부액'),
        h('strong', {}, formatMoney(remainingPaymentTotal(items, today)))),
      reminder);

    const lists = h('div', { class: 'lists' },
      items.length === 0
        ? h('section', { class: 'empty' },
          h('p', {}, '아직 등록한 일정이 없습니다.'),
          button('첫 일정 등록', actions.add, { class: 'primary' }))
        : null,
      ['overdue', 'today', 'within7', 'within30'].map((group) => h('section', { class: 'group' },
        h('h2', { id: `group-${group}`, tabindex: '-1' }, `${GROUP_LABEL[group]} ${groups[group].length}건`),
        groups[group].length > 0
          ? h('ul', { class: 'cards' }, groups[group].map((item) => boardCard(item, clinics, today, actions)))
          : h('p', { class: 'none' }, '일정이 없습니다.'))));

    element.replaceChildren(header, summary, lists);
  }

  return { element, refresh };
}
