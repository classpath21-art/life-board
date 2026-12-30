// 빠르게 두 번 누르기 막기. 창이 열리거나 닫히거나 화면이 바뀐 직후 같은 자리를 다시 누르면, 그 자리에 새로 온 다른 버튼이 눌리지 않게 한다.

const REPEAT_MS = 500; // 이 시간 안에 다시 누른 것은 잘못 두 번 누른 것으로 본다.
const SAME_PLACE = 40; // 손가락이 조금 움직여도 같은 자리로 본다. 다른 버튼을 곧바로 누르는 것은 막지 않는다.

let changedAt = -Infinity;
let last = null;

/** 창이 열리거나 닫히거나 화면이 바뀔 때마다 부른다. */
export const placeChanged = () => { changedAt = performance.now(); };

/** 앱을 열 때 한 번 부른다. 키보드와 화면 읽기로 누른 것은 자리가 없으므로 막지 않는다. */
export function guardDoubleTap() {
  document.addEventListener('click', (event) => {
    if (!event.isTrusted || event.detail === 0) return;
    const { clientX: x, clientY: y } = event;
    const isSamePlace = last !== null && Math.hypot(x - last.x, y - last.y) <= SAME_PLACE;
    last = { x, y };
    if (!isSamePlace || performance.now() - changedAt >= REPEAT_MS) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, { capture: true });
}
