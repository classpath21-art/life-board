// 누른 칸 옆의 말하기를 하루챙김의 칸에 맞춘다. 움직이는 방법은 js/voice/field.js에 있다. 구글 음성 인식을 고른 사람에게만 나온다.

import { todayLocal } from '../rules/dates.js';
import { startVoiceFields } from '../voice/field.js';
import { canListen } from '../voice/listen.js';
import { button, h } from './dom.js';
import { formatFullDate, formatTime } from './format.js';
import { icon } from './icon.js';

// 비밀번호와 확인하는 말, 붙여넣는 칸, 바로 적용되는 설정에는 두지 않는다. 약 이름과 먹는 방법, 알레르기는 잘못 들으면 위험하다.
const NOT_HERE = new Set(['voice-text', 'bill-paste', 'medicine-paste', 'confirm-word', 'reset-word', 'recovery-code', 'theme-light', 'theme-dark',
  'medicine-name', 'medicine-directions', 'medicine-dosage', 'allergy-name']);
// 이미 지난 일의 날짜라, 연도나 달을 말하지 않으면 지난날로 본다.
const PAST = new Set(['paid-date', 'paidDate', 'claim-date', 'claim-received', 'deposit-date', 'measure-date', 'lab-date', 'reading-date', 'note-date', 'schedule-anchor']);

let fields = null;
let isOn = () => false;

/** 앱을 열 때 한 번 부른다. */
export function useVoiceFields({ loadDirectVoice }) {
  isOn = loadDirectVoice;
  fields = startVoiceFields({
    isOn: loadDirectVoice,
    isSkipped: (field) => NOT_HERE.has(field.id) || field.matches('.password') || field.closest('.past-row, .past-fill') !== null,
    isPast: (field) => PAST.has(field.id),
    today: todayLocal, parts: { h, button, icon }, formatDate: formatFullDate, formatTime,
  });
}

/** 칸에 바로 말하기 시작한다. 말로 하겠다고 쓴 버튼을 눌렀을 때만 부른다. */
export const speakInto = (field) => fields.speakInto(field);

/** 마이크를 가리키는 풍선. 처음 한 번만 보인다. */
export function micTip(onClose) {
  const tip = h('div', { class: 'mic-tip', role: 'note' }, h('p', {}, '마이크를 누르고 "혈압 찾아 줘"처럼 말하면 기능을 찾습니다.'), button('닫기', () => {
    tip.remove();
    onClose();
  }));
  return tip;
}

/** 현황판의 말로 찾기. 그림만 있는 하나뿐인 버튼이다. 구글 음성 인식을 고르지 않았으면 null이다. */
export const speakToFind = (onclick) => (canListen() && isOn() ? button(icon('mic'), onclick, { class: 'speak-to-find', 'aria-label': '말로 찾기', title: '말로 찾기' }) : null);
