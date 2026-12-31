// 말로 등록. 음성을 글자로 바꾸는 일은 휴대폰 키보드의 마이크가 한다. 설정에서 구글 음성 인식을 골랐으면 listen.js로 바로 듣는다. 앱은 글자에서 값을 찾아 칸에 넣기만 하고, 글자는 저장하지 않는다.

import { findEntry } from '../rules/catalog.js';
import { todayLocal } from '../rules/dates.js';
import { isYearlyKind } from '../rules/life.js';
import { readSpeech } from '../rules/speech.js';
import { particle } from '../rules/words.js';
import { button, h, labeled } from './dom.js';
import { createField } from './field.js';
import { DUE_LABEL, TYPE_LABEL, formatFullDate, formatMoney, formatRepeat, formatTime } from './format.js';
import { icon } from './icon.js';
import { kindIcon } from './kind.js';
import { canListen, cancelListening, listen } from './listen.js';
import { foldToggle } from './fold.js';

const EXAMPLES = ['다음 주 화요일 오후 2시 예시의원', '관리비 10만 원 25일까지', '어머니 생일 3월 9일'];

/**
 * 말한 글자를 종류에 맞는 값으로 나눈다. values는 칸에 넣을 값, found는 찾은 것의 [이름, 내용],
 * missing은 꼭 필요한데 못 찾은 칸 { 칸 이름: 설명 }, notes는 확인할 점이다.
 */
function describe(speech, type, data) {
  const values = {};
  const found = [];
  const missing = {};
  const notes = [];
  const isPayment = type === 'payment';
  const { key, label, list, said: { id, isMany } } = {
    visit: { key: 'clinicId', label: '병원', list: data.clinics, said: speech.clinic },
    payment: { key: 'payeeId', label: '납부 대상', list: data.payees, said: speech.payee },
    life: { key: 'lifeKindId', label: '무슨 일', list: data.lifeKinds, said: { id: speech.lifeKindId, isMany: false } },
  }[type];
  if (id) {
    values[key] = id;
    found.push([label, findEntry(list, id).name]);
  } else if (isMany) missing[key] = `비슷한 ${label}이 여럿입니다. 골라 주세요.`;
  else missing[key] = `등록해 둔 ${type === 'life' ? '생활 종류' : label}에서 찾지 못했습니다. 고르거나 새로 추가해 주세요.`;
  if (type === 'life' && speech.title) {
    values.title = speech.title;
    found.push(['누구·무엇', speech.title]);
  }

  if (speech.date) {
    values.dueDate = speech.date;
    found.push([DUE_LABEL[type], formatFullDate(speech.date)]);
    if (speech.weekdayDiffers) notes.push('말한 요일과 날짜의 요일이 다릅니다. 날짜를 확인해 주세요.');
  } else missing.dueDate = `${particle(DUE_LABEL[type], '을', '를')} 찾지 못했습니다. 골라 주세요.`;

  if (!isPayment && speech.time) {
    values.time = speech.time;
    found.push(['시간', formatTime(speech.time)]);
    if (speech.timeGuessed) notes.push('오전인지 오후인지 말하지 않아 오후로 넣습니다.');
  }
  if (isPayment && speech.amount !== null) {
    values.amount = speech.amount;
    found.push(['금액', formatMoney(speech.amount)]);
  }
  if (type === 'visit' && speech.amount !== null) notes.push('병원비는 방문을 완료할 때 적습니다.');
  if (type === 'life' && speech.amount !== null) notes.push('생활 일정에는 금액 칸이 없어 금액은 넣지 않습니다. 메모에 적어 주세요.');
  if (speech.repeat?.kind === 'unsupported') notes.push('말한 반복은 앱에 없어 넣지 않습니다.');
  const repeat = speech.repeat ?? (type === 'life' && isYearlyKind(id) ? { kind: 'yearly' } : null);
  if (repeat && repeat.kind !== 'unsupported') {
    values.repeat = repeat;
    found.push([isPayment ? '내는 주기' : '반복', formatRepeat(repeat)]);
  }
  if (speech.memo) {
    values.memo = speech.memo;
    found.push(['메모', speech.memo]);
    if (speech.memoGuessed) notes.push('메모는 바로 앞의 낱말만 넣었습니다. 길면 맨 뒤에 "메모는 …"이라고 말하세요.');
  }
  return { values, found, missing, notes };
}

