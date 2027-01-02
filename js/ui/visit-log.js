// 다녀온 내역: 병원 하나에 다녀온 날과 병원비를 기간을 골라 본다. 병원 관리와 한 해 의료비 정리에서 연다.

import { findEntry } from '../rules/catalog.js';
import { visitDate } from '../rules/clinics.js';
import { todayLocal } from '../rules/dates.js';
import { clinicLog, hasCost, visitCost } from '../rules/medical.js';
import { particle } from '../rules/words.js';
import { button, h } from './dom.js';
import { createField, monthInput } from './field.js';
import { formatDay, formatMoney, formatMonth, formatVisitCost, formatWeekday } from './format.js';
import { backTo, pageHead } from './heading.js';
import { icon } from './icon.js';
import { storageProblem } from './problem.js';
import { goTo, rowAction } from './row.js';

/** 병원 관리의 카드에서 여는 버튼. 다녀온 적이 없으면 두지 않는다. */
export function visitLogButton(data, clinic, actions) {
  const { visits } = clinicLog(data, clinic.id);
  if (visits.length === 0) return null;
  const element = goTo(`다녀온 내역 ${visits.length}번`, () => actions.visitLog(clinic.id));
  element.classList.add('card-more');
  element.setAttribute('aria-label', `${clinic.name} 다녀온 내역 ${visits.length}번`);
  return element;
}

const PARTS = { treatment: '진료비', medicine: '약값' };
const PERIODS = [['this', '올해'], ['last', '지난해'], ['all', '모두'], ['range', '기간']];
const yearBefore = (year) => String(Number(year) - 1).padStart(4, '0');

