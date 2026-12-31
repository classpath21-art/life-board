// 가스비와 지침 화면: 달마다와 해마다의 가스비와 쓴 양, 적은 지침, 지침을 적는 창. 전기와 수도도 같은 화면을 쓴다.

import { findEntry } from '../rules/catalog.js';
import { todayLocal } from '../rules/dates.js';
import { compareMeterMonths, compareMeterYears, hasHiddenPayment, meterMonths, meterUnit, meterUsage, meterYears, parseReading, readMeterValue, readingsAround } from '../rules/meters.js';
import { particle } from '../rules/words.js';
import { button, h, svg } from './dom.js';
import { createField, dateInput, textInput } from './field.js';
import { foldDetails } from './fold.js';
import { formatDate, formatMoney } from './format.js';
import { backTo, pageHead } from './heading.js';
import { icon } from './icon.js';
import { askForm } from './measure-form.js';
import { amountText, seriesClass } from './paystats.js';
import { storageProblem } from './problem.js';
import { rowAction } from './row.js';

const SHOWN = 5; // 표에 바로 보여줄 달의 수
const YEARS = 6; // 그래프에 그릴 해의 수. 표에는 모두 있다.
const TOP = 24;
const [MONEY, USED] = ['series-payment', seriesClass(2)]; // 낸 돈은 지출 화면의 납부와 같은 색이다.

const number = (value) => value.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
export const meterTitle = (kind) => `${particle(kind.name, '과', '와')} 지침`;
/** "4,752 (11월 27일)" */
const readingText = (reading, today) => `${number(reading.value)} (${formatDate(reading.date, today).replace(/ \(.\)$/, '')})`;
const money = ({ paid, left }) => paid + left;

/** 만 원 단위로 줄여 그래프 위에 쓴다. 자세한 금액은 위와 표에 있다. */
const shortMoney = (amount) => (amount >= 10000 ? `${number(Math.round(amount / 100) / 100)}만` : number(amount));

/** 막대마다 값 하나. 아직 내지 않은 금액(left)은 속을 비운다. 값은 표에도 글자로 있어 그림은 읽어 주지 않는다. */
function barChart(entries, { series, height, valueOf, leftOf = () => 0, textOf, labelOf, picked, onPick }) {
  const max = Math.max(...entries.map((entry) => valueOf(entry) ?? 0), 1);
  const step = 100 / entries.length;
  const width = entries.length === 12 ? 5.5 : Math.min(step * 0.5, 16);
  const base = TOP + height;
  const middle = (index) => (index + 0.5) * step;
  const chart = svg('svg', { class: `pay-chart meter-chart has-picked ${series}`, height: base + 26, 'aria-hidden': 'true' },
    svg('rect', { width: '100%', height: '100%', class: 'pay-chart-touch' }),
    entries.map((entry, index) => {
      const value = valueOf(entry) ?? 0;
      const full = (value / max) * height;
      const left = value > 0 ? (leftOf(entry) / value) * full : 0;
      const shape = { x: `${middle(index) - width / 2}%`, width: `${width}%`, rx: 2 };
      return svg('g', { class: index === picked ? 'picked' : '' },
        full - left > 0 ? svg('rect', { ...shape, y: base - full + left, height: full - left, class: `pay-bar-paid ${series}` }) : null,
        left > 0 ? svg('rect', { ...shape, y: base - full + 1, height: Math.max(left - 3, 2), class: `pay-bar-left ${series}` }) : null);
    }),
    svg('line', { x1: '0', x2: '100%', y1: base, y2: base, class: 'pay-chart-base' }),
    entries.map((entry, index) => {
      const value = valueOf(entry);
      // 해마다는 모두, 달마다는 고른 달에만 값을 쓴다.
      if (!value || (entries.length === 12 && index !== picked)) return null;
      // 글자가 옆 달의 더 높은 막대와 겹치면 쓰지 않는다. 같은 값이 바로 위에 있다.
      const tallest = Math.max(...entries.slice(Math.max(index - 2, 0), index + 3).map((other) => valueOf(other) ?? 0));
      if (entries.length === 12 && ((tallest - value) / max) * height > 4) return null;
      const anchor = entries.length < 12 || (index > 0 && index < 11) ? 'middle' : index === 0 ? 'start' : 'end';
      return svg('text', { x: `${{ start: 0, middle: middle(index), end: 100 }[anchor]}%`, y: base - (value / max) * height - 6, 'text-anchor': anchor, class: 'pay-chart-value' }, textOf(value));
    }),
    entries.map((entry, index) => svg('text', { x: `${middle(index)}%`, y: base + 19, 'text-anchor': 'middle', class: index === picked ? 'picked' : '' }, labelOf(entry))));
  chart.addEventListener('click', (event) => {
    const { left, width: all } = chart.getBoundingClientRect();
    onPick(Math.min(entries.length - 1, Math.max(0, Math.floor(((event.clientX - left) / all) * entries.length))));
  });
  return chart;
}

