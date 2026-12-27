// 현황판 화면. 확인할 일은 항상 펼치고, 나머지는 종류별로 접어 둔다.

import { BACKUP_REMIND_DAYS, needsBackup } from '../rules/backup.js';
import { classifyDueDate, remainingPaymentTotal, todayLocal } from '../rules/dates.js';
import { boardCounts, groupBoard, itemStatus } from '../rules/lists.js';
import { boardCard } from './card.js';
import { button, h, svg } from './dom.js';
import { createTodayDoses } from './doses.js';
import { formatFullDate, formatMoney, formatRelative, formatShortDate } from './format.js';
import { kindIcon } from './kind.js';
import { storageProblem } from './problem.js';

const FOLDS = [
  { group: 'visits', type: 'visit', title: '방문 예정', first: '가장 빠른 방문' },
  { group: 'medicines', type: 'medicine', title: '복용 중인 약', first: '가장 빠른 소진일' },
  { group: 'payments', type: 'payment', title: '납부 예정', first: '가장 빠른 납부' },
];

function goTo(target) {
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'start' });
}

export function createBoard({ load, loadLastBackup, actions }) {
  const element = h('div', { class: 'board' });
  // 펼친 묶음. 다른 메뉴에 다녀와도 남고, 앱을 새로 열면 모두 접힌다.
  const opened = new Set();
  const todayDoses = createTodayDoses(actions);

  function createFold({ group, type, title }, members, lines, cards) {
    const body = h('div', { class: 'fold-body', id: `fold-${group}` }, members.length > 0
      ? h('ul', { class: 'cards' }, cards)
      : h('p', { class: 'none' }, '일정이 없습니다.'));
    const toggle = h('button', { type: 'button', class: 'fold-button', 'aria-controls': body.id, onclick: () => setOpen(!opened.has(group)) },
      kindIcon(type),
      h('span', { class: 'fold-title' }, `${title} ${members.length}건`),
      svg('svg', { class: 'fold-mark', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: 'M5 9l7 7 7-7' })),
      lines);
    function setOpen(open) {
      if (open) opened.add(group);
      else opened.delete(group);
      toggle.setAttribute('aria-expanded', String(open));
      body.hidden = !open;
    }
    setOpen(opened.has(group));
    return {
      element: h('section', { class: `fold kind-${type}` }, h('h2', {}, toggle), body),
      show() {
        setOpen(true);
        goTo(toggle);
      },
    };
  }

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
    const { items } = result.data;
    const { groups, laterPayments } = groupBoard(items, today);
    const counts = boardCounts(items, today);
    const cards = (members) => members.map((item) => boardCard(item, result.data, today, actions));

    // 접혀 있어도 보이는 글. 이름은 넣지 않는다.
    function foldLines({ group, first }) {
      const [next] = groups[group];
      const notStarted = groups.medicines.filter((item) => itemStatus(item, today) === 'planned').length;
      return [
        next ? h('span', { class: `fold-line${classifyDueDate(next.dueDate, today) === 'within7' ? ' soon' : ''}` },
          `${first} ${formatShortDate(next.dueDate, today)} · ${formatRelative(next.dueDate, today)}`) : null,
        group === 'medicines' && notStarted > 0 ? h('span', { class: 'fold-line' }, `아직 시작하지 않은 약 ${notStarted}건 포함`) : null,
        group === 'payments' ? h('span', { class: 'fold-line' }, `이번 달 남은 납부액 ${formatMoney(remainingPaymentTotal(items, today))}`) : null,
        group === 'payments' && laterPayments > 0
          ? h('span', { class: 'fold-line' }, `납부일이 30일보다 뒤인 ${laterPayments}건은 전체에서 볼 수 있습니다.`) : null,
      ];
    }
    const folds = Object.fromEntries(FOLDS.map((fold) => [fold.group,
      createFold(fold, groups[fold.group], foldLines(fold), cards(groups[fold.group]))]));

    const lastBackup = loadLastBackup();
    const reminder = needsBackup(items, lastBackup, today)
      ? h('section', { class: 'reminder', 'aria-label': '백업 안내' },
        h('p', {}, lastBackup === null
          ? '아직 백업한 적이 없습니다. 브라우저 데이터를 지우면 일정도 사라집니다.'
          : `백업한 지 ${BACKUP_REMIND_DAYS}일이 넘었습니다. 마지막 백업: ${formatFullDate(lastBackup)}`),
        button('설정에서 백업하기', actions.settings))
      : null;

    const checkCount = groups.overdue.length + groups.today.length;
    const check = h('section', { class: 'check-group', tabindex: '-1', 'aria-label': '확인할 일' },
      checkCount === 0 && items.length > 0 ? h('p', { class: 'all-clear' }, '✓ 오늘 확인할 일이 없습니다.') : null,
      [['지남', groups.overdue], ['오늘', groups.today]].filter(([, members]) => members.length > 0)
        .map(([label, members]) => h('section', { class: 'group' },
          h('h2', {}, `${label} ${members.length}건`), h('ul', { class: 'cards' }, cards(members)))));

    const countButton = (className, label, text, onclick) => h('button',
      { type: 'button', class: `count ${className}`, onclick }, h('span', {}, label), h('strong', {}, text));
    const summary = h('section', { class: 'summary', 'aria-label': '요약' },
      h('div', { class: 'counts' },
        countButton(groups.overdue.length > 0 ? 'overdue' : 'today', '확인할 일', `${checkCount}건`, () => goTo(check)),
        countButton('kind-visit', '다니는 병원', `${counts.clinics}곳`, () => folds.visits.show()),
        countButton('kind-medicine', '복용 중인 약', `${counts.medicines}종`, () => folds.medicines.show())),
      reminder);

    element.replaceChildren(...[header, todayDoses(result.data, today), summary, h('div', { class: 'lists' },
      items.length === 0
        ? h('section', { class: 'empty' },
          h('p', {}, '아직 등록한 일정이 없습니다.'),
          button('첫 일정 등록', actions.add, { class: 'primary' }))
        : null,
      check,
      Object.values(folds).map((fold) => fold.element))].filter(Boolean));
  }

  return { element, refresh };
}
