// 흐름 화면: 약, 방문, 납부를 같은 날짜 눈금 위에 그린다. 그림의 내용은 모두 글자로도 보여준다.

import { findEntry } from '../rules/catalog.js';
import { daysBetween, medicineDaysLeft, todayLocal } from '../rules/dates.js';
import { buildFlow, flowPosition, inRange, medicineDay, monthStarts, pointDate } from '../rules/flow.js';
import { hasLife } from '../rules/lists.js';
import { isHidden, itemTitle } from '../rules/names.js';
import { statusTag } from './card.js';
import { h, labeled, svg } from './dom.js';
import { TYPE_LABEL, formatDate, formatRelative } from './format.js';
import { kindHeading } from './kind.js';
import { scopeChoices } from './life.js';
import { storageProblem } from './problem.js';
import { scheduleHeader } from './schedule-tabs.js';
import { rowAction } from './row.js';

const percent = (value) => `${value}%`;
const line = (x, className) => svg('line', { x1: percent(x), x2: percent(x), y1: '0', y2: '100%', class: className });

function axis(range, today) {
  const now = flowPosition(range, today, 0.5);
  const months = monthStarts(range).map((date) => [flowPosition(range, date), date]);
  // 첫 달 이름은 둘째 달과 겹치지 않을 때만, 오른쪽 끝의 달 이름은 잘리지 않을 때만 쓴다.
  if (!months.length || months[0][0] > 14) months.unshift([0, range.start]);
  let anchor = 'middle';
  if (now < 25) anchor = 'start';
  if (now > 75) anchor = 'end';
  return h('div', { class: 'flow-axis', 'aria-hidden': 'true' }, svg('svg', {},
    svg('text', { x: percent(now), y: '18', 'text-anchor': anchor, class: 'flow-now-text' }, `오늘 ${formatDate(today, today)}`),
    months.filter(([x]) => x <= 88).map(([x, date]) => svg('text', { x: percent(x), y: '42' }, `${Number(date.slice(5, 7))}월`))));
}

// 막대의 끝은 둥글다. 날짜 범위를 넘으면 둥근 끝을 그림 밖에 두어, 잘린 쪽은 각지게 보이고 더 이어진다는 것을 알 수 있다.
const BEYOND = 10;

function medicineChart(item, range, today) {
  const start = item.startDate < range.start ? -BEYOND : flowPosition(range, item.startDate);
  const end = item.dueDate > range.end ? 100 + BEYOND : flowPosition(range, item.dueDate, 1);
  const now = item.dueDate < today ? end : flowPosition(range, today, 0.5);
  const bar = (from, to, className) => svg('rect',
    { x: percent(from), width: percent(to - from), y: '3', height: '14', rx: '7', class: className });
  return svg('svg', { class: 'flow-clip' }, bar(start, end, 'flow-bar'), now > start ? bar(start, now, 'flow-bar-past') : null);
}

function pointChart(row, range, today) {
  const items = [...row.done, ...row.pending];
  const positions = items.map((item) => flowPosition(range, pointDate(item), 0.5));
  return [
    svg('line', { x1: percent(Math.min(...positions)), x2: percent(Math.max(...positions)), y1: '10', y2: '10', class: 'flow-link' }),
    items.map((item, index) => (inRange(range, pointDate(item))
      ? svg('circle', {
        cx: percent(positions[index]), cy: '10', r: '6.5',
        class: item.completedAt !== null ? 'flow-done' : `flow-pending${item.dueDate < today ? ' flow-late' : ''}`,
      })
      : null)),
  ];
}

// 줄 전체가 수정 버튼이다. 그림은 화면 읽기에서 빼고 글자만 읽게 한다.
function flowRow(title, target, texts, chart, data, today, actions) {
  return h('li', {}, h('button', { type: 'button', class: 'flow-row', onclick: () => actions.edit(target.id) },
    h('span', { class: 'flow-head' },
      h('span', { class: 'card-meta' }, h('span', { class: 'flow-title' }, title), statusTag(target, data, today)), rowAction('수정')),
    svg('svg', { class: 'flow-chart', 'aria-hidden': 'true' }, chart),
    texts.map((text) => h('span', { class: 'flow-text' }, h('span', {}, text)))));
}