/** id는 { clinicId, from: 돌아갈 화면, year: 처음 보여줄 해나 null, picked, start, end, part: 보던 기간과 고른 것 }이다. */
export function createVisitLog({ load, actions }, id) {
  const { clinicId, from } = id;
  const clinic = load().data?.clinics && findEntry(load().data.clinics, clinicId);
  if (!clinic) return null;
  let { picked = null, start = '', end = '', part = null } = id; // part는 골라 보는 것: treatment 진료비, medicine 약값, null 모두
  const choices = h('div', { class: 'choices', role: 'group', 'aria-label': '기간' });
  const fields = { start: createField('log-start', '이 달부터', monthInput()), end: createField('log-end', '이 달까지', monthInput()) };
  const range = h('div', { class: 'field-pair', hidden: true }, fields.start.element, fields.end.element);
  const content = h('div');
  const element = h('div', { class: 'narrow visit-log' },
    backTo(from === 'medicalYear' ? '의료비 정리' : '병원 관리', from === 'medicalYear' ? () => history.back() : actions.clinics),
    pageHead(['hospital', 'visit'], '다녀온 내역', h('p', {}, clinic.name)),
    choices, range, content);

  const periodOf = (kind, today) => {
    const year = kind === 'last' ? yearBefore(today.slice(0, 4)) : today.slice(0, 4);
    if (kind === 'all') return {};
    return kind === 'range' ? { from: start, to: end } : { from: `${year}-01`, to: `${year}-12` };
  };

  // 처음에는 내역이 있는 가까운 때를 보여준다. 1월에 열어도 빈 화면이 나오지 않는다.
  function pickFirst(data, today) {
    const [thisYear, lastYear] = [today.slice(0, 4), yearBefore(today.slice(0, 4))];
    if (id.year && ![thisYear, lastYear].includes(id.year)) {
      [picked, start, end] = ['range', `${id.year}-01`, `${id.year}-12`];
      return;
    }
    if (id.year) picked = id.year === thisYear ? 'this' : 'last';
    else picked = ['this', 'last'].find((kind) => clinicLog(data, clinicId, periodOf(kind, today)).visits.length > 0) ?? 'all';
  }

  const keep = () => actions.keepVisitLog({ clinicId, from, year: null, picked, start, end, part });

  function choose(kind, data) {
    if (kind === 'range' && start === '' && end === '') {
      // 기간은 처음 다녀온 달부터 이번 달까지로 채워 둔다.
      const { visits } = clinicLog(data, clinicId);
      start = visits.length > 0 ? visitDate(visits.at(-1)).slice(0, 7) : todayLocal().slice(0, 7);
      end = todayLocal().slice(0, 7);
    }
    picked = kind;
    keep();
    refresh();
    choices.querySelector('[aria-pressed="true"]').focus();
  }

  for (const [key, field] of Object.entries(fields)) {
    field.control.addEventListener('change', () => {
      if (key === 'start') start = field.control.value;
      else end = field.control.value;
      keep();
      show();
    });
  }

  // 합계의 진료비나 약값을 누르면 그것을 적은 날만 그 금액으로 보여주고, 다시 누르면 모두 보여준다.
  function pickPart(kind) {
    part = kind;
    keep();
    show();
  }

  function partRow(kind, amount, count) {
    if (count === 0 && part !== kind) return h('p', { class: 'pay-line' }, h('span', {}, PARTS[kind]), h('strong', { class: 'pay-amount' }, formatMoney(amount)));
    const isPicked = part === kind;
    return button([h('span', {}, PARTS[kind], ' ', isPicked ? h('span', { class: 'row-edit' }, icon('check'), `${count}번만`) : rowAction(`${count}번`)), h('strong', { class: 'pay-amount' }, formatMoney(amount))], () => {
      pickPart(isPicked ? null : kind);
      content.querySelector(`[data-part="${kind}"]`)?.focus({ preventScroll: true });
    }, { class: 'pay-line log-part', 'data-part': kind, 'aria-pressed': String(isPicked) });
  }

  // 한쪽만 볼 때는 다른 금액과 헷갈리지 않게 그 금액과 낸 방법만 쓴다.
  const onlyPart = (visit) => (part === null ? visit : { ...visit, ...(part === 'treatment' ? { medicineCost: null, medicineMethod: null } : { treatmentCost: null, treatmentMethod: null }) });

  const visitLine = (visit) => button([h('span', { class: 'row-text' },
    h('span', { class: 'pay-line' }, h('strong', {}, `${formatDay(visitDate(visit))} (${formatWeekday(visitDate(visit))})`), hasCost(visit) ? h('strong', { class: 'pay-amount' }, formatMoney(visitCost(visit))) : null),
    visit.title ? h('span', { class: 'row-note' }, visit.title) : null,
    visit.advice ? h('span', { class: 'row-note' }, `들은 말: ${visit.advice}`) : null,
    h('span', { class: 'pay-line' }, h('span', { class: 'row-note' }, formatVisitCost(visit, { withMethod: true })), rowAction(hasCost(visit) ? '수정' : '병원비 적기')))],
  () => actions.edit(visit.id), { class: 'row' });

  function show() {
    const result = load();
    if (!result.ok) {
      content.replaceChildren(storageProblem(result, actions));
      return;
    }
    const today = todayLocal();
    const isWrong = picked === 'range' && start !== '' && end !== '' && start > end;
    fields.end.setError(isWrong ? '끝나는 달이 시작하는 달보다 빠릅니다.' : null);
    if (isWrong) {
      content.replaceChildren();
      return;
    }
    const { visits, total, treatment, medicine, missing } = clinicLog(result.data, clinicId, periodOf(picked, today));
    if (visits.length === 0) {
      content.replaceChildren(h('p', { class: 'none' }, '이 기간에 다녀온 기록이 없습니다.'), goTo('지난 방문 넣기', () => actions.pastVisits(clinicId)));
      return;
    }
    const withPart = (kind) => visits.filter((visit) => visit[`${kind}Cost`] !== null);
    const shown = (part === null ? visits : withPart(part)).map(onlyPart);
    const years = [...new Set(shown.map((visit) => visitDate(visit).slice(0, 4)))];
    const name = { this: `${Number(today.slice(0, 4))}년`, last: `${Number(today.slice(0, 4)) - 1}년`, all: `${formatMonth(visitDate(visits.at(-1)).slice(0, 7))}부터`, range: [start && `${formatMonth(start)}부터`, end && `${formatMonth(end)}까지`].filter(Boolean).join(' ') || '모두' }[picked];
    content.replaceChildren(...[
      h('section', { class: 'sheet pay-year', 'aria-label': '기간의 합계' },
        h('p', { role: 'status' }, `${name} ${visits.length}번 다녀왔습니다`), h('p', { class: 'pay-total' }, formatMoney(total)), 
        partRow('treatment', treatment, withPart('treatment').length), partRow('medicine', medicine, withPart('medicine').length),
        missing > 0 ? h('p', { class: 'hint' }, `금액을 적지 않은 방문 ${missing}건은 합계에 없습니다.`) : null),
      part === null ? null : h('div', { class: 'log-only' },
        h('p', { role: 'status' }, shown.length > 0 ? `${PARTS[part]}만 봅니다.` : `이 기간에 적은 ${particle(PARTS[part], '이', '가')} 없습니다.`,
          visits.length > shown.length ? ` 적지 않은 방문 ${visits.length - shown.length}건은 뺐습니다.` : null),
        button('모두 보기', () => {
          pickPart(null);
          content.querySelector('.log-part')?.focus({ preventScroll: true });
        })),
      ...years.map((year) => h('section', { class: 'group' },
        years.length > 1 ? h('h2', { class: 'section-title' }, `${Number(year)}년 ${shown.filter((visit) => visitDate(visit).startsWith(year)).length}번`) : null,
        h('div', { class: 'sheet' }, shown.filter((visit) => visitDate(visit).startsWith(year)).map(visitLine))))].filter(Boolean));
  }

  function refresh() {
    const result = load();
    if (result.ok) {
      if (picked === null) pickFirst(result.data, todayLocal());
      choices.replaceChildren(...PERIODS.map(([kind, label]) => button(label, () => choose(kind, result.data), { 'aria-pressed': String(kind === picked) })));
      range.hidden = picked !== 'range';
      fields.start.control.value = start;
      fields.end.control.value = end;
    }
    show();
  }

  return { element, refresh };
}
