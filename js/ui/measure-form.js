// 혈압·혈당의 창: 적기와 고치기, 평균 낼 기록 고르기, 참고 범위, 의사가 알려 준 범위 적기.

import { timeLocal, todayLocal } from '../rules/dates.js';
import { AVERAGE_PLACES, BASE_RANGES, RANGE_SOURCE_LINE, parseMeasure, parseRanges, rangeOf } from '../rules/measures.js';
import { open } from './dialogs.js';
import { button, h } from './dom.js';
import { createChoiceField, createField, dateInput, numberInput, showErrors, timeInput } from './field.js';
import { formatDate } from './format.js';
import { AVERAGE_LABEL, KIND_LABEL, PLACE_LABEL, TIMING_LABEL, rangeText } from './measures.js';
import { createMoreFields } from './more-fields.js';
import { voiceFill } from './voice-fill.js';

/** parse()는 { ok, fields }나 { ok: false, errors }이다. 저장하면 'saved', extra(close)의 버튼은 저마다의 답을 준다. */
export function askForm(title, label, { fields, parse, onSave, extra = () => null, onWrong = () => {} }, ...content) {
  const formError = h('p', { class: 'field-error', role: 'alert', hidden: true });
  return open(title, (close) => h('form', { novalidate: true, onsubmit: (event) => {
    event.preventDefault();
    formError.hidden = true;
    const parsed = parse();
    if (!parsed.ok) onWrong(parsed.errors);
    showErrors(fields, parsed.ok ? {} : parsed.errors);
    if (!parsed.ok) return;
    const result = onSave(parsed.fields);
    if (result.ok) {
      close('saved');
      return;
    }
    formError.textContent = `${result.error.message} 입력한 내용은 남아 있습니다.`;
    formError.hidden = false;
  } }, content, formError, h('div', { class: 'form-actions' }, h('button', { type: 'submit', class: 'primary wide' }, label), extra(close))), { hasClose: true });
}

/** 답은 'saved', 'delete', 그만두면 null이다. */
export function askMeasure(kind, entry, onSave) {
  const isPressure = kind === 'pressure';
  const values = entry ?? { date: todayLocal(), time: timeLocal(), place: 'home', timing: 'before', high: '', low: '', value: '', pulse: null, memo: '' };
  const fields = {
    ...(isPressure
      ? { high: createField('measure-high', '위 혈압 (수축기)', numberInput()), low: createField('measure-low', '아래 혈압 (이완기)', numberInput()) }
      : { value: createField('measure-value', '혈당 (mg/dL)', numberInput()), timing: createChoiceField('measure-timing', '잰 때', Object.entries(TIMING_LABEL)) }),
    place: createChoiceField('measure-place', '잰 곳', Object.entries(PLACE_LABEL)),
    date: createField('measure-date', '잰 날', dateInput(), 'calendar'),
    time: createField('measure-time', '시간 (선택)', timeInput(), 'clock'),
    ...(isPressure ? { pulse: createField('measure-pulse', '맥박 (선택)', numberInput()) } : {}),
    memo: createField('measure-memo', '메모 (선택)', h('textarea', { rows: '1', class: 'short' }), 'note'),
  };
  for (const [name, field] of Object.entries(fields)) field.control.value = values[name] ?? '';
  const more = createMoreFields('measure-more', isPressure ? '맥박, 메모' : '메모', isPressure ? { pulse: fields.pulse, memo: fields.memo } : { memo: fields.memo });
  return askForm(`${KIND_LABEL[kind]} ${entry ? '수정' : '적기'}`, entry ? '수정 저장' : '적기', {
    fields, onSave,
    parse: () => parseMeasure(kind, { ...Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, field.control.value])), timeIncomplete: fields.time.control.validity.badInput }, todayLocal()),
    onWrong: (errors) => { if (errors.pulse) more.open(); },
    extra: (close) => (entry ? button('삭제', () => close('delete'), { class: 'danger' }) : null),
  },
  voiceFill(kind, fields, { next: entry ? '수정 저장' : '적기', more: { names: ['pulse', 'memo'], open: more.open } }),
  isPressure ? h('div', { class: 'field-pair' }, fields.high.element, fields.low.element) : [fields.value.element, fields.timing.element],
  fields.place.element, h('div', { class: 'measure-when' }, fields.date.element, fields.time.element), more.element);
}

const PLACE_NOTE = { home: '처음에는 이것으로 정해져 있습니다', clinic: '병원에서 적은 것만 냅니다', all: '집과 병원을 합칩니다' };

