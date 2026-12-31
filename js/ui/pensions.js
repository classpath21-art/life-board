// 연금 화면과 연금 관리 화면. 월별은 그 달의 입금, 연별은 달마다와 연금마다의 합계, 관리는 연금 기본 정보의 목록이다.

import { addMonths, todayLocal } from '../rules/dates.js';
import { guaranteePeriod, monthDeposits, nextPendingMonth, payDate, remainingCount, yearDeposits, yearTotals } from '../rules/pensions.js';
import { createCatalogList } from './catalog.js';
import { changeMark, changeText, depositAmount, depositTag, movedText, pensionTitle, portion } from './deposit.js';
import { button, h, labeled } from './dom.js';
import { foldGroup } from './fold.js';
import { HOLIDAY_RULE_LABEL, PENSION_KIND_LABEL, formatDate, formatFullDate, formatGuarantee, formatMoney, formatMonth, formatPensionCycle, formatShortDate } from './format.js';
import { menuHead } from './heading.js';
import { icon } from './icon.js';
import { ASK_LABEL, completeMark, kindBadge } from './kind.js';
import { bar, formatPeriod, monthList, seriesClass, stackBar, yearChart, yearRow, yearSection, withYear } from './paystats.js';
import { storageProblem } from './problem.js';
import { goTo, rowAction } from './row.js';

const monthOf = (date) => date.slice(0, 7);
const MONTH_HINT = '입금은 실제로 들어온 날이 아니라 기본 지급일이 있는 달로 셉니다.';
const missingNote = (missing) => (missing > 0 ? h('p', {}, `금액을 적지 않은 ${missing}건은 0원으로 셌습니다.`) : null);

function depositRow(entry, today, actions) {
  const { pension, record, state } = entry;
  const place = pension.sensitive ? null : [pension.company, record?.bank ?? pension.bank].filter(Boolean).join(' → ');
  const pending = record === null;
  let date = `예정일 ${formatDate(entry.date, today)}`;
  if (state === 'done') date = `입금일 ${formatDate(record.receivedDate, today)}`;
  return button([kindBadge('pension'), h('span', { class: 'row-text' },
    h('span', { class: 'pay-line' }, h('strong', {}, pensionTitle(entry)), h('strong', { class: 'pay-amount' }, depositAmount(entry))),
    place ? h('span', { class: 'row-note' }, place) : null,
    h('span', { class: 'row-note' }, date),
    pending && movedText(entry, today) ? h('span', { class: 'row-note' }, movedText(entry, today)) : null,
    record?.memo ? h('span', { class: 'row-note' }, record.memo) : null,
    h('span', { class: 'pay-line' }, depositTag(entry), pending ? completeMark(ASK_LABEL.pension) : rowAction('수정')))],
  () => actions.openDeposit(pension.id, entry.month), { class: 'row' });
}

// 앞 달과 견준 글. 아직 들어오지 않았으면 입금 예정이 대신 알려준다.
const rowChange = ({ change }, before) => ({
  more: () => `${before}보다 ${changeText(change)} 많음`, less: () => `${before}보다 ${changeText(change)} 적음`, same: () => `${before}과 같음`,
  none: () => `${before} 기록 없음`, missing: () => '금액을 적지 않은 입금이 있어 비교하지 않음', open: () => null,
}[change.state]());

/** 연금마다: period는 제목에 쓸 달이나 해, 색, 이름, 받은 금액, 비율. noteOf는 줄마다 덧붙일 글이다. */
function pensionRows(folds, key, period, rows, paid, noteOf) {
  return foldGroup(folds, key, { picture: 'list', tone: 'pension', title: `${period} 연금마다`, count: `${rows.length}개`, line: paid > 0 ? formatMoney(paid) : `입금 예정 ${formatMoney(rows.reduce((sum, { left }) => sum + left, 0))}` },
    h('div', { class: 'fold-box' }, rows.map((row) => {
      const percent = paid > 0 ? (row.paid / paid) * 100 : 0;
      const share = percent > 0 && percent < 1 ? '1% 미만' : `${Math.round(percent)}%`;
      const amount = row.paid + row.left === 0 && row.missing > 0 ? '금액 미입력' : formatMoney(row.paid);
      return h('div', { class: 'sheet-body' },
        h('p', { class: 'pay-line pension-line' }, h('span', { class: `series-name ${seriesClass(row.series)}` }, h('strong', {}, pensionTitle(row))),
          h('span', { class: 'pay-amount' }, paid > 0 ? `${amount} · ${share}` : amount)),
        bar(row.paid, paid, row.series),
        h('p', { class: 'row-note' }, [noteOf(row), row.left > 0 ? `입금 예정 ${formatMoney(row.left)}` : null].filter(Boolean).join(' · ')));
    })));
}

