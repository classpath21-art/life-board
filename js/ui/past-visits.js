// 지난 방문 넣기: 카드 내역에서 복사한 글을 붙여넣으면 날짜와 금액을 나눠 보여 주고, 고른 것을 한꺼번에 넣는다.
// 복사한 글은 버튼을 누를 때만 읽고 저장하지 않는다. 적은 것은 다른 화면을 보고 와도 넣을 때까지 남는다.

import { todayLocal } from '../rules/dates.js';
import { parsePastVisits, pastVisitState, readCardText, visitedElsewhere } from '../rules/pastvisits.js';
import { button, h } from './dom.js';
import { createChoiceField, dateInput, moneyInput } from './field.js';
import { COST_METHOD_CHOICES, formatDate, formatFullDate, formatMoney, groupDigits } from './format.js';
import { backTo, pageHead } from './heading.js';
import { icon } from './icon.js';

const KINDS = [['clinic', '병원에 낸 돈'], ['pharmacy', '약국에 낸 돈']];
const SKIPPED = { saved: '이미 넣음', waiting: '예정인 방문 있음', future: '오지 않은 날' };
const HINT = {
  clinic: '카드 앱, 카드 문자, 은행 내역에서 병원에 낸 것을 캡처하고, 갤러리에서 글자를 복사해 오세요.',
  pharmacy: '카드 앱, 카드 문자, 은행 내역에서 약국에 낸 것을 복사해 오세요. 같은 날 방문의 약값으로 들어갑니다.',
};

