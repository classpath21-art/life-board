// 안쪽 화면을 아래로 밀었을 때 맨 위에 붙는 얇은 줄: 나가는 버튼과 화면의 그림, 이름.
// 아래 메뉴의 다섯 화면에는 나오지 않는다. 어느 메뉴인지는 아래 메뉴가 늘 알려 준다.

import { button, h } from './dom.js';
import { lowHills } from './heading.js';
import { icon } from './icon.js';

/** container는 화면이 들어가는 자리이다. 돌려주는 update는 화면을 바꾸거나 다시 그린 뒤에 부른다. 밀 때는 저절로 맞춘다. */
export function createTopBar(container) {
  const place = h('span');
  const picture = h('span', { class: 'top-picture', 'aria-hidden': 'true' });
  const title = h('span', { class: 'top-title' });
  const back = button([icon('next', 'back'), place], () => container.querySelector('.back-to')?.click(), { class: 'top-back' });
  const element = h('div', { class: 'top-bar', hidden: true }, lowHills(), h('div', { class: 'top-line' }, back, picture, title));
  document.body.append(element);

  let drawn = null; // 그림을 옮겨 온 화면의 그림. 밀 때마다 다시 그리지 않는다.

  function update() {
    const exit = container.querySelector('.back-to');
    const head = container.querySelector('.page-head:not(.menu-head)');
    // 제목이 화면 위로 다 올라간 뒤에만 보인다.
    const isGone = Boolean(exit && head) && head.checkVisibility() && head.getBoundingClientRect().bottom < 0;
    element.hidden = !isGone;
    if (!isGone) return;
    place.textContent = exit.textContent;
    back.setAttribute('aria-label', exit.getAttribute('aria-label'));
    const [drawing, name] = [head.querySelector('h1').firstElementChild, head.querySelector('h1 > span:last-child')];
    if (drawn !== drawing) picture.replaceChildren(...(drawing === name ? [] : [drawing.cloneNode(true)]));
    drawn = drawing;
    title.textContent = name.textContent;
    element.className = `top-bar ${[...head.querySelector('.scene').classList].find((name) => name.startsWith('tone-'))}`;
  }

  let isWaiting = false;
  function later() {
    if (isWaiting) return;
    isWaiting = true;
    requestAnimationFrame(() => {
      isWaiting = false;
      update();
    });
  }
  window.addEventListener('scroll', later, { passive: true });
  window.addEventListener('resize', later);
  return { update };
}
