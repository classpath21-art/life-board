// 일기·아이디어: 적기와 글자 수, 구분과 낱말로 골라 보기, 고치고 지우고 되돌리기, 쓰던 글 지키기, 많이 쌓였을 때, 가장 큰 글자.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

const openNotes = async ({ menu, openAll, button }) => {
  await menu('전체');
  await openAll();
  await button(/^일기·아이디어/).click();
};

export default async function check(open) {
  const app = await open({ data: sampleData() });
  const { page, button, dialog, main } = app;
  const notes = async () => (await app.stored()).notes.map(({ kind, text }) => [kind, text]);
  const group = (name) => main.getByRole('group', { name });
  const write = async (kind, text) => {
    await group('적을 것').getByRole('button', { name: kind }).click();
    await page.locator('#note-text').fill(text);
    await main.locator('form button[type=submit]').click();
  };

  await openNotes(app);
  assert.equal(await app.title(), '일기·아이디어');
  await app.hasNot('적은 것에서 찾기');
  await app.look('1-empty');
  await write('일기', '  ');
  await app.has('내용을 적어 주세요');
  await write('일기', '가'.repeat(201));
  await app.has('201/200자');
  await app.has('1자를 줄여 주세요');
  await write('일기', '예시 산책을 30분 했다.');
  await app.toasted('적었습니다');
  assert.equal(await page.locator('#note-text').inputValue(), '');
  await write('아이디어', '예시 선반을 바꾸기\n<b>둘째 줄</b>');
  await app.has('적은 것 2개');
  await app.has('<b>둘째 줄</b>');
  await app.settle();
  await app.look('2-list');

  // 골라 보고 찾는다.
  await group('볼 것').getByRole('button', { name: '일기' }).click();
  await app.has('적은 것 1개');
  await app.hasNot('선반');
  await group('볼 것').getByRole('button', { name: '모두' }).click();
  await app.hasNot('적은 것에서 찾기');

  // 고치고 지운다. 되돌릴 수 있다.
  await main.locator('.row').filter({ hasText: '산책' }).click();
  await page.locator('#note-date').fill('2026-12-20');
  await page.locator('#note-edit').fill('예시 산책을 1시간 했다.');
  await app.look('3-edit');
  await dialog.locator('button[type=submit]').click();
  await app.toasted('고쳤습니다');
  await dialog.waitFor({ state: 'detached' });
  await app.has('12월 20일 (일)');
  await app.settle();
  await main.locator('.row').filter({ hasText: '산책' }).click();
  await dialog.getByRole('button', { name: '삭제' }).click();
  await dialog.getByText('이 글을 삭제할까요?').waitFor();
  await dialog.getByRole('button', { name: '삭제' }).click();
  await app.toasted('삭제했습니다');
  assert.equal((await notes()).length, 1);
  await page.locator('#toast').getByRole('button', { name: '실행 취소' }).click();
  await app.toasted('바꾸기 전으로 되돌렸습니다');
  assert.deepEqual((await notes()).map(([kind]) => kind), ['diary', 'idea']);

  // 쓰던 글이 있으면 나갈 때 묻는다.
  await page.locator('#note-text').fill('쓰던 글');
  await page.locator('.nav button').filter({ hasText: '현황판' }).click();
  await dialog.waitFor();
  await app.look('4-leave');

  // 많이 쌓이면 최근 7개만 보이고 찾으면 모두 보인다.
  const data = sampleData();
  data.notes = Array.from({ length: 30 }, (_, index) => ({ id: `note-${index}`, kind: index % 3 ? 'diary' : 'idea', date: `2026-11-${String(index + 1).padStart(2, '0')}`, text: `예시 메모 ${index + 1}. 오늘 있었던 일을 짧게 적은 글입니다.` }));
  const many = await open({ data });
  await openNotes(many);
  await many.has('그 앞의 23개');
  await many.look('5-many');
  await many.page.locator('#note-search').fill('예시');
  await many.hasNot('그 앞의');
  await many.page.locator('#note-search').fill('메모 30.');
  await many.has('적은 것 1개');
  await many.page.locator('#note-search').fill('없는 말');
  await many.has('찾는 말이 든 것이 없습니다');
  // 찾는 말은 쓰던 내용이 아니라서 묻지 않고 나간다.
  await many.menu('현황판');
  assert.equal(await many.title(), '현황판');
  await openNotes(many);
  await many.has('적은 것 30개');
  await many.page.evaluate(() => localStorage.setItem('lifeboard:letters', JSON.stringify({ face: 'system', size: 'largest' })));
  await many.page.reload();
  await openNotes(many);
  await many.look('6-largest');
}
