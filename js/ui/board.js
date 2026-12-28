// 현황판 화면. 확인할 일은 맨 위에 항상 펼치고, 나머지는 종류별로 접어 둔다.

import { BACKUP_REMIND_DAYS, needsBackup } from '../rules/backup.js';
import { classifyDueDate, remainingPaymentTotal, todayLocal } from '../rules/dates.js';
import { boardCounts, groupBoard, itemStatus } from '../rules/lists.js';
import { boardDeposits } from '../rules/pensions.js';
import { boardCard } from './card.js';
import { depositCard } from './deposit.js';
import { button, h } from './dom.js';
import { createTodayDoses } from './doses.js';
import { formatFullDate, formatMoney, formatRelative, formatShortDate } from './format.js';
import { icon } from './icon.js';
import { kindBadge } from './kind.js';
import { storageProblem } from './problem.js';
import { row } from './row.js';

const FOLDS = [
  { group: 'visits', type: 'visit', title: '방문 예정', first: '가장 빠른 방문' },
  { group: 'medicines', type: 'medicine', title: '복용 중인 약', first: '가장 빠른 소진일' },
  { group: 'payments', type: 'payment', title: '납부 예정', first: '가장 빠른 납부' },
];
const PENSION_FOLD = { group: 'pensions', type: 'pension', title: '입금 예정' };

