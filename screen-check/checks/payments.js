// 지출: 월별과 연별, 금액이 큰 순서, 종류와 분류의 12개월, 달과 해의 비교.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

export default async function check(open) {
  const app = await open({ data: sampleData() });
  const { page, button } = app;
  const ranks = page.locator('section[aria-label="금액이 큰 순서"]');
  const years = page.locator('section[aria-label="해마다"]');
  const compare = page.locator('.month-compare');
  const openRank = (name) => ranks.locator('.row').filter({ hasText: name }).click();
  async function pickMonth(month) {
    const { x, y, width } = await page.locator('.pay-chart').boundingBox();
    await page.mouse.click(x + (width * (month * 2 - 1)) / 24, y + 80);
  }

  await app.menu('지출');
  await app.has('지출 금액 47,000원');
  await app.has('납부 예정');
  // 순위의 줄마다 지난달과 견준 차이를 쓴다. 이번 달 가스비는 없어 순위에 나오지 않는다.
  await app.has('▲ 7,000원', ranks);
  await app.hasNot('가스비', ranks);
  await app.look('1-month');
  await button('연별').click();
  await app.has('관리비 2,706,000원', ranks);
  await app.look('2-year');

  // 달 비교. 다른 달을 골라도 비교가 남고, 해를 넘겨 견준다.
  await pickMonth(11);
  await app.has('10월보다', compare);
  await button('이전 달').click();
  await app.has('관리비 ▲ 7,000원 10월 250,000원 11월 257,000원', compare);
  await app.has('가스비 ▼ 5,500원', compare);
  await app.look('3-previous');
  await pickMonth(1);
  await app.has('2025년 12월보다', compare);
  await button(/^전년 1월/).click();
  await app.has('2025년 1월 기록 없음', compare);
  await compare.getByRole('button', { name: '지난 납부 채우기' }).waitFor();
  await pickMonth(12);
  await app.has('관리비 ▲ 89,000원 2025년 175,000원 2026년 264,000원', compare);

  // 해 비교. 지난해 기록이 있는 달이 적으면 차이를 내지 않는다.
  await app.has('기록이 적어 비교하지 않음', years);
  await button('종류마다 비교').click();
  await app.has('2025년 175,000원', years);
  await app.look('4-years');

  await openRank('관리비');
  assert.equal(await app.title(), '관리비');
  await app.has('한 달 평균');
  await app.look('5-kind');
  await button('돌아가기').click();
  await button('분류별').click();
  await openRank('주거');
  assert.equal(await app.title(), '주거·공과금');
  // 숨긴 납부의 이름은 분류 화면에도 나오지 않는다.
  await app.hasNot('비밀 납부');
  await app.look('6-category');
}
