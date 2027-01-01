// 누르면 펼치고 접는 묶음. 현황판, 일정 목록, 지출과 관리 화면이 함께 쓴다.

import { rememberedFold, withFold } from '../rules/folds.js';
import { amounts, button, h } from './dom.js';
import { icon, iconBadge } from './icon.js';

/** 묶음의 제목과 그 아래의 짧은 설명. count는 제목 옆에 흐리게 쓰는 안에 든 개수(예: 3건)이다. */
export const foldText = (title, lines = null, count = null) => h('span', { class: 'fold-text' },
  h('span', { class: 'fold-title' }, title, count ? [' ', h('span', { class: 'fold-count' }, count)] : null), lines);

/** 접혀 있어도 보이는 요약. 금액은 굵게 쓴다. */
export const foldLine = (...text) => h('span', { class: 'fold-line' }, text.flatMap((part) => (typeof part === 'string' ? amounts(part) : [part])));

const FEWEST = 3; // 묶음이 이보다 적으면 하나씩 누르는 것과 다르지 않다.

/** 묶음들 위의 한 줄. 왼쪽은 제목이나 개수, 오른쪽 끝은 모두 접기이다. */
export const foldHead = (title, all) => h('div', { class: 'fold-head' }, title, all.element);

/**
 * 화면마다 한 번 만든다. 화면을 다시 그리거나 다른 메뉴에 다녀와도 펼친 것이 남고, 앱을 새로 열면 처음으로 돌아간다.
 * isOpen은 처음에 펼쳐 둘지이다. 앱을 새로 열어도 남길 묶음은 createFoldMemory로 만들고, 이때 memory가 { get, set }이다.
 */
export function createFoldState(isOpen = false, memory = null) {
  const changed = new Map();
  const drawn = new Map(); // 그려 둔 묶음마다 { body, isShut, open(펼칠지), restore }
  const watchers = []; // 모두 접기 버튼의 글자를 맞추는 함수
  const tellWatchers = () => { for (const watch of watchers) watch(); };
  return {
    /** 그려 둔 것도 처음 모습으로 되돌린다. */
    reset() {
      changed.clear();
      for (const { restore } of drawn.values()) restore();
      tellWatchers();
    },
    /**
     * root에 그린 묶음을 한 번에 접거나 펼치는 버튼. 하나라도 펼쳐져 있으면 모두 접기, 다 접혀 있으면 모두 펼치기이다.
     * 묶음이 셋보다 적으면 보이지 않는다. 묶음을 다시 그린 뒤에 update를 부른다.
     */
    allButton(root) {
      const shown = () => [...drawn.values()].filter(({ body }) => root.contains(body));
      const element = button('', () => {
        const isOpening = shown().every(({ isShut }) => isShut());
        for (const { open } of shown()) open(isOpening);
        tellWatchers();
      }, { class: 'fold-all' });
      const update = () => {
        const folds = shown();
        element.hidden = folds.length < FEWEST;
        element.textContent = folds.every(({ isShut }) => isShut()) ? '모두 펼치기' : '모두 접기';
      };
      watchers.push(update);
      return { element, update };
    },
    /** head는 접혀 있어도 보이는 것, content는 펼쳤을 때 나오는 것이다. level은 제목의 단계(h2, h3)이다. startsOpen은 이 묶음만 처음에 펼쳐 둘지, remembers가 false이면 놓치면 안 되는 묶음이라 접은 것을 기억하지 않는다. */
    fold(key, head, content, { level = 'h3', className = '', startsOpen = isOpen, remembers = true } = {}) {
      const body = h('div', { class: 'fold-body', id: `fold-${key}` }, content);
      const toggle = h('button', { type: 'button', class: 'fold-button', 'aria-controls': body.id, onclick: () => {
        change(body.hidden);
        tellWatchers();
      } }, head, icon('down', 'fold-mark'));
      const setOpen = (open) => {
        toggle.setAttribute('aria-expanded', String(open));
        body.hidden = !open;
      };
      const change = (open) => {
        if (open === !body.hidden) return;
        changed.set(key, open);
        if (remembers) memory?.set(key, open);
        setOpen(open);
      };
      setOpen(changed.get(key) ?? (remembers ? memory?.get(key) : undefined) ?? startsOpen);
      drawn.set(key, { body, isShut: () => body.hidden, open: change, restore: () => setOpen(startsOpen) });
      return h('section', { class: `fold ${className}`.trim() }, h(level, {}, toggle), body);
    },
  };
}

/**
 * 묶음마다 마지막에 펼쳤는지를 이 기기에 남긴다. 저장하지 못해도 접고 펼치는 것은 그대로 된다.
 * state(화면 이름, 처음에 펼쳐 둘지)는 createFoldState의 결과와 같다.
 */
export function createFoldMemory({ loadFolds, saveFolds }) {
  const states = [];
  return {
    state(screen, isOpen = false) {
      const state = createFoldState(isOpen, {
        get: (key) => rememberedFold(loadFolds(), `${screen}-${key}`),
        set: (key, open) => saveFolds(withFold(loadFolds(), `${screen}-${key}`, open)),
      });
      states.push(state);
      return state;
    },
    reset() {
      for (const state of states) state.reset();
    },
  };
}

/**
 * 흰 상자 하나에 담은 묶음. 지출과 연금, 버전 화면이 쓴다. line은 접혀 있어도 보이는 요약, count는 제목 옆의 개수이다.
 * content에는 줄을 담은 .fold-box를 넣는다.
 */
export const foldGroup = (state, key, { picture, tone, title, line, startsOpen, remembers, count }, ...content) => h('section', { class: 'group sheet fold-group', 'aria-label': title },
  state.fold(key, [iconBadge(picture, tone), foldText(title, foldLine(line), count)], content, { level: 'h2', startsOpen, remembers }));

/** 입력 화면에서 아래의 area를 펼치는 버튼. onToggle(펼칠지)이 area를 열고 닫는다. picture는 글자 앞의 그림이다. */
export function foldToggle(label, area, onToggle, { picture = null, class: className = '' } = {}) {
  return h('button', { type: 'button', class: `fold-toggle ${className}`.trim(), 'aria-expanded': 'false', 'aria-controls': area.id, onclick: () => onToggle(area.hidden) },
    picture ? icon(picture) : null, h('span', {}, label), icon('down', 'fold-mark'));
}

/** 긴 글을 접어 두는 자리. 다른 화면의 묶음과 같은 꺾쇠를 쓴다. */
export const foldDetails = (title, ...content) => h('details', {}, h('summary', {}, h('span', {}, title), icon('down', 'fold-mark')), ...content);
