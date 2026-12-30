// 진료 때 물어볼 것과 들은 말: 적기, 표시하기, 방문을 기록하고 되돌리기, 병원 관리에서 열기.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

export default async function check(open) {
  const app = await open({ data: sampleData((data) => {
    data.items.find(({ id }) => id === 'visit-done').advice = '예시로 들은 말\n둘째 줄';
    data.items.push({ ...data.items.find(({ id }) => id === 'visit-done'), id: 'older', dueDate: '2026-09-14', completedAt: '2026-09-14', advice: '더 앞의 예시 말' });
  }) });
  const { page, button, dialog } = app;
  const main = page.locator('main');
  const input = page.locator('#question-text');
  const add = async (text) => { await input.fill(text); await button('추가').click(); };
  const box = (name) => main.getByRole('checkbox', { name });
  const questions = async () => (await app.stored()).questions.map(({ clinicId, text, asked }) => [clinicId, text, asked]);

  // 확인할 일의 카드에는 적어 둔 것이 있을 때만 나온다. 다가오는 방문과 병원 관리에는 늘 나온다.
  assert.equal(await main.locator('.board-now').getByRole('button', { name: /물어볼 것/ }).count(), 0);
  await button('모두').click();
  await button(/^방문 예정/).click();
  await button('병원 (이름 숨김) 물어볼 것 적기').waitFor();
  await app.openAll();
  await button(/^병원 관리/).click();
  await button(/^예시 의원/).first().click();
  await main.getByRole('button', { name: '예시 의원 물어볼 것 적기', exact: true }).click();
  assert.equal(await app.title(), '진료 때 물어볼 것');
  await app.has('예시 의원 · 2026년 12월 26일 (토) · 1일 지남');
  await app.has('적어 둔 것이 없습니다');
  await button('추가').click();
  await app.has('확인: 물어볼 것을 적어 주세요.');
  await add('예시로 약을 줄여도 되는지');
  await add('예시 검사는 다음에 언제 하는지');
  await app.menu('현황판');
  await main.getByRole('button', { name: '예시 의원 물어볼 것 2개', exact: true }).click();
  await box('예시로 약을 줄여도 되는지').click();
  await app.has('물어봤어요');
  assert.deepEqual(await questions(), [['a', '예시로 약을 줄여도 되는지', true], ['a', '예시 검사는 다음에 언제 하는지', false]]);
  await app.has('지난번에 들은 말 2026년 11월 14일 (토) 예시로 들은 말 둘째 줄');
  await app.hasNot('더 앞의 예시 말');
  await app.look('1-list');
  await main.getByText('그 앞에 들은 말 1개').click();
  await main.getByText('더 앞의 예시 말').waitFor();

  // 다시 누르면 풀리고, 지우면 되돌릴 수 있다.
  await box('예시로 약을 줄여도 되는지').click();
  assert.equal(await box('예시로 약을 줄여도 되는지').getAttribute('aria-checked'), 'false');
  await box('예시로 약을 줄여도 되는지').click();
  await button('예시 검사는 다음에 언제 하는지 지우기').click();
  assert.equal((await questions()).length, 1);
  await app.undo();
  assert.equal((await questions()).length, 2);

  // 적다가 나가려 하면 묻는다. 표시만 바꾼 것은 묻지 않는다.
  await input.fill('적다 만 것');
  await button('현황판 화면으로 돌아가기').click();
  await dialog.waitFor();
  await page.keyboard.press('Escape');
  await input.fill('');
  await button('현황판 화면으로 돌아가기').click();
  assert.equal(await app.title(), '현황판');
  await main.getByRole('button', { name: '예시 의원 물어볼 것 1개', exact: true }).waitFor();
  await app.look('2-board');

  // 방문을 기록하면 물어본 것만 빠지고 들은 말이 남는다. 실행 취소하면 모두 돌아온다.
  const before = await app.stored();
  await app.settle();
  await main.getByRole('button', { name: '예시 의원 다녀왔어요?', exact: true }).click();
  await app.openMore(dialog);
  await page.locator('#visit-advice').fill('석 달 뒤 다시 보기로 한 예시');
  await app.look('3-done');
  await dialog.getByRole('button', { name: '방문 완료로 기록' }).click();
  await app.toasted('방문 완료로 기록했습니다');
  assert.deepEqual((await questions()).map(([, text]) => text), ['예시 검사는 다음에 언제 하는지']);
  assert.equal((await app.stored()).items.find(({ id }) => id === 'visit-late').advice, '석 달 뒤 다시 보기로 한 예시');
  await app.undo();
  assert.deepEqual(await app.stored(), before);

  // 병원 관리에서도 연다. 완료 이력에서 들은 말을 보고 고친다.
  await app.openAll();
  await button(/^병원 관리/).click(); // 앞에서 펼쳐 둔 병원이 펼쳐진 채로 나온다.
  await app.look('4-clinic');
  await main.getByRole('button', { name: '예시 의원 물어볼 것 1개', exact: true }).click();
  await button('병원 관리 화면으로 돌아가기').click();
  assert.equal(await app.title(), '병원 관리');
  await app.menu('일정');
  await button(/^완료 이력/).click();
  await app.has('들은 말: 예시로 들은 말');
  await main.locator('.card-open').filter({ hasText: '예시로 들은 말' }).click();
  await page.locator('#advice').fill('고친 예시 말');
  await page.locator('#advice').scrollIntoViewIfNeeded();
  await app.look('5-edit');
  await app.submit();
  assert.equal((await app.stored()).items.find(({ id }) => id === 'visit-done').advice, '고친 예시 말');
  app.finish();
  await app.close();

  // 다음 예약이 없는 병원에도 적을 수 있다.
  const later = await open({ data: sampleData((data) => { data.items = data.items.filter(({ clinicId }) => clinicId !== 'b'); }) });
  await later.openAll();
  await later.button(/^병원 관리/).click();
  await later.button(/^둘째 예시 의원/).first().click();
  await later.button('둘째 예시 의원 물어볼 것 적기').click();
  await later.has('둘째 예시 의원 · 다음 방문 없음');
}
