// 지난 방문 넣기: 카드 내역에서 복사한 글을 붙여넣으면 날짜와 금액을 나눠 보여 주고, 고른 것을 한꺼번에 넣는다.
// 복사한 글은 버튼을 누를 때만 읽고 저장하지 않는다. 적은 것은 다른 화면을 보고 와도 넣을 때까지 남는다.

import { todayLocal } from '../rules/dates.js';
import { parsePastVisits, pastVisitState, readCardText } from '../rules/pastvisits.js';
import { button, h } from './dom.js';
import { dateInput, moneyInput } from './field.js';
import { formatDate, formatMoney, groupDigits } from './format.js';
import { backTo, pageHead } from './heading.js';
import { icon } from './icon.js';

const KINDS = [['clinic', '병원에 낸 돈'], ['pharmacy', '약국에 낸 돈']];
const SKIPPED = { saved: '이미 넣음', waiting: '예정인 방문 있음', alone: '이날 방문 없음', future: '오지 않은 날' };
const HINT = {
  clinic: '카드 앱에서 병원 이름으로 찾은 화면을 캡처하고, 갤러리에서 글자를 복사해 오세요.',
  pharmacy: '약국 이름으로 찾은 것을 복사해 오세요. 같은 날 방문의 약값으로 들어갑니다.',
};