export function createMeter({ load, actions }, { kindId, from = null }) {
  const element = h('div', { class: 'narrow meter' });
  const unit = meterUnit(kindId);
  let byYear = false;
  let view = 'all';
  let year = todayLocal().slice(0, 4);
  let isCompared = false; // 표에서 전년과 견주는지
  let picked = null; // 고른 막대의 key. 없으면 값이 있는 마지막 것이다.

  const choices = (label, options, current, onPick) => h('div', { class: 'choices', role: 'group', 'aria-label': label }, options.map(([value, text]) => button(text, () => {
    onPick(value);
    refresh();
    element.querySelector(`[aria-label="${label}"] [aria-pressed="true"]`)?.focus();
  }, { 'aria-pressed': String(value === current) })));

  /** 적은 지침이 있는 달이나 해를 고른다. */
  function showDate(date) {
    year = date.slice(0, 4);
    picked = byYear ? year : date.slice(0, 7);
  }

  function yearSteps(first, last) {
    const step = (direction, label, content) => button(content, () => {
      year = String(Number(year) + direction);
      picked = null;
      refresh();
      element.querySelector(`[aria-label="${label}"]:not(:disabled)`)?.focus();
    }, { 'aria-label': label, disabled: direction < 0 ? year <= first : year >= last });
    return h('div', { class: 'month-steps' }, step(-1, '이전 해', [icon('next', 'back'), '이전']), h('h2', { role: 'status' }, `${Number(year)}년`), step(1, '다음 해', ['다음', icon('next')]));
  }

  /** 쓴 양이 없는 까닭이나 언제부터 언제까지 쓴 것인지. */
  function usedNote({ used, from: start, to, last }, today) {
    if (used !== null) return `${formatDate(start, today)}부터 ${formatDate(to, today)}까지`;
    if (!last) return null;
    return last.isStart ? `계량기를 바꾸고 적은 지침 ${number(last.value)}` : `처음 적은 지침 ${number(last.value)}. 다음에 또 적으면 쓴 양이 나옵니다.`;
  }

  function sheet(entries, name, kind, today) {
    const index = entries.findIndex(({ key }) => key === name);
    const entry = entries[index];
    const when = byYear ? `${Number(name)}년` : `${Number(name.slice(5))}월`;
    const common = { height: view === 'all' ? 72 : 110, picked: index, labelOf: ({ key }) => (byYear ? key : String(Number(key.slice(5)))),
      onPick: (at) => { picked = entries[at].key; refresh(); } };
    // 그릴 값이 하나도 없으면 빈 그래프를 두지 않는다.
    const chart = (options) => (entries.some((one) => options.valueOf(one) > 0) ? barChart(entries, { ...common, ...options }) : null);
    const block = (title, value, note, picture) => h('div', { class: 'meter-block' }, h('div', { role: 'status' }, h('p', {}, title), value ? h('p', { class: 'pay-total' }, value) : null, note ? h('p', { class: 'hint' }, note) : null), picture);
    const hasReading = entries.some(({ last }) => last !== null);
    return h('section', { class: 'sheet pay-year', 'aria-label': `${when}의 값` },
      view === 'used' ? null : block(`${when} ${kind.name}`, entry.count === 0 ? '기록 없음' : entry.missing === entry.count ? '금액을 적지 않음' : formatMoney(money(entry)),
        [entry.left > 0 ? `납부할 금액 ${formatMoney(entry.left)} 포함` : null, entry.missing > 0 && entry.missing < entry.count ? `금액을 적지 않은 납부 ${entry.missing}건은 뺌` : null].filter(Boolean).join(' · '),
        chart({ series: MONEY, valueOf: money, leftOf: ({ left }) => left, textOf: shortMoney })),
      view === 'money' ? null : hasReading ? block(`${when}에 쓴 양`, entry.used === null ? '기록 없음' : `${number(entry.used)} ${unit}`, usedNote(entry, today), chart({ series: USED, valueOf: ({ used }) => used, textOf: number }))
        : block('쓴 양', null, `${byYear ? '' : `${Number(year)}년에 `}적은 지침이 없습니다. 지침을 적으면 쓴 양이 나옵니다.`, null));
  }

  /** 앞의 것은 접어 둔다. draw(몇 개)는 표 하나를 만든다. */
  const shortened = (rows, draw) => [h('div', { class: 'sheet-body' }, draw(rows.slice(0, SHOWN))),
    rows.length > SHOWN ? foldDetails(`그 앞의 ${rows.length - SHOWN}${byYear ? '년' : '개월'}`, h('div', { class: 'sheet-body' }, draw(rows.slice(SHOWN)))) : null];
  const nameOf = (key) => (byYear ? `${Number(key)}년` : `${Number(key.slice(5))}월`);

  function valueTable(entries, kind) {
    const hasReading = view !== 'money' && entries.some(({ last }) => last !== null);
    const columns = [
      view === 'used' ? null : [kind.name, (entry) => (entry.count === 0 ? '-' : amountText(entry, '-').replace(/원$/, ''))],
      hasReading ? ['쓴 양', ({ used }) => (used === null ? '-' : number(used))] : null,
      hasReading ? ['지침', ({ last }) => (last ? number(last.value) : '-')] : null,
    ].filter(Boolean);
    const filled = entries.filter((entry) => (view !== 'used' && entry.count > 0) || (view !== 'money' && entry.last !== null)).toReversed();
    if (filled.length === 0) return null;
    return shortened(filled, (some) => h('table', { class: 'measure-table' },
      h('thead', {}, h('tr', {}, h('td', {}), columns.map(([title]) => h('th', { scope: 'col' }, title)))),
      h('tbody', {}, some.map((entry) => h('tr', {}, h('th', { scope: 'row' }, nameOf(entry.key)), columns.map(([, text]) => h('td', {}, text(entry))))))));
  }

  /** "1~3월", "3월". 이어지지 않으면 "4개월". */
  const monthsText = (months) => (months.length === 1 ? `${months[0]}월` : months.at(-1) - months[0] === months.length - 1 ? `${months[0]}~${months.at(-1)}월` : `${months.length}개월`);

  function changeCell(change) {
    if (change === null) return h('td', {}, '-');
    if (change === 0) return h('td', {}, '같음');
    return h('td', { class: change > 0 ? 'change-more' : 'change-less' }, `${change > 0 ? '▲' : '▼'} ${number(Math.abs(change))}`);
  }

  /** 한 달(해)마다 가스비와 쓴 양을 한 줄씩 놓고, 고른 해와 전년과 증감을 견준다. 하나만 고르면 달마다 한 줄이다. */
  function compareTable(rows, kind) {
    const lines = [view === 'used' ? null : ['money', kind.name, MONEY], view === 'money' ? null : ['used', '쓴 양', USED]].filter(Boolean)
      .filter(([name]) => rows.some((row) => row[name].now !== null));
    const filled = rows.filter((row) => lines.some(([name]) => row[name].now !== null)).toReversed();
    if (filled.length === 0) return null;
    const isAll = view === 'all';
    const text = (value) => (value === null ? '-' : number(value));
    // 백만이 넘으면 칸이 모자라므로 두 줄로 나눈다.
    const isWide = filled.some((row) => lines.some(([name]) => Math.max(row[name].now ?? 0, row[name].before ?? 0) >= 1000000));
    const note = (row) => {
      const [first, ...others] = lines.filter(([name]) => row[name].months).map(([name, label]) => [label, monthsText(row[name].months)]);
      if (!first) return null;
      const isSame = others.length === lines.length - 1 && others.every(([, months]) => months === first[1]);
      return h('span', { class: 'compare-note' }, isSame ? `${first[1]}끼리` : [first, ...others].map(([label, months]) => `${label} ${months}끼리`).join(', '));
    };
    const cells = ({ now, before, change }) => [h('td', {}, text(now)), h('td', { class: 'is-before' }, text(before)), changeCell(change)];
    const draw = (some) => h('table', { class: `measure-table compare-table${isWide ? ' is-wide' : ''}` },
      h('thead', {}, h('tr', {}, h('td', {}), [byYear ? '그해' : `${Number(year)}년`, byYear ? '전년' : `${Number(year) - 1}년`, '증감'].map((title) => h('th', { scope: 'col' }, title)))),
      isAll ? some.map((row) => h('tbody', {}, h('tr', { class: 'compare-head' }, h('th', { scope: 'rowgroup', colspan: '4' }, h('span', { class: 'month-badge' }, nameOf(row.key)), ' ', note(row))),
        lines.map(([name, label, series]) => h('tr', {}, h('th', { scope: 'row' }, h('span', { class: `series-name ${series}` }, label)), cells(row[name])))))
        : h('tbody', {}, some.map((row) => h('tr', {}, h('th', { scope: 'row' }, nameOf(row.key), note(row) ? [h('br', {}), note(row)] : null), cells(row[lines[0][0]])))));
    const isEmpty = !filled.some((row) => lines.some(([name]) => row[name].change !== null));
    return [isEmpty ? h('p', { class: 'hint' }, `전년에 견줄 기록이 없습니다. 지난 ${particle(kind.name, '은', '는')} 납부 대상 관리의 지난 납부 넣기에서, 지난 지침은 지침 적기에서 넣을 수 있습니다.`) : null, ...shortened(filled, draw)];
  }

  function table(entries, compared, kind) {
    const content = isCompared ? compareTable(compared(), kind) : valueTable(entries, kind);
    if (!content) return null;
    return h('section', { class: 'group' }, h('h2', { class: 'section-title' }, byYear ? '해마다의 값' : '달마다의 값'),
      choices('표', [[false, '값만'], [true, '전년과 비교']], isCompared, (value) => { isCompared = value; }),
      h('div', { class: 'sheet' }, content));
  }

  /** 고치거나 지울 지침. 고른 해의 것만 보여준다. */
  function readingList(data, today) {
    const own = meterUsage(data, kindId).filter(({ reading }) => reading.date.startsWith(year)).toReversed();
    if (byYear || view === 'money' || own.length === 0) return null;
    return h('div', { class: 'sheet meter-readings' }, foldDetails(`적은 지침 ${own.length}건`, h('div', { class: 'fold-box' }, own.map(({ reading, used }) => button([
      h('span', { class: 'row-text' }, h('span', { class: 'pay-line' }, h('strong', {}, number(reading.value)), used === null ? null : h('span', { class: 'pay-amount' }, `${number(used)} ${unit}`)),
        h('span', { class: 'row-note' }, [formatDate(reading.date, today), reading.isStart ? '계량기를 바꿈' : null].filter(Boolean).join(' · '))),
      rowAction('수정')], () => actions.openReading(kindId, reading, showDate), { class: 'row' })))));
  }

  function content(data, kind, today) {
    const years = meterYears(data, kindId, today);
    const thisYear = today.slice(0, 4);
    const entries = byYear ? years.slice(-YEARS) : meterMonths(data, kindId, year, today);
    const hasValue = (entry) => (view !== 'used' && entry.paid > 0) || (view !== 'money' && entry.used !== null);
    const name = entries.find(({ key }) => key === picked)?.key ?? (entries.findLast(hasValue) ?? entries.findLast(({ last, count }) => last || count > 0) ?? entries.at(-1))?.key;
    return [
      h('div', { class: 'form-actions meter-write' }, button('지침 적기', () => actions.openReading(kindId, null, showDate), { class: 'primary wide' })),
      choices('기간', [[false, '달마다'], [true, '해마다']], byYear, (value) => { byYear = value; picked = null; }),
      choices('보기', [['all', '모두'], ['money', kind.name], ['used', '지침']], view, (value) => { view = value; }),
      byYear ? null : yearSteps(years[0]?.key ?? thisYear, thisYear),
      entries.length === 0 ? h('p', { class: 'none' }, '아직 적은 것이 없습니다.') : sheet(entries, name, kind, today),
      table(byYear ? years : entries, () => (byYear ? compareMeterYears(data, kindId, today) : compareMeterMonths(data, kindId, year, today)), kind),
      readingList(data, today),
      view === 'all' ? h('p', { class: 'hint' }, `고지서에는 보통 앞달에 쓴 양이 나옵니다. 그래서 같은 달이라도 ${particle(kind.name, '과', '와')} 쓴 양은 서로 다른 때의 것일 수 있습니다.`) : null,
      view !== 'used' && hasHiddenPayment(data, kindId) ? h('p', { class: 'hint' }, '이름을 숨긴 납부는 금액에 넣지 않았습니다.') : null,
    ].filter(Boolean);
  }

  function refresh() {
    const today = todayLocal();
    const result = load();
    const kind = result.ok ? findEntry(result.data.payKinds, kindId) : null;
    const head = [backTo(from === 'settings' ? '전체' : kind?.name ?? '지출', () => history.back()), pageHead(['card', 'payment'], kind ? meterTitle(kind) : '지침')];
    const body = !result.ok ? [storageProblem(result, actions)] : kind ? content(result.data, kind, today) : [h('p', { class: 'none' }, '납부 종류를 찾을 수 없습니다.')];
    element.replaceChildren(...head, ...body);
  }

  return { element, refresh };
}

