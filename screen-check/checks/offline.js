// 오프라인 실행: 인터넷 없이 열고 고치기, 새 버전 받기, 외부 연결 막기.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

export default async function check(open) {
  const app = await open({ data: sampleData(), offline: true });
  const { page, context, server } = app;
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  assert.ok(await page.evaluate(() => navigator.serviceWorker.controller !== null));
  const before = await app.stored();

  // 브라우저에 예전 파일이 남아 있어도 새 버전을 받고 데이터는 그대로 둔다.
  server.patch.set('js/ui/board.js', (text) => text.replace("'현황판'", "'새 현황판'"));
  await page.reload();
  assert.equal(await app.title(), '새 현황판');
  assert.deepEqual(await app.stored(), before);

  // 5초 안에 다 못 받으면 지금 것으로 열고, 뒤에서 마저 받아 알린다. 저절로 바꾸지 않는다.
  const notice = page.locator('.update');
  assert.equal(await notice.innerText(), '');
  const slowly = async (from, to, open) => {
    let release;
    server.hold = new Promise((resolve) => { release = resolve; });
    server.patch.set('js/ui/board.js', (text) => text.replace("'현황판'", `'${to}'`));
    await open();
    assert.equal(await app.title(), from);
    assert.equal(await notice.innerText(), '');
    server.hold = null;
    release();
    await notice.getByText('새 버전이 있습니다').waitFor();
    assert.equal(await app.title(), from);
  };
  await slowly('새 현황판', '둘째 현황판', () => page.reload({ timeout: 20000 }));
  await app.look('1-update');

  // 쓰던 내용이 있으면 새로 열기 전에 묻는다.
  await app.add();
  await page.locator('main .type-choice', { hasText: '병원' }).click();
  await page.locator('#memo').fill('쓰던 내용');
  await notice.getByRole('button', { name: '새로 열기' }).click();
  await app.dialog.getByRole('button', { name: '계속 쓰기' }).click();
  assert.equal(await page.locator('#memo').inputValue(), '쓰던 내용');
  await app.menu('현황판');
  const reopen = async (title) => {
    await notice.getByRole('button', { name: '새로 열기' }).click();
    if (await app.dialog.isVisible()) await app.dialog.getByRole('button', { name: '나가기' }).click();
    await page.locator('h1', { hasText: title }).waitFor();
    assert.equal(await notice.innerText(), '');
    assert.deepEqual(await app.stored(), before);
  };
  await reopen('둘째 현황판');

  // 앱을 닫지 않고 돌아와도 새 버전을 찾는다.
  await slowly('둘째 현황판', '셋째 현황판', async () => {
    await page.clock.runFor(11 * 60 * 1000);
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  });
  await reopen('셋째 현황판');

  // 버전 화면에서 눌러 확인한다. 최신, 새 버전, 확인하지 못함을 알리고 맨 위의 알림과 겹치지 않는다.
  const openVersion = async () => {
    await app.openAll();
    await app.button(/^버전/).click();
  };
  const status = page.locator('.version-status');
  await openVersion();
  assert.equal(await status.isVisible(), false);
  await app.has('© 2026 하루챙김 Life Board');
  assert.ok(await page.locator('.copyright img').evaluate((image) => image.complete && image.naturalWidth > 0));
  await app.look('2-version');
  // 같은 날 여러 번 고쳐도 구분되도록 시각까지 보인다.
  assert.match(await app.text(page.locator('.version .hint')), /^\d{4}년 \d+월 \d+일 (오전|오후) \d+:\d{2}에 고침$/);
  // 접혀 있어도 버전마다 바뀐 것이 한 줄로 보인다.
  await app.button(/^바뀐 내용 10개/).click();
  const summaries = page.locator('.help summary .row-note');
  assert.equal(await summaries.count(), 10);
  assert.ok((await summaries.evaluateAll((all) => all.map((note) => note.getBoundingClientRect().height))).every((height) => height < 30), '요약이 두 줄입니다');
  const titles = await page.locator('.help summary').allInnerTexts();
  assert.ok(titles.every((title) => /^버전 \d+ · \d+월 \d+일 (오전|오후) \d+:\d{2}/.test(title)), titles.join(', '));
  await app.look('2-version-list');
  await app.button('새 버전 확인').click();
  await status.getByText('✓ 최신 버전입니다').waitFor();
  await app.look('2-version-latest');
  // 묻기 전부터 받던 것의 결과로 최신이라고 답하지 않는다.
  const ask = () => page.evaluate(async () => {
    const { active } = await navigator.serviceWorker.ready;
    const { port1, port2 } = new MessageChannel();
    const answer = new Promise((resolve) => { port1.onmessage = ({ data }) => resolve(data); });
    active.postMessage('check-update', [port2]);
    return answer;
  });
  const early = ask();
  await page.waitForTimeout(60);
  server.patch.set('js/ui/board.js', (text) => text.replace("'현황판'", "'넷째 현황판'"));
  await app.button('새 버전 확인').click();
  await early;
  await status.getByText('새 버전이 있습니다').waitFor();
  assert.equal(await notice.isVisible(), false);
  assert.equal(await app.button('새 버전 확인').count(), 0);
  await app.look('2-version-ready');
  await app.button('새로 열기').click();
  await notice.waitFor({ state: 'hidden' });
  await app.menu('현황판');
  await page.locator('h1', { hasText: '넷째 현황판' }).waitFor();

  // 새 버전에서 파일을 옮기거나 지워 예전 목록의 파일이 없어도 확인하고 받는다(버전 117에서 118로 갈 때 실패했다).
  await openVersion();
  await page.waitForTimeout(3000); // 앱을 연 직후에는 브라우저가 스스로 서비스 워커를 새로 받아 문제가 드러나지 않는다.
  server.patch.set('icons/hills-180.png', () => { throw new Error('지운 파일'); });
  server.patch.set('sw.js', (text) => text.replace("'./icons/hills-180.png',", ''));
  server.patch.set('js/ui/board.js', (text) => text.replace("'현황판'", "'다섯째 현황판'"));
  await app.button('새 버전 확인').click();
  await status.getByText('새 버전이 있습니다').waitFor();
  await app.button('새로 열기').click();
  await notice.waitFor({ state: 'hidden' });
  await app.menu('현황판');
  await page.locator('h1', { hasText: '다섯째 현황판' }).waitFor();
  assert.deepEqual(await app.stored(), before);

  await openVersion();
  const errorsBefore = app.errors.length;
  await server.close();
  await app.button('새 버전 확인').click();
  await status.getByText('확인하지 못했습니다').waitFor();
  await app.look('2-version-failed');
  app.errors.splice(errorsBefore); // 끊긴 인터넷으로 브라우저가 남긴 오류
  await page.close();
  const later = await context.newPage();
  await later.goto(server.url);
  assert.equal(await later.locator('h1').innerText(), '다섯째 현황판');
  await later.locator('.nav').getByRole('button', { name: '지출' }).click();
  assert.equal(await later.locator('h1').innerText(), '지출');
  // 음식 자료도 인터넷 없이 읽는다.
  await later.locator('.nav').getByRole('button', { name: '전체' }).click();
  await later.getByRole('button', { name: /^칼로리·당 찾기/ }).first().click();
  await later.getByText('자료: 식품의약품안전처').waitFor();

  // 콘텐츠 보안 정책이 밖으로 나가는 연결을 막는다. 막은 것도 요청과 오류로 남으므로 여기서만 지운다.
  assert.deepEqual(app.outside, []);
  const known = app.errors.length;
  const blocked = await later.evaluate(async () => {
    const directives = [];
    document.addEventListener('securitypolicyviolation', (event) => directives.push(event.effectiveDirective));
    await fetch('https://example.com/').then(() => directives.push('연결됨'), () => {});
    new Image().src = 'https://example.com/a.png';
    await new Promise((resolve) => { setTimeout(resolve, 300); });
    return directives;
  });
  assert.deepEqual(blocked.sort(), ['connect-src', 'img-src']);
  app.errors.splice(known);
  app.outside.length = 0;
}
