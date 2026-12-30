// 오늘 복용의 해 그림. 앱 아이콘과 같은 언덕 위에 햇살로 기록한 약을 보여준다.

import { sunRays } from '../rules/rays.js';
import { svg } from './dom.js';

// 앱 아이콘(icons/icon.svg)의 언덕. 아이콘은 512, 해 그림은 80 크기라 줄여서 그린다.
const HILLS = ['M0 300C130 240 300 250 512 320V512H0Z', 'M0 390C170 320 340 350 512 400V512H0Z', 'M0 460C180 410 350 420 512 465V512H0Z'];

/** recorded는 약마다 기록했는지, colorOf(index)는 몇째 약의 햇살 색이다. 한 약의 햇살이 여럿이면 위쪽 가운데가 약과 약의 사이가 되게 돌린다. */
export function sunPicture(recorded, colorOf, style, props = {}) {
  const { rays, isWide } = sunRays(recorded, style);
  const each = 360 / rays.length;
  const turn = !isWide && rays.length > recorded.length ? 0.5 : 0;
  const done = recorded.filter(Boolean).length;
  return svg('svg', { class: 'sun', viewBox: '0 0 80 80', role: 'img', 'aria-label': `${recorded.length}개 중 ${done}개 기록함`, ...props },
    svg('rect', { class: 'sun-sky', width: '80', height: '80' }),
    svg('g', { class: 'sun-hills', transform: 'scale(0.15625)' }, HILLS.map((d) => svg('path', { d }))),
    rays.map(({ index, isOn }, order) => svg('path', {
      class: isOn ? `sun-ray sun-${index === null ? 'yellow' : colorOf(index)}` : 'sun-ray sun-off',
      d: isWide ? 'M40 5v4' : 'M40 5.5v8',
      transform: `rotate(${(order + turn) * each} 40 40)`,
    })),
    svg('circle', { class: 'sun-disc', cx: '40', cy: '40', r: isWide ? '24' : '19.5' }),
    svg('text', { x: '40', y: '45.6' }, `${done}/${recorded.length}`));
}
