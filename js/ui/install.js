// 휴대폰에 설치: 현황판 맨 위의 안내와 설치하는 방법을 알려 주는 창. 밖으로 보내는 것은 없다.

import { installWay } from '../rules/install.js';
import { open } from './dialogs.js';
import { button, h } from './dom.js';
import { appBadge } from './heading.js';

const GUIDE = {
  kakao: {
    title: '크롬에서 열어 주세요', note: '카카오톡 안에서는 설치할 수 없고, 여기에 적은 것은 설치한 앱에 나오지 않습니다.',
    steps: ['화면 구석의 메뉴(⋮)를 누릅니다.', '다른 브라우저로 열기를 누릅니다.', '열린 화면의 맨 위에서 설치를 누릅니다.'],
    hint: '그 메뉴가 없으면 주소를 복사해 크롬에 붙여 넣으세요.',
  },
  ios: {
    title: '휴대폰에 설치', note: '아이콘으로 바로 열 수 있습니다. 일정을 적기 전에 먼저 하세요.',
    steps: ['사파리 아래의 공유 버튼(네모에서 위로 나온 화살표)을 누릅니다.', '홈 화면에 추가를 누릅니다.', '오른쪽 위의 추가를 누릅니다.'],
    hint: '사파리에 적은 것은 홈 화면의 앱에 나오지 않습니다. 이미 적었으면 백업 파일로 옮기세요.',
  },
  menu: {
    title: '휴대폰에 설치', note: '',
    steps: ['브라우저의 메뉴(⋮)를 누릅니다.', '앱 설치나 홈 화면에 추가를 누릅니다.', '설치를 누릅니다.'],
    hint: '그런 메뉴가 없으면 크롬에서 열어 주세요.',
  },
};
const ASK = { title: '휴대폰에 설치', note: '아이콘으로 바로 열 수 있습니다.' };

/** 브라우저의 설치 알림을 듣는다. onChange()는 설치할 수 있는지가 바뀌었을 때, onInstalled()는 설치했을 때 부른다. */
export function createInstaller({ loadInstall, saveInstall, onChange, onInstalled }) {
  let ask = null; // 브라우저가 준 설치 창. 한 번만 쓸 수 있다.
  const isApp = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (isApp()) saveInstall('installed');

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    ask = event;
    if (loadInstall() === 'installed') saveInstall('closed'); // 지웠다가 다시 여는 것이다.
    onChange();
  });
  window.addEventListener('appinstalled', () => {
    ask = null;
    saveInstall('installed');
    onInstalled();
  });

  return {
    state: () => installWay({ isApp: isApp(), canAsk: ask !== null, userAgent: navigator.userAgent, mark: loadInstall() }),
    close: () => saveInstall('closed'),
    /** 설치 창을 띄우거나 방법을 알려 준다. */
    async start(way) {
      if (way !== 'ask') {
        await showGuide(GUIDE[way]);
        return;
      }
      const event = ask;
      ask = null;
      await event.prompt();
      await event.userChoice;
      onChange();
    },
  };
}

const showGuide = ({ title, steps, hint }) => open(title, (close) => h('div', {},
  h('ol', { class: 'install-steps' }, steps.map((step) => h('li', {}, step))),
  h('p', { class: 'hint' }, hint),
  h('div', { class: 'form-actions' }, button('확인', () => close(null), { class: 'primary wide', autofocus: true }))));

/** 현황판 맨 위의 안내. 보일 때가 아니면 null이다. */
export function installCard({ way, onBoard }, actions) {
  if (!onBoard) return null;
  const { title, note } = way === 'ask' ? ASK : GUIDE[way];
  return h('section', { class: 'sheet install', 'aria-label': title },
    h('div', { class: 'install-head' }, appBadge(), h('p', {}, h('strong', {}, title), h('span', { class: 'hint' }, note)),
      button('닫기', actions.closeInstall, { class: 'install-close', 'aria-label': '설치 안내 닫기' })),
    button(way === 'ask' ? '설치' : '방법 보기', actions.install, { class: 'primary wide' }));
}
