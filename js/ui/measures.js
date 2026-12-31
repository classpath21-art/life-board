// 혈압·혈당·검사 화면: 최근에 잰 것, 기간의 평균과 최저·최고, 흐름 그래프, 적은 것. 높거나 낮다는 말과 경고하는 색을 쓰지 않는다.

import { todayLocal, addDays } from '../rules/dates.js';
import { DEFAULT_PERIOD, MEASURE_PERIODS, measuresIn, measuresOf, plotMeasures, rangeOf, summarize, visitedClinics } from '../rules/measures.js';
import { button, h, svg } from './dom.js';
import { foldDetails } from './fold.js';
import { formatDate, formatTime } from './format.js';
import { storageProblem } from './problem.js';
import { createLabs } from './labs.js';
import { goTo, rowAction } from './row.js';
import { page } from './settings-pages.js';

export const KIND_LABEL = { pressure: '혈압', sugar: '혈당' };
export const PLACE_LABEL = { home: '집', clinic: '병원' };
export const TIMING_LABEL = { before: '먹기 전', after: '먹고 2시간 뒤' };
export const AVERAGE_LABEL = { home: '집에서 잰 것', clinic: '병원에서 잰 것', all: '모두' };

/** 바로 보여줄 기록의 수. 나머지는 접어 둔다. */
const SHOWN = 2;
const PLOT_HEIGHT = 90;
const PLOT_TOP = 10;

const valueText = (entry) => (entry.kind === 'pressure' ? `${entry.high} / ${entry.low}` : `${entry.value} mg/dL`);
const whenText = ({ date, time, kind, timing, place }, today) => [
  [formatDate(date, today), time && formatTime(time)].filter(Boolean).join(' '), kind === 'sugar' && TIMING_LABEL[timing], PLACE_LABEL[place],
].filter(Boolean).join(' · ');
export const measureText = (entry, today) => `${valueText(entry)} · ${whenText(entry, today)}`;
/** "90~120". 아래쪽을 적지 않았으면 "130까지"이다. */
export const rangeText = ({ min, max }) => (min === null ? `${max}까지` : min === max ? String(max) : `${min}~${max}`);
const shortDate = (date) => `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`;

const mark = (place) => svg('svg', { class: 'measure-mark', viewBox: '0 0 14 14', 'aria-hidden': 'true' }, svg('circle', { cx: 7, cy: 7, r: place === 'home' ? 5 : 4.75, class: `measure-point is-${place}` }));

/** 참고 범위를 회색 띠로 깔고 잰 것을 날짜 자리에 놓는다. 숫자는 위의 표와 아래의 목록에도 글자로 있다. */
function chart({ entries, key, range, days, today, name, series, hasDates }) {
  const { points, band } = plotMeasures(entries, key, range, days, today);
  const x = (part) => `${Math.round(part * 10000) / 100}%`;
  const y = (part) => PLOT_TOP + (1 - part) * PLOT_HEIGHT;
  const line = (part) => svg('line', { x1: 0, x2: '100%', y1: y(part), y2: y(part), class: 'measure-edge' });
  const label = (part, text) => svg('text', { x: -8, y: y(part) + 5, 'text-anchor': 'end' }, String(text));
  const hasMin = range.min !== null;
  // 두 숫자가 겹칠 만큼 띠가 좁으면 위쪽만 쓴다.
  const isWide = y(band.min) - y(band.max) >= 24;
  const middle = addDays(today, -Math.floor(days / 2));
  return svg('svg', { class: `measure-chart ${series}${hasDates ? ' has-dates' : ''}`, role: 'img', 'aria-label': `${name} ${days}일의 흐름. 참고 범위 ${rangeText(range)}` },
    svg('rect', { x: 0, width: '100%', y: y(band.max), height: Math.max(y(band.min) - y(band.max), 1), class: 'measure-band' }),
    line(band.max), hasMin ? line(band.min) : null, label(band.max, range.max), hasMin && isWide ? label(band.min, range.min) : null,
    points.slice(1).map((point, index) => svg('line', { x1: x(points[index].x), y1: y(points[index].y), x2: x(point.x), y2: y(point.y), class: 'measure-line' })),
    points.map((point) => svg('circle', { cx: x(point.x), cy: y(point.y), r: (points.length > 40 ? 3 : 4.5) + (point.place === 'clinic' ? 1 : 0), class: `measure-point is-${point.place}` })),
    hasDates ? [['0', 'start', addDays(today, 1 - days)], ['50%', 'middle', middle], ['100%', 'end', today]].map(([at, anchor, date]) => svg('text', { x: at, y: PLOT_TOP + PLOT_HEIGHT + 26, 'text-anchor': anchor }, shortDate(date))) : null);
}