/** clinic은 병원, loadData()는 지금 데이터, onSave(entries)는 저장 결과를 돌려준다. */
export function createPastVisits({ clinic, loadData, onSave, onCancel }) {
  // 줄은 { id, date, amount: 적은 글자, isOn, note, isManual, suggested, isDoubtful, choices, isRow }이다. suggested나 isDoubtful, choices가 있으면 사용자가 정할 때까지 넣지 않는다.
  const rows = { clinic: [], pharmacy: [] };
  // 낸 방법은 줄마다 묻지 않고 한 번만 고른다. 카드 내역을 붙여넣는 곳이라 카드가 골라져 있다.
  const methods = { clinic: 'card', pharmacy: 'card' };
  let kind = 'clinic';
  let errors = {};
  let lastId = 0;
  let isTyping = false;

  const choices = h('div', { class: 'choices', role: 'group', 'aria-label': '넣을 돈' });
  const hint = h('p', { class: 'hint' });
  const privacy = h('p', { class: 'hint' }, '붙여넣은 글자는 저장하지 않습니다.');
  const notice = h('p', { class: 'past-notice', role: 'status' });
  const text = h('textarea', { rows: '4', autocomplete: 'off', 'aria-label': '복사한 글자' });
  const typing = h('div', { class: 'past-typing field' }, text, button('글자에서 찾기', () => take(text.value)));
  const paste = button([icon('note'), '복사한 글자 붙여넣기'], readClipboard);
  const list = h('div');
  const method = createChoiceField('past-method', '낸 방법', COST_METHOD_CHOICES, 'card', (value) => { methods[kind] = value; render(); });
  const formError = h('p', { class: 'field-error', role: 'alert', hidden: true });
  const save = h('button', { type: 'submit', class: 'primary' });

  const today = () => todayLocal();
  // 해마다 제목을 두면 잘못 읽은 연도가 눈에 띈다. 직접 적는 줄은 날짜 칸에 연도가 있다.
  const yearOf = (row) => (!row ? null : row.suggested ? `${Number(row.suggested.slice(0, 4))}년` : row.isManual && !row.isDoubtful ? '직접 적은 것' : `${Number(row.date.slice(0, 4))}년`);
  const stateOf = (data, type, { date, amount }) => {
    if (date === '') return 'new';
    const joined = rows.clinic.filter((row) => row.isOn && !row.isSkipped && !isAsking(row) && pastVisitState(data, clinic.id, 'clinic', row.date, today()) === 'new').map((row) => row.date);
    const state = pastVisitState(data, clinic.id, type, date, today(), { joined, amount: amount === '' ? null : Number(amount.replace(/\D/g, '')) });
    return state === 'mark' && methods[type] === '' ? 'saved' : state;
  };
  const isAsking = (row) => !row.isSkipped && Boolean(row.suggested || row.isDoubtful || row.choices);
  // 그날 방문이 없는 약값은 사용자가 체크해야 방문을 새로 만들어 넣는다.
  const canTake = (state, row) => ['new', 'fill', 'mark'].includes(state) || (state === 'alone' && row.makesVisit);
  const picked = () => {
    const data = loadData();
    return KINDS.flatMap(([type]) => rows[type].filter((row) => row.isOn && !row.isSkipped && !isAsking(row) && canTake(stateOf(data, type, row), row)).map((row) => ({ ...row, kind: type, state: stateOf(data, type, row) })));
  };

  async function readClipboard() {
    let copied = null;
    try {
      copied = await navigator.clipboard.readText();
    } catch {
      // 허용하지 않았거나 읽을 수 없는 브라우저이면 직접 붙여넣게 한다.
    }
    if (copied === null || copied.trim() === '') {
      isTyping = true;
      notice.textContent = copied === null ? '복사한 글자를 읽지 못했습니다. 아래 칸을 길게 눌러 붙여넣으세요.' : '복사한 글자가 없습니다. 카드 내역의 글자를 먼저 복사해 오세요.';
      render();
      return;
    }
    take(copied);
  }

  function take(copied) {
    const found = readCardText(copied, today());
    if (found.rows.length === 0) {
      notice.textContent = '날짜를 찾지 못했습니다. 카드 내역의 날짜와 금액이 모두 들어가게 복사했는지 확인하거나, 직접 적어 주세요.';
      render();
      return;
    }
    const known = new Set(rows[kind].flatMap(({ date, read }) => [date, read]));
    const keysOf = (row) => (row.noYear && row.suggested ? [row.suggested] : [row.date, row.suggested]);
    const fresh = found.rows.filter((row) => !keysOf(row).some((date) => date && known.has(date)));
    for (const { date, amount, isCancelled, count, suggested, isDoubtful, noYear, choices: amounts, isRow } of fresh) {
      lastId += 1;
      rows[kind].push({ id: lastId, date, amount: groupDigits(amount ?? ''), isOn: !isCancelled, note: noteOf({ isCancelled, isDoubtful }), isManual: Boolean(isDoubtful), isDoubtful, suggested, noYear, choices: amounts, isRow, read: noYear ? undefined : date });
    }
    const placeOf = (row) => row.suggested ?? row.date;
    rows[kind].sort((a, b) => (placeOf(a) === placeOf(b) ? 0 : placeOf(a) < placeOf(b) ? 1 : -1));
    const asked = fresh.filter(({ suggested, isDoubtful }) => suggested || isDoubtful).length;
    const many = fresh.filter((row) => row.choices).length;
    const repeated = found.rows.length - fresh.length;
    notice.textContent = [
      fresh.length > 0 ? `${fresh.length}일을 찾았습니다.` : '새로 찾은 날이 없습니다.',
      fresh.length > 0 && repeated > 0 ? `앞에서 찾은 ${repeated}일은 그대로 두었습니다.` : null,
      asked > 0 ? `${found.rows.some(({ noYear }) => noYear) ? '연도를 확인할' : '잘못 읽은 것 같은'} 날짜가 ${asked}일 있습니다. 아래에서 확인해 주세요.` : null,
      asked === 0 && fresh.some(({ noYear }) => noYear) ? '연도가 적혀 있지 않아 가장 가까운 지난날로 보았습니다.' : null,
      many > 0 ? `금액이 여럿이라 골라야 할 날이 ${many}일 있습니다.` : null,
      fresh.some((row) => row.amount === null && !row.choices) ? '금액을 확실히 알 수 없는 날은 비워 두었습니다. 금액을 적어 주세요.' : null,
      found.expected !== null && found.expected !== found.found ? `카드 내역은 ${found.expected}건인데 ${found.found}건을 찾았습니다. 빠진 것이 없는지 보세요.` : null,
    ].filter(Boolean).join(' ');
    text.value = '';
    isTyping = false;
    errors = {};
    render();
  }

  // 사진의 글자는 잘못 읽힐 수 있다. 앱이 고치지 않고 추천만 하며 사용자가 정한다.
  const noteOf = ({ isCancelled, isDoubtful }) => [
    isDoubtful ? '다른 날짜와 차례가 맞지 않습니다. 날짜를 고치거나 지워 주세요.' : null,
    isCancelled ? '취소가 섞여 있어 빼 두었습니다.' : null,
  ].filter(Boolean).join(' ') || null;

  function addLine() {
    lastId += 1;
    rows[kind].push({ id: lastId, date: '', amount: '', isOn: true, note: null, isManual: true });
    render();
    list.querySelector(`[data-row="${lastId}"] input[type="date"]`).focus();
  }

  const skipButton = (row) => button('이날은 빼기', () => {
    row.isSkipped = true;
    render();
    list.querySelector(`[data-row="${row.id}"] input`)?.focus();
  });

  // 묻는 줄을 답하지 않고 뺀 것. 다시 체크하면 다시 묻는다.
  function skippedLine(row) {
    const date = row.suggested ?? row.date;
    return h('li', { class: 'visit-line', 'data-row': row.id },
      h('label', {}, h('input', { type: 'checkbox', onchange: () => { row.isSkipped = false; render(); list.querySelector(`[data-row="${row.id}"] button`)?.focus(); } }),
        h('span', {}, `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일`)),
      h('span', { class: 'hint visit-skip' }, '뺐음'));
  }

  // 잘못 읽은 것 같은 날짜. 추천하는 날로 고칠지 읽은 그대로 둘지 묻는다.
  function question(row) {
    const yearOfDate = (date) => `${Number(date.slice(0, 4))}년`;
    // 연도가 없는 글에서는 같은 해로 추천한 줄을 한 번에 정한다.
    const same = row.noYear ? rows[kind].filter((other) => !other.isSkipped && other.noYear && other.suggested?.slice(0, 4) === row.suggested.slice(0, 4)) : [row];
    const settle = (choose, note) => {
      for (const one of same) Object.assign(one, { date: choose(one), suggested: undefined, note: [note, one.note].filter(Boolean).join(' ') || null });
      rows[kind].sort((a, b) => ((a.suggested ?? a.date) < (b.suggested ?? b.date) ? 1 : (a.suggested ?? a.date) > (b.suggested ?? b.date) ? -1 : 0));
      notice.textContent = '';
      render();
      list.querySelector(`[data-row="${row.id}"] input`)?.focus();
    };
    return h('li', { class: 'visit-line visit-question', 'data-row': row.id },
      row.noYear
        ? h('p', {}, h('strong', {}, `${Number(row.date.slice(5, 7))}월 ${Number(row.date.slice(8))}일은 몇 년인가요?`), ` 연도가 적혀 있지 않습니다. 놓인 차례를 보면 ${yearOfDate(row.suggested)} 같습니다.`, row.amount ? ` 금액은 ${row.amount}원입니다.` : null, same.length > 1 ? ` 고르면 같은 해로 보이는 ${same.length}일에 함께 씁니다.` : null)
        : h('p', {}, h('strong', {}, `${formatFullDate(row.date)}로 읽혔습니다.`), ` 다른 날짜를 보면 ${formatFullDate(row.suggested)} 같습니다.`, row.amount ? ` 금액은 ${row.amount}원입니다.` : null),
      h('div', { class: 'visit-answers' },
        button(`${yearOfDate(row.suggested)}${row.noYear ? '이에요' : '으로 고치기'}`, () => settle((one) => one.suggested, row.noYear ? null : `${yearOfDate(row.read)}으로 읽힌 것을 고쳤습니다.`), { class: 'complete' }),
        button(`${yearOfDate(row.date)}${row.noYear ? '이에요' : '이 맞아요'}`, () => settle((one) => one.date, null)),
        skipButton(row)));
  }

  // 금액이 여럿인 날. 앱이 더하거나 고르지 않는다. 은행 내역처럼 나란히 붙은 금액은 한 번 고르면 같은 자리를 다른 날에도 쓴다.
  function amountQuestion(row) {
    const same = row.isRow ? rows[kind].filter((other) => !other.isSkipped && other.isRow && other.choices?.length === row.choices.length) : [row];
    const settle = (choose) => {
      for (const one of same) Object.assign(one, { amount: groupDigits(choose(one.choices)), choices: undefined });
      notice.textContent = '';
      render();
      list.querySelector(`[data-row="${row.id}"] input`)?.focus();
    };
    const sum = (amounts) => amounts.reduce((total, amount) => total + amount, 0);
    const why = row.choices.length === 1 ? '다른 날에는 금액이 여럿인데 이날은 하나뿐입니다. 잔액이 아닌지 보세요.'
      : row.isRow ? '출금과 잔액이 함께 적힌 것일 수 있습니다.' : '같은 날 나누어 냈거나, 날짜 한 줄이 빠진 것일 수 있습니다.';
    return h('li', { class: 'visit-line visit-question', 'data-row': row.id },
      h('p', {}, h('strong', {}, `${formatDate(row.date, today())}에 낸 돈은 얼마인가요?`), ` ${why}`, same.length > 1 ? ` 고르면 ${same.length}일에 같은 자리의 금액을 씁니다.` : null),
      h('div', { class: 'visit-answers' },
        row.choices.map((amount, index) => button(formatMoney(amount), () => settle((amounts) => amounts[index]))),
        row.isRow ? null : button(`모두 더해 ${formatMoney(sum(row.choices))}`, () => settle(sum)),
        button('직접 적기', () => settle(() => '')), skipButton(row)));
  }

  const placesOf = (data, row) => visitedElsewhere(data, clinic.id, row.date).map(({ name }) => name);

  // 그날 이 병원 방문이 없는 약값. 설명은 한 번만 쓰고, 다른 병원에 다녀온 날은 그 병원을 줄에 알린다.
  function aloneBox(data) {
    const all = rows[kind].filter((row) => !row.isSkipped && !isAsking(row) && stateOf(data, kind, row) === 'alone');
    const alone = all.filter((row) => !row.makesVisit);
    const made = all.length - alone.length;
    const free = alone.filter((row) => placesOf(data, row).length === 0);
    if (all.length === 0) return null;
    return h('div', { class: 'panel visit-alone' },
      made > 0 ? h('p', {}, `${made}일은 다녀온 방문을 새로 만들고 약값을 적습니다.`) : null,
      alone.length > 0 ? h('p', {}, `${alone.length}일은 ${clinic.name}에 다녀온 기록이 없습니다. 다른 병원의 약값이면 그 병원에서 넣으세요.`) : null,
      free.length > 0 ? button(`${free.length}일은 방문을 새로 만들기`, () => {
        for (const row of free) Object.assign(row, { makesVisit: true, isOn: true });
        render();
        save.focus({ preventScroll: true });
      }) : null);
  }

  function line(data, row) {
    if (row.isSkipped) return skippedLine(row);
    if (row.suggested) return question(row);
    if (row.choices && !row.isDoubtful) return amountQuestion(row);
    const state = stateOf(data, kind, row);
    const name = row.date ? formatDate(row.date, today()) : '새 줄';
    const error = h('p', { class: 'field-error', id: `past-visit-${row.id}-error`, hidden: !errors[row.id] }, errors[row.id] ? `확인: ${Object.values(errors[row.id]).join(' ')}` : '');
    const check = h('input', { type: 'checkbox', onchange: () => { row.isOn = check.checked; row.makesVisit = state === 'alone' && check.checked; delete errors[row.id]; render(); list.querySelector(`[data-row="${row.id}"] input[type="checkbox"]`)?.focus(); } });
    check.checked = row.isOn && canTake(state, row);
    check.disabled = !canTake(state, row) && state !== 'alone';
    const money = moneyInput();
    money.value = row.amount;
    money.setAttribute('aria-label', `${name} ${kind === 'clinic' ? '진료비' : '약값'}`);
    money.setAttribute('aria-describedby', error.id);
    money.setAttribute('enterkeyhint', 'done');
    if (errors[row.id]?.amount) money.setAttribute('aria-invalid', 'true');
    money.addEventListener('input', () => { row.amount = money.value; delete errors[row.id]; money.removeAttribute('aria-invalid'); error.hidden = true; showTotal(); });
    const day = row.isManual ? dateInput() : null;
    if (day) {
      day.value = row.date;
      day.max = today();
      day.setAttribute('aria-label', '다녀온 날');
      if (errors[row.id]?.date) day.setAttribute('aria-invalid', 'true');
      day.addEventListener('change', () => {
        row.date = day.value;
        if (row.isDoubtful) Object.assign(row, { isDoubtful: false, note: null });
        delete errors[row.id];
        render();
      });
    }
    return h('li', { class: 'visit-line', 'data-row': row.id },
      day ? h('span', { class: 'field' }, day) : h('label', {}, check, h('span', {}, `${Number(row.date.slice(5, 7))}월 ${Number(row.date.slice(8))}일 `, h('span', { class: 'hint' }, name.slice(name.lastIndexOf('('))))),
      state === 'mark' ? h('span', { class: 'hint visit-skip' }, '낸 방법만 더함') : canTake(state, row) ? h('span', { class: 'field' }, money, h('span', { 'aria-hidden': 'true' }, '원')) : h('span', { class: 'hint visit-skip' }, state === 'alone' ? (row.amount ? `${row.amount}원` : '') : SKIPPED[state]),
      day ? button('지우기', () => { rows[kind] = rows[kind].filter((other) => other !== row); render(); }, { 'aria-label': `${name} 지우기` }) : null,
      row.note || state === 'fill' && kind === 'clinic' ? h('p', { class: 'hint' }, [state === 'fill' && kind === 'clinic' ? '넣어 둔 방문에 금액만 채웁니다.' : null, row.note].filter(Boolean).join(' ')) : null,
      state === 'alone' && placesOf(data, row).length > 0 ? h('p', { class: 'hint' }, `이날은 ${placesOf(data, row).join(', ')}에 다녀왔습니다.`) : null,
      error);
  }

  function showTotal() {
    const chosen = picked();
    const total = chosen.filter(({ state }) => state !== 'mark').reduce((sum, { amount }) => sum + Number(amount.replace(/\D/g, '')), 0);
    save.hidden = chosen.length === 0 && !waiting();
    save.textContent = chosen.length === 0 ? '넣기' : `${new Set(chosen.map(({ id, date }) => date || id)).size}건 넣기${total > 0 ? ` · ${formatMoney(total)}` : ''}`;
    formError.hidden = true;
  }

  function render() {
    const data = loadData();
    const own = rows[kind];
    choices.replaceChildren(...KINDS.map(([type, label]) => button(`${label}${rows[type].length > 0 ? ` ${rows[type].length}` : ''}`, () => { kind = type; notice.textContent = ''; render(); choices.querySelector('[aria-pressed="true"]').focus(); }, { 'aria-pressed': String(type === kind) })));
    hint.textContent = HINT[kind];
    typing.hidden = !isTyping;
    privacy.hidden = own.length > 0;
    notice.hidden = notice.textContent === '';
    paste.classList.toggle('primary', picked().length === 0);
    method.element.hidden = own.length === 0;
    method.control.value = methods[kind];
    list.replaceChildren(...(own.length === 0 ? [] : [aloneBox(data) ?? '', h('ul', { class: 'panel visit-lines' }, own.flatMap((row, index) => [yearOf(row) !== yearOf(own[index - 1]) ? h('li', { class: 'visit-year' }, yearOf(row)) : null, line(data, row)]))]));
    showTotal();
  }

  const waiting = () => KINDS.map(([type]) => ({ type, row: rows[type].find(isAsking) })).find(({ row }) => row);

  function submit(event) {
    event.preventDefault();
    // 정하지 않은 날짜를 말없이 빼지 않는다.
    const left = waiting();
    if (left) {
      kind = left.type;
      render();
      formError.textContent = '테두리가 있는 줄을 먼저 정해 주세요.';
      formError.hidden = false;
      list.querySelector(`[data-row="${left.row.id}"] :is(button, input)`).focus();
      return;
    }
    const chosen = picked();
    errors = {};
    for (const [type] of KINDS) {
      const parsed = parsePastVisits(chosen.filter((row) => row.kind === type), today());
      if (!parsed.ok) Object.assign(errors, parsed.errors);
    }
    if (Object.keys(errors).length > 0) {
      const wrong = chosen.find(({ id }) => errors[id]);
      kind = wrong.kind;
      render();
      list.querySelector('[aria-invalid]')?.focus();
      return;
    }
    const entries = KINDS.flatMap(([type]) => parsePastVisits(chosen.filter((row) => row.kind === type), today()).rows.map(({ id, date, amount }) => ({ kind: type, date, amount, method: methods[type] || null, makesVisit: Boolean(chosen.find((row) => row.id === id).makesVisit) })));
    const result = onSave(entries);
    if (result.ok) return;
    render();
    formError.textContent = `${result.error.message} 입력한 내용은 남아 있습니다.`;
    formError.hidden = false;
  }

  const element = h('div', { class: 'narrow' },
    backTo('병원 관리', onCancel),
    pageHead(['hospital', 'visit'], '지난 방문 넣기', h('p', {}, clinic.name)),
    h('form', { novalidate: true, onsubmit: submit },
      choices,
      h('div', { class: 'panel past-paste' }, hint, paste, typing, notice, privacy),
      method.element,
      list,
      h('div', { class: 'past-more' }, button([icon('add'), '직접 한 줄 적기'], addLine)),
      formError,
      h('div', { class: 'form-actions' }, save)));

  return { element, render };
}
