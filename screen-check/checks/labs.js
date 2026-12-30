// 검사 수치: 항목 고르기, 결과지 적기와 고치기, 범위, 흐름, 삭제와 되돌리기, 가장 큰 글자.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

export default async function check(open) {
  const app = await open({ data: sampleData() });
  const { page, button, dialog, main } = app;
  const labs = async () => (await app.stored()).labs;
  const inDialog = (name) => dialog.getByRole('button', { name, exact: true });
  const submit = () => dialog.locator('button[type=submit]').last().click();
  const openLabs = async () => {
    await app.openAll();
    await button(/^혈압·혈당/).click();
    await button('검사 수치').click();
  };
  const write = async (date, values) => {
    await app.settle();
    await button('검사 결과 적기').click();
    await page.locator('#lab-date').fill(date);
    for (const [id, value] of Object.entries(values)) await page.locator(`#lab-${id}`).fill(value);
    await submit();
    await dialog.waitFor({ state: 'detached' });
    await main.locator('.lab-list').filter({ hasText: values.hba1c }).waitFor();
  };

  await openLabs();
  assert.equal(await app.title(), '혈압·혈당·검사');
  await app.look('1-empty');

  // 처음이면 살펴볼 항목부터 고르고, 이어서 결과지를 적는다. 목록에 없는 것도 더한다.
  await button('검사 결과 적기').click();
  await app.look('2-tests');
  await dialog.getByRole('checkbox', { name: '당화혈색소' }).check();
  await dialog.getByRole('checkbox', { name: 'LDL 콜레스테롤' }).check();
  await inDialog('목록에 없는 검사 추가').click();
  await page.locator('#lab-test-name').fill('AST');
  await inDialog('목록에 넣기').click();
  await app.has('같은 이름의 항목이 이미 있습니다', dialog);
  await page.locator('#lab-test-name').fill('예시 검사');
  await submit();
  await page.locator('#lab-date').waitFor();
  await app.has('당화혈색소 (%)', dialog);
  await app.has('예시 검사', dialog);
  await submit();
  await app.has('하나 이상 적어 주세요', dialog);
  await page.locator('#lab-hba1c').fill('육점사');
  await submit();
  await app.has('숫자로 적어 주세요', dialog);

  // 항목을 고르러 다녀와도 쓰던 것이 남는다.
  await page.locator('#lab-hba1c').fill('7.2');
  await page.locator('#lab-date').fill('2026-01-14');
  await inDialog('살펴볼 항목 고르기').click();
  await dialog.getByRole('checkbox', { name: '중성지방' }).check();
  await submit();
  await page.locator('#lab-triglyceride').waitFor();
  assert.deepEqual([await page.locator('#lab-hba1c').inputValue(), await page.locator('#lab-date').inputValue()], ['7.2', '2026-01-14']);
  await submit();
  await app.toasted('검사 결과를 적었습니다');
  assert.deepEqual((await labs())[0].values, { hba1c: 7.2 });
  await app.has('당화혈색소 7.2 % 1월 14일 (수) · 예시 의원 처음 적음');
  await write('2026-05-20', { hba1c: '6.8', ldl: '112' });
  await write('2026-09-02', { hba1c: '6.7', ldl: '112' });
  await write('2026-12-05', { hba1c: '6.4', ldl: '98' });
  await app.has('지난번 6.7보다 ▼ 0.3');
  await app.has('LDL 콜레스테롤 98 mg/dL');
  await app.has('중성지방 아직 적은 것이 없습니다');

  // 결과지의 범위를 적으면 그래프에 띠가 나온다.
  await button(/^당화혈색소/).click();
  assert.equal(await main.locator('.measure-band').count(), 0);
  await button(/^결과지의 범위/).click();
  await page.locator('#lab-max').fill('6.5');
  await app.look('3-range');
  await submit();
  await app.toasted('범위를 저장했습니다');
  await app.has('결과지의 범위 6.5까지');
  assert.equal(await main.locator('.measure-band').count(), 1);
  await page.evaluate(() => window.scrollTo(0, 0));
  await app.look('4-open');

  // 결과지를 고치고, 지우고, 되돌린다.
  await app.settle();
  await main.locator('.fold-box .row').filter({ hasText: '9월 2일', visible: true }).click();
  await app.has('지난번 6.8', dialog);
  await app.look('5-edit');
  await page.locator('#lab-hba1c').fill('6.9');
  await submit();
  await app.toasted('검사 결과를 고쳤습니다');
  await app.has('지난번 6.9보다 ▼ 0.5');
  await app.undo();
  await app.toasted('고치기 전으로');
  await app.has('지난번 6.7보다 ▼ 0.3');
  await app.settle();
  await main.locator('.fold-box .row').filter({ hasText: '9월 2일', visible: true }).click();
  await inDialog('삭제').click();
  await dialog.filter({ hasText: '이 날의 결과지에 적은 숫자를 모두 지웁니다' }).waitFor();
  await inDialog('삭제').click();
  await app.toasted('검사 결과를 삭제했습니다');
  assert.equal((await labs()).length, 3);
  await app.undo();
  await app.toasted('다시 넣었습니다');
  assert.equal((await labs()).length, 4);

  // 항목을 빼도 결과는 남고, 판정하는 말을 쓰지 않는다.
  await button('살펴볼 항목 고르기').click();
  await dialog.getByRole('checkbox', { name: 'LDL 콜레스테롤' }).uncheck();
  await submit();
  await dialog.waitFor({ state: 'detached' });
  await main.locator('.lab-list').filter({ hasNotText: 'LDL' }).waitFor();
  assert.equal((await labs())[1].values.ldl, 112);
  for (const word of ['정상', '높음', '위험', '주의']) await app.hasNot(word);

  // 가장 큰 글자에서도 겹치거나 넘치지 않는다.
  await page.evaluate(() => localStorage.setItem('lifeboard:letters', JSON.stringify({ face: 'system', size: 'largest' })));
  await page.reload();
  await openLabs();
  await button(/^당화혈색소/).click();
  await app.look('6-largest');
  await button('검사 결과 적기').click();
  await app.look('7-largest-form');
}