/** 지침을 적거나 고친다. 답은 'saved', 'delete', 그만두면 null이다. */
export function askReading(kindId, reading, data, onSave) {
  const today = todayLocal();
  const unit = meterUnit(kindId);
  const fields = { value: createField('reading-value', `계량기의 숫자 (${unit})`, textInput({ inputmode: 'decimal' })), date: createField('reading-date', '본 날', dateInput(), 'calendar') };
  fields.value.control.value = reading ? String(reading.value) : '';
  fields.date.control.value = reading?.date ?? today;
  const start = h('input', { type: 'checkbox', id: 'reading-start', checked: reading?.isStart ?? false });
  const startHint = h('p', { class: 'hint' }, '이 숫자부터 새로 셉니다. 바꾸기 전에 쓴 양까지 넣으려면 헌 계량기의 마지막 숫자를 먼저 적으세요.');
  const startArea = h('div', { hidden: !start.checked }, h('label', { class: 'check' }, start, h('span', {}, '계량기를 바꿨어요')), startHint);
  const used = h('p', { class: 'hint', role: 'status' });
  const describe = (other) => readingText(other, today);
  function showUsed() {
    const { before } = readingsAround(data, kindId, { date: fields.date.control.value || today, isStart: start.checked }, reading?.id);
    const value = readMeterValue(fields.value.control.value);
    startHint.hidden = !start.checked;
    const amount = before && !start.checked && value !== null && value >= before.value ? ` · 이번에 쓴 양 ${number(Math.round((value - before.value) * 100) / 100)} ${unit}` : '';
    used.textContent = before ? `지난번 ${describe(before)}${amount}` : '처음 적는 지침입니다. 다음에 또 적으면 그 사이에 쓴 양이 나옵니다.';
  }
  for (const control of [fields.value.control, fields.date.control, start]) control.addEventListener('input', showUsed);
  fields.value.element.append(used);
  showUsed();
  return askForm(reading ? '지침 수정' : '지침 적기', reading ? '수정 저장' : '적기', {
    fields, onSave,
    parse: () => {
      const parsed = parseReading({ value: fields.value.control.value, date: fields.date.control.value, isStart: start.checked }, { data, kindId, exceptId: reading?.id ?? null, today, describe });
      if (parsed.isSmaller) startArea.hidden = false;
      return parsed;
    },
    extra: (close) => (reading ? button('삭제', () => close('delete'), { class: 'danger' }) : null),
  }, h('p', { class: 'hint' }, `${kindId === 'gas' ? '검은 숫자만 적으세요. ' : ''}고지서로 적을 때는 당월지침과 검침일을 적습니다.`), fields.value.element, startArea, fields.date.element);
}
