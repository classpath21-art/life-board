// 지난 납부 넣기: 잘못 적은 칸 알림, 한꺼번에 넣기, 되돌리기.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

export default async function check(open) {
  const app = await open({ data: sampleData() });
  const { page, button } = app;
  const ids = async () => (await app.stored()).items.map(({ id }) => id);
  const before = await ids();
  await app.menu('전체');
  await button(/^납부 대상 관리/).click();
  await app.look('1-payees');
  await button(/^예시 가스비/).click();
  await app.look('1-open');
  await button('예시 가스비 지난 납부 넣기').click();
  await button(/2025년|이전/).first().click();
  await app.has('2025년');
  const amounts = page.locator('.past-amount input');
  await amounts.first().fill('만원');
  await app.submit();
  assert.ok(await page.locator('[aria-invalid]').first().isVisible());
  assert.deepEqual(await ids(), before);
  await app.look('2-wrong');
  await amounts.first().fill('81000');
  await page.locator('.past-day input').first().fill('10');
  await app.submit();
  await app.toasted('지난 납부 1건을 넣었습니다');
  const added = (await app.stored()).items.filter(({ id }) => !before.includes(id));
  assert.equal(added.length, 1);
  assert.deepEqual([added[0].payeeId, added[0].amount, added[0].dueDate.slice(0, 4), added[0].completedAt], ['gas', 81000, '2025', added[0].dueDate]);
  await app.undo();
  assert.deepEqual(await ids(), before);
}
