// 실손보험 청구 화면: 청구할 것을 골라 청구한 것으로 적고, 들어온 보험금을 적는다. 보험회사로 보내는 것은 없다.

import { CLAIM_PARTS, claimGroups, entriesTotal, parseClaimForm, parseReceiptForm, partTotal, pickPart } from '../rules/claims.js';
import { visitDate } from '../rules/clinics.js';
import { todayLocal } from '../rules/dates.js';
import { isHidden, itemTitle } from '../rules/names.js';
import { particle } from '../rules/words.js';
import { open } from './dialogs.js';
import { button, h } from './dom.js';
import { createChoiceField, createField, dateInput, moneyInput, showErrors } from './field.js';
import { createFoldState, foldDetails, foldGroup } from './fold.js';
import { formatDate, formatMoney, groupDigits } from './format.js';
import { backTo, pageHead } from './heading.js';
import { ASK_LABEL, completeButton } from './kind.js';
import { storageProblem } from './problem.js';
import { showToast } from './toast.js';

const SHOWN = 5; // 이보다 많으면 앞의 것은 접어, 아래의 버튼이 멀어지지 않게 한다.

const line = (left, right) => h('span', { class: 'pay-line' }, h('strong', {}, left), right ? h('strong', { class: 'pay-amount' }, right) : null);
const PART_LABEL = { treatment: '진료비', medicine: '약값' };
const partsText = (parts) => parts.map((part) => PART_LABEL[part]).join('와 ');
/** 그 방문의 진료비와 약값 가운데 무엇이 들었는지. 하나만 적은 방문은 빠뜨린 것이 없는지 알 수 있게 진료비만이라고 쓴다. 먼저 청구했거나 뺀 것은 뒤에 알린다. */
const costText = ({ parts, handled = [] }) => [
  `${partsText(parts)}${parts.length === 1 && handled.length === 0 ? '만' : ''}`,
  ...handled.map(({ part, isClaimed }) => `${particle(PART_LABEL[part], '은', '는')} ${isClaimed ? '청구함' : '목록에서 뺌'}`),
].join(' · ');
const note = (text) => h('span', { class: 'row-note' }, text);

