// 지난 납부 넣기: 잘못 적은 칸 알림, 한꺼번에 넣기, 되돌리기, 복사한 내역을 붙여넣어 채우고 묻는 것 정하기.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

export default async function check(open) {
  const app = await open({ data: sampleData() });
  const { page, button } = app;
  const ids = async () => (await app.stored()).items.map(({ id }) => id);
  const before = await ids();
  await app.openAll();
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

  // 복사한 내역을 붙여넣으면 달마다 채운다. 한 달에 둘이면 묻고, 정하기 전에는 넣지 않는다.
  // 시험 여럿이 함께 돌므로 진짜 클립보드 대신 화면마다 따로 읽힌다.
  const paste = async (text) => {
    await page.evaluate((copied) => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText: async () => copied } }); }, text);
    await button('복사한 글자 붙여넣기').click();
  };
  const money = (month) => page.locator(`[data-month="${month}"] .past-amount input`);
  await button('예시 가스비 지난 납부 넣기').click();
  await app.look('3-paste');
  await paste('');
  await app.has('복사한 글자가 없습니다');
  await page.getByLabel('복사한 글자', { exact: true }).fill('날짜 없는 글');
  await button('글자에서 찾기').click();
  await app.has('날짜를 찾지 못했습니다');
  await paste('2025.08.25\n예시가스 출금 41,000원 잔액 900,000원\n2025.07.31\n예시가스 출금 32,000원 잔액 941,000원\n2025.07.01\n예시가스 출금 33,000원 잔액 973,000원\n2024.12.26\n예시가스 출금 88,000원 잔액 812,000원');
  await app.has('2달을 채웠습니다. 2025년 1달, 2024년 1달입니다. 맞는지 보고 넣으세요. 아래에서 정해 주실 것이 1건 있습니다.');
  await app.has('2025년 7월에 낸 돈은 얼마인가요? 이 달에 2건이 있습니다.');
  assert.equal(await money('2025-08').inputValue(), '41,000');
  await app.look('4-ask');
  await app.submit();
  await app.has('테두리가 있는 것을 먼저 정해 주세요');
  assert.deepEqual(await ids(), before);
  await button('1일 33,000원').click();
  assert.deepEqual([await money('2025-07').inputValue(), await page.locator('[data-month="2025-07"] .past-day input').inputValue()], ['33,000', '1']);
  await app.has('3건 넣기 · 162,000원');
  await app.look('5-filled');
  // 같은 것을 또 붙여넣어도 늘지 않고, 손으로 고친 달은 그대로 둔다.
  await money('2025-08').fill('42,000');
  await paste('2025.08.25\n예시가스 출금 41,000원 잔액 900,000원\n2024.12.26\n예시가스 출금 88,000원 잔액 812,000원');
  await app.has('새로 채운 달이 없습니다. 직접 적어 둔 달의 1건은 그대로 두었습니다.');
  assert.equal(await money('2025-08').inputValue(), '42,000');
  // 은행 내역처럼 금액이 나란하면 한 번 골라 여러 달을 채운다.
  await paste('2025-05-26 예시가스 51,000 700,000\n2025-04-25 예시가스 52,000 751,000');
  await button(/^51,000원$/).click();
  assert.deepEqual([await money('2025-05').inputValue(), await money('2025-04').inputValue()], ['51,000', '52,000']);
  await app.submit();
  await app.toasted('지난 납부 5건을 넣었습니다');
  const pasted = (await app.stored()).items.filter(({ id }) => !before.includes(id)).map(({ dueDate, amount }) => [dueDate, amount]).sort();
  assert.deepEqual(pasted, [['2024-12-26', 88000], ['2025-04-25', 52000], ['2025-05-26', 51000], ['2025-07-01', 33000], ['2025-08-25', 42000]]);
  await app.undo();
  assert.deepEqual(await ids(), before);
}
