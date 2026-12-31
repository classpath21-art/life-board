// 누른 칸 옆의 말하기. 구글 음성 인식을 고른 사람에게만 나온다. 들은 글자를 칸에 맞는 값으로 바꾸어 넣기만 하고 저장하지 않는다.
// 듣는 일은 listen.js가 하고, 말하기를 눌렀을 때만 듣는다.

import { todayLocal } from '../rules/dates.js';
import { readDateField, readNumberField, readPhoneField, readTimeField } from '../rules/speech.js';
import { button, h } from './dom.js';
import { formatFullDate, formatTime } from './format.js';
import { icon } from './icon.js';
import { canListen, cancelListening, listen } from './listen.js';

// 비밀번호와 확인하는 말, 붙여넣는 칸, 바로 적용되는 설정에는 두지 않는다. 약 이름과 먹는 방법, 알레르기는 잘못 들으면 위험하다.
const NOT_HERE = new Set(['voice-text', 'bill-paste', 'medicine-paste', 'confirm-word', 'reset-word', 'recovery-code', 'theme-light', 'theme-dark',
  'medicine-name', 'medicine-directions', 'medicine-dosage', 'allergy-name']);
// 이미 지난 일의 날짜라, 연도나 달을 말하지 않으면 지난날로 본다.
const PAST = new Set(['paid-date', 'paidDate', 'claim-date', 'claim-received', 'deposit-date', 'measure-date', 'lab-date', 'reading-date', 'note-date', 'schedule-anchor']);
const TYPES = ['text', 'tel', 'date', 'time'];
const NARROW = 220; // 이보다 좁은 칸은 말하기를 옆이 아니라 아래에 둔다.

const canSpeakInto = (control) => (control.matches('textarea') || (control.matches('input') && TYPES.includes(control.type)))
  && control.parentElement.matches('.field') && !control.closest('.past-row, .past-fill') && !NOT_HERE.has(control.id) && !control.matches('.password') && !control.readOnly && !control.disabled;

/** 들은 글자를 칸에 넣을 값으로 바꾼다. { value, note }이고 찾지 못하면 { problem }이다. */
function valueFor(control, heard) {
  const label = document.querySelector(`label[for="${control.id}"]`)?.textContent ?? '';
  const none = (what) => ({ problem: `${what} 찾지 못했습니다. 다시 말하거나 직접 적어 주세요.` });
  if (control.type === 'date') {
    const value = readDateField(heard, todayLocal(), PAST.has(control.id));
    return value ? { value, note: formatFullDate(value) } : none('날짜를');
  }
  if (control.type === 'time') {
    const { time, guessed } = readTimeField(heard);
    return time ? { value: time, note: `${formatTime(time)}${guessed ? ' (오전인지 말하지 않아 오후로 넣었습니다)' : ''}` } : none('시간을');
  }
  if (control.type === 'tel') {
    const value = readPhoneField(heard);
    return value ? { value } : none('전화번호를');
  }
  if (['numeric', 'decimal'].includes(control.inputMode)) {
    const value = readNumberField(heard, { isDecimal: control.inputMode === 'decimal', isDays: /일수|며칠/.test(label) });
    return value ? { value } : none('숫자를');
  }
  // 길게 적는 칸은 이어 쓴다.
  const before = control.matches('textarea') ? control.value.trimEnd() : '';
  return { value: [before, heard].filter(Boolean).join(' ') };
}

/** 화면과 창의 모든 입력칸에 쓴다. 한 번만 부른다. loadDirectVoice()는 구글 음성 인식을 고르고 동의했는지이다. */
export function startVoiceFields({ loadDirectVoice }) {
  let control = null; // 말하기가 붙은 칸.
  let stop = null; // 듣는 중이면 그만 듣는 함수.
  let isPressing = false;
  const label = h('span', {}, '말하기');
  const speak = button([icon('mic'), label], () => (stop ? stop() : start()), { class: 'field-voice' });
  const status = h('p', { class: 'hint field-heard', role: 'status', hidden: true });

  function tell(message, isProblem = false) {
    status.hidden = message === '';
    status.textContent = message;
    status.classList.toggle('is-problem', isProblem);
  }

  function setListening(isOn) {
    label.textContent = isOn ? '멈추기' : '말하기';
    speak.classList.toggle('is-on', isOn);
  }

  function start() {
    // 붙인 뒤에 설정에서 바꿨으면 듣지 않는다.
    if (!loadDirectVoice()) {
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
    const isReplaced = before !== '' && !target.matches('textarea') && !['date', 'time'].includes(target.type) && before !== target.value;
    tell([`들은 말: ${heard}`, note && `→ ${note}`, isReplaced && `(전의 값 ${before})`].filter(Boolean).join(' '));
  }

  function detach() {
    if (stop) cancelListening();
    control?.parentElement?.classList.remove('has-voice', 'is-narrow');
    speak.remove();
    status.remove();
    tell('');
    control = null;
  }

  // 입력칸은 옮기지 않는다. 옮기면 자판이 닫힌다.
  function follow() {
    const next = document.activeElement;
    if (next === control || !next?.matches('input, textarea, select')) return;
    detach();
    if (!canListen() || !loadDirectVoice() || !canSpeakInto(next)) return;
    control = next;
    const isNarrow = next.getBoundingClientRect().width < NARROW;
    next.parentElement.classList.add('has-voice');
    next.parentElement.classList.toggle('is-narrow', isNarrow);
    speak.setAttribute('aria-label', `${document.querySelector(`label[for="${next.id}"]`)?.textContent ?? '이 칸'} 말하기`);
    next.after(speak, status);
  }

  // 누르는 동안 버튼을 옮기면 누르던 것이 다른 자리로 가므로, 손을 뗀 뒤에 옮긴다.
  document.addEventListener('pointerdown', () => { isPressing = true; }, true);
  for (const name of ['pointerup', 'pointercancel']) document.addEventListener(name, () => { isPressing = false; setTimeout(follow); }, true);
  document.addEventListener('focusin', () => { if (!isPressing) follow(); });
  // 듣는 동안 직접 적으면 그만 듣는다.
  document.addEventListener('input', (event) => { if (stop && event.isTrusted && event.target === control) cancelListening(); }, true);
  document.addEventListener('close', (event) => { if (control && event.target.contains(control)) detach(); }, true);
}
