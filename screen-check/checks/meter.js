// 가스비와 지침: 처음 적기, 쓴 양과 그래프, 달마다와 해마다, 모두·가스비·지침, 계량기를 바꿨을 때, 고치기·삭제와 되돌리기, 전기, 가장 큰 글자.
import assert from 'node:assert/strict';
import { sampleData, yearData } from '../data.js';

export default async function check(open) {
  const app = await open({ data: sampleData() });
  const { page, button, dialog, main } = app;
  const readings = async () => (await app.stored()).meterReadings.map(({ value }) => value);
  const submit = () => dialog.locator('button[type=submit]').click();
  const closed = () => dialog.waitFor({ state: 'detached' });
  const write = async (value, date) => {
    await app.settle();
    await button('지침 적기').click();
    await page.locator('#reading-value').fill(value);
    await page.locator('#reading-date').fill(date);
    await submit();
    await closed();
    await main.getByText('적은 지침').first().waitFor();
  };
  const pickBar = async (chart, part) => {
    const box = await main.locator('.meter-chart').nth(chart).boundingBox();
    await main.locator('.meter-chart').nth(chart).click({ position: { x: box.width * part, y: 40 } });
  };

  // 가스비의 12개월에서 연다. 지침이 없어도 가스비는 보인다.
  await app.menu('지출');
  await button('연별').click();
  await button(/금액이 큰 순서/).click();
  await main.getByRole('button', { name: /가스비/ }).last().click();
  await button('가스비와 지침').click();
  assert.equal(await app.title(), '가스비와 지침');
  await app.has('11월 가스비 29,500원');
  // 지침이 없는 해에는 빈 그래프와 빈 칸을 두지 않는다.
  await app.has('2026년에 적은 지침이 없습니다');
  assert.equal(await main.locator('.meter-chart').count(), 1);
  assert.deepEqual(await main.locator('.measure-table').first().locator('thead th').allInnerTexts(), ['가스비']);
  await app.has('이름을 숨긴 납부는 금액에 넣지 않았습니다');
  await app.look('1-empty');

  // 잘못 적은 것은 칸 옆에서 알린다.
  await button('지침 적기').click();
  await app.has('처음 적는 지침입니다', dialog);
  await submit();
  await app.has('계량기의 숫자를 적어 주세요', dialog);
  await dialog.getByRole('button', { name: '닫기' }).click();
  await closed();
  await write('4,705', '2026-10-27');
  await app.has('처음 적은 지침 4,705');
  assert.deepEqual(await main.locator('.measure-table').first().locator('thead th').allInnerTexts(), ['가스비', '쓴 양', '지침']);
  await write('4752', '2026-11-27');
  await button('지침 적기').click();
  await page.locator('#reading-value').fill('4821');
  await app.has('지난번 4,752 (11월 27일) · 이번에 쓴 양 69 m³', dialog);
  await app.look('2-write');
  await submit();
  await app.toasted('지침을 적었습니다');
  await closed();
  await app.has('12월에 쓴 양 69 m³ 11월 27일 (금)부터 12월 27일 (일)까지');
  await app.settle();
  await app.look('3-all');

  // 막대를 누르면 두 그래프가 함께 옮겨진다.
  await pickBar(1, 10.5 / 12);
  await app.has('11월 가스비 29,500원');
  await app.has('11월에 쓴 양 47 m³');
  assert.deepEqual(await main.locator('.meter-chart text.picked').evaluateAll((texts) => texts.map(({ textContent }) => textContent)), ['11', '11']);

  // 보기를 바꾼다.
  await button(/^지침$/).click();
  await app.hasNot('가스비 29,500원');
  assert.equal(await main.locator('.meter-chart').count(), 1);
  await app.has('4,752');
  await app.look('4-used');
  await main.getByRole('group', { name: '보기' }).getByRole('button', { name: '가스비' }).click();
  assert.equal(await main.locator('.meter-chart').count(), 1);
  await app.hasNot('쓴 양');
  await button('모두').click();
  await button('해마다').click();
  await app.has('2026년에 쓴 양 116 m³');
  await app.look('5-years');
  await button('달마다').click();
  assert.equal(await button('다음 해').isDisabled(), true);
  assert.equal(await button('이전 해').isDisabled(), true);

  // 숫자가 줄면 계량기를 바꿨는지 묻는다. 지우고 되돌린다.
  await app.has('적은 지침 3건');
  await main.locator('.meter-readings summary').click();
  await main.locator('.meter-readings .row').first().click();
  await page.locator('#reading-value').fill('12');
  await submit();
  await app.has('보다 작습니다', dialog);
  await dialog.getByRole('checkbox', { name: '계량기를 바꿨어요' }).check();
  await app.has('이 숫자부터 새로 셉니다', dialog);
  await app.look('6-changed');
  await submit();
  await closed();
  await app.toasted('지침을 고쳤습니다');
  assert.deepEqual(await readings(), [4705, 4752, 12]);
  await page.locator('#toast').getByRole('button', { name: '실행 취소' }).click();
  await app.toasted('바꾸기 전으로 되돌렸습니다');
  assert.deepEqual(await readings(), [4705, 4752, 4821]);
  await app.settle();
  await main.locator('.meter-readings summary').click();
  await main.locator('.meter-readings .row').first().click();
  await dialog.getByRole('button', { name: '삭제' }).click();
  await dialog.getByText('이 지침을 삭제할까요?').waitFor();
  await dialog.getByRole('button', { name: '삭제' }).click();
  await app.toasted('지침을 삭제했습니다');
  assert.deepEqual(await readings(), [4705, 4752]);

  // 가장 큰 글자에서도 넘치지 않는다.
  await page.evaluate(() => localStorage.setItem('lifeboard:letters', JSON.stringify({ face: 'system', size: 'largest' })));
  await page.reload();
  await app.menu('전체');
  await page.locator('#find').fill('계량기');
  await page.locator('.find-results .row').first().click();
  assert.equal(await app.title(), '가스비와 지침');
  await app.look('7-largest');
  await button('전년과 비교').click();
  await app.look('8-largest-compare');

  // 전년과 비교. 지난해의 가스비는 2월부터 있다.
  const data = yearData();
  const base = data.items.find(({ id }) => id === 'gas-11');
  for (let month = 2; month <= 12; month += 1) {
    const dueDate = `2025-${String(month).padStart(2, '0')}-10`;
    data.items.push({ ...base, id: `gas-2025-${month}`, dueDate, completedAt: dueDate, amount: month === 11 ? 243500 : 220000 - month * 10000 });
  }
  data.meterReadings.find(({ id }) => id === 'reading-23').value += 8;
  const compared = await open({ data });
  const rows = compared.main.locator('.compare-table').first();
  await compared.menu('전체');
  await compared.page.locator('#find').fill('계량기');
  await compared.page.locator('.find-results .row').first().click();
  await compared.button('전년과 비교').click();
  await compared.has('12월 가스비 100,000 100,000 같음 쓴 양 48 40 ▲ 8');
  assert.equal(await rows.locator('tbody').count(), 5);
  await compared.look('9-compare');
  await compared.button('해마다').click();
  await compared.has('2026년 2~12월끼리 가스비 1,642,500 1,783,500 ▼ 141,000');
  await compared.look('10-compare-years');
  await compared.button(/^지침$/).click();
  await compared.has('2026년 2~12월끼리 448 440 ▲ 8');
  await compared.button('달마다').click();
  await compared.look('11-compare-used');
  await compared.button('이전 해').click();
  await compared.has('전년에 견줄 기록이 없습니다');
}
