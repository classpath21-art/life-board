// 휴대폰에 설치: 설치하기 전에만 나오는 안내, 닫기, 카카오톡과 아이폰의 안내. 진짜 설치는 휴대폰에서만 볼 수 있어 브라우저의 알림을 흉내 낸다.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

const as = (name) => `Object.defineProperty(navigator, 'userAgent', { get: () => '${name}' })`;
const offer = () => {
  const event = new Event('beforeinstallprompt', { cancelable: true });
  event.prompt = async () => { window.asked = (window.asked ?? 0) + 1; };
  event.userChoice = Promise.resolve({ outcome: 'accepted' });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

export default async function check(open) {
  // 처음 연 앱. 브라우저가 설치할 수 있다고 알리면 맨 위에 나온다.
  const app = await open();
  const { page, button } = app;
  const card = page.locator('.install');
  assert.equal(await card.count(), 0);
  assert.equal(await page.evaluate(offer), true);
  await card.waitFor();
  await app.look('1-first');
  await button('설치 안내 닫기').click();
  await app.toasted('전체의 앱 정보에서');
  assert.equal(await card.count(), 0);
  await page.reload();
  await page.evaluate(offer);
  assert.equal(await card.count(), 0);

  // 닫은 뒤에는 전체에서 설치한다. 설치하면 그 줄도 사라진다.
  await app.openAll();
  await button(/^휴대폰에 설치/).scrollIntoViewIfNeeded();
  await app.look('2-settings');
  await button(/^휴대폰에 설치/).click();
  assert.equal(await page.evaluate(() => window.asked), 1);
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await app.toasted('설치했습니다');
  assert.equal(await button(/^휴대폰에 설치/).isVisible(), false);
  await app.has('앱 정보 4개');
  await page.reload();
  assert.equal(await card.count(), 0);
  app.finish();
  await app.close();

  // 쓰던 기록이 있어도 설치하기 전이면 맨 위에 나온다.
  const used = await open({ data: sampleData() });
  await used.page.evaluate(offer);
  await used.page.locator('.install').getByRole('button', { name: '설치', exact: true }).click();
  assert.equal(await used.page.evaluate(() => window.asked), 1);
  used.finish();
  await used.close();

  for (const [name, agent, title, step] of [['3-kakao', 'Android KAKAOTALK 25', '크롬에서 열어 주세요', '다른 브라우저로 열기'], ['4-ios', 'iPhone Safari', '휴대폰에 설치', '홈 화면에 추가']]) {
    const other = await open({ init: { content: as(agent) } });
    await other.has(title, other.page.locator('.install'));
    await other.look(name);
    await other.page.locator('.install').getByRole('button', { name: '방법 보기' }).click();
    await other.has(step, other.dialog);
    await other.look(`${name}-guide`);
    await other.dialog.getByRole('button', { name: '확인' }).click();
    if (name === '3-kakao') {
      other.finish();
      await other.close();
    }
  }
}
