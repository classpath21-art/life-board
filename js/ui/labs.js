// 혈압·혈당·검사 화면의 검사 수치: 항목마다의 최근 결과와 흐름, 결과지 적기, 살펴볼 항목 고르기, 결과지의 범위 적기.

import { findEntry } from '../rules/catalog.js';
import { todayLocal } from '../rules/dates.js';
import { newId } from '../rules/items.js';
import { LAB_GROUPS, customTests, labChange, labSeries, labTestNames, likelyClinic, parseLab, parseLabRange, parseLabTest, plotLab, shownTests } from '../rules/labs.js';
import { open } from './dialogs.js';
import { button, h, svg } from './dom.js';
import { createField, dateInput, showErrors, textInput } from './field.js';
import { createFoldState, foldDetails } from './fold.js';
import { formatDate, formatFullDate } from './format.js';
import { askForm } from './measure-form.js';
import { rowAction } from './row.js';

const SHOWN = 5; // 항목마다 바로 보여줄 결과의 수. 나머지는 접어 둔다.
const [WIDTH_START, WIDTH_PART, TOP, HEIGHT] = [3, 94, 10, 84];

const decimalInput = () => textInput({ inputmode: 'decimal' });
/** "3.5~5.5", "6.5까지", "60부터" */
const rangeText = ({ min, max }) => (min === null ? `${max}까지` : max === null ? `${min}부터` : `${min}~${max}`);
const nameWithUnit = ({ name, unit }) => (unit ? `${name} (${unit})` : name);

function placeText(lab, data) {
  const clinic = findEntry(data.clinics, lab.clinicId);
  return clinic ? (clinic.sensitive ? '병원 (이름 숨김)' : clinic.name) : null;
}

function changeText([latest, before]) {
  if (!before) return '처음 적음';
  const change = labChange(latest.value, before.value);
  return change === 0 ? '지난번과 같음' : `지난번 ${before.value}보다 ${change > 0 ? '▲' : '▼'} ${Math.abs(change)}`;
}

/** 결과지의 범위를 회색 띠로 깔고 결과를 날짜의 간격대로 놓는다. 숫자는 아래의 목록에도 글자로 있다. */
function chart(test, series) {
  const { points, band } = plotLab(series, test.range);
  const x = (part) => `${WIDTH_START + part * WIDTH_PART}%`;
  const y = (part) => TOP + (1 - part) * HEIGHT;
  const edge = (part, value) => (value === null ? null : [
    svg('line', { x1: 0, x2: '100%', y1: y(part), y2: y(part), class: 'measure-edge' }), svg('text', { x: -8, y: y(part) + 5, 'text-anchor': 'end' }, String(value))]);
  const month = (date) => formatFullDate(date).split(' ').slice(0, 2).join(' ');
  return svg('svg', { class: 'measure-chart series-0 has-dates', role: 'img', 'aria-label': `${test.name}의 흐름${test.range ? `. 결과지의 범위 ${rangeText(test.range)}` : ''}` },
    band ? [svg('rect', { x: 0, width: '100%', y: y(band.max), height: y(band.min) - y(band.max), class: 'measure-band' }), edge(band.max, test.range.max), edge(band.min, test.range.min)].flat() : null,
    points.slice(1).map((point, index) => svg('line', { x1: x(points[index].x), y1: y(points[index].y), x2: x(point.x), y2: y(point.y), class: 'measure-line' })),
    points.map((point) => svg('circle', { cx: x(point.x), cy: y(point.y), r: 5, class: 'measure-point' })),
    svg('text', { x: 0, y: TOP + HEIGHT + 26, 'text-anchor': 'start' }, month(series.at(-1).lab.date)),
    svg('text', { x: '100%', y: TOP + HEIGHT + 26, 'text-anchor': 'end' }, month(series[0].lab.date)));
}

