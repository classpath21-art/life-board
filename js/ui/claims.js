// 실손보험 청구 화면: 청구할 것을 골라 청구한 것으로 적고, 들어온 보험금을 적는다. 보험회사로 보내는 것은 없다.

import { claimGroups, parseClaimForm, parseReceiptForm } from '../rules/claims.js';
import { visitDate } from '../rules/clinics.js';
import { todayLocal } from '../rules/dates.js';
import { medicalTotal, visitCost } from '../rules/medical.js';
import { isHidden, itemTitle } from '../rules/names.js';
import { open } from './dialogs.js';
import { button, h } from './dom.js';
import { createField, dateInput, moneyInput, showErrors } from './field.js';
import { createFoldState, foldGroup } from './fold.js';
import { formatDate, formatMoney, formatVisitCost, groupDigits } from './format.js';
import { backTo, pageHead } from './heading.js';
import { ASK_LABEL, completeButton } from './kind.js';
import { storageProblem } from './problem.js';
import { showToast } from './toast.js';

const line = (left, right) => h('span', { class: 'pay-line' }, h('strong', {}, left), right ? h('strong', { class: 'pay-amount' }, right) : null);
const note = (text) => h('span', { class: 'row-note' }, text);

export function createClaims({ load, actions }) {
  const element = h('div', { class: 'narrow claims' });
  const folds = createFoldState();
  const picked = new Set(); // 고른 방문의 id
  let names = null; // 병원 이름을 찾을 데이터

  const clinicName = (visit) => (isHidden(visit, names) ? '병원 (이름 숨김)' : itemTitle(visit, names));
  const visitLines = (visit, today) => h('span', { class: 'row-text' },
    line(clinicName(visit), formatMoney(visitCost(visit))), note(formatDate(visitDate(visit), today)), note(formatVisitCost(visit)));
  /** 청구 하나에 든 방문들. */
  const contents = ({ visits, missing }, today) => [
    ...visits.map((visit) => h('p', { class: 'row-note' }, `${clinicName(visit)} ${formatDate(visitDate(visit), today)}`)),
    missing > 0 ? h('p', { class: 'row-note' }, `지운 방문 ${missing}건은 금액에서 뺐습니다.`) : null,
  ];

  function todoGroup(todo, today) {
    const ask = button('', () => usePicked(actions.claimVisits), { class: 'primary wide' });
    const boxes = todo.map((visit) => h('input', { type: 'checkbox', checked: picked.has(visit.id), onchange: ({ target }) => {
      if (target.checked) picked.add(visit.id);
      else picked.delete(visit.id);
      update();
    } }));
    const all = h('input', { type: 'checkbox', onchange: () => {
      for (const [index, box] of boxes.entries()) {
        box.checked = all.checked;
        if (all.checked) picked.add(todo[index].id);
        else picked.delete(todo[index].id);
      }
      update();
    } });
    function update() {
      ask.textContent = picked.size > 0 ? `고른 ${picked.size}건 ${ASK_LABEL.claim}` : ASK_LABEL.claim;
      all.checked = picked.size === todo.length;
    }
    function usePicked(action) {
      if (picked.size === 0) showToast('방문을 먼저 골라 주세요.');
      else action(todo.filter(({ id }) => picked.has(id)));
    }
    update();
    return h('section', { class: 'group' }, h('h2', { class: 'section-title' }, `청구할 것 ${todo.length}건 · ${formatMoney(medicalTotal(todo))}`),
      h('div', { class: 'sheet' },
        todo.length > 1 ? h('label', { class: 'check' }, all, h('span', {}, '모두 고르기')) : null,
        todo.map((visit, index) => h('label', { class: 'check' }, boxes[index], visitLines(visit, today)))),
      h('div', { class: 'form-actions' }, ask, button('목록에서 빼기', () => usePicked(actions.dropVisits), { class: 'wide' })));
  }

  const waitingGroup = (waiting, today) => h('section', { class: 'group' }, h('h2', { class: 'section-title' }, `입금 기다리는 것 ${waiting.length}건`),
    h('div', { class: 'sheet' }, waiting.map((entry) => h('div', { class: 'entry-box' },
      h('p', {}, line(`${formatDate(entry.claim.claimedDate, today)} 청구`, formatMoney(entry.total))), contents(entry, today),
      h('div', { class: 'entry-actions' }, completeButton(ASK_LABEL.pension, () => actions.openClaim(entry), { 'aria-label': `${formatDate(entry.claim.claimedDate, today)} 청구 ${ASK_LABEL.pension}` }))))));

  const doneGroup = (done, received, today) => foldGroup(folds, 'done', {
    picture: 'check', tone: 'payment', title: '입금 완료', count: `${done.length}건`,
    line: received === null ? '받은 금액을 적은 것이 올해 없음' : `${today.slice(0, 4)}년에 받은 보험금 ${formatMoney(received)}`,
  }, h('div', { class: 'fold-box' }, done.map((entry) => {
    const { claim, total } = entry;
    return h('div', { class: 'entry-box' },
      h('p', {}, line(`${formatDate(claim.receivedDate, today)} 입금`, claim.amount === null ? '금액 안 적음' : formatMoney(claim.amount))),
      h('p', { class: 'row-note' }, `${formatDate(claim.claimedDate, today)} 청구 · 병원비 ${formatMoney(total)}`), contents(entry, today),
      h('div', { class: 'entry-actions' }, button('수정', () => actions.openClaim(entry), { 'aria-label': `${formatDate(claim.receivedDate, today)} 입금 수정` })));
  })));

  const droppedGroup = (dropped, today) => foldGroup(folds, 'dropped', {
    picture: 'list', tone: 'payment', title: '목록에서 뺀 것', count: `${dropped.length}건`, line: '다시 넣을 수 있음',
  }, h('div', { class: 'fold-box' }, dropped.map(({ claim, visit }) => h('div', { class: 'entry-box' }, visitLines(visit, today),
    h('div', { class: 'entry-actions' }, button('다시 넣기', () => actions.returnVisit(claim.id), { 'aria-label': `${clinicName(visit)} ${formatDate(visitDate(visit), today)} 다시 넣기` }))))));

  function refresh() {
    const today = todayLocal();
    const head = [backTo('의료비', () => history.back()), pageHead(['card', 'payment'], '실손보험 청구')];
    const result = load();
    if (!result.ok) {
      element.replaceChildren(...head, storageProblem(result, actions));
      return;
    }
    names = result.data;
    const { todo, waiting, done, dropped, received } = claimGroups(names, today);
    for (const id of picked) if (!todo.some((visit) => visit.id === id)) picked.delete(id);
    element.replaceChildren(...head, ...[
      todo.length > 0 ? todoGroup(todo, today) : h('p', { class: 'none' }, '청구할 것이 없습니다. 방문에 병원비를 적으면 여기에 나옵니다.'),
      waiting.length > 0 ? waitingGroup(waiting, today) : null,
      done.length > 0 ? doneGroup(done, received, today) : null,
      dropped.length > 0 ? droppedGroup(dropped, today) : null,
      h('p', { class: 'hint' }, '실제 청구는 보험회사 앱이나 실손24에서 합니다. 여기에는 했는지만 적습니다. 다녀온 지 3년이 지난 방문은 청구할 것에 나오지 않습니다.'),
    ].filter(Boolean));
  }

  return { element, refresh };
}

