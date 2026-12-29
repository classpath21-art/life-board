// 약 설명 읽어 주기: 제목 옆의 버튼과 읽는 문장 표시, 전체에서 켜고 끄는 설정.

import { splitSentences, spokenText } from '../rules/reading.js';
import { button, h } from './dom.js';
import { icon } from './icon.js';
import { canSpeak, speak } from './speak.js';

/**
 * 제목과 읽어 주기 버튼, 그 아래의 글. name은 화면 읽기가 말할 약 이름, intro는 글보다 먼저 읽을 말이다.
 * allow()는 처음이면 동의를 받고 읽어도 되는지 돌려준다.
 */
export function readableText({ name, label, text, intro = null, allow }) {
  const title = h('p', { class: 'group-label' }, label);
  if (!canSpeak()) return [title, h('p', { class: 'card-memo' }, text)];
  const parts = splitSentences(text).map((part) => ({ element: h('span', {}, part), spoken: spokenText(part) }));
  const read = parts.filter(({ spoken }) => spoken !== '');
  const body = h('p', { class: 'card-memo' }, parts.map(({ element }) => element));
  const error = h('p', { class: 'field-error', role: 'alert', hidden: true });
  const toggle = button('', press, { class: 'read-toggle' });
  let isReading = false;
  let stop = null;

  const mark = (shown) => read.forEach(({ element }) => element.classList.toggle('is-reading', element === shown));

  function show(reading) {
    isReading = reading;
    const word = reading ? '그만 듣기' : '읽어 주기';
    toggle.classList.toggle('is-reading', reading);
    toggle.setAttribute('aria-label', `${name} ${label} ${word}`);
    toggle.replaceChildren(icon(reading ? 'stop' : 'speaker'), h('span', {}, word));
  }

  async function press() {
    if (isReading) {
      stop();
      return;
    }
    error.hidden = true;
    if (!await allow()) return;
    const before = intro ? 1 : 0;
    // 접거나 다시 그려 글이 보이지 않게 되면 멈춘다. 자세히 보기는 접어도 크기가 남아 따로 듣는다.
    const details = body.closest('details');
    const onFold = () => { if (!details.open) stop(); };
    const watcher = new ResizeObserver(() => { if (body.getClientRects().length === 0) stop(); });
    stop = speak([...(intro ? [intro] : []), ...read.map(({ spoken }) => spoken)], {
      onText: (index) => mark(read[index - before]?.element ?? null),
      onEnd(problem) {
        watcher.disconnect();
        details?.removeEventListener('toggle', onFold);
        mark(null);
        show(false);
        error.textContent = problem ? `확인: ${problem}` : '';
        error.hidden = !problem;
      },
    });
    if (!stop) return;
    show(true);
    watcher.observe(body);
    details?.addEventListener('toggle', onFold);
  }

  show(false);
  return [h('div', { class: 'read-head' }, title, read.length > 0 ? toggle : null), body, error];
}

const CHOICES = [[false, '쓰지 않음'], [true, '사용']];

/** 전체에 보이는 지금 상태. */
export const readLabel = (isOn) => CHOICES[Number(isOn && canSpeak())][1];

/** onChange(쓸지)는 저장 결과를, 동의하지 않으면 null을 돌려준다. */
export function createReadSetting({ loadReadAloud, onChange }) {
  const choices = CHOICES.map(([value, label]) => [value, button(label, () => save(value))]);
  const note = h('p', { class: 'hint' });
  const error = h('p', { class: 'field-error', role: 'alert', hidden: true });

  async function save(value) {
    if (value === loadReadAloud()) return;
    const result = await onChange(value);
    error.hidden = result?.ok !== false;
    error.textContent = error.hidden ? '' : `확인: ${result.error.message}`;
    refresh();
  }

  function refresh() {
    const isOn = loadReadAloud() && canSpeak();
    for (const [value, element] of choices) {
      element.setAttribute('aria-pressed', String(value === isOn));
      element.disabled = value && !canSpeak();
    }
    if (!canSpeak()) note.textContent = '이 브라우저에서는 읽어 주기를 쓸 수 없습니다.';
    else if (isOn) note.textContent = '약 관리에서 약을 펼치고 자세히 보기의 읽어 주기를 누르면 그 글을 휴대폰의 음성 기능에 넘겨 읽습니다. 고른 음성에 따라 글이 음성 회사의 서버로 갈 수 있습니다.';
    else note.textContent = '약 설명을 소리로 읽지 않습니다. 글을 음성 기능에 넘기지 않습니다. 읽어 주기를 누르면 쓸지 다시 묻습니다.';
  }

  return {
    element: h('div', {}, h('div', { class: 'choices theme-choices', role: 'group', 'aria-label': '약 설명 읽어 주기' }, choices.map(([, element]) => element)), note, error),
    refresh,
  };
}