// 등록한 일정이 없을 때의 첫 사용 안내. 하나라도 등록하면 사라진다.
function createWelcome(actions) {
  return h('section', { class: 'welcome' },
    h('h2', {}, '하루챙김을 시작해 볼까요?'),
    h('p', {}, '병원 가는 날, 약 떨어지는 날, 돈 내는 날과 연금 받는 날을 한곳에서 챙깁니다. 필요한 것 하나만 골라 시작하세요.'),
    h('div', { class: 'sheet' },
      row('hospital', 'visit', '병원 가는 날', '예약한 날짜와 시간', () => actions.start('visit')),
      row('pill', 'medicine', '먹는 약', '언제 떨어지는지, 오늘 먹었는지', () => actions.start('medicine')),
      row('card', 'payment', '내야 할 돈', '관리비, 보험료, 통신비', () => actions.start('payment')),
      row('bank', 'pension', '받는 연금', '입금 예정일과 받은 금액', actions.addPension)),
    h('div', { class: 'sheet' },
      row('help', 'morning', '사용 방법 보기', '일정은 이 휴대폰에만 저장됩니다', actions.help),
      row('restore', 'visit', '백업 파일에서 가져오기', '다른 휴대폰에서 쓰던 내용이 있을 때', actions.backup)));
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
      kindBadge(type),
      h('span', { class: 'fold-text' }, h('span', { class: 'fold-title' }, `${title} ${members.length}건`), lines),
      icon('down', 'fold-mark'));
    function setOpen(open) {
      if (open) opened.add(group);
      else opened.delete(group);
      toggle.setAttribute('aria-expanded', String(open));
      body.hidden = !open;
    }
    setOpen(opened.has(group));
    return h('section', { class: `fold kind-${type}` }, h('h3', {}, toggle), body);
  }

  function refresh() {
    const today = todayLocal();
    const header = h('header', { class: 'page-head' },
      h('p', { class: 'brand' }, '하루챙김', h('span', { class: 'brand-en', lang: 'en' }, 'Life Board')),
      h('h1', { tabindex: '-1' }, '현황판'),
      h('p', { class: 'today-date' }, `오늘 ${formatFullDate(today)}`));
    const result = load();
    if (!result.ok) {
      element.replaceChildren(header, storageProblem(result, actions));
      return;
    }
    const { items, pensions } = result.data;
    const deposits = boardDeposits(result.data, today);
    const isEmpty = items.length + pensions.length === 0;
    const { groups, laterPayments } = groupBoard(items, today);
    const counts = boardCounts(items, today);
    const cards = (members) => members.map((item) => boardCard(item, result.data, today, actions));

    // 접혀 있어도 보이는 글. 이름은 넣지 않는다.
    function foldLines({ group, first }) {
      const [next] = groups[group];
      const line = (text, soon = false) => h('span', { class: `fold-line${soon ? ' soon' : ''}` }, text);
      const notStarted = groups.medicines.filter((item) => itemStatus(item, today) === 'planned').length;
      return [
        group === 'visits' ? line(`다니는 병원 ${counts.clinics}곳`) : null,
        group === 'medicines' ? line(`지금 먹는 약 ${counts.medicines}종`) : null,
        next ? line([`${first} `, h('span', { class: 'keep' }, `${formatShortDate(next.dueDate, today)} · ${formatRelative(next.dueDate, today)}`)],
          classifyDueDate(next.dueDate, today) === 'within7') : null,
        group === 'medicines' && notStarted > 0 ? line(`아직 시작하지 않은 약 ${notStarted}건 포함`) : null,
        group === 'payments' ? line(`이번 달 남은 납부액 ${formatMoney(remainingPaymentTotal(items, today))}`) : null,
        group === 'payments' && laterPayments > 0 ? line(`납부기한이 30일보다 뒤인 ${laterPayments}건은 일정에서 볼 수 있습니다.`) : null,
      ];
    }

    const lastBackup = loadLastBackup();
    const reminder = needsBackup([...items, ...pensions], lastBackup, today)
      ? h('section', { class: 'reminder', 'aria-label': '백업 안내' },
        h('p', {}, icon('save'), h('span', {}, lastBackup === null
          ? '아직 백업한 적이 없습니다. 브라우저 데이터를 지우면 일정도 사라집니다.'
          : `백업한 지 ${BACKUP_REMIND_DAYS}일이 넘었습니다. 마지막 백업: ${formatFullDate(lastBackup)}`)),
        button('백업하기', actions.backup))
      : null;

    // 지난 일정과 오늘 일정은 가장 위에 항상 펼쳐 둔다.
    const check = [['지남', 'overdue', 'check'], ['오늘', 'today', 'today']].map(([label, group, state]) => {
      const received = deposits.check.filter((entry) => entry.state === state);
      const count = groups[group].length + received.length;
      return count === 0 ? null : h('section', { class: 'group' },
        h('h2', { class: `section-title ${group}` }, `확인할 일 · ${label} ${count}건`),
        h('ul', { class: 'cards' }, cards(groups[group]), received.map((entry) => depositCard(entry, today, actions))));
    }).filter(Boolean);

    // 연금마다 다음 입금 하나씩 보여준다.
    function pensionFold() {
      const [next] = deposits.planned;
      const line = next ? h('span', { class: 'fold-line' }, '가장 빠른 입금 ', h('span', { class: 'keep' }, `${formatShortDate(next.date, today)} · ${formatRelative(next.date, today)}`)) : null;
      return createFold(PENSION_FOLD, deposits.planned, line, deposits.planned.map((entry) => depositCard(entry, today, actions)));
    }

    element.replaceChildren(header,
      h('div', { class: 'board-now' }, [
        check,
        todayDoses(result.data, today),
        check.length === 0 && !isEmpty ? h('p', { class: 'all-clear' }, icon('check'), h('span', {}, '오늘 확인할 일이 없습니다.')) : null,
        isEmpty ? createWelcome(actions) : null,
        reminder,
      ]),
      ...(isEmpty ? [] : [h('section', { class: 'board-next' },
        h('h2', { class: 'section-title' }, '다가오는 일정'),
        h('div', { class: 'sheet' }, FOLDS.map((fold) => createFold(fold, groups[fold.group], foldLines(fold), cards(groups[fold.group]))),
          pensions.length > 0 ? pensionFold() : null))]));
  }

  return { element, refresh };
}