/** 적는 창의 틀. parse()가 맞으면 onSave(fields)를 부르고 'saved'로 닫는다. others(close)는 아래에 둘 다른 버튼이다. */
function ask(title, about, fields, parse, onSave, label, others = () => []) {
  const formError = h('p', { class: 'field-error', role: 'alert', hidden: true });
  return open(title, (close) => h('form', {
    novalidate: true,
    onsubmit: (event) => {
      event.preventDefault();
      formError.hidden = true;
      const parsed = parse(Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, field.control.value])));
      showErrors(fields, parsed.ok ? {} : parsed.errors);
      if (!parsed.ok) return;
      const result = onSave(parsed.fields);
      if (result.ok) {
        close('saved');
        return;
      }
      formError.textContent = `${result.error.message} 입력한 내용은 남아 있습니다.`;
      formError.hidden = false;
    },
  }, h('p', {}, about), Object.values(fields).map((field) => field.element), formError,
  h('div', { class: 'form-actions' }, h('button', { type: 'submit', class: 'primary wide' }, label), others(close))), { hasClose: true });
}

/** 고른 방문을 청구한 날을 받는다. 저장하면 'saved', 그만두면 null이다. */
export function askClaim(visits, onSave) {
  const today = todayLocal();
  const claimedDate = createField('claim-date', '청구한 날', dateInput(), 'calendar');
  claimedDate.control.value = today;
  const latest = visits.map(visitDate).reduce((a, b) => (a > b ? a : b));
  return ask('보험금 청구', `방문 ${visits.length}건 · 병원비 ${formatMoney(medicalTotal(visits))}`, { claimedDate },
    (values) => parseClaimForm(values, latest, today), onSave, '청구 완료로 기록');
}

/** 받은 날과 금액을 받거나 고친다. 'saved', 'cancel'(청구나 입금 취소)이나 null을 돌려준다. */
export function askReceipt({ claim, visits, total }, onSave) {
  const today = todayLocal();
  const isDone = claim.receivedDate !== null;
  const fields = {
    receivedDate: createField('claim-received', '받은 날', dateInput(), 'calendar'),
    amount: createField('claim-amount', '받은 금액 (원, 선택)', moneyInput(), 'card'),
  };
  fields.receivedDate.control.value = claim.receivedDate ?? today;
  fields.amount.control.value = groupDigits(claim.amount ?? '');
  fields.amount.element.append(h('p', { class: 'hint' }, '받지 못했으면 0을 적으세요.'));
  return ask('보험금 입금', `${formatDate(claim.claimedDate, today)} 청구 · 방문 ${visits.length}건 · 병원비 ${formatMoney(total)}`, fields,
    (values) => parseReceiptForm(values, claim.claimedDate, today), onSave, isDone ? '수정 저장' : '입금 완료로 기록',
    (close) => [button(isDone ? '입금 완료 취소' : '청구 취소', () => close('cancel'))]);
}
