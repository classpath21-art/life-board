// 다녀온 내역: 병원 관리에서 열기, 기간 고르기, 방문을 고치고 돌아오기, 한 해 의료비 정리에서 열기, 빈 기간, 가장 큰 글자.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

export default async function check(open) {
  const app = await open({ data: sampleData((data) => {
    const done = data.items.find(({ id }) => id === 'visit-done');
    const add = (id, date, treatmentCost, medicineCost = null, patch = {}) => data.items.push({ ...done, id, clinicId: 'a', dueDate: date, completedAt: date, treatmentCost, medicineCost, ...patch });
    add('l1', '2026-09-09', 10000, 5000, { treatmentMethod: 'card', medicineMethod: 'cash', advice: '석 달 뒤에 다시 검사하기로 함', title: '정기 검진' });
    add('l2', '2026-05-20', null);
    add('l3', '2025-12-10', 7000);
    add('l4', '2024-03-13', 4000);
    data.items.push({ ...done, id: 'other', clinicId: 'hidden', dueDate: '2026-04-08', completedAt: '2026-04-08', treatmentCost: 900 });
  }) });
  const { page, button, main } = app;
  const openLog = async () => {
    await app.openAll();
    await button(/^병원 관리/).click();
    const card = button(/^예시 의원/).first();
    if (await card.getAttribute('aria-expanded') !== 'true') await card.click();
    await button('예시 의원 다녀온 내역 5번').click();
  };
  await openLog();
  assert.equal(await app.title(), '다녀온 내역');
  await app.has('2026년 3번 다녀왔습니다 24,000원 진료비 2번 19,000원 약값 1번 5,000원 금액을 적지 않은 방문 1건은 합계에 없습니다.');
  await app.has('9월 9일 (수) 15,000원 정기 검진 들은 말: 석 달 뒤에 다시 검사하기로 함 진료비 10,000원 (카드) · 약값 5,000원 (현금) 수정');
  await app.look('1-year');

  // 합계의 약값을 누르면 약값을 적은 날만 그 금액으로 나오고, 기간을 바꾸거나 방문을 고치고 와도 그대로이다.
  const rows = () => main.locator('.group button.row').count();
  await button(/^약값 1번/).click();
  await app.has('약값만 봅니다. 적지 않은 방문 2건은 뺐습니다.');
  await app.has('9월 9일 (수) 5,000원 정기 검진 들은 말: 석 달 뒤에 다시 검사하기로 함 약값 5,000원 (현금) 수정');
  await app.has('2026년 3번 다녀왔습니다 24,000원');
  assert.equal(await rows(), 1);
  await app.look('1-medicine');
  await main.locator('.group button.row').click();
  await page.locator('.back-to').click();
  await app.has('약값만 봅니다');
  await button('지난해').click();
  await app.has('이 기간에 적은 약값이 없습니다. 적지 않은 방문 1건은 뺐습니다.');
  assert.equal(await rows(), 0);
  await app.look('1-medicine-none');
  await button('모두 보기').click();
  assert.equal(await rows(), 1);
  assert.equal(await button(/^약값/).count(), 0);
  await button('올해').click();
  await button(/^진료비 2번/).click();
  assert.equal(await rows(), 2);
  await button(/^진료비 2번만/).click();
  assert.equal(await rows(), 3);

  await button('지난해').click();
  await app.has('2025년 1번 다녀왔습니다 7,000원');
  await button('모두').click();
  await app.has('2024년 3월부터 5번 다녀왔습니다 35,000원');
  await app.has('2026년 3번');
  await app.look('2-all');

  // 기간은 처음 다녀온 달부터 이번 달까지로 채워 두고, 거꾸로 고르면 알린다.
  await button('기간').click();
  assert.deepEqual([await page.locator('#log-start').inputValue(), await page.locator('#log-end').inputValue()], ['2024-03', '2026-12']);
  await page.locator('#log-start').fill('2025-12');
  await page.locator('#log-end').fill('2025-11');
  await app.has('끝나는 달이 시작하는 달보다 빠릅니다');
  await page.locator('#log-end').fill('2026-05');
  await app.has('2025년 12월부터 2026년 5월까지 2번 다녀왔습니다 7,000원');
  await app.look('3-range');

  // 방문을 고치고 나오면 보던 기간 그대로이다.
  await main.locator('button.row').filter({ hasText: '병원비 적기' }).click();
  assert.ok(await page.locator('.back-to').filter({ hasText: '다녀온 내역' }).isVisible());
  await page.locator('#treatmentCost').fill('3000');
  await app.submit();
  await app.has('2025년 12월부터 2026년 5월까지 2번 다녀왔습니다 10,000원');
  await page.locator('#log-start').fill('2026-06');
  await page.locator('#log-end').fill('2026-07');
  await app.has('이 기간에 다녀온 기록이 없습니다');
  await app.look('4-none');
  await page.locator('.back-to').click();
  assert.equal(await app.title(), '병원 관리');

  // 한 해 의료비 정리에서 병원을 누르면 그 해의 내역이다. 이름을 숨긴 것은 누를 수 없다.
  await app.openAll();
  await button(/^한 해 의료비 정리/).click();
  await button('이전 해').click();
  await button('이전 해').click();
  await button(/^예시 의원 1번/).click();
  await app.has('2024년 1월부터 2024년 12월까지 1번 다녀왔습니다 4,000원');
  await page.locator('.back-to').click();
  assert.equal(await app.title(), '한 해 의료비 정리');
  await button('다음 해').click();
  await button('다음 해').click();
  await app.has('병원 (이름 숨김) 1번');
  assert.equal(await button(/이름 숨김/).count(), 0);

  await app.openAll();
  await button(/^글자체와 크기/).click();
  await button('아주 크게').click();
  await openLog();
  await button('기간').click();
  await button(/^약값 1번/).click();
  await app.look('5-largest');
}