/** 견준 글 한 줄. 견줄 것이 없으면 까닭을 쓴다. */
function changeLine(entry, name, openText, tag = 'p') {
  if (entry.state === 'more' || entry.state === 'less') return h(tag, { class: 'pay-line' }, h('span', {}, `${name}보다`), changeMark(entry));
  return h(tag, {}, {
    same: `${name}과 같음`, none: `${name} 기록 없음`, missing: '금액을 적지 않았거나 확인하지 않은 입금이 있어 비교하지 않음', open: openText,
  }[entry.state]);
}

export function createPensions({ load, foldMemory, actions }) {
  let shown = null; // 보고 있는 달. null이면 이번 달이다. 연별은 이 달의 해를 보여준다.
  let mode = 'month';
  let yearView = { all: false };
  const folds = foldMemory.state('pensions');
  const element = h('div', { class: 'narrow pensions' });

  function move(month) {
    shown = month === monthOf(todayLocal()) ? null : month;
    refresh();
  }

  function openAt(month, value) {
    mode = value;
    move(month);
    window.scrollTo(0, 0);
    element.querySelector('h1').focus({ preventScroll: true });
  }

  function monthContent(data, month, today) {
    const { entries, rows: byPension, paid, left, missing, count, earlier, change, before } = monthDeposits(data, month, today);
    const waiting = entries.filter(({ record }) => record === null).length;
    const allPaid = entries.every(({ state }) => state === 'done');
    return [
      h('section', { class: 'hero pay-hero', 'aria-label': '합계' }, h('div', {},
        h('p', {}, month === monthOf(today) ? '이번 달 받은 연금' : '받은 연금'),
        h('p', { class: 'pay-total' }, formatMoney(paid)),
        stackBar(byPension, paid + left),
        left > 0 ? h('p', {}, `입금 예정 ${formatMoney(left)} · 합계 ${formatMoney(paid + left)}`) : null,
        count > 0 ? changeLine(change, formatMonth(before), '아직 다 들어오지 않아 지난달과 비교하지 않음') : null,
        missingNote(missing))),
      earlier.length > 0 ? h('section', { class: 'group' },
        h('h2', { class: 'section-title overdue' }, `앞선 달에 확인하지 않은 입금 ${earlier.length}건`), h('p', { class: 'hint group-note' }, '달을 함께 확인하세요. 위의 합계에는 없습니다.'),
        h('div', { class: 'sheet' }, earlier.map((entry) => h('div', {}, h('p', { class: 'earlier-month' }, portion(entry.month, today)), depositRow(entry, today, actions))))) : null,
      // 하나뿐이면 아래의 입금과 같은 내용이다.
      byPension.length > 1 ? pensionRows(folds, 'month-pensions', `${Number(month.slice(5))}월`, byPension, paid, (row) => rowChange(row, `${Number(before.slice(5))}월`)) : null,
      // 확인할 것이 있으면 펼쳐 둔다. 다 확인한 달에 접은 것이 확인할 달까지 이어지지 않게 이름을 나눈다.
      entries.length > 0 ? foldGroup(folds, waiting > 0 ? 'deposits-waiting' : 'deposits', {
        picture: waiting > 0 ? 'clock' : 'check', tone: 'pension', title: '입금', count: `${entries.length}건`, startsOpen: waiting > 0, remembers: waiting === 0,
        line: waiting > 0 ? `아직 확인하지 않은 입금 ${waiting}건` : `✓ 모두 ${allPaid ? '입금 완료' : '확인함'}`,
      }, h('div', { class: 'fold-box' }, entries.map((entry) => depositRow(entry, today, actions)))) : h('p', { class: 'none' }, '이 달에 받는 연금이 없습니다.'),
      h('p', { class: 'hint' }, MONTH_HINT),
    ];
  }

  // 안내 한 줄을 뺀 나머지를 연금 관리 버튼 위에 둔다.
  function yearContent(data, year, today) {
    const { months, parts, rows, paid, left, missing, count } = yearDeposits(data, year, today);
    const totals = withYear(yearTotals(data, today), year);
    const max = Math.max(...totals.map((entry) => entry.paid), 1);
    function rowOf(entry) {
      const isCurrent = entry.year === year;
      const range = entry.until > 0 && entry.until < 12 ? ` ${entry.until === 1 ? '1월' : `1~${entry.until}월`}` : '';
      return yearRow(entry, {
        current: isCurrent ? { hasRecord: count > 0 } : null, barElement: stackBar(entry.rows, max), words: { months: '받은', none: '아직 받은 것이 없음' },
        change: entry.state ? changeLine(entry, `${Number(entry.before)}년${range}`, '아직 다 들어온 달이 없어 비교하지 않음', isCurrent ? 'p' : 'span') : null,
        onOpen: () => openAt(`${entry.year}-${(shown ?? monthOf(todayLocal())).slice(5)}`, 'year'),
      });
    }
    return [
      count === 0 ? h('p', { class: 'none' }, year <= today.slice(0, 4) ? '이 해의 입금 기록이 없습니다. 받은 것이 있으면 연금 관리의 지난 입금 넣기로 넣으세요.' : '이 해에 받는 연금이 없습니다.') : h('section', { class: 'sheet pay-year', 'aria-label': '합계' },
        h('p', {}, year === today.slice(0, 4) ? '올해 받은 연금' : '받은 연금'),
        h('p', { class: 'pay-total' }, formatMoney(paid)),
        left > 0 ? h('p', {}, `입금 예정 ${formatMoney(left)}`) : null,
        missingNote(missing),
        paid + left > 0 ? h('div', {}, yearChart(months, {
          split: { months, parts: parts.map((part) => ({ ...part, name: pensionTitle(part) })) }, words: { name: '연금', paid: '받은 금액', left: '입금 예정' },
        })) : null),
      yearSection(folds, 'pension', totals, year, yearView, rowOf).element,
      rows.length > 0 ? pensionRows(folds, 'year-pensions', `${Number(year)}년`, rows, paid, ({ pension }) => PENSION_KIND_LABEL[pension.kind]) : null,
      monthList(folds, months, {
        tone: 'pension', leftName: '입금 예정', rowsOf: (month) => month.parts.map((part, index) => ({ series: parts[index].series, paid: part.paid })),
        onOpen: (month) => openAt(month, 'month'),
      }),
      h('p', { class: 'hint' }, MONTH_HINT),
    ];
  }

  function refresh() {
    const today = todayLocal();
    const current = monthOf(today);
    const month = shown ?? current;
    const year = month.slice(0, 4);
    const header = menuHead('bank', '연금');
    const result = load();
    if (!result.ok) {
      element.replaceChildren(header, storageProblem(result, actions));
      return;
    }
    const { data } = result;
    if (data.pensions.length === 0) {
      element.replaceChildren(header, h('section', { class: 'panel' },
        h('h2', {}, '받는 연금을 챙겨 드려요'),
        h('p', {}, '개인연금, 퇴직연금, 국민연금을 한 번 적어 두면 입금 예정일을 쉬는 날까지 셈해 보여줍니다. 들어온 날과 금액을 확인하면 달마다, 해마다 모아 봅니다.'),
        h('p', { class: 'hint' }, '계좌번호는 적지 않습니다. 은행과 연결되지 않으니 입금은 직접 확인해 주세요.'),
        button('새 연금 추가', actions.addPension, { class: 'primary' })));
      return;
    }
    const tabs = h('div', { class: 'choices pay-modes', role: 'group', 'aria-label': '보기' }, [['month', '월별'], ['year', '연별']].map(([value, label]) => button(label, () => {
      mode = value;
      refresh();
      element.querySelector('.pay-modes [aria-pressed="true"]').focus();
    }, { 'aria-pressed': String(mode === value) })));
    const byYear = mode === 'year';
    const step = (direction, content) => {
      const target = addMonths(`${month}-01`, byYear ? direction * 12 : direction);
      const name = `${direction < 0 ? '이전' : '다음'} ${byYear ? '해' : '달'}`;
      return button(content, () => {
        move(monthOf(target));
        element.querySelector(`[aria-label="${name}"]`)?.focus();
      }, { 'aria-label': name, disabled: target === null });
    };
    const isCurrent = byYear ? year === current.slice(0, 4) : month === current;
    const content = byYear ? yearContent(data, year, today) : monthContent(data, month, today);
    element.replaceChildren(header, tabs, ...[
      h('div', { class: 'month-steps' }, step(-1, [icon('next', 'back'), '이전']), h('h2', { role: 'status' }, formatPeriod(byYear ? year : month)), step(1, ['다음', icon('next')])),
      isCurrent ? null : button(byYear ? '올해로' : '이번 달로', () => move(current), { class: 'month-now' }),
      ...content.splice(0, byYear ? content.length - 1 : 1), goTo('연금 관리', actions.pensionList), ...content,
    ].filter(Boolean));
  }

  return { element, refresh, reset({ isYear = false, month = null } = {}) { shown = month; mode = isYear ? 'year' : 'month'; yearView = { all: false }; } };
}

