// 약 설명 읽어 주기: 제목이나 입력칸 옆의 버튼과 읽는 문장 표시, 전체에서 켜고 끄는 설정.

import { splitSentences, spokenText } from '../rules/reading.js';
import { button, h } from './dom.js';
import { icon } from './icon.js';
import { canSpeak, speak } from './speak.js';

/** 약의 용법·용량은 처방과 헷갈리지 않게 이 말을 먼저 읽는다. */
export const DOSAGE_INTRO = '안내문의 일반적인 설명입니다. 처방과 다르면 의사나 약사의 안내를 따르세요.';

const readable = (text) => splitSentences(text).map((part) => ({ part, spoken: spokenText(part) }));

/**
 * 읽어 주기 버튼과 못 읽은 이유. getTexts()는 누를 때 읽을 문장, body는 읽는 글이 보이는 곳이다.
 * onText(차례)는 문장을 읽기 시작할 때, 멈추거나 끝나면 null로 부른다. intro를 읽을 때도 null이다.
 */
function createReader({ label, getTexts, body, intro, allow, onText = () => {} }) {
  const error = h('p', { class: 'field-error', role: 'alert', hidden: true });
  const toggle = button('', press, { class: 'read-toggle' });
  let stop = null; // 읽는 중이면 멈추는 함수.

  function show(reading) {
    const word = reading ? '그만 듣기' : '읽어 주기';
    toggle.classList.toggle('is-reading', reading);
    toggle.setAttribute('aria-label', `${label} ${word}`);
    toggle.replaceChildren(icon(reading ? 'stop' : 'speaker'), h('span', {}, word));
  }

  async function press() {
    if (stop) {
      stop();
      return;
    }
    error.hidden = true;
    if (!await allow()) return;
    const texts = getTexts();
    if (texts.length === 0) return;
    const before = intro ? 1 : 0;
    // 접거나 다시 그려 글이 보이지 않게 되면 멈춘다. 자세히 보기는 접어도 크기가 남아 따로 듣는다.
    const details = body.closest('details');
    const onFold = () => { if (!details.open) stop?.(); };
    const watcher = new ResizeObserver(() => { if (body.getClientRects().length === 0) stop?.(); });
    stop = speak([...(intro ? [intro] : []), ...texts], {
      onText: (index) => onText(index < before ? null : index - before),
      onEnd(problem) {
        stop = null;
        watcher.disconnect();
        details?.removeEventListener('toggle', onFold);
        onText(null);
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
  return { toggle, error, stop: () => stop?.() };
}

/**
 * 제목과 읽어 주기 버튼, 그 아래의 글. name은 화면 읽기가 말할 약 이름, intro는 글보다 먼저 읽을 말이다.
 * allow()는 처음이면 동의를 받고 읽어도 되는지 돌려준다.
 */
export function readableText({ name, label, text, intro = null, allow }) {
  const title = h('p', { class: 'group-label' }, label);
  if (!canSpeak()) return [title, h('p', { class: 'card-memo' }, text)];
  const parts = readable(text).map(({ part, spoken }) => ({ element: h('span', {}, part), spoken }));
  const read = parts.filter(({ spoken }) => spoken !== '');
  const body = h('p', { class: 'card-memo' }, parts.map(({ element }) => element));
  const reader = createReader({
    label: `${name} ${label}`, body, intro, allow, getTexts: () => read.map(({ spoken }) => spoken),
    onText: (shown) => read.forEach(({ element }, index) => element.classList.toggle('is-reading', index === shown)),
  });
  return [h('div', { class: 'read-head' }, title, read.length > 0 ? reader.toggle : null), body, reader.error];
}

/** 입력칸의 제목 옆에 읽어 주기를 둔다. 저장하지 않았어도 지금 칸에 있는 글을 읽고, 글을 고치면 멈춘다. 빈 칸에는 보이지 않는다. */
export function addReader(field, { label, intro = null, allow }) {
  if (!canSpeak()) return;
  const { control, element } = field;
  const getTexts = () => readable(control.value).map(({ spoken }) => spoken).filter(Boolean);
  const reader = createReader({ label, body: control, intro, allow, getTexts });
  const title = element.querySelector('label');
  const head = h('div', { class: 'read-head field-read' });
  title.replaceWith(head);
  head.append(title, reader.toggle);
  element.append(reader.error);
  const update = () => { reader.toggle.hidden = getTexts().length === 0; };
  control.addEventListener('input', () => {
    reader.stop();
    update();
  });
  update();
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