/** onToggle(열렸는지)은 열거나 닫을 때 부른다. onFill({ type, values, missing, notes })은 찾은 값을 등록 칸에 넣는다. */
export function createVoiceEntry({ loadData, loadDirectVoice, onToggle, onFill }) {
  const text = createField('voice-text', '여기에 말하세요', h('textarea', { rows: '3', autocomplete: 'off' }));
  const textLabel = text.element.querySelector('label');
  const examples = h('p', { class: 'hint' }, `예: ${EXAMPLES.map((example) => `"${example}"`).join(', ')}`);
  const status = h('p', { class: 'hint', role: 'status' });
  const results = h('div', { class: 'voice-results' });
  const guide = h('p', {}, '키보드의 ', h('strong', {}, '마이크'), '를 누르고 말하세요. 삼성 휴대폰은 화면 맨 아래 왼쪽에 있습니다.');
  const listening = h('p', { class: 'voice-state', role: 'status' });
  const listenLabel = h('span', {}, '다시 말하기');
  const listenButton = button([icon('mic'), listenLabel], () => (stop ? stop() : start()), { class: 'voice-toggle' });
  const direct = h('div', { class: 'voice-direct', hidden: true }, listening, listenButton);
  const area = h('div', { class: 'paste', id: 'voice-area', hidden: true },
    guide, direct, text.element,
    examples, status, results);
  let stop = null; // 듣는 중이면 그만 듣는 함수.
  let picked = null; // 직접 고른 종류. 다시 말해도 그대로 둔다.

  function typeChoices(type) {
    return h('div', { class: 'choices', role: 'group', 'aria-label': '말한 내용의 종류' }, ['visit', 'payment', 'life'].map((value) => button(
      [kindIcon(value), h('span', {}, TYPE_LABEL[value])], () => {
        picked = value;
        update();
        results.querySelector('[aria-pressed="true"]').focus();
      }, { 'aria-pressed': String(value === type) })));
  }

  // 바로 듣는다. 듣는 동안에는 글자만 보여주고 끝난 뒤에 값을 찾는다.
  function start() {
    // 연 뒤에 설정에서 바꿨으면 듣지 않는다.
    if (!loadDirectVoice()) {
      useKeyboard();
      return;
    }
    const before = text.control.value;
    text.control.value = '';
    update();
    guide.hidden = true;
    listening.textContent = '마이크를 준비하고 있습니다. 허용할지 물으면 골라 주세요.';
    listenLabel.textContent = '그만 듣기';
    direct.classList.add('is-listening');
    let isEnded = false;
    let isRetry = false;
    const finish = listen({
      onListening() {
        listening.textContent = `${isRetry ? '들린 말이 없어 한 번 더 듣습니다. ' : ''}지금 말하세요. 몇 초 동안 말이 없으면 저절로 멈춥니다. 목소리는 구글 서버로 전송됩니다.`;
      },
      onRetry() {
        isRetry = true;
        listening.textContent = '들린 말이 없어 한 번 더 듣습니다. 잠시만 기다려 주세요.';
      },
      onMore: () => { listening.textContent = '이어서 말하세요. 다 말했으면 그만 듣기를 누르세요. 말이 없으면 곧 끝납니다.'; },
      onText: (heard) => { text.control.value = heard; },
      onEnd(problem) {
        isEnded = true;
        stop = null;
        direct.classList.remove('is-listening');
        listenLabel.textContent = '다시 말하기';
        listening.textContent = problem ? `확인: ${problem} 아래 칸을 누르고 키보드로 적거나 키보드의 마이크를 써도 됩니다.` : '';
        if (text.control.value === '') text.control.value = before;
        update();
      },
    });
    if (!isEnded) stop = finish;
  }

  function useKeyboard() {
    direct.hidden = true;
    textLabel.textContent = '여기에 말하세요';
    guide.hidden = text.control.value.trim() !== '';
    text.control.focus();
  }

  function update() {
    const said = text.control.value.trim();
    if (said === '') picked = null;
    // 말한 뒤에는 결과가 키보드에 덜 가리게 안내를 치우고 말한 칸을 화면 위로 올린다.
    const hasStarted = said !== '' && !examples.hidden;
    guide.hidden = said !== '' || !direct.hidden;
    examples.hidden = said !== '';
    area.classList.toggle('has-text', said !== '');
    if (hasStarted) requestAnimationFrame(() => text.element.scrollIntoView({ block: 'start' }));
    const data = loadData();
    const speech = readSpeech(said, data, todayLocal());
    const type = picked ?? speech.type;
    if (said === '' || (speech.isMedicine && !picked)) {
      status.textContent = said === '' ? '' : '약은 말로 등록하지 않습니다. 이름이 비슷한 약이 많아 말로 등록을 닫고 약을 골라 주세요.';
      results.replaceChildren();
      return;
    }
    if (type === null) {
      status.textContent = '병원, 납부, 생활 가운데 골라 주세요.';
      results.replaceChildren(typeChoices(type));
      return;
    }
    const { values, found, missing, notes } = describe(speech, type, data);
    status.textContent = direct.hidden ? '키보드를 내리면 결과가 보입니다.' : '이렇게 알아들었습니다. 틀리면 글자를 고치거나 다시 말하세요.';
    results.replaceChildren(typeChoices(type),
      h('ul', { class: 'panel voice-found' },
        found.map(([label, value]) => h('li', {}, labeled(label, value))),
        [...Object.values(missing), ...notes].map((message) => h('li', { class: 'voice-check' }, `확인: ${message}`))),
      button('칸에 넣기', () => {
        text.control.blur(); // 열려 있던 키보드를 닫는다.
        toggle(false);
        onFill({ type, values, missing, notes });
      }, { class: 'primary wide', disabled: found.length === 0 }));
  }
  // 듣는 동안 직접 고치면 그만 듣는다.
  text.control.addEventListener('input', () => {
    if (stop) {
      const typed = text.control.value;
      cancelListening();
      text.control.value = typed;
    }
    update();
  });

  function toggle(shown) {
    area.hidden = !shown;
    onToggle(shown);
    toggleButton.setAttribute('aria-expanded', String(shown));
    if (shown) {
      direct.hidden = !(loadDirectVoice() && canListen());
      if (direct.hidden) useKeyboard();
      else {
        textLabel.textContent = '알아들은 말';
        start();
      }
      return;
    }
    if (stop) cancelListening();
    listening.textContent = '';
    text.control.value = '';
    update();
  }
  const toggleButton = foldToggle('말로 등록', area, toggle, { picture: 'mic', class: 'voice-open' });
  return h('section', { class: 'voice', 'aria-label': '말로 등록' }, toggleButton, area);
}
