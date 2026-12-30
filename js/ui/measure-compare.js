// 지난 방문과 비교: 지난 방문 앞뒤로 집에서 잰 혈압과 혈당의 평균을 견준다. 달라진 만큼만 쓰고 좋아졌다거나 나빠졌다고 하지 않는다.

import { daysBetween, todayLocal } from '../rules/dates.js';
import { compareVisit, plotCompare, rangeOf, visitedClinics } from '../rules/measures.js';
import { button, h, svg } from './dom.js';
import { formatDate, formatShortDate } from './format.js';
import { backTo, pageHead } from './heading.js';
import { KIND_LABEL, TIMING_LABEL } from './measures.js';
import { storageProblem } from './problem.js';
import { rowAction } from './row.js';

const PART = { high: ['위', '위 혈압', 'series-0'], low: ['아래', '아래 혈압', 'series-1'], value: ['mg/dL', '혈당', 'series-0'] };
const ROWS = [['방문 전', 'before', 24], ['방문 뒤', 'after', 58]];

function changeText(change) {
  if (change === null) return '없음';
  if (change === 0) return '같음';
  return `${change > 0 ? '▲' : '▼'} ${Math.abs(change)}`;
}

/** 줄은 최저~최고, 동그라미는 평균이다. 숫자는 위의 표에도 글자로 있다. */
function chart(part, range) {
  const { rows, band } = plotCompare(part, range);
  const x = (at) => `${Math.round(at * 10000) / 100}%`;
  const [, name, series] = PART[part.key];
  const edge = (at) => svg('line', { x1: x(at), x2: x(at), y1: 4, y2: 78, class: 'measure-edge' });
  const label = (at, value) => svg('text', { x: x(at), y: 98, 'text-anchor': 'middle' }, String(value));
  return svg('svg', { class: `compare-chart ${series}`, role: 'img', 'aria-label': `${name} 방문 전 ${part.before.min}~${part.before.max}, 방문 뒤 ${part.after.min}~${part.after.max}` },
    svg('rect', { x: x(band.min), width: x(band.max - band.min), y: 4, height: 74, class: 'measure-band' }),
    edge(band.max), range.min === null ? null : edge(band.min), label(band.max, range.max), range.min === null || band.max - band.min < 0.2 ? null : label(band.min, range.min),
    ROWS.map(([title, when, y], index) => [
      svg('text', { x: -12, y: y + 5, 'text-anchor': 'end', class: 'compare-name' }, title),
      svg('line', { x1: x(rows[index].min), x2: x(rows[index].max), y1: y, y2: y, class: 'compare-span' }),
      svg('circle', { cx: x(rows[index].average), cy: y, r: 7, class: `compare-dot is-${when}` }),
    ]));
}

/** picked는 연 화면에서 보던 { kind, timing }이다. */
export function createMeasureCompare({ load, loadMeasureClinic, actions }, picked) {
  const shown = { kind: picked?.kind ?? 'pressure', timing: picked?.timing ?? 'before' };
  const results = h('div', { class: 'measures visit-compare' });
  const element = h('div', { class: 'narrow' }, backTo('혈압·혈당·검사', actions.measures), pageHead(['heart', 'visit'], '지난 방문과 비교'), h('div', { class: 'settings' }, results));

  const tabs = (name, label, options) => h('div', { class: 'choices', role: 'group', 'aria-label': label }, Object.entries(options).map(([value, text]) => button(text, () => {
    shown[name] = value;
    refresh();
    results.querySelector(`[data-pick="${name}-${value}"]`)?.focus();
  }, { 'aria-pressed': String(shown[name] === value), 'data-pick': `${name}-${value}` })));

  function comparison(data, visited, today) {
    const visit = visited.find(({ clinic }) => clinic.id === loadMeasureClinic()) ?? visited[0];
    const { from, parts, isFew } = compareVisit(data, shown, visit, today);
    const line = (title, texts) => h('tr', {}, h('th', { scope: 'row' }, title), texts.map((text) => h('td', {}, text)));
    const averages = (title, when) => line(parts[0][when] ? `${title} (${parts[0][when].count}번)` : title, parts.map((part) => (part[when] ? String(part[when].average) : '없음')));
    const missing = ROWS.filter(([, when]) => parts[0][when] === null).map(([title]) => title);
    const days = daysBetween(visit.date, today);
    return [
      h('div', { class: 'sheet' }, h('div', { class: 'sheet-body' },
        h('button', { type: 'button', class: 'measure-place', onclick: () => actions.chooseVisitClinic(visit.clinic.id) }, h('span', {}, '기준 병원'), rowAction(visit.clinic.name)),
        h('p', { class: 'hint' }, `지난 방문: ${formatDate(visit.date, today)} · ${days === 0 ? '오늘' : `${days}일 전`}`),
        h('table', { class: 'measure-table' },
          h('thead', {}, h('tr', {}, h('td', {}), parts.map(({ key }) => h('th', { scope: 'col' }, PART[key][0])))),
          h('tbody', {}, averages('방문 전 평균', 'before'), averages('방문 뒤 평균', 'after'), line('달라진 것', parts.map(({ change }) => changeText(change))))),
        missing.length > 0 ? h('p', { class: 'hint' }, `${missing.join('과 ')}에 집에서 잰 것이 없어 견줄 수 없습니다. 예전에 잰 것은 날짜를 바꿔 적으면 됩니다.`) : null,
        isFew ? h('p', { class: 'hint' }, '잰 횟수가 적어 우연히 달라 보일 수 있습니다.') : null)),
      missing.length > 0 ? null : h('section', { class: 'group' }, h('h2', { class: 'section-title' }, '견주어 보기'), h('div', { class: 'sheet' }, h('div', { class: 'sheet-body' },
        parts.map((part) => [
          h('p', { class: 'compare-head' }, h('span', {}, PART[part.key][1]), h('span', {}, changeText(part.change))),
          chart(part, rangeOf(data, part.key === 'value' ? shown.timing : part.key)),
        ]).flat(),
        h('p', { class: 'hint' }, '동그라미는 평균, 줄은 최저~최고, 회색 띠는 참고 범위입니다.')))),
      h('p', { class: 'hint' }, `집에서 잰 것만 견줍니다. 방문 전은 ${formatShortDate(from, today)}부터 방문한 날까지이고, 방문 뒤는 그다음 날부터 오늘까지입니다.`),
    ].filter(Boolean);
  }

  function refresh() {
    const result = load();
    if (!result.ok) {
      results.replaceChildren(storageProblem(result, actions));
      return;
    }
    const today = todayLocal();
    const visited = visitedClinics(result.data, today);
    results.replaceChildren(
      tabs('kind', '종류', KIND_LABEL),
      ...(shown.kind === 'sugar' ? [tabs('timing', '잰 때', TIMING_LABEL)] : []),
      ...(visited.length > 0 ? comparison(result.data, visited, today) : [h('p', { class: 'none' }, '다녀온 방문이 없습니다. 방문 완료로 기록하면 그 앞뒤를 견줍니다.')]));
  }

  return { element, refresh };
}
