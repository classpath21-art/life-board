// 누른 칸 옆과 찾기 칸 옆의 말하기. 들은 글자를 칸에 맞는 값으로 바꾸어 넣기만 하고 저장하지 않는다. 말하기를 눌렀을 때만 듣는다.
// 버튼을 만드는 방법과 날짜를 보여 줄 모양은 앱에서 받는다. 칸은 class가 field나 find-box(찾기 칸)인 묶음 바로 안에 있어야 한다.

import { canListen, cancelListening, listen } from './listen.js';
import { readField } from './values.js';

const TYPES = ['text', 'tel', 'date', 'time', 'search'];
const NARROW = 220; // 이보다 좁은 칸은 말하기를 옆이 아니라 아래에 둔다.

const MISSING = { number: '숫자를', decimal: '숫자를', phone: '전화번호를', date: '날짜를', time: '시간을', search: '찾을 말을', text: '들린 말을' };

const isSearch = (field) => field.type === 'search';

/** 칸의 모양으로 무엇을 적는 칸인지 정한다. 새 화면의 칸도 저절로 된다. */
function kindOf(control) {
  if (['date', 'time'].includes(control.type)) return control.type;
  if (control.type === 'tel') return 'phone';
  if (isSearch(control)) return 'search';
  return { numeric: 'number', decimal: 'decimal' }[control.inputMode] ?? 'text';
}

/**
 * 화면과 창의 모든 입력칸에 쓴다. 한 번만 부르고, 화면을 열 때마다 돌려받은 pinSearches(화면)를 부른다.
 * isOn()은 목소리를 보내는 데 동의하고 골랐는지, isSkipped(칸)은 말하기를 두지 않을 칸인지, isPast(칸)은 이미 지난 일의 날짜인지, today()는 오늘이다.
 * parts는 앱의 { h, button, icon }, formatDate와 formatTime은 값을 보여 줄 글자를 돌려준다.
 */
