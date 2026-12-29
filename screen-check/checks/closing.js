// 창 닫기: 했는지 묻는 버튼으로 연 창은 닫거나 뒤로 가면 저장한 것이 하나도 바뀌지 않는다. 진한 버튼을 눌러야 기록한다.
import assert from 'node:assert/strict';
import { pension, sampleData } from '../data.js';

export default async function check(open) {
  const app = await open({ data: sampleData((data) => {
    data.pensions.push(pension('late', '늦은 연금', { startDate: '2025-11-24', startMonth: '2026-12', payDay: 24, amount: 200000 }));
  }) });
  const { page, dialog, button } = app;
  const saved = () => page.evaluate(() => localStorage.getItem('lifeboard:data'));
  const before = await saved();

  await button(/^복용 중인 약/).click();
  await button(/^납부 예정/).click();
  const asks = [['예시 의원 다녀왔어요?', '방문'], ['예시약 가 다 먹었어요?', '복용'], ['예시 관리비 납부했어요?', '납부'], ['늦은 연금 입금됐어요?', '입금']];
  for (const [name, word] of asks) {
    // 뒤로 가기는 브라우저가 Esc와 같게 다룬다.
    for (const leave of [() => dialog.getByRole('button', { name: '닫기' }).click(), () => page.keyboard.press('Escape')]) {
      await app.settle();
      await page.locator('main').getByRole('button', { name, exact: true }).click();
      await dialog.getByRole('button', { name: `${word} 완료로 기록` }).waitFor();
      await app.look(`1-${word}`);
      assert.equal(await saved(), before, `${name} 창을 열기만 했는데 저장이 바뀌었습니다`);
      await leave();
      await dialog.waitFor({ state: 'detached' });
      assert.equal(await saved(), before, `${name} 창을 닫았는데 저장이 바뀌었습니다`);
    }
  }
  assert.equal(await page.locator('#toast').isVisible(), false);

  // 약이 남았으면 알리고, 새로 받은 약은 네를 고를 때만 묻는다.
  const medicines = async () => (await app.stored()).items.filter(({ type }) => type === 'medicine');
  await app.settle();
  await button('예시약 가 다 먹었어요?').click();
  await app.has('아직 23일분이 남아 있습니다.', dialog);
  assert.equal(await page.locator('#next-startDate').isVisible(), false);
  await dialog.getByRole('button', { name: '네' }).click();
  assert.equal(await page.locator('#next-startDate').inputValue(), '2027-01-19');
  await app.look('2-new-medicine');
  await dialog.getByRole('button', { name: '복용 완료로 기록' }).click();
  await app.toasted('복용 완료로 기록했습니다. 새로 받은 약도 등록했습니다.');
  assert.deepEqual((await medicines()).map(({ completedAt, startDate }) => [completedAt, startDate]), [['2026-12-27', '2026-12-20'], [null, '2027-01-19']]);
  await app.undo();
  assert.equal(await saved(), before);

  // 이미 다녀온 방문을 등록하다가 닫으면 등록하지 않고 쓰던 내용이 남는다.
  await app.add();
  await page.locator('main .type-choice', { hasText: '병원' }).click();
  await page.locator('#clinicId').selectOption('b');
  await page.locator('#dueDate').fill('2026-12-20');
  const register = async () => {
    await app.submit();
    await app.look('3-visited');
    await dialog.getByRole('button', { name: '다녀왔어요', exact: true }).click();
    await dialog.getByRole('button', { name: '방문 완료로 기록' }).waitFor();
  };
  await app.submit();
  await dialog.getByRole('button', { name: '닫기' }).click();
  await register();
  await dialog.getByRole('button', { name: '닫기' }).click();
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await saved(), before);
  assert.equal(await page.locator('#dueDate').inputValue(), '2026-12-20');
  // 기록하면 방문일에 다녀온 것으로 남고, 처방받은 약의 등록 화면을 연다.
  await register();
  await dialog.getByRole('group', { name: '처방받은 약을 등록할까요?' }).getByRole('button', { name: '네' }).click();
  await dialog.getByRole('button', { name: '방문 완료로 기록' }).click();
  await app.toasted('방문 완료로 기록했습니다.');
  assert.equal((await app.stored()).items.at(-1).completedAt, '2026-12-20');
  assert.equal(await page.locator('#startDate').inputValue(), '2026-12-20');
}
