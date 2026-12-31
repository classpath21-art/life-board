// 설정의 말로 등록에 쓸 음성 인식 방법. 처음에는 키보드 마이크이고, 구글을 고르면 목소리가 전송된다고 알리고 동의를 받는다.

import { button, h } from './dom.js';
import { canListen } from './listen.js';

const CHOICES = [[false, '키보드 마이크'], [true, '구글 음성 인식']];

/** 지금 쓰는 방법의 이름. 고를 수 없는 브라우저에서는 늘 키보드다. */
export const voiceLabel = (isDirect) => CHOICES[Number(isDirect && canListen())][1];

/** onChange(구글을 쓸지)는 저장 결과를, 고르기를 그만두면 null을 돌려준다. */
export function createVoiceSetting({ loadDirectVoice, onChange }) {
  const choices = CHOICES.map(([value, label]) => [value, button(label, () => save(value))]);
  const note = h('p', { class: 'hint' });
  const error = h('p', { class: 'field-error', role: 'alert', hidden: true });

  async function save(value) {
    if (value === loadDirectVoice()) return;
    const result = await onChange(value);
    error.hidden = result?.ok !== false;
    error.textContent = error.hidden ? '' : `확인: ${result.error.message}`;
    refresh();
  }

  function refresh() {
    const isOn = loadDirectVoice();
    for (const [value, element] of choices) {
      element.setAttribute('aria-pressed', String(value === isOn));
      element.disabled = value && !canListen();
    }
    if (!canListen()) note.textContent = '이 브라우저에서는 구글 음성 인식을 쓸 수 없습니다. 말로 등록을 누른 뒤 키보드의 마이크를 누릅니다.';
    else if (isOn) note.textContent = '말로 등록을 누르면 바로 듣습니다. 입력 칸을 누르면 그 옆에 말하기가 나옵니다. 듣는 동안의 목소리가 구글 서버로 전송됩니다.';
    else note.textContent = '말로 등록을 누른 뒤 키보드의 마이크를 한 번 더 누릅니다. 입력 칸 옆의 말하기는 나오지 않습니다. 이 앱은 목소리를 보내지 않습니다.';
  }

  return {
    element: h('div', {}, h('div', { class: 'choices theme-choices', role: 'group', 'aria-label': '말로 등록의 음성 인식 방법' }, choices.map(([, element]) => element)), note, error),
    refresh,
  };
}
