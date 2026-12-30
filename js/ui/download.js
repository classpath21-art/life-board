// 글자를 파일로 내려받는다. 기기 안에서 만들며 어디로도 보내지 않는다.

import { h } from './dom.js';

const KEEP_MS = 60000;

export function downloadText(fileName, text, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = h('a', { href: url, download: fileName });
  document.body.append(link);
  link.click();
  link.remove();
  // 바로 지우면 느린 기기에서 내려받기가 끊길 수 있다.
  setTimeout(() => URL.revokeObjectURL(url), KEEP_MS);
}