/** 화면마다 한 번 만든다. content(data, today)가 검사 수치의 내용을 돌려준다. */
export function createLabs(actions) {
  const folds = createFoldState();

  function testFold(test, data, today) {
    const series = labSeries(data, test.id);
    const [latest] = series;
    const line = (value) => h('span', { class: 'pay-line' }, h('strong', {}, test.name), value);
    if (!latest) return h('div', { class: 'entry-box' }, h('span', { class: 'row-text' }, line(null), h('span', { class: 'row-note' }, '아직 적은 것이 없습니다.')));
    const row = ({ lab, value }) => button([h('span', { class: 'row-text' }, h('strong', {}, String(value)),
      h('span', { class: 'row-note' }, [formatDate(lab.date, today), placeText(lab, data)].filter(Boolean).join(' · '))), rowAction('수정')], () => actions.openLab(lab), { class: 'row' });
    return folds.fold(`lab-${test.id}`,
      h('span', { class: 'row-text' }, line(h('strong', { class: 'pay-amount' }, String(latest.value), test.unit ? [' ', h('span', { class: 'fold-count' }, test.unit)] : null)),
        h('span', { class: 'row-note' }, [formatDate(latest.lab.date, today), placeText(latest.lab, data)].filter(Boolean).join(' · ')), h('span', { class: 'row-note' }, changeText(series))),
      [series.length > 1 ? chart(test, series) : null,
        h('div', { class: 'fold-box' }, series.slice(0, SHOWN).map(row), series.length > SHOWN ? foldDetails(`그 앞의 결과 ${series.length - SHOWN}번`, ...series.slice(SHOWN).map(row)) : null,
          button([h('span', { class: 'row-text' }, h('span', {}, '결과지의 범위'), h('strong', {}, test.range ? rangeText(test.range) : '적지 않음')), rowAction(test.range ? '고치기' : '적기')], () => actions.openLabRange(test), { class: 'row' }))]);
  }

  return {
    content(data, today) {
      const tests = shownTests(data);
      return [
        h('div', { class: 'form-actions' }, button('검사 결과 적기', () => actions.openLab(), { class: 'primary wide' })),
        tests.length === 0 ? h('p', { class: 'none' }, '병원 결과지에서 살펴보는 항목만 골라 적어 두면 지난번과 견주어 볼 수 있습니다.') : h('div', { class: 'sheet lab-list' }, tests.map((test) => testFold(test, data, today))),
        tests.length === 0 ? null : button('살펴볼 항목 고르기', actions.chooseLabTests, { class: 'lab-choose' }),
        h('p', { class: 'hint' }, '앱은 높다거나 낮다고 알리지 않습니다. 결과의 뜻은 의사에게 물어보세요.'),
      ].filter(Boolean);
    },
  };
}

/**
 * 결과지 한 장을 적거나 고친다. draft는 항목을 고르러 다녀왔을 때 쓰던 글자이다.
 * 답은 'saved', 'delete', { draft }(항목을 고르려는 것), 그만두면 null이다.
 */
export function askLab(lab, data, draft, onSave) {
  const today = todayLocal();
  // 고칠 때는 지금 살펴보지 않는 항목이라도 이 결과지에 적었으면 함께 보여준다.
  const tests = data.labTests.filter(({ id, isShown }) => isShown || (lab && Object.hasOwn(lab.values, id)));
  const clinic = findEntry(data.clinics, lab?.clinicId) ? lab.clinicId : null;
  const fields = {
    date: createField('lab-date', '검사한 날', dateInput(), 'calendar'),
    clinicId: createField('lab-clinic', '병원 (선택)', h('select', {}, h('option', { value: '' }, '적지 않음'), data.clinics.map(({ id, name }) => h('option', { value: id }, name))), 'hospital'),
    ...Object.fromEntries(tests.map((test) => [test.id, createField(`lab-${test.id}`, nameWithUnit(test), decimalInput())])),
  };
  const values = draft ?? { date: lab?.date ?? today, clinicId: (lab ? clinic : likelyClinic(data, today)) ?? '', ...lab?.values };
  for (const [name, field] of Object.entries(fields)) field.control.value = values[name] ?? '';
  for (const test of tests) {
    const before = labSeries(data, test.id).find((entry) => entry.lab.id !== lab?.id && (!lab || entry.lab.date <= lab.date));
    if (before) fields[test.id].element.append(h('p', { class: 'hint' }, `지난번 ${before.value}`));
  }
  const read = () => Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, field.control.value]));
  return askForm(lab ? '검사 결과 수정' : '검사 결과 적기', lab ? '수정 저장' : '적기', {
    fields, onSave, parse: () => parseLab(read(), tests, today),
    extra: (close) => (lab ? button('삭제', () => close('delete'), { class: 'danger' }) : button('살펴볼 항목 고르기', () => close({ draft: read() }))),
  }, fields.date.element, fields.clinicId.element, h('p', { class: 'hint lab-guide' }, '결과지에 있는 것만 적고 나머지는 비워 두세요.'), tests.map(({ id }) => fields[id].element));
}