/** clinic은 병원, loadData()는 지금 데이터, onSave(entries)는 저장 결과를 돌려준다. */
export function createPastVisits({ clinic, loadData, onSave, onCancel }) {
  // 줄은 { id, date, amount: 적은 글자, isOn, note, isManual }이다.
  const rows = { clinic: [], pharmacy: [] };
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
  const formError = h('p', { class: 'field-error', role: 'alert', hidden: true });
  const save = h('button', { type: 'submit', class: 'primary' });

  const today = () => todayLocal();
  // 해마다 제목을 두면 잘못 읽은 연도가 눈에 띈다. 직접 적는 줄은 날짜 칸에 연도가 있다.
  const yearOf = (row) => (!row ? null : row.isManual && !row.isDoubtful ? '직접 적은 것' : `${Number(row.date.slice(0, 4))}년`);
  const stateOf = (data, type, { date }) => {
    if (date === '') return 'new';
    const joined = rows.clinic.filter((row) => row.isOn && pastVisitState(data, clinic.id, 'clinic', row.date, today()) === 'new').map((row) => row.date);
    return pastVisitState(data, clinic.id, type, date, today(), joined);
  };
  const canTake = (state) => state === 'new' || state === 'fill';
  const picked = () => {
    const data = loadData();
    return KINDS.flatMap(([type]) => rows[type].filter((row) => row.isOn && canTake(stateOf(data, type, row))).map((row) => ({ ...row, kind: type })));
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
    const known = new Set(rows[kind].map(({ date }) => date));
    const fresh = found.rows.filter(({ date }) => !known.has(date));
    for (const { date, amount, isCancelled, count, readDate, isDoubtful } of fresh) {
      lastId += 1;
      rows[kind].push({ id: lastId, date, amount: groupDigits(amount ?? ''), isOn: !isCancelled && !isDoubtful, note: noteOf({ date, isCancelled, count, readDate, isDoubtful }), isManual: Boolean(isDoubtful), isDoubtful });
    }
    rows[kind].sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
    const mended = fresh.filter(({ readDate }) => readDate).length;
    const doubtful = fresh.filter(({ isDoubtful }) => isDoubtful).length;
    const repeated = found.rows.length - fresh.length;
    notice.textContent = [
      fresh.length > 0 ? `${fresh.length}일을 찾았습니다.` : '새로 찾은 날이 없습니다.',
      fresh.length > 0 && repeated > 0 ? `앞에서 찾은 ${repeated}일은 그대로 두었습니다.` : null,
      mended > 0 ? `연도를 잘못 읽은 ${mended}일을 고쳤습니다. 맞는지 보세요.` : null,
      doubtful > 0 ? `날짜를 확인할 것이 ${doubtful}일 있습니다.` : null,
      found.rows[0].amount === null ? '날짜와 금액의 짝을 맞추지 못했습니다. 금액을 적어 주세요.' : null,
      found.expected !== null && found.expected !== found.found ? `카드 내역은 ${found.expected}건인데 ${found.found}건을 찾았습니다. 빠진 것이 없는지 보세요.` : null,
    ].filter(Boolean).join(' ');
    text.value = '';
    isTyping = false;
    errors = {};
    render();
  }

  // 사진의 글자는 잘못 읽힐 수 있다. 고친 것과 믿기 어려운 것을 줄마다 알린다.
  const noteOf = ({ date, isCancelled, count, readDate, isDoubtful }) => [
    readDate ? `${Number(readDate.slice(0, 4))}년으로 읽혀 ${Number(date.slice(0, 4))}년으로 고쳤습니다.` : null,
    isDoubtful ? '다른 날짜와 차례가 맞지 않아 빼 두었습니다. 날짜를 고치면 넣습니다.' : null,
    isCancelled ? '취소가 섞여 있어 빼 두었습니다.' : null,
    count > 1 ? `같은 날 ${count}건을 더했습니다.` : null,
  ].filter(Boolean).join(' ') || null;

  function addLine() {
    lastId += 1;
    rows[kind].push({ id: lastId, date: '', amount: '', isOn: true, note: null, isManual: true });
    render();
    list.querySelector(`[data-row="${lastId}"] input[type="date"]`).focus();
  }

  function line(data, row) {
    const state = stateOf(data, kind, row);
    const name = row.date ? formatDate(row.date, today()) : '새 줄';
    const error = h('p', { class: 'field-error', id: `past-visit-${row.id}-error`, hidden: !errors[row.id] }, errors[row.id] ? `확인: ${Object.values(errors[row.id]).join(' ')}` : '');
    const check = h('input', { type: 'checkbox', onchange: () => { row.isOn = check.checked; delete errors[row.id]; render(); list.querySelector(`[data-row="${row.id}"] input[type="checkbox"]`)?.focus(); } });
    check.checked = row.isOn && canTake(state);
    check.disabled = !canTake(state);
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
        if (row.isDoubtful) Object.assign(row, { isDoubtful: false, isOn: true, note: null });
        delete errors[row.id];
        render();
      });
    }
    return h('li', { class: 'visit-line', 'data-row': row.id },
      day ? h('span', { class: 'field' }, day) : h('label', {}, check, h('span', {}, `${Number(row.date.slice(5, 7))}월 ${Number(row.date.slice(8))}일 `, h('span', { class: 'hint' }, name.slice(name.lastIndexOf('('))))),
      canTake(state) ? h('span', { class: 'field' }, money, h('span', { 'aria-hidden': 'true' }, '원')) : h('span', { class: 'hint visit-skip' }, SKIPPED[state]),
      day ? button('지우기', () => { rows[kind] = rows[kind].filter((other) => other !== row); render(); }, { 'aria-label': `${name} 지우기` }) : null,
      row.note || state === 'fill' && kind === 'clinic' ? h('p', { class: 'hint' }, [state === 'fill' && kind === 'clinic' ? '넣어 둔 방문에 금액만 채웁니다.' : null, row.note].filter(Boolean).join(' ')) : null,
      error);
  }

  function showTotal() {
    const chosen = picked();
    const total = chosen.reduce((sum, { amount }) => sum + Number(amount.replace(/\D/g, '')), 0);
    save.hidden = chosen.length === 0;
    save.textContent = `${new Set(chosen.map(({ id, date }) => date || id)).size}건 넣기${total > 0 ? ` · ${formatMoney(total)}` : ''}`;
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
    list.replaceChildren(...(own.length === 0 ? [] : [h('ul', { class: 'panel visit-lines' }, own.flatMap((row, index) => [yearOf(row) !== yearOf(own[index - 1]) ? h('li', { class: 'visit-year' }, yearOf(row)) : null, line(data, row)]))]));
    showTotal();
  }

  function submit(event) {
    event.preventDefault();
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
    const entries = KINDS.flatMap(([type]) => parsePastVisits(chosen.filter((row) => row.kind === type), today()).rows.map(({ date, amount }) => ({ kind: type, date, amount })));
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
      list,
      h('div', { class: 'past-more' }, button([icon('add'), '직접 한 줄 적기'], addLine)),
      formError,
      h('div', { class: 'form-actions' }, save)));

  return { element, render };
}
