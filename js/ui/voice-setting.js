// 설정의 말로 등록에 쓸 음성 인식 방법. 처음에는 키보드 마이크이고, 구글을 고르면 목소리가 전송된다고 알리고 동의를 받는다.

import { VOICE_WAITS } from '../voice/values.js';
import { button, h } from './dom.js';
import { canListen } from '../voice/listen.js';

const WAIT_LABEL = { 0: '바로', 3: '3초쯤', 6: '6초쯤' };
const CHOICES = [[false, '키보드 마이크'], [true, '구글 음성 인식']];

/** 지금 쓰는 방법의 이름. 고를 수 없는 브라우저에서는 늘 키보드다. */
export const voiceLabel = (isDirect) => CHOICES[Number(isDirect && canListen())][1];

/** onChange(구글을 쓸지)는 저장 결과를, 고르기를 그만두면 null을 돌려준다. onWait(초)는 저장 결과를 돌려준다. waiting은 구글을 골랐을 때만 보이는 묶음이다. */
export function createVoiceSetting({ loadDirectVoice, loadVoiceWait, onChange, onWait }) {
  const choices = CHOICES.map(([value, label]) => [value, button(label, () => save(value))]);
  const note = h('p', { class: 'hint' });
  const error = h('p', { class: 'field-error', role: 'alert', hidden: true });

  const waits = VOICE_WAITS.map((seconds) => button(WAIT_LABEL[seconds], () => showResult(onWait(seconds))));
  const waitNote = h('p', { class: 'hint' });
  const waiting = h('section', {}, h('h2', { class: 'section-title', id: 'voice-wait' }, '말이 끊긴 뒤 기다리는 시간'),
    h('div', { class: 'sheet' }, h('div', { class: 'sheet-body' }, h('div', { class: 'choices', role: 'group', 'aria-labelledby': 'voice-wait' }, waits), waitNote)));

  async function save(value) {
    if (value === loadDirectVoice()) return;
    showResult(await onChange(value));
  }

  function showResult(result) {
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
    waiting.hidden = !(isOn && canListen());
    const wait = loadVoiceWait();
    VOICE_WAITS.forEach((seconds, index) => waits[index].setAttribute('aria-pressed', String(seconds === wait)));
    waitNote.textContent = wait === 0 ? '말이 잠깐 끊기면 바로 끝납니다.'
      : `잠깐 쉬어도 ${wait}초쯤 기다렸다가 이어 듣습니다. 다 말했으면 그만 듣기나 멈추기를 누르세요. 기다리는 동안에도 목소리가 전송되고, 길어도 1분이면 끝납니다.`;
    if (!canListen()) note.textContent = '이 브라우저에서는 구글 음성 인식을 쓸 수 없습니다. 말로 등록을 누른 뒤 키보드의 마이크를 누릅니다.';
    else if (isOn) note.textContent = '말로 등록을 누르면 바로 듣습니다. 입력 칸을 누르면 그 옆에 말하기가, 혈압과 혈당 적기, 방문 기록에는 말로 채우기가, 현황판의 날짜 옆에는 말로 찾는 마이크가 나옵니다. 듣는 동안의 목소리가 구글 서버로 전송됩니다.';
    else note.textContent = '말로 등록을 누른 뒤 키보드의 마이크를 한 번 더 누릅니다. 입력 칸 옆의 말하기는 나오지 않습니다. 이 앱은 목소리를 보내지 않습니다.';
  }

  return {
    element: h('div', {}, h('div', { class: 'choices theme-choices', role: 'group', 'aria-label': '말로 등록의 음성 인식 방법' }, choices.map(([, element]) => element)), note, error),
    waiting, refresh,
  };
}
