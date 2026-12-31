// 화면의 모양 검사. 브라우저 안에서 돌아가므로 바깥의 것을 쓰지 않는다.

/** 지키지 않은 것의 설명 목록. 글자 16px, 버튼 48px, 가로 스크롤 없음, 버튼끼리 겹치지 않음, 글자 대비 4.5(그림 3), 한 줄에서 고르는 버튼의 이름은 한 줄(글자를 키우면 두 줄까지), 찾기 칸에는 돋보기가 기준이다. */
export function layoutProblems() {
  const problems = [];
  const name = (element) => (element.getAttribute('aria-label') || element.textContent).trim().slice(0, 24) || element.className;
  const size = (element) => element.getBoundingClientRect();
  const isShown = (element) => size(element).width > 0 && getComputedStyle(element).visibility !== 'hidden';

  if (document.documentElement.scrollWidth > innerWidth) problems.push('가로 스크롤');

  for (const element of document.querySelectorAll('button, select, summary, input:not([type=radio], [type=checkbox])')) {
    if (!isShown(element)) continue;
    if (size(element).height < 47.9) problems.push(`낮은 버튼이나 칸: ${name(element)}`);
    if (size(element).right > innerWidth + 0.5) problems.push(`화면을 벗어남: ${name(element)}`);
    if (element.tagName === 'BUTTON' && element.scrollWidth > element.clientWidth + 1) problems.push(`버튼 글자가 넘침: ${name(element)}`);
  }

  // 서로 다른 버튼이나 칸이 같은 자리에 있으면 하나는 누를 수 없다. 접힌 답 안의 것과, 누르는 것을 뒤의 것에 넘기는 카드는 뺀다.
  const top = document.querySelector('dialog[open]') ?? document.querySelector('main');
  const pressed = [...top.querySelectorAll('button, a, summary, select, textarea, input')]
    .filter((element) => element.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true }) && getComputedStyle(element).pointerEvents !== 'none')
    .map((element) => ({ element, box: size(element) }));
  pressed.forEach(({ element, box }, index) => {
    for (const { element: other, box: at } of pressed.slice(index + 1)) {
      if (element.contains(other) || other.contains(element)) continue;
      if (Math.min(box.right, at.right) - Math.max(box.left, at.left) > 2 && Math.min(box.bottom, at.bottom) - Math.max(box.top, at.top) > 2) problems.push(`겹침: ${name(element)} / ${name(other)}`);
    }
  });

  for (const element of document.querySelectorAll('.choices button')) {
    // 네모로 놓은 것(글자체, 화면 밝기)은 설명이 함께 있어 두 줄이 될 수 있다.
    if (!isShown(element) || getComputedStyle(element.parentElement).display !== 'flex') continue;
    const text = document.createRange();
    text.selectNodeContents(element.querySelector('span') ?? element);
    const lines = Math.round(size(text).height / parseFloat(getComputedStyle(element).lineHeight));
    if (lines > (document.documentElement.dataset.size ? 2 : 1)) problems.push(`${lines}줄이 된 고르는 버튼: ${name(element)}`);
  }
  for (const element of document.querySelectorAll('main input[type=search]')) {
    if (isShown(element) && !element.closest('.find-box')?.querySelector('.icon')) problems.push(`돋보기가 없는 찾기 칸: ${name(element)}`);
  }

  const paint = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const luminance = (color) => {
    paint.fillStyle = color;
    paint.fillRect(0, 0, 1, 1);
    const [red, green, blue] = [...paint.getImageData(0, 0, 1, 1).data].map((value) => {
      const part = value / 255;
      return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const behind = (element) => {
    for (let at = element; at; at = at.parentElement) {
      const color = getComputedStyle(at).backgroundColor;
      if (color !== 'rgba(0, 0, 0, 0)') return color;
    }
    return '#fff';
  };
  for (const element of document.body.querySelectorAll('*')) {
    if (!isShown(element)) continue;
    const isIcon = element.matches('svg.icon');
    const hasText = !element.closest('svg') && [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.data.trim());
    const style = getComputedStyle(element);
    if (hasText && parseFloat(style.fontSize) < 16 && !element.closest('.copyright')) problems.push(`작은 글자: ${name(element)}`);
    if ((!hasText && !isIcon) || element.closest(':disabled')) continue;
    const [one, other] = [luminance(style.color), luminance(behind(isIcon ? element.parentElement : element))];
    const contrast = (Math.max(one, other) + 0.05) / (Math.min(one, other) + 0.05);
    if (contrast < (isIcon ? 3 : 4.5)) problems.push(`흐린 ${isIcon ? '그림' : '글자'} (${contrast.toFixed(1)}): ${name(isIcon ? element.parentElement : element)}`);
  }
  return [...new Set(problems)];
}