/** 고른 값. 그만두면 null이다. */
export const askMeasurePlace = (current) => open('평균 낼 기록', (close) => h('div', { class: 'choices theme-choices letter-faces', role: 'group', 'aria-label': '평균 낼 기록' },
  AVERAGE_PLACES.map((place) => button([h('span', { class: 'letter-choice' }, h('span', {}, AVERAGE_LABEL[place]), h('small', {}, PLACE_NOTE[place]))], () => close(place), { 'aria-pressed': String(place === current) }))), { hasClose: true });

/** 다녀온 병원 가운데 비교할 기준을 고른다. 고른 병원의 id, 그만두면 null이다. */
export const askVisitClinic = (visited, current, today) => open('어느 병원의 방문인가요?', (close) => h('div', { class: 'choices theme-choices letter-faces', role: 'group', 'aria-label': '기준 병원' },
  visited.map(({ clinic, date }) => button([h('span', { class: 'letter-choice' }, h('span', {}, clinic.name), h('small', {}, `지난 방문 ${formatDate(date, today)}`))], () => close(clinic.id), { 'aria-pressed': String(clinic.id === current) }))), { hasClose: true });

const RANGE_NAMES = { pressure: [['high', '위 혈압'], ['low', '아래 혈압']], sugar: [['before', '먹기 전'], ['after', '먹고 2시간 뒤']] };

/** 'edit'이면 의사가 알려 준 범위를 적으려는 것이다. */
export function showRanges(kind, data) {
  const line = (title, text) => h('p', { class: 'pay-line' }, h('span', {}, title), h('strong', { class: 'pay-amount' }, text));
  const own = RANGE_NAMES[kind].filter(([name]) => rangeOf(data, name).isOwn);
  return open('참고 범위', (close) => h('div', { class: 'measure-ranges', tabindex: '-1', autofocus: true },
    own.length > 0 ? [h('p', { class: 'group-label' }, `의사가 알려 준 ${KIND_LABEL[kind]} 범위`), own.map(([name, title]) => line(title, rangeText(rangeOf(data, name))))] : null,
    h('p', {}, '아래는 일반 성인의 범위입니다. 약을 먹거나 병이 있으면 목표가 사람마다 다르니 의사가 알려 준 것을 따르세요.'),
    h('p', { class: 'group-label' }, '혈압 (mmHg)'),
    line('일반 성인', `${rangeText(BASE_RANGES.high)} / ${rangeText(BASE_RANGES.low)}`),
    line('집에서 잴 때 높다고 보는 기준', '135 / 85 이상'),
    h('p', { class: 'hint' }, '120과 80보다 낮으면 정상혈압, 90이나 60보다 낮으면 저혈압이라고 합니다.'),
    h('p', { class: 'group-label' }, '혈당 (mg/dL)'),
    line('일반 성인, 먹기 전', rangeText(BASE_RANGES.before)),
    line('일반 성인, 먹고 2시간 뒤', rangeText(BASE_RANGES.after)),
    line('당뇨병이 있을 때, 먹기 전', '80~130'),
    line('당뇨병이 있을 때, 먹고 2시간 뒤', '180 미만'),
    h('p', { class: 'hint' }, `출처: ${RANGE_SOURCE_LINE}`),
    h('div', { class: 'form-actions' }, button(own.length > 0 ? '의사가 알려 준 범위 고치기' : '의사가 알려 준 범위 적기', () => close('edit'), { class: 'wide' }))), { hasClose: true });
}

/** 답은 'saved', 그만두면 null이다. */
export function askOwnRanges(kind, data, onSave) {
  const fields = {};
  const rows = RANGE_NAMES[kind].map(([name, title]) => {
    const own = data.measureRanges[name];
    fields[`${name}Min`] = createField(`range-${name}-min`, '부터 (선택)', numberInput());
    fields[`${name}Max`] = createField(`range-${name}-max`, '까지', numberInput());
    fields[`${name}Min`].control.value = own?.min ?? '';
    fields[`${name}Max`].control.value = own?.max ?? '';
    return h('div', { role: 'group', 'aria-label': title }, h('p', { class: 'group-label' }, title), h('div', { class: 'field-pair' }, fields[`${name}Min`].element, fields[`${name}Max`].element));
  });
  return askForm('의사가 알려 준 범위', '저장', {
    fields, onSave, parse: () => parseRanges(kind, Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, field.control.value]))),
  }, h('p', { class: 'hint' }, `${KIND_LABEL[kind]}의 그래프에 이 범위를 띠로 보여 줍니다. 비워 두면 일반 성인의 범위를 씁니다.`), rows);
}
