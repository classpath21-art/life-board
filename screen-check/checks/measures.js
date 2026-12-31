// 혈압·혈당: 적기, 고치기, 지우기, 평균 고르기, 참고 범위, 방문을 기록하며 함께 적기.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

const pressure = (day, high, low, extra = {}) => ({ id: `p-${day}`, kind: 'pressure', date: `2026-12-${String(day).padStart(2, '0')}`, time: '07:40', place: 'home', high, low, pulse: null, memo: '', ...extra });

export default async function check(open) {
  const app = await open({ data: sampleData((data) => {
    data.measures = [pressure(1, 138, 89), pressure(5, 135, 87), pressure(9, 136, 88), pressure(12, 140, 90, { place: 'clinic' }), pressure(16, 132, 85), pressure(20, 131, 84), pressure(24, 133, 86, { pulse: 72, memo: '예시 메모' }), pressure(26, 129, 83)];
  }) });
  const { page, button, dialog } = app;
  const main = page.locator('main');
  const fill = (id, value) => page.locator(`#${id}`).fill(value);
  const save = (name) => dialog.getByRole('button', { name, exact: true }).click();
  const table = () => app.text(page.locator('.measure-table'));
  // 창이 닫힌 뒤에 화면이 바뀌므로 바뀔 때까지 기다린다.
  const shows = async (expected) => {
    for (let tries = 0; tries < 40 && !(await table()).includes(expected); tries += 1) await new Promise((resolve) => { setTimeout(resolve, 50); });
    assert.ok((await table()).includes(expected), `${expected} ≠ ${await table()}`);
  };
  const measures = async () => (await app.stored()).measures;

  await app.openAll();
  await button(/^혈압·혈당/).click();
  await app.has('12월 26일 (토) 오전 7:40 · 집 129 / 83');
  await shows('위 아래 평균 (7번) 133 86 최저~최고 129~138 83~89 참고 범위 90~120 60~80');
  assert.equal(await page.locator('.measure-chart').first().locator('.is-clinic').count(), 1);
  assert.equal(await page.locator('.measure-chart').count(), 2);
  await app.look('1-pressure');

  // 숫자 두 개만 적는다. 날짜와 시간은 지금이고 곳은 집이다.
  await button('혈압 적기').click();
  assert.equal(await page.locator('#measure-date').inputValue(), '2026-12-27');
  assert.equal(await page.locator('#measure-time').inputValue(), '11:30');
  await save('적기');
  await app.has('확인: 위 혈압을 적어 주세요.', dialog);
  await fill('measure-high', '82');
  await fill('measure-low', '128');
  await save('적기');
  await app.has('두 칸이 바뀌지 않았는지', dialog);
  await fill('measure-high', '128');
  await fill('measure-low', '82');
  await app.look('2-form');
  await app.openMore(dialog);
  await fill('measure-pulse', '5');
  await app.openMore(dialog);
  await save('적기');
  await app.has('20부터 250까지의 숫자로', dialog); // 접어 둔 칸이 잘못되면 펼친다.
  await fill('measure-pulse', '70');
  await app.look('2-more');
  await save('적기');
  await app.toasted('혈압을 적었습니다');
  assert.equal((await measures()).length, 9);
  await app.has('128 / 82');
  await app.undo();
  assert.equal((await measures()).length, 8);

  // 평균 낼 기록. 고른 것은 앱을 새로 열어도 남는다.
  await app.settle();
  await button(/^평균 낼 기록/).click();
  await app.look('3-place');
  await dialog.getByRole('button', { name: /^병원에서 잰 것/ }).click();
  await shows('평균 (1번) 140 90 최저~최고 140 90');
  await button('7일').click();
  await shows('평균 없음 없음');
  await button('30일').click();
  await page.reload();
  await app.openAll();
  await button(/^혈압·혈당/).click();
  await shows('평균 (1번)');

  // 고치고 지운다.
  await main.locator('.sheet > .row').filter({ hasText: '예시 메모' }).click();
  await fill('measure-low', '80');
  await save('수정 저장');
  await app.toasted('기록을 고쳤습니다');
  assert.equal((await measures()).find(({ id }) => id === 'p-24').low, 80);
  await app.undo();
  await app.settle();
  const before = await measures();
  await main.locator('.sheet > .row').filter({ hasText: '예시 메모' }).click();
  await app.look('4-edit');
  await save('삭제');
  await dialog.filter({ hasText: '이 기록을 삭제할까요?' }).getByRole('button', { name: '삭제' }).click();
  await app.toasted('기록을 삭제했습니다');
  assert.equal((await measures()).length, 7);
  await app.undo();
  assert.deepEqual(await measures(), before);
  await main.getByText('그 앞에 적은 것 6번').click();
  await main.getByText('138 / 89').waitFor();
  await main.getByText('138 / 89').scrollIntoViewIfNeeded();
  await app.look('5-list');

  // 의사가 알려 준 범위를 적으면 띠가 바뀌고, 비우면 돌아온다.
  await button('참고 범위 알아보기').click();
  await app.has('135 / 85 이상', dialog);
  await app.has('출처: 질병관리청', dialog);
  await app.look('6-ranges');
  await save('의사가 알려 준 범위 적기');
  await fill('range-high-max', '130');
  await app.look('6-own');
  await save('저장');
  await app.toasted('참고 범위를 바꿨습니다');
  await shows('참고 범위 (위만 의사가 알려 준 것) 130까지 60~80');
  await page.locator('.measure-table').scrollIntoViewIfNeeded();
  await app.look('6-chart');
  await button('참고 범위 알아보기').click();
  await app.has('의사가 알려 준 혈압 범위 위 혈압 130까지', dialog);
  await save('의사가 알려 준 범위 고치기');
  await fill('range-high-max', '');
  await save('저장');
  await shows('참고 범위 90~120 60~80');

  // 혈당은 잰 때를 나눈다.
  await button('혈당').click();
  await app.has('적어 둔 혈당이 없습니다.');
  await app.look('7-empty');
  for (const [value, timing] of [['108', '먹기 전'], ['146', '먹고 2시간 뒤']]) {
    await button('혈당 적기').click();
    await fill('measure-value', value);
    await dialog.getByRole('button', { name: timing }).click();
    if (timing === '먹기 전') await app.look('7-form');
    await save('적기');
    await app.settle();
  }
  await button(/^평균 낼 기록/).click();
  await dialog.getByRole('button', { name: /^모두/ }).click();
  await shows('mg/dL 평균 (1번) 108 최저~최고 108 참고 범위 70~100');
  await main.getByRole('button', { name: '먹고 2시간 뒤', exact: true }).click();
  await shows('mg/dL 평균 (1번) 146 최저~최고 146 참고 범위 90~140');
  await app.look('7-sugar');

  // 방문을 기록하며 함께 적는다. 실행 취소하면 함께 빠진다.
  await app.menu('현황판');
  const stored = await app.stored();
  await main.getByRole('button', { name: '예시 의원 다녀왔어요?', exact: true }).click();
  await app.openMore(dialog);
  await fill('visit-high', '138');
  await dialog.getByRole('button', { name: '방문 완료로 기록' }).click();
  await app.has('확인: 아래 혈압을 적어 주세요.', dialog);
  await fill('visit-low', '89');
  await fill('visit-sugar', '150');
  await app.look('8-visit');
  await dialog.getByRole('button', { name: '방문 완료로 기록' }).click();
  await app.toasted('잰 것은 혈압·혈당·검사에서');
  assert.deepEqual((await measures()).slice(-2).map(({ kind, place, date }) => [kind, place, date]), [['pressure', 'clinic', '2026-12-26'], ['sugar', 'clinic', '2026-12-26']]);
  await app.undo();
  assert.deepEqual(await app.stored(), stored);

  // 마지막에 고른 것을 다음에 열 때 먼저 보여준다.
  await app.openAll();
  await button(/^혈압·혈당/).click();
  await page.locator('[data-pick="kind-sugar"]').click();
  await page.locator('[data-pick="kind-lab"]').click();
  await page.reload();
  await app.openAll();
  await button(/^혈압·혈당/).click();
  assert.ok(await button('혈당 적기').isVisible());
}
