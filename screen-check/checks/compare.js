// 지난 방문과 비교: 앞뒤 평균, 기준 병원 고르기, 견줄 것이 없을 때.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

const pressure = (date, high, low, extra = {}) => ({ id: `p-${date}`, kind: 'pressure', date, time: '07:40', place: 'home', high, low, pulse: null, memo: '', ...extra });
const list = (month, days, high, low) => days.map((day, index) => pressure(`2026-${month}-${day}`, high + index * 3, low + index));

export default async function check(open) {
  const app = await open({ data: sampleData((data) => {
    data.items.push({ ...data.items.find(({ id }) => id === 'visit-done'), id: 'b-done', clinicId: 'b', dueDate: '2026-12-20', completedAt: '2026-12-20' });
    data.measures = [...list('10', ['20', '22', '25', '28', '30'], 132, 86), ...list('11', ['15', '20', '25'], 128, 83), ...list('12', ['05', '10', '26'], 126, 82), { ...pressure('2026-12-22', 170, 99), place: 'clinic' }];
  }) });
  const { page, button, dialog } = app;
  const table = () => app.text(page.locator('.measure-table'));

  await app.openAll();
  await button(/^혈압·혈당/).click();
  await button('지난 방문과 비교').scrollIntoViewIfNeeded();
  await app.look('1-entry');
  await button('지난 방문과 비교').click();
  assert.equal(await app.title(), '지난 방문과 비교');
  await app.has('기준 병원 둘째 예시 의원 지난 방문: 12월 20일 (일) · 7일 전');
  await app.has('잰 횟수가 적어 우연히 달라 보일 수 있습니다.');
  await button(/^기준 병원/).click();
  await app.look('2-clinic');
  await dialog.getByRole('button', { name: /^예시 의원/ }).click();
  await page.locator('.measure-place').filter({ hasNotText: '둘째' }).waitFor(); // 창이 닫힌 뒤에 화면이 바뀐다.
  await app.has('기준 병원 예시 의원 지난 방문: 11월 14일 (토) · 43일 전');
  assert.equal(await table(), '위 아래 방문 전 평균 (5번) 138 88 방문 뒤 평균 (6번) 130 84 달라진 것 ▼ 8 ▼ 4');
  assert.equal(await page.locator('.compare-chart').count(), 2);
  await app.hasNot('우연히');
  await page.locator('.compare-chart').last().scrollIntoViewIfNeeded();
  await app.look('3-compare');

  // 고른 병원은 앱을 새로 열어도 남는다. 견줄 것이 없으면 까닭을 알린다.
  await page.reload();
  await app.openAll();
  await button(/^혈압·혈당/).click();
  await button('지난 방문과 비교').click();
  await app.has('기준 병원 예시 의원');
  await page.locator('main').getByRole('button', { name: '혈당', exact: true }).click();
  await app.has('방문 전과 방문 뒤에 집에서 잰 것이 없어 견줄 수 없습니다.');
  assert.equal(await page.locator('.compare-chart').count(), 0);
  await app.look('4-none');
  await button('혈압·혈당·검사 화면으로 돌아가기').click();
  assert.equal(await app.title(), '혈압·혈당·검사');
}