/** from은 연 화면이 의료비가 아닐 때 그 화면의 이름이다. */
export function createClaims({ load, actions }, from = null) {
  const element = h('div', { class: 'narrow claims' });
  const folds = createFoldState();
  const picked = new Set(); // 고른 것의 keyOf. 일부만 청구하면 남은 것은 다른 것이 되어 고르지 않은 모습으로 나온다.
  const keyOf = ({ visit, parts }) => [visit.id, ...parts].join(' ');
  let names = null; // 병원 이름을 찾을 데이터

  const clinicName = (visit) => (isHidden(visit, names) ? '병원 (이름 숨김)' : itemTitle(visit, names));
  const visitLines = (entry, today) => h('span', { class: 'row-text' },
    line(clinicName(entry.visit), formatMoney(entry.total)), note(`${formatDate(visitDate(entry.visit), today)} · ${costText(entry)}`));
  /** 청구 하나에 든 방문들. */
  const contents = ({ entries, missing }, today) => [
    ...entries.map(({ visit, parts, isPart }) => h('p', { class: 'row-note' }, `${clinicName(visit)} ${formatDate(visitDate(visit), today)}${isPart ? ` · ${partsText(parts)}` : ''}`)),
    missing > 0 ? h('p', { class: 'row-note' }, `지운 방문 ${missing}건은 금액에서 뺐습니다.`) : null,
  ];

  function todoGroup(todo, today) {
    const ask = button('', () => usePicked(actions.claimVisits), { class: 'primary wide' });
    const boxes = todo.map((entry) => h('input', { type: 'checkbox', checked: picked.has(keyOf(entry)), onchange: ({ target }) => {
      if (target.checked) picked.add(keyOf(entry));
      else picked.delete(keyOf(entry));
      update();
    } }));
    const all = h('input', { type: 'checkbox', onchange: () => {
      for (const [index, box] of boxes.entries()) {
        box.checked = all.checked;
        if (all.checked) picked.add(keyOf(todo[index]));
        else picked.delete(keyOf(todo[index]));
      }
      update();
    } });
    function update() {
      ask.textContent = picked.size > 0 ? `고른 ${picked.size}건 ${ASK_LABEL.claim}` : ASK_LABEL.claim;
      all.checked = picked.size === todo.length;
    }
    function usePicked(action) {
      if (picked.size === 0) showToast('방문을 먼저 골라 주세요.');
      else action(todo.filter((entry) => picked.has(keyOf(entry))));
    }
    update();
    const rows = todo.map((entry, index) => h('label', { class: 'check' }, boxes[index], visitLines(entry, today)));
    return h('section', { class: 'group' }, h('h2', { class: 'section-title' }, `청구할 것 ${todo.length}건 · ${formatMoney(entriesTotal(todo))}`),
      h('div', { class: 'sheet' },
        todo.length > 1 ? h('label', { class: 'check' }, all, h('span', {}, `모두 고르기 (${todo.length}건)`)) : null,
        rows.slice(0, SHOWN), rows.length > SHOWN ? foldDetails(`그 앞의 방문 ${rows.length - SHOWN}건`, ...rows.slice(SHOWN)) : null),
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
  }, h('div', { class: 'fold-box' }, dropped.map(({ claim, visit, ...entry }) => h('div', { class: 'entry-box' }, visitLines({ visit, ...entry }, today),
    h('div', { class: 'entry-actions' }, button('다시 넣기', () => actions.returnVisit(claim.id), { 'aria-label': `${clinicName(visit)} ${formatDate(visitDate(visit), today)} 다시 넣기` }))))));

  function refresh() {
    const today = todayLocal();
    const head = [backTo(from === 'settings' ? '전체' : '의료비', () => history.back()), pageHead(['card', 'payment'], '실손보험 청구')];
    const result = load();
    if (!result.ok) {
      element.replaceChildren(...head, storageProblem(result, actions));
      return;
    }
    names = result.data;
    const { todo, waiting, done, dropped, received } = claimGroups(names, today);
    for (const key of picked) if (!todo.some((entry) => keyOf(entry) === key)) picked.delete(key);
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

/**
 * 고른 것 가운데 무엇을 언제 청구했는지 받는다. 진료비와 약값이 모두 있을 때만 나누어 고르게 한다.
 * onSave({ claimedDate, entries })의 entries는 청구한 것만 남긴 것이다. 저장하면 'saved', 그만두면 null이다.
 */
export function askClaim(entries, onSave) {
  const today = todayLocal();
  const claimedDate = createField('claim-date', '청구한 날', dateInput(), 'calendar');
  claimedDate.control.value = today;
  const kinds = CLAIM_PARTS.filter((part) => partTotal(entries, part) > 0);
  const part = createChoiceField('claim-part', '무엇을 청구했나요?', [['all', '모두'], ...CLAIM_PARTS.map((name) => [name, `${PART_LABEL[name]}만`])]);
  part.control.value = 'all';
  const about = [`방문 ${entries.length}건`, ...kinds.map((name) => `${PART_LABEL[name]} ${formatMoney(partTotal(entries, name))}`)].join(' · ');
  return ask('보험금 청구', about, { ...(kinds.length > 1 && { part }), claimedDate }, (values) => {
    const chosen = pickPart(entries, values.part ?? 'all');
    const latest = chosen.map(({ visit }) => visitDate(visit)).reduce((a, b) => (a > b ? a : b));
    const parsed = parseClaimForm(values, latest, today);
    return parsed.ok ? { ok: true, fields: { ...parsed.fields, entries: chosen } } : parsed;
  }, onSave, '청구 완료로 기록');
}

/** 받은 날과 금액을 받거나 고친다. 'saved', 'cancel'(청구나 입금 취소)이나 null을 돌려준다. */
export function askReceipt({ claim, entries, total }, onSave) {
  const today = todayLocal();
  const isDone = claim.receivedDate !== null;
  const fields = {
    receivedDate: createField('claim-received', '받은 날', dateInput(), 'calendar'),
    amount: createField('claim-amount', '받은 금액 (원, 선택)', moneyInput(), 'card'),
  };
  fields.receivedDate.control.value = claim.receivedDate ?? today;
  fields.amount.control.value = groupDigits(claim.amount ?? '');
  fields.amount.element.append(h('p', { class: 'hint' }, '받지 못했으면 0을 적으세요.'));
  return ask('보험금 입금', `${formatDate(claim.claimedDate, today)} 청구 · 방문 ${entries.length}건 · 병원비 ${formatMoney(total)}`, fields,
    (values) => parseReceiptForm(values, claim.claimedDate, today), onSave, isDone ? '수정 저장' : '입금 완료로 기록',
    (close) => [button(isDone ? '입금 완료 취소' : '청구 취소', () => close('cancel'))]);
}
