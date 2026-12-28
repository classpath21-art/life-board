// 현황판: 확인할 일, 방문 완료와 이어지는 물음, 실행 취소, 납부 완료, 이름 숨기기, 날이 바뀔 때.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

export default async function check(open) {
  const app = await open({ data: sampleData() });
  const { page, dialog, button } = app;
  const item = async (id) => (await app.stored()).items.find((entry) => entry.id === id);
  await app.has('지남 1건');
  await app.has('오늘 1건');
  await app.look('1-board');

  await button('둘째 예시 의원 방문 완료').click();
  await dialog.getByText('병원비를 적을까요?').waitFor();
  await app.look('2-costs');
  await page.locator('#visit-treatment-cost').pressSequentially('8000');
  await dialog.getByRole('button', { name: '저장' }).click();
  await dialog.getByText('다음 방문일을').waitFor();
  await dialog.getByRole('button', { name: '건너뛰기' }).click();
  await dialog.getByText('처방받은 약을').waitFor();
  await dialog.getByRole('button', { name: '건너뛰기' }).click();
  await app.toasted('완료');
  let done = await item('visit-today');
  assert.deepEqual([done.completedAt, done.treatmentCost], ['2026-12-27', 8000]);
  await app.undo();
  done = await item('visit-today');
  assert.deepEqual([done.completedAt, done.treatmentCost], [null, null]);

  // 매월 내는 납부를 끝내면 다음 달 납부가 생긴다.
  await app.settle();
  await button(/^납부 예정 1건/).click();
  await app.look('3-payments');
  await button('예시 관리비 납부 완료').click();
  await dialog.locator('button[type=submit]').click();
  await dialog.waitFor({ state: 'detached' });
  const paid = await item('care-12');
  assert.equal(paid.completedAt, '2026-12-27');
  assert.equal((await item(paid.nextId)).dueDate, '2027-01-28');

  // 이름을 숨긴 병원은 종류만 보인다.
  // 이번 달에는 다음 달 일정 대신 다음 날짜만 나온다.
  await app.has('방문 예정 이번 달 더 없음 · 다음 1월 8일');
  await button('모두').click();
  await button(/^방문 예정 1건/).click();
  await app.has('2027년 1월');
  // 펼친 내용은 바탕색이 다른 상자에 들어 있고 제목의 그림과 연도를 되풀이하지 않는다.
  const box = page.locator('#fold-visits .fold-box');
  const colorOf = (locator) => locator.evaluate((element) => getComputedStyle(element).backgroundColor);
  assert.notEqual(await colorOf(box), await colorOf(page.locator('.board-next .sheet')));
  assert.equal(await box.locator('svg, .tag').count(), 0);
  await app.has('방문일: 1월 8일 (금)', box);
  await button(/^복용 중인 약/).click();
  assert.ok(await page.locator('#fold-medicines .fold-box svg').count() > 0);
  assert.equal((await app.main.innerText()).includes('[object'), false);
  await app.look('4-all');
  await app.has('이름 숨김');
  assert.ok(!(await app.main.innerHTML()).includes('비밀 의원'));

  await page.clock.setSystemTime(new Date('2026-12-28T00:00:30+09:00'));
  await page.clock.runFor(16000);
  await app.has('12월 28일');
  await app.has('지남 2건');
}