function medicineRow(item, data, range, today, actions) {
  const clinic = findEntry(data.clinics, item.clinicId);
  const name = itemTitle(item, data);
  let title = clinic ? `${name} (${clinic.name})` : name;
  if (isHidden(item, data)) title = `${TYPE_LABEL.medicine} (이름 숨김)`;
  const day = medicineDay(item, today);
  let progress = `${item.days}일 중 ${day}일째 · 남은 약 ${medicineDaysLeft(item, today)}일분`;
  if (day === 0) progress = `${item.days}일분 · 시작까지 ${daysBetween(today, item.startDate)}일 남음`;
  if (item.dueDate < today) progress = `${item.days}일분 · 소진일 ${formatRelative(item.dueDate, today)}`;
  return flowRow(title, item, [`${formatDate(item.startDate, today)} ~ ${formatDate(item.dueDate, today)}`, progress],
    medicineChart(item, range, today), data, today, actions);
}

function pointRow(row, data, range, today, actions) {
  const label = { visit: '방문', payment: '납부', life: '날짜' }[row.type];
  const [next, ...others] = row.pending;
  const last = row.done.map((item) => (item.type === 'payment' ? item.completedAt : pointDate(item))).sort().at(-1);
  return flowRow(row.hidden ? `${TYPE_LABEL[row.type]} (이름 숨김)` : row.name, next, [
    labeled(row.type === 'life' ? '최근에 한 날' : `최근 ${label}`, last ? formatDate(last, today) : '없음'),
    labeled(`${next.dueDate < today ? '확인할' : '다음'} ${label}`,
      `${formatDate(next.dueDate, today)} · ${formatRelative(next.dueDate, today)}${others.length > 0 ? ` 외 ${others.length}건` : ''}`),
  ], pointChart(row, range, today), data, today, actions);
}

export function createFlow({ load, actions }) {
  const element = h('div', { class: 'narrow' });

  let scope = 'all';

  function refresh() {
    const today = todayLocal();
    const result = load();
    const canPick = result.ok && hasLife(result.data.items);
    if (!canPick) scope = 'all';
    const header = [...scheduleHeader('flow', actions), ...(canPick ? [scopeChoices(scope, (value) => { scope = value; refresh(); })] : [])];
    if (!result.ok) {
      element.replaceChildren(...header, storageProblem(result, actions));
      return;
    }
    const { medicines, visits, payments, lives, range } = buildFlow(result.data, today, scope);
    const sections = [
      ['visit', '병원 방문', '●는 다녀온 방문, ○는 예정, 빨간 ○는 날짜가 지난 방문입니다.', visits.map((row) => pointRow(row, result.data, range, today, actions))],
      ['medicine', '복용 중인 약', '초록 막대는 지난 기간, 회색 막대는 남은 기간입니다.', medicines.map((item) => medicineRow(item, result.data, range, today, actions))],
      ['payment', '납부', '●는 납부함, ○는 예정, 빨간 ○는 날짜가 지난 납부입니다.', payments.map((row) => pointRow(row, result.data, range, today, actions))],
      ['life', '생활', '●는 한 일, ○는 예정, 빨간 ○는 날짜가 지난 일입니다.', lives.map((row) => pointRow(row, result.data, range, today, actions))],
    ].filter(([, , , rows]) => rows.length > 0);
    if (sections.length === 0) {
      element.replaceChildren(...header, h('p', { class: 'none' }, '진행 중인 일정이 없습니다.'));
      return;
    }
    element.replaceChildren(...header,
      h('div', { class: 'flow' },
        svg('svg', { class: 'flow-lines', 'aria-hidden': 'true' },
          monthStarts(range).map((date) => line(flowPosition(range, date), 'flow-month')),
          line(flowPosition(range, today, 0.5), 'flow-now')),
        axis(range, today),
        sections.map(([type, title, legend, rows]) => h('section', { class: `flow-group kind-${type}` },
          kindHeading(type, title),
          h('p', { class: 'flow-text hint' }, h('span', {}, legend)),
          h('ul', {}, rows)))));
  }

  return { element, refresh };
}
