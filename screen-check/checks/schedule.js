// 일정: 찾기, 고치기, 뒤로 가기, 삭제와 되돌리기, 완료 이력, 흐름 화면.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

export default async function check(open) {
  const app = await open({ data: sampleData() });
  const { page, dialog, button } = app;
  const search = page.locator('#search');
  const count = async () => (await app.stored()).items.length;
  const before = await count();
  await app.menu('일정');
  await app.look('1-list');

  // 묶음을 접을 수 있고, 찾으면 숨지 않게 다시 펼친다.
  const payments = button(/^납부 \d+건/);
  await payments.click();
  assert.equal(await payments.getAttribute('aria-expanded'), 'false');
  await search.fill('관리비');
  assert.equal(await payments.getAttribute('aria-expanded'), 'true');
  await app.has('1건');
  await page.locator('.card-open').click();
  assert.equal(await page.locator('#amount').inputValue(), '264,000');
  await app.look('2-edit');
  // 삭제는 저장의 아래 줄에 있다.
  const [save, remove] = [await button('수정 저장').boundingBox(), await button('삭제').boundingBox()];
  assert.ok(remove.y >= save.y + save.height);
  assert.equal(await page.locator('.back-to').innerText(), '일정');
  await page.goBack();
  assert.equal(await search.inputValue(), '관리비');
  await page.locator('.card-open').click();
  await page.locator('#amount').fill('250000');
  await app.submit();
  await app.has('250,000원');

  await page.locator('.card-open').click();
  await button('삭제').click();
  await app.look('3-delete');
  await dialog.getByRole('button', { name: '취소' }).click();
  assert.equal(await count(), before);
  await button('삭제').click();
  await dialog.getByRole('button', { name: '삭제' }).click();
  await app.toasted('삭제했습니다');
  assert.equal(await count(), before - 1);
  await app.undo();
  assert.equal(await count(), before);

  await search.fill('자동차세');
  await button('완료 이력').click();
  await app.has('1건');
  await button('흐름').click();
  await app.has('예시약 가');
  await app.look('4-flow');
  // 이름이 길어도 수정은 줄의 오른쪽 위에 있다.
  const heads = await page.locator('.flow-row').evaluateAll((rows) => rows.map((row) => {
    row.querySelector('.flow-title').textContent = '아주 긴 예시 이름을 가진 약 (이름이 긴 둘째 예시 의원)';
    const [box, edit, title] = [row, row.querySelector('.row-edit'), row.querySelector('.flow-title')].map((element) => element.getBoundingClientRect());
    return Math.abs(edit.right - box.right) < 2 && Math.abs(edit.top - title.top) < 8;
  }));
  assert.ok(heads.length > 0 && heads.every(Boolean), '수정이 오른쪽 위에 없습니다');
  await app.look('5-flow-long');

  // 방문을 열면 그 병원에 바로 전화할 수 있다. 병원을 바꾸면 번호도 바뀌고, 저장하지 않아도 누를 수 있다.
  await button('목록').click();
  await button(/^예정\/복용 중/).click();
  await search.fill('둘째 예시 의원');
  await page.locator('.card-open').first().click();
  const call = page.locator('main a[href^="tel:"]');
  assert.deepEqual([await call.innerText(), await call.getAttribute('href')], ['전화 02-000-0000', 'tel:020000000']);
  await app.look('6-call');
  await page.locator('#clinicId').selectOption('');
  assert.equal(await call.count(), 0);
}
