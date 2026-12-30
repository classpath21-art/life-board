// 오늘 복용: 먹었어요, 건너뛰기, 기록 취소, 복용 기록 화면.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

export default async function check(open) {
  const app = await open({ data: sampleData() });
  const { page, button } = app;
  const top = button(/오늘 먹을 약|오늘 약을/);
  const isOpen = async () => (await top.getAttribute('aria-expanded')) === 'true' && await button(/^복용 기록 보기/).isVisible();
  const doses = async () => (await app.stored()).doses.map(({ slot, status, time }) => [slot, status, time]);
  await app.has('오늘 먹을 약 2개 남았어요');
  // 둥근 그림은 약 하나에 한 칸이고, 모두 기록하면 이어진 원이다.
  const ring = async () => [await page.locator('.ring-done').count(), await page.locator('.ring-left').count(), await page.locator('.ring').getAttribute('aria-label')];
  assert.deepEqual(await ring(), [0, 2, '2개 중 0개 기록함']);
  // 기록할 시간이면 펼쳐져 있고, 직접 접었다 펼 수 있다.
  assert.ok(await isOpen());
  await top.click();
  assert.ok(!(await isOpen()));
  await top.click();
  await button('예시약 가 먹었어요?').first().click();
  assert.deepEqual(await doses(), [['morning', 'taken', '11:30']]);
  await app.has('오늘 먹을 약 1개 남았어요');
  assert.deepEqual(await ring(), [1, 1, '2개 중 1개 기록함']);
  assert.ok(!(await isOpen()), '기록을 마치면 접힌다');
  await app.look('1-taken');
  await app.undo();
  assert.deepEqual(await doses(), []);
  await app.settle();
  await button('예시약 가 건너뛰기').first().click();
  assert.deepEqual((await doses())[0].slice(0, 2), ['morning', 'skipped']);
  // 아침에 접어 두어도 자기 전 시간이 되면 다시 펼쳐진다.
  await top.click();
  await top.click();
  assert.ok(!(await isOpen()));
  await page.clock.setSystemTime(new Date('2026-12-27T22:00:30+09:00'));
  await page.clock.runFor(16000);
  await app.has('지금 기록할 시간: 자기 전 오후 10:00');
  assert.ok(await isOpen());
  await button('예시약 가 먹었어요?').click();
  await app.has('오늘 약을 모두 기록했어요');
  assert.ok(!(await isOpen()));
  // 모두 기록해도 칸은 나뉘어 있다.
  assert.deepEqual(await ring(), [2, 0, '2개 중 2개 기록함']);
  assert.ok(await page.locator('.ring-done').first().getAttribute('stroke-dasharray'));
  await app.look('1-all-done');
  // 연 곳으로 돌아간다.
  await top.click();
  await button(/^복용 기록 보기/).click();
  await page.locator('.back-to').filter({ hasText: '현황판' }).click();
  assert.equal(await app.title(), '현황판');
  await app.openAll();
  await button(/^복용 기록/).click();
  await app.look('2-history');
}
