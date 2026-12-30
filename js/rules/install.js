// 휴대폰에 설치: 어떤 방법으로 설치할 수 있는지와 안내를 어디에 보일지.

/** 기억하는 것. 현황판의 안내를 닫았거나(closed) 이미 설치했다(installed). 없으면 null이다. */
export const INSTALL_MARKS = ['closed', 'installed'];

/**
 * isApp은 홈 화면의 아이콘으로 열었는지, canAsk는 브라우저가 설치할 수 있다고 알려 주었는지, mark는 기억한 것이다.
 * way는 ask(바로 설치), kakao(다른 브라우저로 열기), ios(공유 버튼), menu(브라우저 메뉴)이고, 설치했으면 null이다.
 * onBoard이면 현황판 맨 위에도 안내한다. 될지 모르는 menu는 전체의 앱 정보에만 둔다.
 */
export function installWay({ isApp, canAsk, userAgent, mark }) {
  if (isApp) return { way: null, onBoard: false };
  let way = 'menu';
  if (/KAKAOTALK/i.test(userAgent)) way = 'kakao';
  else if (canAsk) way = 'ask';
  else if (/iPhone|iPad|iPod/.test(userAgent)) way = 'ios';
  // 카카오톡 안과 아이폰은 설치한 앱과 기억하는 곳이 달라, 설치했는지를 이 표시로만 안다. 브라우저가 다시 설치할 수 있다고 하면 지운 것이다.
  if (mark === 'installed' && way !== 'ask') return { way: null, onBoard: false };
  return { way, onBoard: way !== 'menu' && mark === null };
}
