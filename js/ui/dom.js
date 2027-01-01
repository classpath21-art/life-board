// 화면 요소 만들기. 글자는 항상 텍스트로 넣으며 HTML로 해석하지 않는다.

function build(element, props, children) {
  for (const [name, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (name.startsWith('on')) element.addEventListener(name.slice(2), value);
    else element.setAttribute(name, value === true ? '' : value);
  }
  element.append(...children.flat(2).filter((child) => child !== null && child !== undefined));
  return element;
}

export function h(tag, props = {}, ...children) {
  return build(document.createElement(tag), props, children);
}

/** 그림 요소. 색과 글꼴은 class로 정한다(보안 정책 때문에 style 속성은 쓸 수 없다). */
export function svg(tag, props = {}, ...children) {
  return build(document.createElementNS('http://www.w3.org/2000/svg', tag), props, children);
}

export function button(label, onclick, props = {}) {
  return h('button', { type: 'button', ...props, onclick }, label);
}

/** 글에서 금액만 굵게 한다. 그 화면에서 궁금한 답이 되는 줄에 쓰고, 덧붙인 설명에는 쓰지 않는다. */
export const amounts = (text) => text.split(/((?:약 )?\d[\d,]*원)/).filter(Boolean).map((part) => (/^(?:약 )?\d[\d,]*원$/.test(part) ? h('strong', { class: 'amount' }, part) : part));

/** "항목: 내용" 한 줄에 넣을 글자. 항목은 흐리게 보여 내용과 구분한다. */
export function labeled(label, value) {
  return [h('span', { class: 'item-label' }, `${label}:`), ' ', value];
}
