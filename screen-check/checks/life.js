// 생활 일정: 종류 고르기와 새로 추가, 이름 미리 보기, 지난 생일, 현황판·목록·흐름의 골라 보기, 하고 되돌리기, 종류 관리, 가장 큰 글자.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

export default async function check(open) {
  const app = await open({ data: sampleData() });
  const { page, button, dialog, main } = app;
  const lives = async () => (await app.stored()).items.filter(({ type }) => type === 'life');
  const scope = (name) => main.locator('.scope').getByRole('button', { name, exact: true });
  const start = async () => {
    await app.menu('일정');
    await page.locator('#add').click();
    await main.locator('.type-choice').filter({ hasText: '생활' }).click();
  };
  const register = () => main.locator('form button[type=submit]').click();

  // 생활 일정이 없으면 고르는 버튼이 없다.
  assert.equal(await page.locator('.scope').count(), 0);
  await start();
  await app.look('1-kinds');
  await register();
  await app.has('무슨 일인지 골라 주세요');
  await button('생일').click();
  assert.equal(await page.locator('#repeat').inputValue(), 'yearly');
  await page.locator('#title').fill('예시 가족');
  await app.has('이렇게 보입니다: 생일 · 예시 가족');
  await page.locator('#dueDate').fill('1950-03-09');
  await app.has('지난 날짜라서 다음인 2027년 3월 9일 (화)로 등록합니다');
  await page.locator('#memo').fill('예시 메모');
  await app.look('2-filled');
  await register();
  await app.toasted('등록했습니다');
  assert.deepEqual((await lives()).map(({ dueDate, memo }) => [dueDate, memo]), [['2027-03-09', '예시 메모']]);

  // 뜻이 비슷한 종류는 한 번 알리고, 다른 종류는 그 자리에서 추가한다.
  await start();
  await main.getByRole('button', { name: '생활 종류 새로 추가' }).click();
  await page.locator('#life-kind-group').selectOption('home');
  await page.locator('#life-kind-name').fill('생신');
  await dialog.locator('button[type=submit]').click();
  await app.has('뜻이 비슷한 생일이 이미 있습니다', dialog);
  await app.look('3-similar');
  await page.locator('#life-kind-name').fill('예시 화분 물 주기');
  await dialog.locator('button[type=submit]').click();
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await page.locator('#lifeKindId').evaluate((select) => select.selectedOptions[0].textContent), '예시 화분 물 주기');
  await page.locator('#dueDate').fill('2026-12-27');
  await page.locator('#repeat').selectOption('weekly');
  await register();
  await app.toasted('등록했습니다');

  // 현황판에서 고른다. 가려진 일이 있으면 알리고, 메뉴에서 다시 열면 모두로 돌아온다.
  await app.settle();
  assert.equal(await app.title(), '현황판');
  await app.has('확인할 일 · 오늘 2건');
  await app.look('4-board');
  await scope('생활').click();
  await app.has('가려진 확인할 일 2건');
  await app.has('확인할 일 · 오늘 1건');
  await app.hasNot('다녀왔어요?');
  await app.look('5-board-life');
  await scope('병원·약·납부').click();
  await app.has('가려진 확인할 일 1건 보기');
  await app.hasNot('화분');
  await button('가려진 확인할 일 1건 보기').click();
  assert.equal(await scope('모두').getAttribute('aria-pressed'), 'true');
  await scope('생활').click();
  await app.menu('일정');
  await app.menu('현황판');
  assert.equal(await scope('모두').getAttribute('aria-pressed'), 'true');

  // 하면 바로 기록하고 다음을 알린다. 되돌릴 수 있다.
  await main.getByRole('button', { name: '예시 화분 물 주기 했어요?' }).first().click();
  await app.toasted('한 일로 기록했습니다. 다음은 2027년 1월 3일 (일)입니다');
  assert.equal((await lives()).length, 3);
  await page.locator('#toast').getByRole('button', { name: '실행 취소' }).click();
  await app.toasted('완료를 취소했습니다');
  assert.equal((await lives()).length, 2);

  // 목록과 흐름.
  await app.menu('일정');
  await app.settle();
  await scope('생활').click();
  await app.has('2건');
  await app.has('생일 · 예시 가족');
  await app.look('6-list');
  await main.locator('.card-open').filter({ hasText: '예시 가족' }).click();
  assert.equal(await app.title(), '일정 수정');
  assert.equal(await page.locator('#dueDate').inputValue(), '2027-03-09');
  await page.locator('#memo').fill('고친 메모');
  await register();
  await app.toasted('수정했습니다');
  assert.equal((await lives()).find(({ title }) => title === '예시 가족').memo, '고친 메모');
  await scope('병원·약·납부').click();
  await main.getByRole('group', { name: '종류' }).getByRole('button', { name: '약' }).click();
  await app.has('1건');
  await scope('모두').click();
  await page.locator('#search').fill('생신');
  await app.has('1건');
  await app.has('생일 · 예시 가족');
  await button('흐름').click();
  await scope('생활').click();
  await app.hasNot('병원 방문');
  await app.has('다음 날짜: 2027년 3월 9일 (화)');
  await app.look('7-flow');

  // 종류의 이름을 고치면 일정에도 바뀐다. 쓰는 종류는 지우지 않는다.
  await app.openAll();
  await button(/^생활 종류 관리/).click();
  await app.look('8-kinds');
  await main.getByRole('button', { name: /^생일/ }).click();
  await button('삭제').click();
  await app.toasted('일정 1건');
  await page.locator('#life-kind-name').fill('생신');
  await main.locator('form button[type=submit]').click();
  await app.toasted('생활 종류 정보를 수정했습니다');
  await app.menu('일정');
  await page.locator('#search').fill('생일');
  await app.has('생신 · 예시 가족');

  // 가장 큰 글자에서도 넘치지 않는다.
  await page.evaluate(() => localStorage.setItem('lifeboard:letters', JSON.stringify({ face: 'system', size: 'largest' })));
  await page.reload();
  await app.look('9-largest-board');
  await start();
  await app.look('10-largest-kinds');
  await button('모임·약속').click();
  await app.look('11-largest-form');

  // 생활 일정이 있을 때 앱을 새로 열어도 제목이 가려지지 않고 맨 위에서 시작한다.
  const fresh = await open({ data: sampleData((data) => {
    data.items.push({ id: 'life-soon', type: 'life', lifeKindId: 'birthday', title: '예시 가족', dueDate: '2027-01-09', time: null, repeat: { kind: 'yearly', anchorDate: '2027-01-09' }, memo: '', sensitive: false, completedAt: null, nextId: null });
  }) });
  await fresh.page.locator('.scope').waitFor();
  await fresh.page.waitForTimeout(200);
  assert.equal(await fresh.page.evaluate(() => window.scrollY), 0);
}