function pensionCard(pension, data, today, actions) {
  const next = nextPendingMonth(data, pension);
  const guarantee = guaranteePeriod(pension, today);
  const line = (label, value) => (value ? h('p', {}, labeled(label, value)) : null);
  const holiday = pension.holidayRule === 'same' ? '쉬는 날에도 그대로' : `쉬는 날이면 ${HOLIDAY_RULE_LABEL[pension.holidayRule]}`;
  const nextDate = next ? payDate(pension, next).date : null;
  return { badge: kindBadge('pension'), line: nextDate ? labeled('다음 입금', formatShortDate(nextDate, today)) : '모두 받음', body: [
    pension.sensitive ? h('p', {}, '현황판에서 이름 숨김') : null,
    line('종류', PENSION_KIND_LABEL[pension.kind]),
    line('주는 곳', pension.company),
    line('전화번호', pension.phone),
    line('연금개시일', pension.startDate ? formatFullDate(pension.startDate) : '적지 않음 (수정에서 적어 주세요)'),
    line('지급', `${formatPensionCycle(pension.cycle)} ${pension.payDay === 31 ? '말일' : `${pension.payDay}일`} · ${holiday}`),
    line('받는 기간', pension.endMonth === null ? '종신(평생)' : `${formatMonth(pension.endMonth)}까지 · ${remainingCount(data, pension)}번 남음`),
    line('보증 기간', guarantee && `${pension.guaranteeYears}년 · ${formatGuarantee(guarantee)}`),
    pension.coverage ? h('p', { class: 'coverage' }, labeled('보장 내용', pension.coverage)) : null,
    line('다음 입금', nextDate ? formatDate(nextDate, today) : '모두 받음'),
    line('예정 입금액', pension.amount === null ? '미입력' : formatMoney(pension.amount)),
    line('받는 은행', pension.bank),
    pension.memo ? h('p', { class: 'card-memo' }, pension.memo) : null,
    h('div', { class: 'entry-actions' },
      pension.phone ? h('a', { class: 'link-button', href: `tel:${pension.phone.replace(/[^\d+]/g, '')}`, 'aria-label': `${pension.name} 전화` }, '전화') : null,
      button('수정', () => actions.editPension(pension.id), { 'aria-label': `${pension.name} 수정` }),
      button('지난 입금 넣기', () => actions.pastDeposits(pension.id), { 'aria-label': `${pension.name} 지난 입금 넣기` })),
  ] };
}

export function createPensionList(context) {
  const { actions } = context;
  return createCatalogList({
    ...context, list: 'pensions', label: '연금', card: pensionCard, onAdd: actions.addPension, links: [['연금 보기', actions.pensions]],
  });
}
