// 설정의 한 번 눌러 말하기. 처음에는 꺼져 있고, 켤 때 목소리가 밖으로 간다는 것을 알리고 동의를 받는다.

import { button, h } from './dom.js';
import { canListen } from './listen.js';

/** onChange(켤지)는 저장 결과를, 켜기를 그만두면 null을 돌려준다. */
export function createVoiceSetting({ loadDirectVoice, onChange }) {
  const choices = [[false, '꺼짐'], [true, '켜짐']].map(([value, label]) => [value, button(label, () => save(value))]);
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
    if (!canListen()) note.textContent = '이 브라우저에서는 쓸 수 없습니다. 말로 등록은 키보드의 마이크로 합니다.';
    else if (isOn) note.textContent = '말로 등록을 누르면 바로 듣습니다. 듣는 동안의 목소리는 음성 인식 서버(크롬은 구글)로 전송됩니다.';
    else note.textContent = '말로 등록은 키보드의 마이크로 합니다. 켜면 한 번만 눌러 말할 수 있지만 목소리가 밖으로 전송됩니다.';
  }

  return {
    element: h('div', {}, h('div', { class: 'choices theme-choices', role: 'group', 'aria-label': '한 번 눌러 말하기' }, choices.map(([, element]) => element)), note, error),
    refresh,
  };
}
