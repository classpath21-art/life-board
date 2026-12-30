// 실손보험 청구: 골라서 청구, 진료비와 약값 따로 청구, 입금, 고치기와 취소, 목록에서 빼기, 이름 숨기기, 되돌리기.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

export default async function check(open) {
  const app = await open({ data: sampleData((data) => {
    const done = data.items.find(({ id }) => id === 'visit-done');
    const add = (id, clinicId, date, treatmentCost, medicineCost = null) => data.items.push({ ...done, id, clinicId, dueDate: date, completedAt: date, treatmentCost, medicineCost });
    add('v2', 'b', '2026-12-05', 42000, 8000);
    add('v3', 'hidden', '2026-10-17', 11000, 12000);
    add('v4', 'a', '2022-05-02', 30000);
  }) });
  const { page, button, dialog, main } = app;
  const claims = async () => (await app.stored()).claims;
  const checkbox = (name) => main.getByRole('checkbox', { name });

  await app.menu('지출');
  await button('연별').click();
  await button(/금액이 큰 순서/).click();
  await button('분류별').click();
  await main.getByRole('button', { name: /의료비/ }).last().click();
  await button('실손보험 청구 (청구할 것 3건)').scrollIntoViewIfNeeded();
  await app.look('1-medical');
  await button('실손보험 청구 (청구할 것 3건)').click();
  assert.equal(await app.title(), '실손보험 청구');
  await app.has('청구할 것 3건 · 82,000원');
  await app.has('병원 (이름 숨김)');
  await app.hasNot('비밀 의원');

  // 고르지 않고 누르면 알리고, 창을 닫으면 아무것도 바뀌지 않는다.
  await button('청구했어요?').click();
  await app.toasted('방문을 먼저 골라 주세요');
  await checkbox(/^둘째 예시 의원/).check();
  await checkbox(/^예시 의원/).check();
  await app.look('2-picked');
  await button('고른 2건 청구했어요?').click();
  await app.look('3-claim');
  await dialog.getByRole('button', { name: '닫기' }).click();
  assert.deepEqual(await claims(), []);
  await app.settle();
  await button('고른 2건 청구했어요?').click();
  await page.locator('#claim-date').fill('2026-12-04');
  await dialog.locator('button[type=submit]').click();
  await app.has('다녀온 날보다 빠를 수 없습니다', dialog);
  await page.locator('#claim-date').fill('2026-12-10');
  await dialog.locator('button[type=submit]').click();
  await app.toasted('청구 완료로 기록했습니다. 입금되면');
  await app.has('입금 기다리는 것 1건 12월 10일 (목) 청구 59,000원');

  // 입금을 적고, 고치고, 취소한다.
  await app.settle();
  await button(/입금됐어요\?$/).click();
  await page.locator('#claim-amount').fill('41000');
  await app.look('4-receipt');
  await dialog.locator('button[type=submit]').click();
  await app.toasted('입금 완료로 기록했습니다');
  await app.has('2026년에 받은 보험금 41,000원');
  await button(/^입금 완료/).click();
  await app.look('5-done');
  await app.settle();
  await button(/입금 수정$/).click();
  assert.equal(await page.locator('#claim-amount').inputValue(), '41,000');
  await dialog.getByRole('button', { name: '입금 완료 취소' }).click();
  await app.toasted('입금 완료를 취소했습니다');
  assert.equal((await claims())[0].receivedDate, null);
  await app.undo();
  await app.toasted('바꾸기 전으로 되돌렸습니다');
  assert.equal((await claims())[0].amount, 41000);

  // 목록에서 빼고 다시 넣는다.
  await app.settle();
  await checkbox(/^병원 \(이름 숨김\)/).check();
  await button('목록에서 빼기').click();
  await app.toasted('1건을 목록에서 뺐습니다');
  await app.has('청구할 것이 없습니다');
  await button(/^목록에서 뺀 것/).click();
  await button(/다시 넣기$/).scrollIntoViewIfNeeded();
  await app.look('6-dropped');
  await app.settle();
  await button(/다시 넣기$/).click();
  await app.has('청구할 것 1건 · 23,000원');

  // 진료비만 청구하면 약값이 청구할 것에 남고, 약값은 따로 청구한다.
  await app.settle();
  await checkbox(/^병원 \(이름 숨김\)/).check();
  await button('고른 1건 청구했어요?').click();
  await dialog.getByRole('button', { name: '진료비만' }).click();
  await app.look('9-part');
  await dialog.locator('button[type=submit]').click();
  await app.toasted('청구하지 않은 것은 청구할 것에 남아 있습니다');
  await app.has('청구할 것 1건 · 12,000원');
  await app.has('10월 17일 (토) · 약값 · 진료비는 청구함');
  await app.has('병원 (이름 숨김) 10월 17일 (토) · 진료비');
  assert.equal(await checkbox(/^병원 \(이름 숨김\)/).isChecked(), false);
  await page.evaluate(() => window.scrollTo(0, 0));
  await app.look('10-left');
  await app.settle();
  await checkbox(/^병원 \(이름 숨김\)/).check();
  await button('고른 1건 청구했어요?').click();
  assert.equal(await dialog.getByRole('button', { name: '진료비만' }).count(), 0); // 하나뿐이면 묻지 않는다.
  await dialog.getByRole('button', { name: '닫기' }).click();

  // 나가면 의료비로 돌아가고, 지출 합계에서 받은 보험금을 빼지 않는다.
  await page.locator('.back-to').click();
  await app.has('실손보험 청구 (청구할 것 1건)');
  await app.has('12개월 합계 82,000원');

  // 가장 큰 글자에서도 겹치거나 넘치지 않는다. 모두 고르기는 둘 이상일 때 나온다.
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('lifeboard:data'));
    localStorage.setItem('lifeboard:data', JSON.stringify({ ...data, items: [...data.items, ...[1, 2, 3, 4].map((day) => ({ ...data.items.find(({ id }) => id === 'v2'), id: `more-${day}`, dueDate: `2026-08-0${day}`, completedAt: `2026-08-0${day}` }))], claims: [] }));
    localStorage.setItem('lifeboard:letters', JSON.stringify({ face: 'system', size: 'largest' }));
  });
  await page.reload();
  await app.menu('지출');
  await button('연별').click();
  await button('분류별').click();
  await main.getByRole('button', { name: /의료비/ }).last().click();
  await button(/^실손보험 청구/).click();
  // 다섯 건이 넘으면 앞의 것은 접고, 모두 고르기는 접힌 것까지 고른다.
  await app.has('그 앞의 방문 2건');
  assert.equal(await main.getByRole('checkbox').filter({ visible: true }).count(), 6);
  await checkbox('모두 고르기 (7건)').check();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.size), 'largest');
  await app.look('7-largest');
  await main.locator('summary').click();
  assert.equal(await main.getByRole('checkbox', { checked: true }).count(), 8);
  await button('고른 7건 청구했어요?').click();
  await app.look('8-largest-claim');
  await dialog.locator('button[type=submit]').click();
  await app.toasted('청구 완료로 기록했습니다');
  assert.equal((await claims())[0].visits.length, 7);
}
