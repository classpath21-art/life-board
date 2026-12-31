// 한마디로 여러 칸을 채우는 버튼. 창이나 화면의 맨 위에 하나만 둔다. 채우기만 하고 저장하지 않으며, 버튼을 눌렀을 때만 듣는다.

import { cancelListening, listen } from './listen.js';
import { readForm } from './form.js';

/**
 * form은 form.js의 칸 목록, example은 보기로 보여 줄 말이다.
 * apply(values)는 앱의 칸에 넣고 넣은 칸의 이름들을 돌려준다. next는 다 채운 뒤에 누를 버튼의 이름, today()는 오늘이다.
 * 붙이기 전에 앱이 목소리를 보내는 데 동의했는지 본다.
 */
export function createVoiceFill({ form, example, apply, next, today, parts: { h, button, icon } }) {
  const label = h('span', {}, '말로 채우기');
  const status = h('p', { class: 'hint field-heard', role: 'status' });
  const toggle = button([icon('mic'), label], () => (stop ? stop() : start()), { class: 'voice-toggle' });
  const element = h('div', { class: 'voice-fill' }, toggle, status);
  let stop = null;

  function tell(message, isProblem = false) {
    status.textContent = message;
    status.classList.toggle('is-problem', isProblem);
  }
  const reset = () => tell(`예: "${example}"`);

  function start() {
    let heard = '';
    let isEnded = false;
    const left = new AbortController();
    // 창을 닫거나 직접 적기 시작하면 그만 듣고 듣던 말을 넣지 않는다.
    const place = element.closest('dialog') ?? element.parentElement;
    place.addEventListener('close', cancelListening, { signal: left.signal });
    place.addEventListener('input', (event) => { if (event.isTrusted) cancelListening(); }, { signal: left.signal });
    label.textContent = '그만 듣기';
    element.classList.add('is-listening');
    tell('마이크를 준비하고 있습니다.');
    const finish = listen({
      onListening: () => tell(`지금 말하세요. 예: "${example}". 목소리는 구글 서버로 전송됩니다.`),
      onRetry: () => tell('들린 말이 없어 한 번 더 듣습니다.'),
      onMore: () => tell(`${heard} … 이어서 말하세요. 다 말했으면 그만 듣기를 누르세요.`),
      onText(text) {
        heard = text;
        tell(`듣고 있어요: ${text}`);
      },
      onEnd(problem, isCancelled) {
        isEnded = true;
        stop = null;
        left.abort();
        label.textContent = '말로 채우기';
        element.classList.remove('is-listening');
        if (isCancelled) reset();
        else if (problem) tell(`확인: ${problem}`, true);
        else fill(heard);
      },
    });
    if (!isEnded) stop = finish;
  }

  function fill(heard) {
    const { values, unclear, timeGuessed } = readForm(heard, form, today());
    const names = apply(values);
    if (names.length === 0 && unclear.length === 0) {
      tell(`확인: 들은 말 "${heard}"에서 넣을 것을 찾지 못했습니다. 다시 말하거나 직접 적어 주세요.`, true);
      return;
    }
    tell([`들은 말: ${heard}.`, names.length > 0 && `채운 칸: ${names.join(', ')}. 맞는지 보고 ${next} 버튼을 누르세요.`,
      timeGuessed && '오전인지 말하지 않아 오후로 넣었습니다.', unclear.length > 0 && `확인: ${unclear.join(', ')}의 숫자를 정하지 못해 넣지 않았습니다.`].filter(Boolean).join(' '), unclear.length > 0);
  }

  reset();
  return element;
}
