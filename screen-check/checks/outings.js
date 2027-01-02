// 나들이: 사진과 함께 적기, 해마다 모아 보기, 크게 보기, 고치기와 지우기, 간 곳으로 찾기, 가장 큰 글자, 한 생활 일정에서 이어 적기.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';
import { paint, stored } from '../photos.js';

export default async function check(open) {
  const app = await open({ data: sampleData() });
  const { page, button, dialog, main } = app;
  const group = (name) => main.getByRole('group', { name, exact: true });
  const openNotes = async () => { await app.openAll(); await button(/^일기·아이디어·나들이/).click(); };
  const notes = async () => (await app.stored()).notes;
  const gallery = (root = main) => root.locator('input[type=file][aria-label="사진 한 장 고르기"]');
  // 사진을 줄이고 읽는 동안을 기다린다.
  const says = (text) => main.getByText(text).first().waitFor();
  const write = async ({ place, date, text = '', photo = null }) => {
    await group('적을 것').getByRole('button', { name: '나들이' }).click();
    await page.locator('#outing-place').fill(place);
    if (date) await page.locator('#outing-date').fill(date);
    await page.locator('#note-text').fill(text);
    if (photo) {
      await gallery().setInputFiles(photo);
      await says('사진을 넣었습니다');
    }
    await main.locator('form button[type=submit]').click();
  };
  await openNotes();
  assert.equal(await page.locator('#outing-place').isVisible(), false);

  // 간 곳은 있어야 하고 느낀 점과 사진은 없어도 된다. 앞으로 올 날과 사진이 아닌 파일은 받지 않는다.
  await write({ place: '  ', date: '2027-12-26' });
  await app.has('간 곳을 적어 주세요');
  await app.has('앞으로 올 날은 적을 수 없습니다');
  await gallery().setInputFiles({ name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('사진이 아님') });
  await says('사진을 읽지 못했습니다');
  await page.locator('#outing-place').fill('예시 미술관');
  await page.locator('#outing-date').fill('2026-12-26');
  await page.locator('#note-text').fill('푸른 그림 앞에 오래 서 있었다.');
  await gallery().setInputFiles(await paint(page, ['#e9e4dc', '#2d5d8a']));
  await says('사진을 넣었습니다');
  await app.look('1-write');
  await main.locator('form button[type=submit]').click();
  await app.toasted('적었습니다');
  const [first] = await notes();
  assert.deepEqual([first.kind, first.place, first.date, typeof first.photoId], ['outing', '예시 미술관', '2026-12-26', 'string']);
  const [info] = await stored(page);
  assert.ok(info.id === first.photoId && info.size < 400 * 1024 && info.savedAt === null, JSON.stringify(info));
  assert.equal(await page.locator('#outing-place').inputValue(), '');

  await write({ place: '가짜 바닷가', date: '2026-08-15', text: '아침 바다가 제일 좋았다.', photo: await paint(page, ['#bfe0ea', '#3c8fa8']) });
  await write({ place: '예시 산', date: '2025-05-03', photo: await paint(page, ['#f6c98a', '#4f7482']) });
  await write({ place: '예시 도서관', date: '2026-11-02' });

  // 나들이만 보면 해마다 넘긴다. 크게 보고 돌아와도 보던 해 그대로이다.
  await group('볼 것').getByRole('button', { name: '나들이' }).click();
  await app.has('2026년');
  await app.has('적은 것 3개');
  await app.settle();
  await main.locator('.outing-row').first().scrollIntoViewIfNeeded();
  await app.look('2-year');
  await button('이전 해').click();
  await app.has('적은 것 1개');
  await main.locator('.outing-row').filter({ hasText: '예시 산' }).click();
  assert.equal(await app.title(), '예시 산');
  await app.look('3-open');
  const [picture] = await Promise.all([page.waitForEvent('download'), button('사진 내려받기').click()]);
  assert.equal(picture.suggestedFilename(), '나들이-2025-05-03.jpg');
  await page.locator('.back-to').click();
  await app.has('2025년');
  await app.has('적은 것 1개');

  // 고치기: 사진을 바꾸고, 지우고, 되돌린다.
  await main.locator('.outing-row').click();
  await button('수정').click();
  await dialog.locator('#note-place').fill('예시 큰 산');
  await gallery(dialog).setInputFiles(await paint(page, ['#f3e3cf', '#2f5563'], 800, 1200));
  await dialog.getByText('사진을 넣었습니다').waitFor();
  await app.look('4-edit');
  await dialog.locator('button[type=submit]').click();
  await app.toasted('고쳤습니다');
  assert.equal(await app.title(), '예시 큰 산');
  await app.settle();
  await button('수정').click();
  await dialog.getByRole('button', { name: '삭제' }).click();
  await dialog.getByText('이 글을 삭제할까요?').waitFor();
  await dialog.getByRole('button', { name: '삭제' }).click();
  await app.toasted('삭제했습니다');
  await app.has('이 나들이는 삭제했습니다');
  await app.undo();
  assert.equal(await app.title(), '예시 큰 산');
  assert.equal(await main.locator('.is-missing').count(), 0);

  // 찾으면 간 곳에서도 찾고, 모든 해에서 찾는다.
  await page.locator('.back-to').click();
  await write({ place: '예시 공원', date: '2026-10-09' });
  await write({ place: '예시 시장', date: '2026-10-08' });
  await page.locator('#note-search').fill('큰 산');
  await app.has('찾은 것 1개');

  // 쓰던 것이 있으면 나갈 때 묻는다.
  await group('적을 것').getByRole('button', { name: '나들이' }).click();
  await page.locator('#outing-place').fill('쓰던 곳');
  await app.menu('현황판');
  await dialog.getByRole('button', { name: '나가기' }).click();

  await app.openAll();
  await button(/^글자체와 크기/).click();
  await button('아주 크게').click();
  await openNotes();
  await group('볼 것').getByRole('button', { name: '나들이' }).click();
  await main.locator('.outing-row').first().scrollIntoViewIfNeeded();
  await app.look('7-largest');

  // 미술관에 다녀와 했어요?를 누르면 알림에서 이어 적는다. 화분 물 주기에는 묻지 않는다.
  const life = (id, lifeKindId, title) => ({ type: 'life', id, lifeKindId, title, dueDate: '2026-12-27', time: null, repeat: null, memo: '', sensitive: false, completedAt: null, nextId: null });
  const linked = await open({ data: sampleData((data) => {
    data.lifeKinds.push({ id: 'art', group: 'other', name: '미술관', aliases: [] }, { id: 'plant', group: 'home', name: '화분 물 주기', aliases: [] });
    data.items.push(life('art-1', 'art', '예시 현대미술관'), life('art-2', 'art', '가짜 전시'), life('plant-1', 'plant', ''));
  }) });
  const toast = linked.page.locator('#toast');
  const done = async (name) => { await linked.settle(); await linked.button(`${name} 했어요?`).first().click(); await linked.toasted('한 일로 기록했습니다'); };
  await done('화분 물 주기');
  assert.equal(await toast.getByRole('button', { name: '나들이로 적기' }).count(), 0);
  await done('미술관 · 예시 현대미술관');
  await linked.look('8-asked');
  await toast.getByRole('button', { name: '나들이로 적기' }).click();
  await linked.dialog.waitFor();
  assert.deepEqual([await linked.page.locator('#note-place').inputValue(), await linked.page.locator('#note-date').inputValue()], ['예시 현대미술관', '2026-12-27']);
  await linked.dialog.locator('input[type=file][aria-label="사진 한 장 고르기"]').setInputFiles(await paint(linked.page, ['#e9e4dc', '#2d5d8a'], 900, 600));
  await linked.dialog.getByText('사진을 넣었습니다').waitFor();
  await linked.look('9-write');
  await linked.dialog.locator('button[type=submit]').click();
  await linked.toasted('나들이에 적었습니다');
  await toast.getByRole('button', { name: '나들이 보기' }).click();
  assert.equal(await linked.title(), '예시 현대미술관');

  // 그때 적지 않았으면 완료 이력에서 적는다. 적은 것은 보기로 바뀐다.
  await linked.menu('현황판');
  await done('미술관 · 가짜 전시');
  await linked.settle();
  await linked.menu('일정');
  await linked.button(/^완료 이력/).click();
  await linked.button('미술관 · 예시 현대미술관 나들이 보기').waitFor();
  assert.equal(await linked.button(/화분 물 주기 나들이/).count(), 0);
  await linked.button('미술관 · 가짜 전시 나들이로 적기').scrollIntoViewIfNeeded();
  await linked.look('10-later');
  await linked.button('미술관 · 가짜 전시 나들이로 적기').click();
  await linked.dialog.locator('button[type=submit]').click();
  await linked.toasted('나들이에 적었습니다');
  await linked.button('미술관 · 가짜 전시 나들이 보기').click();
  assert.equal(await linked.title(), '가짜 전시');
  assert.deepEqual((await linked.stored()).notes.map(({ itemId, place }) => [itemId, place]), [['art-1', '예시 현대미술관'], ['art-2', '가짜 전시']]);
}
