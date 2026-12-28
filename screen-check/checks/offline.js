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
  server.patch.set('js/ui/board.js', (text) => text.replace("'현황판')", "'새 현황판')"));
  await page.reload();
  assert.equal(await app.title(), '새 현황판');
  assert.deepEqual(await app.stored(), before);

  await server.close();
  await page.close();
  const later = await context.newPage();
  await later.goto(server.url);
  assert.equal(await later.locator('h1').innerText(), '새 현황판');
  await later.locator('.nav').getByRole('button', { name: '지출' }).click();
  assert.equal(await later.locator('h1').innerText(), '지출');
  // 음식 자료도 인터넷 없이 읽는다.
  await later.locator('.nav').getByRole('button', { name: '전체' }).click();
  await later.getByRole('button', { name: /^칼로리 찾기/ }).click();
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
