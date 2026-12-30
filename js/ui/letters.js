// 글자체와 글자 크기를 문서에 적용하고, 고르는 화면의 칸을 만든다. 크기는 css가 data-size에 따라 정한다.
// 글꼴 파일은 고른 것만 이 앱의 주소에서 받는다. 한 번 받으면 서비스 워커가 간직해 인터넷이 없어도 나온다.

import { DEFAULT_LETTERS, LETTER_FACES, LETTER_SIZES, isDefaultLetters } from '../rules/letters.js';
import { button, h } from './dom.js';

const FACES = {
  system: { label: '기본', note: '휴대폰의 글자체' },
  gothic: { label: '고딕', note: '나눔고딕으로 만듦', family: 'Haru Gothic', files: { 400: './fonts/gothic-regular-1.woff2', 700: './fonts/gothic-bold-1.woff2' } },
  round: { label: '둥근 고딕', note: '나눔스퀘어라운드로 만듦', family: 'Haru Round', files: { 400: './fonts/round-regular-1.woff2', 700: './fonts/round-bold-1.woff2' } },
};
const SIZES = { normal: '기본', large: '조금 크게', larger: '크게', largest: '아주 크게' };

export const lettersLabel = ({ face, size }) => `${FACES[face].label} · ${size === 'normal' ? '기본 크기' : SIZES[size]}`;

const loading = new Map(); // 글자체마다 받는 약속. 실패하면 지워 다시 받을 수 있게 한다.

/** 글꼴을 받는다. 받았는지 돌려준다. */
export function loadFace(face) {
  const { family, files } = FACES[face];
  if (!files) return Promise.resolve(true);
  if (!loading.has(face)) {
    const fonts = Object.entries(files).map(([weight, path]) => new FontFace(family, `url("${path}")`, { weight }));
    loading.set(face, Promise.all(fonts.map((font) => font.load())).then(() => {
      for (const font of fonts) document.fonts.add(font);
      return true;
    }, () => {
      loading.delete(face);
      return false;
    }));
  }
  return loading.get(face);
}

/** 앱을 열 때와 고를 때 부른다. 글꼴을 아직 못 받았으면 휴대폰의 글자체로 보인다. */
export function applyLetters({ face, size }) {
  document.documentElement.dataset.face = face;
  document.documentElement.dataset.size = size;
  loadFace(face);
}

/** onChange(letters)는 저장 결과를 약속으로 돌려준다. */
export function createLettersPicker({ loadLetters, onChange }) {
  const choice = (key, value, label, note) => button([h('span', { class: 'letter-choice' }, h('span', {}, label), note ? h('small', {}, note) : null)],
    () => save({ ...loadLetters(), [key]: value }));
  const faces = LETTER_FACES.map((face) => choice('face', face, FACES[face].label, FACES[face].note));
  const sizes = LETTER_SIZES.map((size) => choice('size', size, SIZES[size]));
  const status = h('p', { class: 'hint', role: 'status', hidden: true });
  const error = h('p', { class: 'field-error', role: 'alert', hidden: true });
  const reset = button('기본으로 되돌리기', async () => {
    await save(DEFAULT_LETTERS);
    if (reset.hidden) faces[0].focus({ preventScroll: true });
  }, { class: 'letters-reset' });
  let asked = 0; // 받는 동안 다른 것을 고르면 나중에 고른 것만 남긴다.

  function tell(element, message) {
    element.textContent = message ?? '';
    element.hidden = !message;
  }

  async function save(letters) {
    asked += 1;
    const mine = asked;
    tell(error, null);
    tell(status, null);
    const slow = setTimeout(() => { if (mine === asked) tell(status, '글자체를 받고 있습니다.'); }, 300);
    const isLoaded = await loadFace(letters.face);
    clearTimeout(slow);
    if (mine !== asked) return;
    tell(status, null);
    const result = isLoaded ? onChange(letters) : null;
    if (!isLoaded) tell(error, '확인: 글자체를 받지 못했습니다. 인터넷 연결을 확인하고 다시 골라 주세요.');
    else if (!result.ok) tell(error, `확인: ${result.error.message}`);
    refresh();
  }

  function refresh() {
    const letters = loadLetters();
    LETTER_FACES.forEach((face, index) => faces[index].setAttribute('aria-pressed', String(face === letters.face)));
    LETTER_SIZES.forEach((size, index) => sizes[index].setAttribute('aria-pressed', String(size === letters.size)));
    reset.hidden = isDefaultLetters(letters);
  }

  const group = (label, buttons, className = '') => h('section', {}, h('h2', { class: 'section-title' }, label),
    h('div', { class: 'sheet' }, h('div', { class: 'sheet-body' }, h('div', { class: `choices theme-choices ${className}`.trim(), role: 'group', 'aria-label': label }, buttons))));

  return {
    elements: [
      h('section', { class: 'sheet letters-sample', 'aria-label': '보기 글' }, h('div', { class: 'sheet-body' },
        h('p', { class: 'letters-amount' }, '관리비 264,000원'),
        h('p', {}, '납부기한 12월 28일 (월) · 1일 남음'),
        h('p', { class: 'row-note' }, '고르면 앱의 모든 글자가 바로 바뀝니다.'))),
      group('글자 크기', sizes),
      group('글자체', faces, 'letter-faces'),
      h('div', {}, status, error, reset),
    ],
    refresh,
  };
}