export function startVoiceFields({ isOn, isSkipped, isPast, today, parts: { h, button, icon }, formatDate, formatTime }) {
  const labelOf = (field) => document.querySelector(`label[for="${field.id}"]`)?.textContent ?? field.getAttribute('aria-label') ?? '이 칸';
  const canSpeakInto = (field) => (field.matches('textarea') || (field.matches('input') && TYPES.includes(field.type)))
    && field.parentElement.matches('.field, .find-box') && !field.readOnly && !field.disabled && !isSkipped(field);

  /** 들은 글자를 칸에 넣을 값으로 바꾼다. { value, note }이고 찾지 못하면 { problem }이다. */
  function valueFor(field, heard) {
    const kind = kindOf(field);
    const found = readField(kind, heard, { today: today(), isPast: isPast(field), isDays: /일수|며칠/.test(labelOf(field)) });
    if (!found) return { problem: `${MISSING[kind]} 찾지 못했습니다. 다시 말하거나 직접 적어 주세요.` };
    const { value, guessed } = found;
    if (kind === 'date') return { value, note: formatDate(value) };
    if (kind === 'time') return { value, note: `${formatTime(value)}${guessed ? ' (오전인지 말하지 않아 오후로 넣었습니다)' : ''}` };
    // 길게 적는 칸은 이어 쓴다.
    return { value: field.matches('textarea') ? [field.value.trimEnd(), value].filter(Boolean).join(' ') : value };
  }

  /** 말하기 버튼과 들은 말 하나. 칸에 붙였다가 뗀다. */
  function createSpeaker() {
    let control = null; // 말하기가 붙은 칸.
    let stop = null; // 듣는 중이면 그만 듣는 함수.
    const label = h('span', {}, '말하기');
    const speak = button([icon('mic'), label], () => (stop ? stop() : start()), { class: 'field-voice' });
    const status = h('p', { class: 'hint field-heard', role: 'status', hidden: true });

    function tell(message, isProblem = false) {
      status.hidden = message === '';
      status.textContent = message;
      status.classList.toggle('is-problem', isProblem);
    }

    function setListening(isActive) {
      label.textContent = isActive ? '멈추기' : '말하기';
      speak.classList.toggle('is-on', isActive);
    }

    function start() {
      // 붙인 뒤에 설정에서 바꿨으면 듣지 않는다.
      if (!isOn()) {
        detach();
        return;
      }
      const target = control;
      let heard = '';
      let isEnded = false;
      setListening(true);
      tell('마이크를 준비하고 있습니다.');
      const finish = listen({
        onListening: () => tell('지금 말하세요. 목소리는 구글 서버로 전송됩니다.'),
        onRetry: () => tell('들린 말이 없어 한 번 더 듣습니다.'),
        onMore: () => tell(`${heard} … 이어서 말하세요`),
        onText(text) {
          heard = text;
          tell(`듣고 있어요: ${text}`);
        },
        onEnd(problem, isCancelled) {
          isEnded = true;
          stop = null;
          setListening(false);
          // 다른 칸이나 화면으로 갔거나 직접 적기 시작했으면 듣던 말을 넣지 않는다.
          if (isCancelled || target !== control) tell('');
          else if (problem || heard.trim() === '') tell(`확인: ${problem ?? '들린 말이 없습니다. 다시 말해 주세요.'}`, true);
          else fill(target, heard.trim());
        },
      });
      if (!isEnded) stop = finish;
    }

    function fill(target, heard) {
      const { value, note, problem } = valueFor(target, heard);
      if (problem) {
        tell(`확인: 들은 말 "${heard}"에서 ${problem}`, true);
        return;
      }
      const before = target.value;
      target.value = value;
      target.dispatchEvent(new Event('input', { bubbles: true }));
      target.dispatchEvent(new Event('change', { bubbles: true }));
      const isReplaced = before !== '' && !target.matches('textarea') && !['date', 'time', 'search'].includes(target.type) && before !== target.value;
      tell([`들은 말: ${heard}`, note && `→ ${note}`, isReplaced && `(전의 값 ${before})`].filter(Boolean).join(' '));
    }

    // 입력칸은 옮기지 않는다. 옮기면 자판이 닫힌다.
    function attach(field) {
      control = field;
      field.parentElement.classList.add('has-voice');
      field.parentElement.classList.toggle('is-narrow', !isSearch(field) && field.getBoundingClientRect().width < NARROW);
      speak.setAttribute('aria-label', `${labelOf(field)} 말하기`);
      field.after(speak);
      // 찾기 칸은 돋보기를 칸의 가운데에 두므로 글을 묶음 밖에 둔다.
      (isSearch(field) ? field.parentElement : speak).after(status);
    }

    function detach() {
      if (stop) cancelListening();
      control?.parentElement?.classList.remove('has-voice', 'is-narrow');
      speak.remove();
      status.remove();
      tell('');
      control = null;
    }

    return { attach, detach, clear: () => tell(''), isListening: () => stop !== null, get control() { return control; } };
  }

  const canUse = (field) => canListen() && isOn() && canSpeakInto(field);
  const moving = createSpeaker(); // 누른 칸을 따라다니는 말하기.
  const pinned = new Map(); // 지금 화면의 찾기 칸마다 늘 보이는 말하기.
  let isPressing = false;

  function follow() {
    const next = document.activeElement;
    if (next === moving.control || !next?.matches('input, textarea, select')) return;
    if ([...pinned].some(([field, speaker]) => field !== next && speaker.isListening())) cancelListening();
    moving.detach();
    if (!isSearch(next) && canUse(next)) moving.attach(next);
  }

  // 누르는 동안 버튼을 옮기면 누르던 것이 다른 자리로 가므로, 손을 뗀 뒤에 옮긴다.
  document.addEventListener('pointerdown', () => { isPressing = true; }, true);
  for (const name of ['pointerup', 'pointercancel']) document.addEventListener(name, () => { isPressing = false; setTimeout(follow); }, true);
  document.addEventListener('focusin', () => { if (!isPressing) follow(); });
  // 듣는 동안 직접 적으면 그만 듣는다. 찾기 칸은 전에 들은 말도 지운다.
  document.addEventListener('input', ({ isTrusted, target }) => {
    if (!isTrusted) return;
    const speaker = target === moving.control ? moving : pinned.get(target);
    if (speaker?.isListening()) cancelListening();
    else if (speaker !== moving) speaker?.clear();
  }, true);
  document.addEventListener('close', (event) => { if (moving.control && event.target.contains(moving.control)) moving.detach(); }, true);

  return {
    /** 화면을 열 때마다 부른다. 찾기 칸에는 누르기 전에도 말하기를 보여준다. 자판을 열지 않고 말할 수 있다. */
    pinSearches(root) {
      for (const speaker of pinned.values()) speaker.detach();
      pinned.clear();
      for (const field of root.querySelectorAll('.find-box > input')) {
        if (!canUse(field)) continue;
        const speaker = createSpeaker();
        speaker.attach(field);
        pinned.set(field, speaker);
      }
    },
  };
}