/** 살펴볼 항목을 고른다. onSave(고른 id들, 새로 더한 항목). 저장하면 'saved', 그만두면 null이다. */
export function askLabTests(data, onSave) {
  const added = [];
  const boxes = new Map();
  const error = h('p', { class: 'field-error', role: 'alert', hidden: true });
  const line = (test, checked) => {
    const box = h('input', { type: 'checkbox', checked });
    boxes.set(test.id, box);
    return h('label', { class: 'check' }, box, h('span', {}, test.name));
  };
  const isShown = ({ id }) => data.labTests.some((test) => test.id === id && test.isShown);
  const own = h('div', {}, customTests(data).map((test) => line(test, test.isShown)));
  const fields = { name: createField('lab-test-name', '검사 이름', textInput()), unit: createField('lab-test-unit', '단위 (선택)', textInput({ placeholder: '예: mg/dL' })) };
  const area = h('div', { class: 'lab-new', hidden: true }, fields.name.element, fields.unit.element, button('목록에 넣기', add));
  function add() {
    const parsed = parseLabTest({ name: fields.name.control.value, unit: fields.unit.control.value }, [...labTestNames(data), ...added.map(({ name }) => name)]);
    showErrors(fields, parsed.ok ? {} : parsed.errors);
    if (!parsed.ok) return;
    const test = { id: newId(), ...parsed.fields };
    added.push(test);
    own.append(line(test, true));
    for (const field of Object.values(fields)) field.control.value = '';
    area.hidden = true;
    opener.hidden = false;
    boxes.get(test.id).focus();
  }
  const opener = button('목록에 없는 검사 추가', () => {
    area.hidden = false;
    opener.hidden = true;
    fields.name.control.focus();
  }, { class: 'lab-choose' });
  return open('살펴볼 항목', (close) => h('form', { class: 'lab-tests', novalidate: true, onsubmit: (event) => {
    event.preventDefault();
    if (!area.hidden && fields.name.control.value.trim() !== '') {
      add(); // 적어 두고 넣기를 누르지 않은 것도 함께 넣는다.
      if (!area.hidden) return;
    }
    const picked = [...boxes].filter(([, box]) => box.checked).map(([id]) => id);
    const result = onSave(picked, added);
    if (result.ok) close('saved');
    else {
      error.textContent = result.error.message;
      error.hidden = false;
    }
  } },
  h('p', { class: 'hint' }, '결과지에서 살펴보는 것만 고르세요. 빼도 적어 둔 결과는 남습니다.'),
  LAB_GROUPS.map(({ title, tests }, index) => h('div', { role: 'group', 'aria-label': title }, h('p', { class: 'group-label' }, title), tests.map((test) => line(test, isShown(test))), index === LAB_GROUPS.length - 1 ? own : null)),
  opener, area, error, h('div', { class: 'form-actions' }, h('button', { type: 'submit', class: 'primary wide' }, '정하기'))), { hasClose: true });
}

/** 결과지에 적힌 범위를 적는다. 저장하면 'saved', 그만두면 null이다. */
export function askLabRange(test, onSave) {
  const fields = { min: createField('lab-min', '부터 (선택)', decimalInput()), max: createField('lab-max', '까지 (선택)', decimalInput()) };
  for (const [name, field] of Object.entries(fields)) field.control.value = test.range?.[name] ?? '';
  return askForm(`${test.name}의 범위`, '저장', {
    fields, onSave, parse: () => parseLabRange({ min: fields.min.control.value, max: fields.max.control.value }),
  }, h('p', { class: 'hint' }, `결과지의 참고치나 의사가 알려 준 범위를 적으면 그래프에 회색 띠로 나옵니다. 병원마다 조금씩 다를 수 있습니다. 둘 다 비우면 띠를 그리지 않습니다.${test.unit ? ` 단위는 ${test.unit}입니다.` : ''}`),
  h('div', { class: 'field-pair' }, fields.min.element, fields.max.element));
}