export function createMeasuresPage({ load, loadMeasurePlace, loadMeasureView, saveMeasureView, actions }) {
  const results = h('div', { class: 'measures' });
  const labs = createLabs(actions);
  const picked = { kind: loadMeasureView(), timing: 'before', days: DEFAULT_PERIOD };

  /** 하나를 고르는 줄. 고른 값은 picked에 두고 화면을 다시 그린 뒤 같은 버튼에 초점을 돌려준다. */
  const tabs = (name, label, options) => h('div', { class: 'choices', role: 'group', 'aria-label': label }, options.map(([value, text]) => button(text, () => {
    picked[name] = value;
    if (name === 'kind') saveMeasureView(value); // 다음에 열 때도 이것부터 보인다.
    refresh();
    results.querySelector(`[data-pick="${name}-${value}"]`)?.focus();
  }, { 'aria-pressed': String(picked[name] === value), 'data-pick': `${name}-${value}` })));

  function summary(data, today) {
    const { kind, timing, days } = picked;
    const place = loadMeasurePlace();
    const entries = measuresIn(data, picked, today);
    const parts = kind === 'pressure'
      ? [{ key: 'high', name: '위 혈압', short: '위', range: rangeOf(data, 'high'), series: 'series-0' }, { key: 'low', name: '아래 혈압', short: '아래', range: rangeOf(data, 'low'), series: 'series-1' }]
      : [{ key: 'value', name: `혈당 ${TIMING_LABEL[timing]}`, short: 'mg/dL', range: rangeOf(data, timing), series: 'series-0' }];
    const totals = parts.map(({ key }) => summarize(entries, key, place));
    const line = (title, texts, className = '') => h('tr', { class: className }, h('th', { scope: 'row' }, title), texts.map((text) => h('td', {}, text)));
    const own = parts.filter(({ range }) => range.isOwn);
    const rangeTitle = own.length === 0 ? '참고 범위' : own.length === parts.length ? '의사가 알려 준 범위' : `참고 범위 (${own[0].short}만 의사가 알려 준 것)`;
    return h('section', { class: 'group' }, h('h2', { class: 'section-title' }, '평균과 흐름'), h('div', { class: 'sheet' }, h('div', { class: 'sheet-body' },
      kind === 'sugar' ? tabs('timing', '잰 때', Object.entries(TIMING_LABEL)) : null,
      tabs('days', '기간', MEASURE_PERIODS.map((value) => [value, `${value}일`])),
      h('button', { type: 'button', class: 'measure-place', onclick: actions.chooseMeasurePlace }, h('span', {}, '평균 낼 기록'), rowAction(AVERAGE_LABEL[place])),
      h('table', { class: 'measure-table' },
        h('thead', {}, h('tr', {}, h('td', {}), parts.map(({ short }) => h('th', { scope: 'col' }, short)))),
        h('tbody', {},
          line(totals[0] ? `평균 (${totals[0].count}번)` : '평균', totals.map((total) => (total ? String(total.average) : '없음'))),
          line('최저~최고', totals.map((total) => (total ? rangeText(total) : '없음'))),
          line(rangeTitle, parts.map(({ range }) => rangeText(range)), 'is-range'))),
      entries.length === 0 ? h('p', { class: 'none' }, `최근 ${days}일 동안 적은 것이 없습니다.`) : [
        parts.map((part, index) => h('div', {}, parts.length > 1 ? h('p', { class: 'measure-name' }, part.short) : null,
          chart({ ...part, entries, days, today, hasDates: index === parts.length - 1 }))),
        h('p', { class: 'measure-legend' }, h('span', {}, h('span', { class: 'measure-swatch' }), '참고 범위'), h('span', {}, mark('home'), '집'), h('span', {}, mark('clinic'), '병원')),
      ],
      visitedClinics(data, today).length > 0 ? goTo('지난 방문과 비교', () => actions.compareVisits(kind, timing)) : null,
      goTo('참고 범위 알아보기', () => actions.openRanges(kind)))));
  }

  const entryRow = (entry, today) => button([h('span', { class: 'row-text' },
    h('strong', {}, valueText(entry)), h('span', { class: 'row-note' }, whenText(entry, today)),
    entry.pulse ? h('span', { class: 'row-note' }, `맥박 ${entry.pulse}`) : null,
    entry.memo ? h('span', { class: 'row-note measure-memo' }, entry.memo) : null), rowAction('수정')], () => actions.openMeasure(entry.kind, entry), { class: 'row' });

  function refresh() {
    const result = load();
    if (!result.ok) {
      results.replaceChildren(storageProblem(result, actions));
      return;
    }
    const today = todayLocal();
    const { kind } = picked;
    const kinds = tabs('kind', '종류', [...Object.entries(KIND_LABEL), ['lab', '검사 수치']]);
    if (kind === 'lab') {
      results.replaceChildren(kinds, ...labs.content(result.data, today));
      return;
    }
    const entries = measuresOf(result.data, kind);
    const [latest] = entries;
    results.replaceChildren(
      kinds,
      latest
        ? h('div', { class: 'sheet' }, h('div', { class: 'sheet-body' }, h('p', { class: 'hint' }, whenText(latest, today)), h('p', { class: 'measure-latest' }, valueText(latest))))
        : h('p', { class: 'none' }, `적어 둔 ${KIND_LABEL[kind]}이 없습니다.`),
      h('div', { class: 'form-actions' }, button(`${KIND_LABEL[kind]} 적기`, () => actions.openMeasure(kind), { class: 'primary wide' })),
      latest ? summary(result.data, today) : goTo('참고 범위 알아보기', () => actions.openRanges(kind)),
      ...(latest ? [h('section', { class: 'group' }, h('h2', { class: 'section-title' }, `적은 것 ${entries.length}번`), h('div', { class: 'sheet' },
        entries.slice(0, SHOWN).map((entry) => entryRow(entry, today)),
        entries.length > SHOWN ? foldDetails(`그 앞에 적은 것 ${entries.length - SHOWN}번`, entries.slice(SHOWN).map((entry) => entryRow(entry, today))) : null))] : []));
  }

  return { element: page(['heart', 'visit'], '혈압·혈당·검사', actions, results), refresh, pick(kind) { picked.kind = kind; } };
}
