// 글자체와 글자 크기: 고르기, 되돌리기, 못 받았을 때, 인터넷 없이 열기, 가장 큰 글자로 주요 화면 보기.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

const stateOf = (page) => page.evaluate(() => ({
  size: parseFloat(getComputedStyle(document.documentElement).fontSize),
  family: getComputedStyle(document.querySelector('nav button')).fontFamily.split(',')[0].replaceAll('"', ''),
  fonts: [...document.fonts].filter(({ status }) => status === 'loaded').map(({ family, weight }) => `${family.replaceAll('"', '')} ${weight}`),
}));

export default async function check(open) {
  // 물어볼 것이 있는 방문 카드에는 버튼이 둘이다. 글자를 키워도 겹치지 않아야 한다.
  const app = await open({ data: sampleData((data) => { data.questions = [{ id: 'q', clinicId: 'a', text: '예시 질문', asked: false }]; }), offline: true });
  const { page, context, button } = app;
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  assert.deepEqual(await stateOf(page), { size: 16, family: 'system-ui', fonts: [] }, '기본은 글꼴을 받지 않는다');
  await app.openAll();
  await app.has('기본 · 기본 크기', button(/^글자체와 크기/));
  await button(/^글자체와 크기/).click();
  const reset = button('기본으로 되돌리기');
  assert.equal(await reset.isVisible(), false);
  await app.look('1-default');

  // 크기는 바로 바뀌고 저장된다.
  const sizes = page.getByRole('group', { name: '글자 크기' });
  const faces = page.getByRole('group', { name: '글자체' });
  const picked = (group) => group.locator('[aria-pressed="true"]').innerText();
  await sizes.getByRole('button', { name: '아주 크게' }).click();
  await reset.waitFor();
  assert.equal((await stateOf(page)).size, 20.8);

  // 인터넷이 없어 글꼴을 못 받으면 까닭을 알리고 쓰던 글자체를 그대로 둔다. 다시 고르면 다시 받는다.
  await context.setOffline(true);
  await faces.getByRole('button', { name: /^둥근 고딕/ }).click();
  await page.getByRole('alert').filter({ hasText: '글자체를 받지 못했습니다. 인터넷 연결을 확인하고 다시 골라 주세요.' }).waitFor();
  assert.match(await picked(faces), /^기본/);
  assert.equal((await stateOf(page)).family, 'system-ui');
  app.errors.length = 0; // 브라우저가 못 받은 파일을 적은 것이다.
  await app.look('2-failed');
  await context.setOffline(false);
  await faces.getByRole('button', { name: /^둥근 고딕/ }).click();
  await faces.locator('[aria-pressed="true"]', { hasText: '둥근 고딕' }).waitFor();
  assert.deepEqual(await stateOf(page), { size: 20.8, family: 'Haru Round', fonts: ['Haru Round 400', 'Haru Round 700'] });
  await app.hasNot('받지 못했습니다');
  await app.look('3-round');
  await faces.getByRole('button', { name: /^고딕/ }).click();
  await faces.locator('[aria-pressed="true"]', { hasText: /^고딕/ }).waitFor();

  // 한 번 받은 글자체는 인터넷 없이 새로 열어도 나온다.
  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => [...document.fonts].filter(({ status }) => status === 'loaded').length === 2);
  assert.deepEqual(await stateOf(page), { size: 20.8, family: 'Haru Gothic', fonts: ['Haru Gothic 400', 'Haru Gothic 700'] });
  await context.setOffline(false);

  // 가장 큰 글자로 주요 화면을 본다.
  await app.look('4-board');
  await page.locator('main').getByRole('button', { name: '예시 의원 다녀왔어요?', exact: true }).click();
  await app.dialog.getByRole('button', { name: '닫기' }).click();
  for (const name of [/^지출과 연금 현황/, /^납부 예정/]) await button(name).click();
  await button(/^지출과 연금 현황/).evaluate((fold) => fold.scrollIntoView());
  await app.look('4-totals');
  for (const menu of ['일정', '지출', '연금', '전체']) {
    await app.menu(menu);
    await app.look(`4-${menu}`);
  }
  await button(/^복용 기록/).first().click();
  await app.look('4-doses');
  await app.menu('지출');
  await button('연별').click();
  const chart = page.locator('.pay-chart');
  await chart.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  // 아래의 달 숫자가 서로 붙지 않는다.
  const months = await chart.locator('text[text-anchor="middle"]').evaluateAll((all) => all.map((text) => text.getBoundingClientRect()).map(({ left, right }) => [left, right]).sort(([a], [b]) => a - b));
  assert.ok(months.slice(1).every(([left], index) => left > months[index][1]), '달 숫자가 붙었습니다');
  const { x, y, width } = await chart.boundingBox();
  await page.mouse.click(x + (width * 5) / 24, y + 80);
  await app.has('2월보다', page.locator('.month-compare'));
  await app.look('4-year');

  // 되돌리면 둘 다 기본이다.
  await app.openAll();
  await app.has('고딕 · 아주 크게', button(/^글자체와 크기/));
  await button(/^글자체와 크기/).click();
  await reset.click();
  await reset.waitFor({ state: 'hidden' });
  assert.deepEqual([await picked(sizes), (await picked(faces)).split('\n')[0]], ['기본', '기본']);
  const last = await stateOf(page);
  assert.deepEqual([last.size, last.family], [16, 'system-ui']);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('lifeboard:letters'))), { face: 'system', size: 'normal' });
}
