// 하루챙김 이야기: 앱 아이콘에 담은 뜻과 앱을 만드는 마음.

import { h } from './dom.js';
import { appBadge } from './heading.js';
import { page } from './settings-pages.js';

const MEANINGS = [
  ['해', '날마다 새로 시작하는 하루입니다.'],
  ['체크', '약, 병원, 납부를 빠뜨리지 않고 챙겼다는 표시입니다.'],
  ['살구색 한 줄기', '체크에서 뻗어 나온 빛입니다. 비슷한 날들 가운데 오늘이 특별하다는 뜻입니다.'],
  ['초록 언덕', '해가 떠오르는 아침입니다. 하루하루가 쌓여 편안한 일상이 됩니다.'],
];
const PROMISES = [
  ['재촉하지 않습니다', '알림을 울리지 않고, 열어 보면 오늘 할 일이 바로 보입니다.'],
  ['평가하지 않습니다', '잘했다 못했다 말하지 않고, 적은 것을 그대로 보여 줍니다.'],
  ['쉽게 씁니다', '큰 글자와 쉬운 말로, 필요한 것만 먼저 보여 줍니다.'],
];

const section = (title, entries) => h('section', {}, h('h2', { class: 'section-title' }, title),
  h('dl', { class: 'sheet story-list' }, entries.map(([name, text]) => h('div', {}, h('dt', {}, name), h('dd', {}, text)))));

export function createStoryPage({ actions }) {
  return {
    element: page(appBadge(), '하루챙김 이야기', actions,
      h('div', { class: 'sheet story' },
        h('img', { src: './icons/icon.svg', alt: '하루챙김 앱 아이콘', width: 96, height: 96 }),
        h('p', { class: 'story-name' }, '하루챙김 ', h('span', { lang: 'en' }, 'Life Board')),
        h('p', {}, '오늘 하나를 챙기면,', h('br'), '그것이 하루의 빛이 됩니다.')),
      section('아이콘에 담은 뜻', MEANINGS), section('하루챙김의 마음', PROMISES)),
    refresh() {},
  };
}
