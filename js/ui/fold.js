// 누르면 펼치고 접는 묶음. 현황판, 일정 목록, 지출과 관리 화면이 함께 쓴다.

import { h } from './dom.js';
import { icon, iconBadge } from './icon.js';

/** 묶음의 제목과 그 아래의 짧은 설명. */
export const foldText = (title, lines = null) => h('span', { class: 'fold-text' }, h('span', { class: 'fold-title' }, title), lines);

export const foldLine = (...text) => h('span', { class: 'fold-line' }, text);

/**
 * 화면마다 한 번 만든다. 화면을 다시 그리거나 다른 메뉴에 다녀와도 펼친 것이 남고, 앱을 새로 열면 처음으로 돌아간다.
 * isOpen은 처음에 펼쳐 둘지이다. 저장하지 않는다.
 */
export function createFoldState(isOpen = false) {
  const changed = new Map();
  return {
    reset: () => changed.clear(),
    /** head는 접혀 있어도 보이는 것, content는 펼쳤을 때 나오는 것이다. level은 제목의 단계(h2, h3)이다. startsOpen은 이 묶음만 처음에 펼쳐 둘지이다. */
    fold(key, head, content, { level = 'h3', className = '', startsOpen = isOpen } = {}) {
      const body = h('div', { class: 'fold-body', id: `fold-${key}` }, content);
      const toggle = h('button', { type: 'button', class: 'fold-button', 'aria-controls': body.id, onclick: () => {
        changed.set(key, body.hidden);
        setOpen(body.hidden);
      } }, head, icon('down', 'fold-mark'));
      const setOpen = (open) => {
        toggle.setAttribute('aria-expanded', String(open));
        body.hidden = !open;
      };
      setOpen(changed.get(key) ?? startsOpen);
      return h('section', { class: `fold ${className}`.trim() }, h(level, {}, toggle), body);
    },
  };
}

/**
 * 흰 상자 하나에 담은 묶음. 지출과 연금, 버전 화면이 쓴다. line은 접혀 있어도 보이는 요약이다.
 * content에는 줄을 담은 .fold-box를 넣는다.
 */
export const foldGroup = (state, key, { picture, tone, title, line, startsOpen }, ...content) => h('section', { class: 'group sheet fold-group', 'aria-label': title },
  state.fold(key, [iconBadge(picture, tone), foldText(title, foldLine(line))], content, { level: 'h2', startsOpen }));

/** 입력 화면에서 아래의 area를 펼치는 버튼. onToggle(펼칠지)이 area를 열고 닫는다. picture는 글자 앞의 그림이다. */
export function foldToggle(label, area, onToggle, { picture = null, class: className = '' } = {}) {
  return h('button', { type: 'button', class: `fold-toggle ${className}`.trim(), 'aria-expanded': 'false', 'aria-controls': area.id, onclick: () => onToggle(area.hidden) },
    picture ? icon(picture) : null, h('span', {}, label), icon('down', 'fold-mark'));
}

/** 긴 글을 접어 두는 자리. 다른 화면의 묶음과 같은 꺾쇠를 쓴다. */
export const foldDetails = (title, ...content) => h('details', {}, h('summary', {}, h('span', {}, title), icon('down', 'fold-mark')), ...content);
