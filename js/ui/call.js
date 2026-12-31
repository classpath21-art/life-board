// 전화 버튼. 누르면 기기의 전화 앱이 번호를 채워 열린다. 바로 걸리지는 않는다.

import { h } from './dom.js';

export const callLink = (name, phone, label = '전화') => h('a', { class: 'link-button', href: `tel:${phone.replace(/[^\d+]/g, '')}`, 'aria-label': `${name} 전화` }, label);
