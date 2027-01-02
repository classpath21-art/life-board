// 한 해 의료비 정리 화면: 병원별, 달마다, 다녀온 날마다의 진료비와 약값을 보여주고 표 파일로 저장한다.

import { visitDate } from '../rules/clinics.js';
import { addMonths, todayLocal } from '../rules/dates.js';
import { medicalYear, visitCost } from '../rules/medical.js';
import { isHidden, itemTitle } from '../rules/names.js';
import { button, h } from './dom.js';
import { createFoldState, foldGroup } from './fold.js';
import { COST_METHOD_LABEL, formatDate, formatMoney, formatVisitCost } from './format.js';
import { backTo, pageHead } from './heading.js';
import { icon } from './icon.js';
import { storageProblem } from './problem.js';
import { rowAction } from './row.js';

const HIDDEN = '병원 (이름 숨김)';

const folds = createFoldState(); // 금액을 적으러 다녀와도 펼친 것이 남게 화면 밖에 둔다.

/** start는 처음 보여줄 해('YYYY'), from은 의료비가 아닌 화면에서 열었을 때 그 화면의 이름이다. */
export function createMedicalYear({ load, actions }, { year: start, from = null }) {
  const element = h('div', { class: 'narrow medical-year' });
  let year = start;

  const line = (name, amount) => h('span', { class: 'pay-line' }, h('strong', {}, name), h('strong', { class: 'pay-amount' }, amount));
  const note = (text) => h('span', { class: 'row-note' }, text);
  const costs = ({ treatment, medicine }) => [treatment > 0 ? `진료비 ${formatMoney(treatment)}` : null, medicine > 0 ? `약값 ${formatMoney(medicine)}` : null].filter(Boolean).join(' · ');
  /** 이름, 다녀온 횟수, 합계와 그 아래의 진료비와 약값. */
  const costRow = (name, entry) => h('div', { class: 'entry-box' }, h('span', { class: 'row-text' },
    line([name, ' ', h('span', { class: 'fold-count' }, `${entry.visits.length}번`)], formatMoney(entry.total)), costs(entry) ? note(costs(entry)) : null));
  // 병원을 누르면 그 병원에 이 해에 다녀온 내역을 연다. 이름을 숨긴 것은 여러 병원일 수 있어 열지 않는다.
  const clinicRow = (entry) => (entry.clinic ? h('button', { type: 'button', class: 'row', onclick: () => actions.visitLog(entry.clinic.id, year) },
    h('span', { class: 'row-text' }, line([entry.clinic.name, ' ', rowAction(`${entry.visits.length}번`)], formatMoney(entry.total)), costs(entry) ? note(costs(entry)) : null)) : costRow(HIDDEN, entry));
  const rows = (...content) => h('div', { class: 'fold-box' }, ...content);

  function yearSteps(today) {
    const step = (direction, content) => {
      const target = addMonths(`${year}-01-01`, direction * 12)?.slice(0, 4) ?? null;
      const label = `${direction < 0 ? '이전' : '다음'} 해`;
      return button(content, () => {
        year = target;
        actions.keepMedicalYear(year, from);
        refresh();
        element.querySelector(`[aria-label="${label}"]:not(:disabled)`)?.focus();
      }, { 'aria-label': label, disabled: target === null || target > today.slice(0, 4) });
    };
    return h('div', { class: 'month-steps' }, step(-1, [icon('next', 'back'), '이전']), h('h2', { role: 'status' }, `${Number(year)}년`), step(1, ['다음', icon('next')]));
  }

  function content(data, today) {
    const summary = medicalYear(data, year);
    const { total, treatment, medicine, visits, clinics, months, methods, missing, received } = summary;
    const nameOf = (visit) => (isHidden(visit, data) ? HIDDEN : itemTitle(visit, data));
    const fact = (label, amount) => h('p', { class: 'pay-line' }, h('span', {}, label), h('strong', { class: 'pay-amount' }, formatMoney(amount)));
    return [
      h('section', { class: 'sheet pay-year', 'aria-label': '한 해 합계' },
        h('p', {}, '낸 의료비'), h('p', { class: 'pay-total' }, formatMoney(total)), fact('진료비', treatment), fact('약값', medicine),
        received === null ? null : fact('이 해에 받은 보험금', received)),
      clinics.length > 0 ? foldGroup(folds, 'clinics', { picture: 'hospital', tone: 'visit', title: '병원별', count: `${clinics.length}곳`, line: '많이 낸 순서', startsOpen: true },
        rows(clinics.map(clinicRow))) : h('p', { class: 'none' }, '이 해에 적은 병원비가 없습니다.'),
      months.length > 0 ? foldGroup(folds, 'months', { picture: 'calendar', tone: 'visit', title: '달마다', count: `${months.length}개월`, line: '병원비를 낸 달' },
        rows(months.map((entry) => costRow(`${Number(entry.month.slice(5))}월`, entry)))) : null,
      methods.length > 0 ? foldGroup(folds, 'methods', { picture: 'card', tone: 'visit', title: '낸 방법별', count: `${methods.filter(({ method }) => method).length}가지`, line: '카드, 현금, 계좌이체' },
        rows(methods.map(({ method, total: sum }) => h('div', { class: 'entry-box' }, h('span', { class: 'row-text' }, line(COST_METHOD_LABEL[method] ?? '적지 않음', formatMoney(sum))))))) : null,
      visits.length > 0 ? foldGroup(folds, 'visits', { picture: 'list', tone: 'visit', title: '다녀온 날마다', count: `${visits.length}건`, line: '영수증과 견줄 때' },
        rows(visits.map((visit) => h('div', { class: 'entry-box' }, h('span', { class: 'row-text' },
          line(formatDate(visitDate(visit), today), formatMoney(visitCost(visit))), note(nameOf(visit)), note(formatVisitCost(visit, { withMethod: true }))))))) : null,
      missing.length > 0 ? foldGroup(folds, 'missing', { picture: 'note', tone: 'visit', title: '금액을 적지 않은 방문', count: `${missing.length}건`, line: '합계에 들어 있지 않음' },
        rows(missing.map((visit) => h('button', { type: 'button', class: 'row', onclick: () => actions.edit(visit.id) },
          h('span', { class: 'row-text' }, h('strong', {}, nameOf(visit)), h('span', { class: 'pay-line' }, note(formatDate(visitDate(visit), today)), rowAction('병원비 적기'))))))) : null,
      visits.length > 0 ? button([icon('save'), h('span', {}, '표 파일로 저장')], () => actions.saveMedicalYear(year), { class: 'save-table' }) : null,
      h('p', { class: 'hint' }, `다녀온 날이 ${Number(year)}년인 방문을 셉니다. 약값은 처방받은 병원에 함께 적으므로 약국 이름으로 된 자료와는 묶음이 다를 수 있습니다.`),
      received === null ? null : h('p', { class: 'hint' }, '받은 보험금은 이 해에 들어온 것이라 앞선 해의 병원비에 대한 것도 있을 수 있습니다. 낸 의료비에서 빼지 않았습니다.'),
    ];
  }

  function refresh() {
    const today = todayLocal();
    const head = [backTo(from === 'settings' ? '전체' : '의료비', () => history.back()), pageHead(['hospital', 'visit'], '한 해 의료비 정리')];
    const result = load();
    element.replaceChildren(...head, ...(result.ok ? [yearSteps(today), ...content(result.data, today).filter(Boolean)] : [storageProblem(result, actions)]));
  }

  return { element, refresh };
}
