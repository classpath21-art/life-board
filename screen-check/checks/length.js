// 자주 보는 화면이 저도 모르게 길어지지 않는지 잰다. 일 년쯤 쓴 가짜 데이터로 폭 360px에서만 본다.
// 넘으면 한도부터 올리지 말고, 덜 쓰는 것을 접거나 다른 화면으로 옮긴다(docs/DESIGN.md의 "화면의 길이").
import assert from 'node:assert/strict';
import { yearData } from '../data.js';

// 화면의 높이(px). 휴대폰 화면 하나는 740이다.
const LIMIT = {
  board: 2460, 'visit-done': 670, list: 3520, history: 3400, payments: 1470, 'payments-year': 1640, medical: 1160, 'medical-year': 1160, claims: 1100, meter: 1730, 'meter-compare': 2150,
  settings: 880, 'settings-open': 2980, notes: 1750, medicines: 1110, 'medicine-form': 1590, payees: 1500, backup: 1210, measures: 1650, labs: 1100, 'labs-open': 1770,
};

export default async function check(open) {
  const app = await open({ data: yearData() });
  const { page, button, dialog, main } = app;
  if (page.viewportSize().width !== 360) return;
  const long = [];
  const measure = async (name, target = main) => {
    await page.evaluate(() => document.fonts.ready);
    const height = await target.evaluate((element) => element.scrollHeight);
    if (!(height <= LIMIT[name])) long.push(`${name} ${height} > ${LIMIT[name]}`);
  };
  await measure('board');
  await main.getByRole('button', { name: '예시 의원 다녀왔어요?', exact: true }).click();
  await measure('visit-done', dialog);
  await app.look('1-visit');
  await dialog.getByRole('button', { name: '닫기' }).click();
  await app.menu('일정');
  await measure('list');
  await app.look('3-list');
  await button('완료 이력').click();
  await measure('history');
  await app.look('5-history');
  // 앞의 것은 접어 두지만 찾은 결과는 접지 않는다.
  await app.has('그 앞의 18건');
  await page.locator('#search').fill('둘째 예시 의원');
  await app.has('11건');
  await app.hasNot('그 앞의');
  await app.menu('지출');
  await measure('payments');
  await button('연별').click();
  await measure('payments-year');
  await button(/금액이 큰 순서/).click();
  await button('분류별').click();
  await main.getByRole('button', { name: /의료비/ }).last().click();
  await measure('medical');
  await button('한 해 의료비 정리').click();
  await measure('medical-year');
  await page.locator('.back-to').click();
  await button(/^실손보험 청구/).click();
  await measure('claims');
  await app.look('4-claims');
  await app.menu('전체');
  await page.locator('#find').fill('계량기');
  await page.locator('.find-results .row').first().click();
  await measure('meter');
  await app.menu('전체');
  await page.locator('#find').fill('다이어리');
  await page.locator('.find-results .row').first().click();
  await measure('notes');
  await app.menu('전체');
  await page.locator('#find').fill('계량기');
  await page.locator('.find-results .row').first().click();
  await button('전년과 비교').click();
  await measure('meter-compare');
  await app.menu('전체');
  await measure('settings');
  await app.openAll();
  await measure('settings-open');
  await button(/^약 관리/).click();
  await measure('medicines');
  await button(/^예시약 가/).first().click();
  await button('예시약 가 수정').click();
  await measure('medicine-form');
  await page.locator('.more-toggle').scrollIntoViewIfNeeded();
  await app.look('2-medicine');
  await app.openAll();
  await button(/^납부 대상 관리/).click();
  await measure('payees');
  await app.openAll();
  await button(/^백업과 복원/).first().click();
  await measure('backup');
  await app.openAll();
  await button(/^혈압·혈당/).click();
  await measure('measures');
  await button('검사 수치').click();
  await measure('labs');
  await button(/^당화혈색소/).click();
  await app.has('그 앞의 결과 2번');
  await measure('labs-open');
  assert.deepEqual(long, [], '정한 길이를 넘은 화면');
}
