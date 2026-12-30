// 지출: 월별과 연별, 금액이 큰 순서, 종류와 분류의 12개월, 달과 해의 비교.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

export default async function check(open) {
  const app = await open({ data: sampleData() });
  const { page, button } = app;
  const ranks = page.locator('section[aria-label$="금액이 큰 순서"]');
  const years = page.locator('section[aria-label="해마다"]');
  const compare = page.locator('.month-compare');
  const openRank = (name) => ranks.locator('.row').filter({ hasText: name }).click();
  async function pickMonth(month) {
    await page.locator('.pay-chart').scrollIntoViewIfNeeded();
    const { x, y, width } = await page.locator('.pay-chart').boundingBox();
    await page.mouse.click(x + (width * (month * 2 - 1)) / 24, y + 80);
  }

  await app.menu('지출');
  await app.has('지출 금액 47,000원');
  await app.has('납부 예정');
  // 매번 다른 금액은 아직 내지 않았으면 약을 붙인다.
  await app.has('예시 관리비 약 264,000원');
  // 순위의 줄마다 지난달과 견준 차이를 쓴다. 이번 달 가스비는 없어 순위에 나오지 않는다.
  // 금액이 큰 순서와 납부 완료는 접혀 있고 요약만 보인다. 아직 내지 않은 납부는 펼쳐져 있다.
  const fold = (name) => page.locator('main .fold-group h2 button', { hasText: name });
  const isOpen = async (name) => await fold(name).getAttribute('aria-expanded') === 'true';
  assert.deepEqual([await isOpen('금액이 큰 순서'), await isOpen('납부 예정'), await isOpen('납부 완료')], [false, true, false]);
  await app.has('12월 금액이 큰 순서', fold('금액이 큰 순서'));
  await app.has('1위 관리비 264,000원 · 85%', fold('금액이 큰 순서'));
  await app.has('47,000원', fold('납부 완료'));
  await app.look('1-folded');
  await fold('금액이 큰 순서').click();
  await fold('납부 완료').click();
  await app.has('▲ 7,000원', ranks);
  await app.hasNot('가스비', ranks);
  await app.look('1-month');
  // 아직 안 낸 줄은 현황판과 같은 묻는 말을 쓰고, 낸 줄은 수정이라고 쓴다.
  const mark = page.locator('.complete-mark').first();
  assert.deepEqual([await mark.innerText(), await mark.locator('svg').count()], ['납부했어요?', 0]);
  // 끝난 것에는 체크가 있고 버튼과 말이 다르다.
  const paid = page.locator('.tag-done').first();
  assert.deepEqual([await paid.innerText(), await paid.locator('svg').count()], ['납부 완료', 1]);
  assert.equal(await page.locator('.row-edit').first().innerText(), '수정');
  // 월별과 연별, 해마다에서 같은 종류는 같은 색이다.
  const colorsIn = async (area) => [...(await area.locator('.pay-bar-paid').evaluateAll((parts) => parts.map((part) => getComputedStyle(part).fill)))];
  const phone = await colorsIn(ranks.locator('.row', { hasText: '휴대폰' }));
  assert.deepEqual(await colorsIn(page.locator('.pay-hero')), phone, '이번 달에 낸 것은 휴대폰 요금뿐이다');
  await button('연별').click();
  await app.look('2-folded');
  assert.deepEqual([await isOpen('해마다'), await isOpen('금액이 큰 순서'), await isOpen('달마다')], [false, false, false]);
  await app.has('2025년 175,000원', fold('해마다'));
  await fold('해마다').click();
  await fold('금액이 큰 순서').click();
  await app.has('관리비 2,706,000원', ranks);
  // 한 달의 금액과 한 해의 금액에 기간을 쓴다. 자동차세는 3월에만 있다.
  await app.has('2026년 금액이 큰 순서', ranks);
  await pickMonth(5);
  assert.match(await app.text(page.locator('.pay-chart-detail')), /^5월 지출 .*자동차세 없음 /);
  await pickMonth(3);
  await app.has('자동차세 640,000원', page.locator('.pay-chart-detail'));
  await app.look('2-year');
  // 달마다는 접혀 있고 누르면 펼쳐진다.
  const months = button(/^달마다/);
  assert.equal(await months.getAttribute('aria-expanded'), 'false');
  await months.click();
  await app.look('2-months');
  assert.equal((await colorsIn(button(/^11월 [\d,]+원/))).length, 4);
  await months.click();
  await page.evaluate(() => window.scrollTo(0, 0));
  assert.deepEqual(await colorsIn(ranks.locator('.row', { hasText: '휴대폰' })), phone);
  const care = await colorsIn(ranks.locator('.row', { hasText: '관리비' }));
  assert.deepEqual(await colorsIn(years.locator('button', { hasText: '2025년' })), care);
  assert.equal((await colorsIn(years.locator('.year-shown > .pay-bar'))).length, 5);

  // 달 비교. 다른 달을 골라도 비교가 남고, 해를 넘겨 견준다.
  // 옆 달의 높은 막대와 겹치는 금액은 막대 위에 쓰지 않는다.
  const value = page.locator('.pay-chart-value');
  await pickMonth(4);
  assert.equal(await value.textContent(), '');
  await pickMonth(3);
  assert.notEqual(await value.textContent(), '');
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
  // 접는 묶음은 모두 관리 버튼 위에 있고, 보는 해의 막대도 다른 해와 너비가 같다.
  const placeOf = async (target) => target.boundingBox();
  assert.ok((await placeOf(years)).y < (await placeOf(button('납부 대상 관리'))).y);
  const [now, other] = [await placeOf(years.locator('.year-shown > .pay-bar')), await placeOf(years.locator('button .pay-bar').first())];
  assert.ok(Math.abs(now.width - other.width) < 1, `막대의 너비가 다릅니다: ${now.width}, ${other.width}`);

  // 기록이 없는 해로 옮겨도 목록에 그 해가 나온다.
  await button('이전 해').click();
  await button('이전 해').click();
  await app.has('2024년 기록 없음 지금 보는 해', years);
  await app.has('지출한 1개월 2024년 기록 없음', years);
  await app.has('지난 납부 넣기로 넣으세요.');
  assert.deepEqual(await colorsIn(years.locator('button', { hasText: /^2025년/ })), care);
  await app.look('4-empty');
  await button('올해로').click();

  await openRank('관리비');
  assert.equal(await app.title(), '관리비');
  await app.has('한 달 평균');
  await app.look('5-kind');
  // 낸 금액 가운데 최고와 최저가 하나씩이고, 아직 안 낸 것에는 쓰지 않는다. 한눈에의 달과 같다.
  await button(/^예시 관리비/).click();
  const rows = page.locator('.pay-entries li');
  const [high, low] = [rows.filter({ hasText: '최고' }), rows.filter({ hasText: '최저' })];
  assert.deepEqual([await high.count(), await low.count()], [1, 1]);
  assert.equal(await rows.filter({ hasText: '아직 안 냄' }).filter({ hasText: /최고|최저/ }).count(), 0);
  const digits = async (locator) => (await locator.innerText()).split('월').pop().replace(/\D/g, '');
  assert.equal(await digits(page.locator('.pay-facts p', { hasText: '가장 많은 달' })), (await high.locator('.pay-amount').innerText()).replace(/\D/g, ''));
  assert.equal(await digits(page.locator('.pay-facts p', { hasText: '가장 적은 달' })), (await low.locator('.pay-amount').innerText()).replace(/\D/g, ''));
  // 최고라고 써도 한 줄이다.
  const plain = rows.filter({ hasNotText: /최고|최저|아직/ }).first();
  assert.equal((await high.boundingBox()).height, (await plain.boundingBox()).height);
  await high.scrollIntoViewIfNeeded();
  await app.look('5-kind-open');
  await button('돌아가기').click();
  await button('분류별').click();
  await openRank('주거');
  assert.equal(await app.title(), '주거·공과금');
  // 숨긴 납부의 이름은 분류 화면에도 나오지 않는다.
  await app.hasNot('비밀 납부');
  await app.look('6-category');
  // 분류에서 연 종류는 그 분류로 돌아간다.
  await page.locator('main .row').first().click();
  assert.equal(await page.locator('.back-to').innerText(), '주거·공과금');
  await page.locator('.back-to').click();
  assert.equal(await app.title(), '주거·공과금');
  await page.locator('.back-to').click();
  assert.equal(await app.title(), '지출');

  // 펼친 것은 다른 메뉴에 다녀와도 그대로다.
  await app.menu('현황판');
  await app.menu('지출');
  assert.deepEqual([await isOpen('금액이 큰 순서'), await isOpen('납부 예정'), await isOpen('납부 완료')], [true, true, true]);

  // 다음 달은 아직 등록되지 않은 납부까지 예정으로 보여주고, 무엇을 보고 정했는지 쓴다. 누르면 그 종류의 12개월이 열린다.
  const next = await open({ data: sampleData((data) => {
    const repeat = (anchorDate) => ({ kind: 'monthly', anchorDate });
    const of = (id) => data.items.find((item) => item.id === id);
    of('care-1').amount = 191000;
    Object.assign(of('gas-11'), { repeat: repeat('2026-11-10'), nextId: 'gas-next' });
    data.items.push({ ...of('gas-11'), id: 'gas-next', dueDate: '2027-01-10', completedAt: null, nextId: null });
    of('gas-11').repeat = null;
    data.items.push({ ...of('mobile-12'), id: 'mobile-open', dueDate: '2027-01-25', amount: 48000, completedAt: null });
    data.items.push({ ...of('secret-1'), id: 'secret-open', dueDate: '2027-01-30', completedAt: null });
  }) });
  await next.menu('지출');
  await next.button('다음 달').click();
  const plan = next.page.locator('section[aria-label="종류별 예정"]');
  await next.has('다음 달 납부 예정 금액 약 333,500원 납부 4건');
  await next.has('관리비 191,000원 지난해 1월에 낸 금액', plan);
  await next.has('휴대폰 48,000원 등록한 금액', plan);
  await next.has('이미 등록된 납부 3건');
  await next.page.locator('main .fold-group h2 button', { hasText: '이미 등록된 납부' }).click();
  await next.has('앞에 낸 금액을 옮겨 적은 것이라');
  await next.hasNot('비밀 납부');
  await next.look('7-next');
  await plan.locator('.row').filter({ hasText: '관리비' }).click();
  assert.equal(await next.title(), '관리비');
  await next.button('돌아가기').click();
  await next.has('다음 달 납부 예정 금액');
  await next.button('다음 달').click();
  await next.has('계속 내는 납부는');
}
