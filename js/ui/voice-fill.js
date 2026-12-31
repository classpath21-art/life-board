// 말로 채우기를 하루챙김의 창에 맞춘다: 혈압·혈당 적기와 방문 기록. 칸 목록은 js/rules/speech-plan.js에, 움직이는 방법은 js/voice/fill.js에 있다. 구글 음성 인식을 고른 사람에게만 나온다.

import { todayLocal } from '../rules/dates.js';
import { speechForms } from '../rules/speech-plan.js';
import { createVoiceFill } from '../voice/fill.js';
import { canListen } from '../voice/listen.js';
import { button, h } from './dom.js';
import { icon } from './icon.js';

const LABEL = {
  high: '위 혈압', low: '아래 혈압', pulse: '맥박', value: '혈당', sugar: '혈당', timing: '잰 때', place: '잰 곳', date: '잰 날', time: '시간', memo: '메모', treatmentCost: '진료비', medicineCost: '약값', advice: '들은 말',
};

let isOn = () => false;
/** 구글 음성 인식을 고르고 동의했는지 돌려주는 함수를 정한다. 앱을 열 때 한 번 부른다. */
export function useVoiceFill({ loadDirectVoice }) {
  isOn = loadDirectVoice;
}

function put(control, value) {
  // 길게 적는 칸은 이어 쓴다.
  const isLong = control instanceof HTMLTextAreaElement;
  control.value = isLong ? [control.value.trimEnd(), value].filter(Boolean).join(' ') : value;
  if (control instanceof HTMLElement) control.dispatchEvent(new Event('input', { bubbles: true }));
}

/** fields는 { 이름: 칸 }, more는 접어 둔 칸의 묶음 { names, open }, next는 창의 기록하는 버튼의 이름이다. 말로 채울 수 없으면 null이다. */
export function voiceFill(kind, fields, { next, more }) {
  if (!canListen() || !isOn()) return null;
  return createVoiceFill({
    ...speechForms[kind], next, today: todayLocal, parts: { h, button, icon },
    apply(values) {
      const names = Object.keys(LABEL).filter((name) => values[name] !== undefined && fields[name] && (name !== 'timing' || (values.value ?? values.sugar) !== undefined));
      for (const name of names) put(fields[name].control, values[name]);
      if (names.some((name) => more.names.includes(name))) more.open();
      return names.map((name) => LABEL[name]);
    },
  });
}
