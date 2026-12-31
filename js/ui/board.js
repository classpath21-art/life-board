// 현황판 화면. 확인할 일은 맨 위에 항상 펼치고, 나머지는 종류별로 접어 둔다. 맨 아래에 지출과 연금 현황을 둔다.

import { needsBackup } from '../rules/backup.js';
import { classifyDueDate, remainingPaymentTotal, timeLocal, todayLocal } from '../rules/dates.js';
import { todayDosesLeft } from '../rules/doses.js';
import { currentMedicines } from '../rules/hospital.js';
import { groupBoard, hasLife, isInScope, isThisMonth, itemStatus } from '../rules/lists.js';
import { boardDeposits } from '../rules/pensions.js';
import { backupAgeText } from './backup-remind.js';
import { boardCard } from './card.js';
import { depositCard } from './deposit.js';
import { button, h } from './dom.js';
import { createTodayDoses } from './doses.js';
import { foldText } from './fold.js';
import { formatFullDate, formatMoney, formatMonth, formatRelative, formatShortDate } from './format.js';
import { appIcon, menuHead } from './heading.js';
import { icon } from './icon.js';
import { installCard } from './install.js';
import { kindBadge } from './kind.js';
import { mustNotice } from './must.js';
import { SCOPE_LABEL, scopeChoices } from './life.js';
import { storageProblem } from './problem.js';
import { goTo, row } from './row.js';
import { totalsFold } from './totals.js';
import { micTip, speakToFind } from './voice-field.js';

const FOLDS = [
  { group: 'visits', type: 'visit', title: '방문 예정' },
  { group: 'medicines', type: 'medicine', title: '복용 중인 약' },
  { group: 'payments', type: 'payment', title: '납부 예정' },
];
const LIFE_FOLD = { group: 'lives', type: 'life', title: '생활 예정' };
const PENSION_FOLD = { group: 'pensions', type: 'pension', title: '연금 입금 예정' };

// 등록한 일정이 없을 때의 첫 사용 안내. 하나라도 등록하면 사라진다.
function createWelcome(actions) {
  return h('section', { class: 'welcome' },
    h('h2', { class: 'app-name' }, appIcon(), ' 하루챙김을 시작해 볼까요?'),
    h('p', {}, '병원 가는 날, 약 떨어지는 날, 돈 내는 날과 연금 받는 날을 한곳에서 챙깁니다. 필요한 것 하나만 골라 시작하세요.'),
    h('div', { class: 'sheet' },
      row('hospital', 'visit', '병원 가는 날', '예약한 날짜와 시간', () => actions.start('visit')),
      row('pill', 'medicine', '먹는 약', '언제 떨어지는지, 오늘 먹었는지', () => actions.start('medicine')),
      row('card', 'payment', '내야 할 돈', '관리비, 보험료, 통신비', () => actions.start('payment')),
      row('bank', 'pension', '받는 연금', '입금 예정일과 받은 금액', actions.addPension),
      row('calendar', 'life', '생활에서 챙길 일', '생일, 자동차 검사, 필터 교체', () => actions.start('life'))),
    h('div', { class: 'sheet' },
      row('help', 'morning', '사용 방법 보기', '일정은 이 휴대폰에만 저장됩니다', actions.help),
      row('restore', 'visit', '백업 파일에서 가져오기', '다른 휴대폰에서 쓰던 내용이 있을 때', actions.backup)));
}

