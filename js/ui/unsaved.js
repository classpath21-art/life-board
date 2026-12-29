// 저장하지 않은 내용이 있는지 알아보기. 칸의 값, 고른 버튼, 넣은 사진을 처음과 견준다.

/** element 안의 칸에 지금 들어 있는 것의 목록. */
export const formState = (element) => [...element.querySelectorAll('input:not([type="file"]), select, textarea, [aria-pressed], .photo-preview canvas')]
  .map((control) => {
    if (control.tagName === 'CANVAS') return control; // 사진을 바꾸면 새로 그리므로 같은 것인지만 본다.
    if (control.hasAttribute('aria-pressed')) return control.getAttribute('aria-pressed');
    return control.type === 'checkbox' || control.type === 'radio' ? control.checked : control.value;
  });

/** 처음의 목록과 달라졌으면 true. */
export function isChanged(element, start) {
  const now = formState(element);
  return now.length !== start.length || now.some((value, index) => value !== start[index]);
}
