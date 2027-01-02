// 붙여넣는 상자: 복사한 글자 붙여넣기 버튼과, 클립보드를 읽지 못할 때의 글자 칸, 찾은 결과를 알리는 글.
// 버튼을 누를 때만 읽고, 읽은 글은 저장하거나 보내지 않는다.

/**
 * onText(글)은 읽은 글을 앱에 넘긴다. hint는 무엇을 복사해 오는지 알리는 글이다.
 * { element, paste: 버튼, tell(글) 알리기, setHint(글), setUsed(참이면 저장하지 않는다는 글을 뺀다) }를 돌려준다.
 */
export function createPasteBox({ hint, onText, parts: { h, button, icon } }) {
  const about = h('p', { class: 'hint' }, hint);
  const privacy = h('p', { class: 'hint' }, '붙여넣은 글자는 저장하지 않습니다.');
  const notice = h('p', { class: 'past-notice', role: 'status', hidden: true });
  const text = h('textarea', { rows: '4', autocomplete: 'off', 'aria-label': '복사한 글자' });
  const typing = h('div', { class: 'past-typing field', hidden: true }, text, button('글자에서 찾기', () => give(text.value)));
  const paste = button([icon('note'), '복사한 글자 붙여넣기'], read);

  function tell(message) {
    notice.textContent = message;
    notice.hidden = message === '';
  }

  function give(copied) {
    if (onText(copied) === false) return;
    text.value = '';
    typing.hidden = true;
  }

  async function read() {
    let copied = null;
    try {
      copied = await navigator.clipboard.readText();
    } catch {
      // 허용하지 않았거나 읽을 수 없는 브라우저이면 직접 붙여넣게 한다.
    }
    if (copied !== null && copied.trim() !== '') {
      give(copied);
      return;
    }
    typing.hidden = false;
    tell(copied === null ? '복사한 글자를 읽지 못했습니다. 아래 칸을 길게 눌러 붙여넣으세요.' : '복사한 글자가 없습니다. 내역의 글자를 먼저 복사해 오세요.');
  }

  return {
    element: h('div', { class: 'panel past-paste' }, about, paste, typing, notice, privacy),
    paste, tell,
    setHint: (words) => { about.textContent = words; },
    setUsed: (isUsed) => { privacy.hidden = isUsed; },
  };
}