export function createBoard({ load, loadLastBackup, loadBackupCycle, loadSunStyle, loadMicTipSeen, getInstall, foldMemory, actions }) {
  const element = h('div', { class: 'board' });
  const { fold: createFold } = foldMemory.state('board');
  const todayDoses = createTodayDoses({ loadSunStyle, actions });
  // 다가오는 일정을 이번 달만 볼지 모두 볼지. 앱을 새로 열면 이번 달이다.
  let showAll = false;
  // 병원·약·납부와 생활 가운데 볼 것. 가려 둔 것을 잊지 않도록 메뉴에서 열거나 날이 바뀌면 모두로 돌아온다.
  let scope = 'all';
  let scopeDay = null;

  function refresh() {
    const today = todayLocal();
    const result = load();
    const mic = result.ok ? speakToFind(actions.speakToFind) : null;
    const header = menuHead('board', '현황판', mic);
    if (!result.ok) {
      element.replaceChildren(header, storageProblem(result, actions));
      return;
    }
    const { items, pensions } = result.data;
    const allDeposits = boardDeposits(result.data, today);
    const isEmpty = items.length + pensions.length === 0;
    const canPick = hasLife(items);
    if (!canPick || scopeDay !== today) scope = 'all';
    scopeDay = today;
    const isLifeOnly = scope === 'life';
    const { groups, laterPayments, laterDate } = groupBoard(items.filter((item) => isInScope(item, scope)), today);
    const deposits = isLifeOnly ? { check: [], planned: [] } : allDeposits;
    const cards = (members) => members.map((item) => boardCard(item, result.data, today, actions));

    const dayText = (date) => `${formatShortDate(date, today)} · ${formatRelative(date, today)}`;
    const line = (...text) => h('span', { class: 'fold-line' }, text);

    // 다른 달이 섞여 있으면 달마다 제목을 붙인다. entries는 가까운 순서의 [{ date, card }]이다.
    function monthLists(entries, ending) {
      const months = [...new Set(entries.map(({ date }) => date.slice(0, 7)))];
      const isMixed = months.some((month) => month !== today.slice(0, 7));
      return months.flatMap((month) => [
        isMixed ? h('h4', { class: 'fold-month' }, `${formatMonth(month)}${ending}`) : null,
        h('ul', { class: 'cards fold-box' }, entries.filter(({ date }) => date.startsWith(month)).map(({ card }) => card)),
      ]);
    }

    // 접힌 줄에는 건수와 가장 빠른 날짜, 이번 달에 남은 납부액만 쓴다. 이름은 넣지 않는다.
    // 약은 지금 먹는 것이므로 소진일이 다음 달이어도 거르지 않는다. checked는 같은 종류의 확인할 일이다.
    function createGroup(fold, entries, checked, { later = null, notes = [], link = null } = {}) {
      const isMedicine = fold.type === 'medicine';
      const shown = showAll || isMedicine ? entries : entries.filter(({ date }) => isThisMonth(date, today));
      const next = entries[0]?.date ?? later;
      const hidden = entries.length - shown.length;
      const isSoon = shown.length > 0 && classifyDueDate(next, today) === 'within7';
      const none = `이번 달 ${checked.some((date) => date.startsWith(today.slice(0, 7))) ? '더 ' : ''}없음`;
      const left = fold.type === 'payment' && shown.some(({ date }) => date.startsWith(today.slice(0, 7))) ? remainingPaymentTotal(items, today) : 0;
      let summary = null;
      if (shown.length > 0) summary = h('span', { class: `fold-line${isSoon ? ' soon' : ''}` }, `${isMedicine ? '소진 ' : ''}${dayText(next)}`);
      else if (showAll || isMedicine) summary = line(next ? `다음 ${formatShortDate(next, today)}` : '없음');
      else summary = line(none, next ? [' · ', h('span', { class: 'keep' }, `다음 ${formatShortDate(next, today)}`)] : null);
      const lines = [summary, left > 0 ? line('이번 달 ', h('span', { class: 'keep' }, formatMoney(left))) : null];
      // 건수가 0이면 제목에 쓰지 않는다.
      return createFold(fold.group, [kindBadge(fold.type), foldText(fold.title, lines, shown.length > 0 ? `${shown.length}건` : null)], [
        link,
        ...notes.map((note) => h('p', { class: 'hint' }, note)),
        ...(shown.length > 0 ? monthLists(shown, isMedicine ? ' 소진' : '') : []),
        shown.length === 0 && hidden === 0 ? h('p', { class: 'none' }, '일정이 없습니다.') : null,
        hidden > 0 ? h('p', { class: 'hint fold-more' }, `그 뒤의 ${hidden}건은 위의 모두를 누르면 나옵니다.`) : null,
      ], { className: `kind-${fold.type}` });
    }

    function foldNotes(group) {
      const notStarted = groups.medicines.filter((item) => itemStatus(item, today) === 'planned').length;
      if (group === 'medicines' && notStarted > 0) return [`아직 시작하지 않은 약 ${notStarted}건 포함`];
      if (group === 'payments' && laterPayments > 0) return [`납부기한이 30일보다 뒤인 ${laterPayments}건은 일정에서 볼 수 있습니다.`];
      return [];
    }

    const canShow = result.data.allergies.length > 0 || currentMedicines(result.data, today).length > 0;

    // 다가오는 일정. 연금은 연금마다 다음 입금 하나씩 보여준다.
    const nextElement = h('section', { class: 'board-next' });
    function drawNext() {
      const pick = (all, label) => button(label, () => {
        showAll = all;
        drawNext();
        nextElement.querySelector('.choices [aria-pressed="true"]').focus();
      }, { 'aria-pressed': String(showAll === all) });
      const waiting = [...groups.overdue, ...groups.today];
      nextElement.replaceChildren(
        h('h2', { class: 'section-title' }, '다가오는 일정'),
        h('div', { class: 'choices', role: 'group', 'aria-label': '보는 기간' }, pick(false, '이번 달'), pick(true, '모두')),
        h('div', { class: 'sheet' },
          [...(isLifeOnly ? [] : FOLDS), ...(canPick && scope !== 'care' ? [LIFE_FOLD] : [])].map((fold) => createGroup(fold,
            groups[fold.group].map((item) => ({ date: item.dueDate, card: boardCard(item, result.data, today, actions, { inFold: true }) })),
            waiting.filter(({ type }) => type === fold.type).map(({ dueDate }) => dueDate),
            { later: fold.type === 'payment' ? laterDate : null, notes: foldNotes(fold.group), link: fold.type === 'medicine' && canShow ? goTo('병원에서 보여 주기', actions.hospital) : null })),
          pensions.length > 0 && !isLifeOnly ? createGroup(PENSION_FOLD,
            deposits.planned.map((entry) => ({ date: entry.date, card: depositCard(entry, today, actions, { inFold: true }) })),
            deposits.check.map(({ date }) => date)) : null),
        ...(isLifeOnly ? [] : [h('div', { class: 'sheet board-totals' }, totalsFold(createFold, result.data, today, actions))]));
    }

    const lastBackup = loadLastBackup();
    const reminder = needsBackup([...items, ...pensions], lastBackup, today, loadBackupCycle())
      ? h('section', { class: 'reminder', 'aria-label': '백업 안내' },
        h('p', {}, icon('save'), h('span', {}, lastBackup === null
          ? `${backupAgeText(null, today)} 브라우저 데이터를 지우면 일정도 사라집니다.`
          : `${backupAgeText(lastBackup, today)} 마지막 백업: ${formatFullDate(lastBackup)}`)),
        button('지금 백업', actions.exportFile))
      : null;

    // 지난 일정과 오늘 일정은 가장 위에 항상 펼쳐 둔다.
    const check = [['지남', 'overdue', 'check'], ['오늘', 'today', 'today']].map(([label, group, state]) => {
      const received = deposits.check.filter((entry) => entry.state === state);
      const count = groups[group].length + received.length;
      return count === 0 ? null : h('section', { class: 'group' },
        h('h2', { class: `section-title ${group}` }, `확인할 일 · ${label} ${count}건`),
        h('ul', { class: 'cards' }, cards(groups[group]), received.map((entry) => depositCard(entry, today, actions))));
    }).filter(Boolean);

    const notice = isLifeOnly ? null : mustNotice(result.data, today, actions);
    // 골라 보느라 가려진 오늘까지의 일. 놓치지 않게 건수를 알린다.
    const isWaiting = (item) => item.completedAt === null && item.dueDate <= today && !isInScope(item, scope);
    const doses = isLifeOnly ? todayDosesLeft(result.data, today, timeLocal()) : 0;
    const hidden = [
      items.filter(isWaiting).length + (isLifeOnly ? allDeposits.check.length : 0) > 0 ? `확인할 일 ${items.filter(isWaiting).length + (isLifeOnly ? allDeposits.check.length : 0)}건` : null,
      doses > 0 ? `오늘 먹을 약 ${doses}개` : null,
    ].filter(Boolean);
    const pickScope = (value) => { scope = value; refresh(); };
    if (!isEmpty) drawNext();
    element.replaceChildren(header, ...[mic && !loadMicTipSeen() ? micTip(actions.closeMicTip) : null, installCard(getInstall(), actions)].filter(Boolean),
      ...(canPick ? [scopeChoices(scope, pickScope)] : []),
      ...(hidden.length > 0 ? [h('div', { class: 'hidden-work' }, goTo(`가려진 ${hidden.join(', ')} 보기`, () => pickScope('all')))] : []),
      h('div', { class: 'board-now' }, [
        check,
        isLifeOnly ? null : todayDoses(result.data, today),
        notice,
        check.length === 0 && !notice && !isEmpty ? h('p', { class: 'all-clear' }, icon('check'), h('span', {}, scope === 'all' ? '오늘 확인할 일이 없습니다.' : `오늘 확인할 ${SCOPE_LABEL[scope]} 일이 없습니다.`)) : null,
        isEmpty ? createWelcome(actions) : null,
        reminder,
      ]),
      ...(isEmpty ? [] : [nextElement]));
  }

  return { element, refresh, /** 메뉴에서 열 때 모두로 돌아온다. */ reset() { scope = 'all'; } };
}
