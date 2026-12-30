// 자주 보는 화면이 저도 모르게 길어지지 않는지 잰다. 같은 가짜 데이터로 폭 360px에서만 본다.
// 넘으면 한도부터 올리지 말고, 덜 쓰는 것을 접거나 다른 화면으로 옮긴다(docs/DESIGN.md의 "화면의 길이").
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

// 화면의 높이(px). 휴대폰 화면 하나는 740이다.
const LIMIT = { board: 1830, settings: 840, medicines: 670, 'medicine-form': 1590, 'visit-done': 670, backup: 1210, measures: 1640 };

export default async function check(open) {
  const app = await open({ data: sampleData((data) => {
    data.measures = Array.from({ length: 12 }, (_, index) => ({ id: `m${index}`, kind: 'pressure', date: `2026-12-${10 + index}`, time: '07:40', place: 'home', high: 128 + index, low: 80, pulse: null, memo: '' }));
  }) });
  const { page, button, dialog } = app;
  if (page.viewportSize().width !== 360) return;
  const long = [];
  const measure = async (name, target = page.locator('main')) => {
    await page.evaluate(() => document.fonts.ready);
    const height = await target.evaluate((element) => element.scrollHeight);
    if (height > LIMIT[name]) long.push(`${name} ${height} > ${LIMIT[name]}`);
  };
  await measure('board');
  await page.locator('main').getByRole('button', { name: '예시 의원 다녀왔어요?', exact: true }).click();
  await measure('visit-done', dialog);
  await app.look('1-visit');
  await dialog.getByRole('button', { name: '닫기' }).click();
  await app.menu('전체');
  await measure('settings');
  await app.openAll();
  await button(/^약 관리/).click();
  await measure('medicines');
  await button(/^예시약 가/).first().click();
  await button('예시약 가 수정').click();
  await measure('medicine-form');
  await page.locator('.more-toggle').scrollIntoViewIfNeeded();
  await app.look('2-medicine');
  await app.openAll();
  await button(/^백업과 복원/).first().click();
  await measure('backup');
  await app.openAll();
  await button(/^혈압·혈당/).click();
  await measure('measures');
  assert.deepEqual(long, [], '정한 길이를 넘은 화면');
}
