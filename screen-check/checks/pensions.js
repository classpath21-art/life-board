// 연금: 처음 안내, 추가, 현황판의 확인할 일, 입금 확인과 되돌리기, 건너뛰기, 연별, 내 연금, 떠 있는 버튼.
import assert from 'node:assert/strict';
import { pension, sampleData } from '../data.js';

const deposit = (pensionId, month, amount) => ({
  id: `${pensionId}-${month}`, pensionId, month, dueDate: `${month}-24`, receivedDate: `${month}-24`, amount, bank: '예시은행', memo: '', skipped: false,
});

export default async function check(open) {
  // 처음 연 앱에서 연금부터 등록한다.
  const empty = await open();
  await empty.button(/^받는 연금/).click();
  assert.equal(await empty.title(), '새 연금 추가');
  assert.equal(await empty.page.locator('#add').isVisible(), false);
  await empty.submit();
  await empty.has('연금 종류를 골라 주세요.');
  await empty.look('1-errors');
  await empty.page.locator('#pension-kind').selectOption('insurance');
  await empty.page.locator('#pension-name').fill('예시 연금');
  await empty.page.locator('#pension-payDay').selectOption('25');
  await empty.button('다음 영업일').click();
  await empty.page.locator('#pension-startMonth').fill('2026-12');
  await empty.page.locator('#pension-amount').pressSequentially('350000');
  await empty.button('정한 기간').click();
  await empty.page.locator('#pension-endMonth').fill('2027-11');
  // 12월 25일(금)은 성탄절이라 주말을 지나 28일(월)에 들어온다.
  await empty.has('다음 입금 예정일: 12월 28일 (월)');
  await empty.has('앞으로 12번 받습니다.');
  await empty.look('2-form');
  await empty.submit();
  await empty.toasted('연금을 추가했습니다');
  assert.equal(await empty.title(), '연금');
  await empty.has('입금 예정 350,000원');
  await empty.menu('현황판');
  await empty.has('입금 예정 1건');
  await empty.has('오늘 확인할 일이 없습니다.');

  const app = await open({ data: sampleData((data) => {
    data.pensions.push(pension('late', '늦은 연금', { startMonth: '2025-11', payDay: 24, amount: 200000 }), pension('hidden', '비밀 연금', { payDay: 24, startMonth: '2026-12', sensitive: true }));
    data.deposits.push(deposit('late', '2025-11', 180000), deposit('late', '2025-12', 180000));
    for (let month = 1; month <= 11; month += 1) data.deposits.push(deposit('late', `2026-${String(month).padStart(2, '0')}`, 190000));
  }) });
  const { page, dialog, button } = app;
  const stored = async (id = 'late') => (await app.stored()).deposits.find(({ pensionId, month }) => pensionId === id && month === '2026-12');
  await app.has('지남 3건');
  await app.has('연금 (이름 숨김)');
  await app.hasNot('비밀 연금');
  await app.look('3-board');

  await button('늦은 연금 입금 확인').click();
  await app.has('지난번(11월분) 190,000원보다 ▲ 10,000원', dialog);
  await page.locator('#deposit-amount').fill('');
  await page.locator('#deposit-amount').pressSequentially('205000');
  await app.has('190,000원보다 ▲ 15,000원', dialog);
  await app.look('4-dialog');
  await page.locator('#deposit-date').fill('2026-12-28');
  await dialog.locator('button[type=submit]').click();
  await app.has('오늘이나 지난 날짜여야 합니다.', dialog);
  await page.locator('#deposit-date').fill('2026-12-24');
  await dialog.locator('button[type=submit]').click();
  await app.toasted('다음 예정일: 2027년 1월 25일 (월)');
  assert.deepEqual([(await stored()).amount, (await stored()).receivedDate], [205000, '2026-12-24']);
  assert.equal((await app.stored()).pensions.find(({ id }) => id === 'late').amount, 205000);
  // 알림은 떠 있는 버튼을 가리지 않는다.
  const [toast, add] = [await app.toast.boundingBox(), await page.locator('#add').boundingBox()];
  assert.ok(toast.y + toast.height <= add.y, '알림이 등록 버튼을 가립니다');
  await app.look('5-toast');
  await app.undo();
  assert.equal(await stored(), undefined);
  assert.equal((await app.stored()).pensions.find(({ id }) => id === 'late').amount, 200000);

  await app.menu('연금');
  await app.has('이번 달 받은 연금');
  await app.look('6-month');
  await app.settle();
  await button(/^늦은 연금/).click();
  await dialog.getByRole('button', { name: '이번은 건너뛰기' }).click();
  await app.toasted('건너뛰었습니다');
  assert.equal((await stored()).skipped, true);
  await app.settle();
  await button(/^늦은 연금/).click();
  await dialog.getByRole('button', { name: '건너뛰기 취소' }).click();
  await app.toasted('다시 나옵니다');
  assert.equal(await stored(), undefined);

  await app.settle();
  await button(/^늦은 연금/).click();
  await dialog.locator('button[type=submit]').click();
  await app.toasted('입금을 확인했습니다');
  await button('연별').click();
  await app.has('올해 받은 연금');
  await app.has('2,290,000원');
  await app.has('2025년 1~11월');
  await app.look('7-year');
  await button(/^2025년/).click();
  await app.has('360,000원');

  // 내 연금에서 고치고 지운다. 입금 기록이 있으면 지우지 않는다.
  await button('내 연금').click();
  await app.look('8-list');
  await button('늦은 연금 수정').click();
  await app.look('9-edit');
  assert.equal(await page.locator('#pension-startMonth').inputValue(), '2027-01');
  await button('삭제').click();
  await app.toasted('입금 기록 14건');
  await button('수정 저장').click();
  assert.equal((await app.stored()).pensions.find(({ id }) => id === 'late').startMonth, '2025-11');
  await button('예시 연금보험 수정').click();
  await button('삭제').click();
  await dialog.getByRole('button', { name: '삭제' }).click();
  await app.toasted('연금을 삭제했습니다');
  await app.undo();
  assert.equal((await app.stored()).pensions.length, 3);

  // 화면마다 떠 있는 버튼의 글자가 다르고, 누르면 그 등록 화면이 열린다.
  for (const [menu, label, title] of [['현황판', '등록', '등록'], ['일정', '등록', '등록'], ['지출', '납부 등록', '등록'], ['연금', '연금 추가', '새 연금 추가']]) {
    await app.menu(menu);
    assert.equal(await page.locator('#add').innerText(), label);
    await app.add();
    assert.equal(await app.title(), title);
    assert.equal(await page.locator('#add').isVisible(), false);
  }
  await app.menu('전체');
  assert.equal(await page.locator('#add').isVisible(), false);
}
