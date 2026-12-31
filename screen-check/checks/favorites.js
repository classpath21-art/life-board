// 자주 쓰는 것: 고르기, 네 개까지, 전체 화면의 위쪽, 처음 모습으로 되돌리기.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

export default async function check(open) {
  const app = await open({ data: sampleData() });
  const { page, button, toast } = app;
  const box = (name) => page.locator('main').getByRole('checkbox', { name: new RegExp(`^${name}`) });
  const picked = () => page.locator('.favorite[aria-checked="true"]').evaluateAll((all) => all.map((one) => `${one.querySelector('.question-box').textContent} ${one.querySelector('strong').textContent}`).sort());
  const tools = () => page.locator('.tool').evaluateAll((all) => all.map((one) => one.querySelector('strong').textContent));
  const reset = button('처음 모습으로 되돌리기');
  const first = ['1 복용 기록', '2 칼로리·당 찾기', '3 백업과 복원', '4 사용 방법'];

  await app.openAll();
  await button(/^자주 쓰는 것/).click();
  assert.deepEqual(await picked(), first);
  assert.ok(await reset.isDisabled());
  await app.has('지금이 처음 모습입니다.');
  await app.look('1-first');

  // 네 개가 차 있으면 더하지 않고 알린다. 빼면 뒤의 차례가 당겨지고, 새로 고른 것은 맨 뒤에 놓인다.
  await box('약 관리').click();
  await app.toasted('4개까지 고를 수 있습니다');
  assert.deepEqual(await picked(), first);
  await box('칼로리·당 찾기').click();
  await box('사용 방법').click();
  await box('약 관리').click();
  await box('병원에서 보여 주기').click();
  assert.deepEqual(await picked(), ['1 복용 기록', '2 백업과 복원', '3 약 관리', '4 병원에서 보여 주기']);
  await toast.getByRole('button', { name: '닫기' }).click();
  await reset.scrollIntoViewIfNeeded();
  await app.look('2-picked');

  // 전체의 위쪽이 바뀌고, 뺀 것도 묶음에 있다. 여기서 연 화면은 전체로 나간다.
  await button('전체 화면으로 돌아가기').click();
  assert.deepEqual(await tools(), ['복용 기록', '백업과 복원', '약 관리', '병원에서 보여 주기']);
  await page.evaluate(() => window.scrollTo(0, 0));
  await app.look('3-settings');
  await page.locator('.tool').nth(3).click();
  assert.equal(await app.title(), '병원에서 보여 주기');
  await button('전체 화면으로 돌아가기').click();
  await app.openAll();
  await page.locator('.settings .row').filter({ hasText: '칼로리·당 찾기' }).click();
  assert.equal(await app.title(), '칼로리·당 찾기');

  // 앱을 새로 열어도 남는다. 되돌리고, 되돌린 것을 취소한다.
  await page.reload();
  await app.openAll();
  assert.equal((await tools())[2], '약 관리');
  await button(/^자주 쓰는 것/).click();
  await reset.click();
  await app.toasted('처음 모습으로 되돌렸습니다');
  assert.deepEqual(await picked(), first);
  await app.look('4-reset');
  await app.undo();
  assert.deepEqual(await picked(), ['1 복용 기록', '2 백업과 복원', '3 약 관리', '4 병원에서 보여 주기']);

  // 실손보험 청구를 두면 전체에서 바로 열고 전체로 나간다.
  await box('병원에서 보여 주기').click();
  await box('실손보험 청구').click();
  await button('전체 화면으로 돌아가기').click();
  await app.has('실손보험 청구', page.locator('.tools'));
  assert.deepEqual(await page.locator('.settings .section-title:visible').allInnerTexts(), ['자주 쓰는 것 4개', '모든 기능 27개']);
  await app.look('5-claims');
  await page.locator('.tool').nth(3).click();
  assert.equal(await app.title(), '실손보험 청구');
  assert.equal(await page.locator('.nav [aria-current]').innerText(), '전체');
  await button('전체 화면으로 돌아가기').click();
  assert.equal(await app.title(), '전체');
  await app.openAll();
  await button(/^자주 쓰는 것/).click();

  // 모두 빼면 위쪽을 비운다.
  for (const name of ['복용 기록', '백업과 복원', '약 관리', '실손보험 청구']) await box(name).click();
  await button('전체 화면으로 돌아가기').click();
  assert.equal(await page.locator('.tools').isVisible(), false);
  assert.deepEqual(await page.locator('.settings .section-title:visible').allInnerTexts(), ['모든 기능 27개']);
}
