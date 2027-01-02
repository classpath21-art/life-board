// 한 해 의료비 정리: 합계와 묶음, 금액을 적고 돌아오기, 해 옮기기, 표 파일로 저장, 가장 큰 글자.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sampleData } from '../data.js';

export default async function check(open) {
  const app = await open({ data: sampleData((data) => {
    const done = data.items.find(({ id }) => id === 'visit-done');
    const add = (id, clinicId, date, treatmentCost, medicineCost = null) => data.items.push({ ...done, id, clinicId, dueDate: date, completedAt: date, treatmentCost, medicineCost });
    add('v2', 'b', '2026-12-05', 42000, 8000);
    add('v3', 'hidden', '2026-10-17', 11000, 12000);
    add('v4', 'a', '2025-05-02', 30000);
    add('v5', 'b', '2026-07-01', null);
    data.claims = [{ id: 'c', visits: [{ id: 'v2', parts: ['treatment'] }], claimedDate: '2026-12-10', receivedDate: '2026-12-15', amount: 31000 }];
  }) });
  const { page, button, dialog, main } = app;
  const openMedical = async () => {
    await app.menu('지출');
    await button('연별').click();
    if (await button('분류별').count() === 0 || !await button('분류별').isVisible()) await button(/금액이 큰 순서/).click();
    await button('분류별').click();
    await main.getByRole('button', { name: /의료비/ }).last().click();
    await button('한 해 의료비 정리').click();
  };

  await openMedical();
  assert.equal(await app.title(), '한 해 의료비 정리');
  await app.has('2026년');
  await app.has('낸 의료비 82,000원 진료비 62,000원 약값 20,000원 이 해에 받은 보험금 31,000원');
  await app.has('둘째 예시 의원 1번 50,000원 진료비 42,000원 · 약값 8,000원');
  await app.has('병원 (이름 숨김) 1번 23,000원');
  await app.hasNot('비밀 의원');
  await app.look('1-year');
  for (const name of [/^달마다/, /^다녀온 날마다/, /^금액을 적지 않은 방문/]) await button(name).click();
  await app.has('10월 1번 23,000원');
  await button(/^달마다/).scrollIntoViewIfNeeded();
  await app.look('2-open');

  // 표 파일로 저장한다. 그만두면 저장하지 않는다.
  await button('표 파일로 저장').click();
  await app.look('3-save');
  const waiting = page.waitForEvent('download');
  await dialog.getByRole('button', { name: '파일 저장' }).click();
  const file = await waiting;
  assert.equal(file.suggestedFilename(), '하루챙김-의료비-2026.csv');
  const text = readFileSync(await file.path(), 'utf8');
  assert.ok(text.startsWith('\ufeff"다녀온 날"') && text.includes('"2026-12-05","둘째 예시 의원",42000,8000,50000') && text.includes('"합계","",62000,20000,82000'));
  assert.ok(!text.includes('비밀 의원'));

  // 빠진 금액을 적고 돌아오면 같은 화면이고, 합계가 바뀐다.
  await app.settle();
  await main.locator('button.row').filter({ hasText: '병원비 적기' }).click();
  assert.ok(await page.locator('.back-to').filter({ hasText: '의료비 정리' }).isVisible());
  await page.locator('#medicineCost').fill('5000');
  await main.getByRole('group', { name: '약값을 낸 방법' }).getByRole('button', { name: '현금', exact: true }).click();
  await app.look('5-edit');
  await app.submit();
  await app.has('낸 의료비 87,000원');
  // 낸 방법을 하나라도 적으면 방법별로 모아 보여준다.
  await button(/^낸 방법별/).click();
  await app.has('현금 5,000원 적지 않음 82,000원');
  await app.has('약값 5,000원 (현금)');
  await app.look('6-methods');
  await app.hasNot('금액을 적지 않은 방문');

  // 해를 옮긴다. 올해보다 뒤로는 가지 않는다.
  assert.equal(await button('다음 해').isDisabled(), true);
  await button('이전 해').click();
  await app.has('낸 의료비 30,000원');
  await app.hasNot('보험금');
  await button('이전 해').click();
  await app.has('이 해에 적은 병원비가 없습니다');
  await app.look('4-none');
  await page.locator('.back-to').click();
  assert.equal(await app.title(), '의료비');

  // 가장 큰 글자에서도 겹치거나 넘치지 않는다.
  await page.evaluate(() => localStorage.setItem('lifeboard:letters', JSON.stringify({ face: 'system', size: 'largest' })));
  await page.reload();
  await openMedical();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.size), 'largest');
  for (const name of [/^달마다/, /^다녀온 날마다/]) await button(name).click();
  await app.look('5-largest');
}
