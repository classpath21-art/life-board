// 처음 쓰기와 등록: 첫 안내, 병원과 납부 대상 추가, 빈 칸 알림, 저장 실패, 쓰던 내용 남기기.
import assert from 'node:assert/strict';

export default async function check(open) {
  const app = await open();
  const { page, dialog, button } = app;
  await app.look('1-first');

  await button(/^병원 가는 날/).click();
  assert.equal(await app.title(), '등록');
  assert.ok(await page.locator('[value=visit]').isChecked());
  await app.submit();
  assert.ok(await page.locator('#clinicId-error').isVisible());
  await app.look('2-empty');

  await button('병원 새로 추가').click();
  await page.locator('#clinic-name').fill('<b>예시 의원</b>');
  await app.look('3-clinic');
  await dialog.locator('button[type=submit]').click();
  await dialog.waitFor({ state: 'detached' });
  await page.locator('#dueDate').fill('2027-01-05');
  // 다른 메뉴에 다녀와도 쓰던 내용이 남고, 나가면 연 화면으로 돌아간다.
  assert.equal(await page.locator('.back-to').innerText(), '현황판');
  await app.menu('일정');
  await app.add();
  await page.locator('.back-to').filter({ hasText: '일정' }).click();
  assert.equal(await app.title(), '일정');
  await app.add();
  assert.equal(await page.locator('#dueDate').inputValue(), '2027-01-05');
  // 날짜를 적으면 요일이 나오고, 지우면 없어진다. 칸의 이름은 그대로다.
  const day = page.locator('#dueDate-weekday');
  assert.equal(await day.innerText(), '(화)');
  await page.locator('#dueDate').fill('2027-01-03');
  assert.equal(await day.innerText(), '(일)');
  await app.look('3-weekday');
  const color = () => day.evaluate((element) => getComputedStyle(element).color);
  const sunday = await color();
  await page.locator('#dueDate').fill('2027-01-01');
  assert.deepEqual([await day.innerText(), await color()], ['(금·휴일)', sunday]);
  await page.locator('#dueDate').fill('2027-01-02');
  assert.equal(await day.innerText(), '(토)');
  assert.notEqual(await color(), sunday);
  await page.locator('#dueDate').fill('');
  assert.equal(await day.innerText(), '');
  await page.locator('#dueDate').fill('2027-01-05');
  await app.submit();
  await app.toasted('등록했습니다');
  assert.equal((await app.stored()).items.length, 1);
  await app.menu('일정');
  await app.has('<b>예시 의원</b>'); // 이름은 글자로만 보인다.

  await app.add();
  await page.locator('[value=payment]').check();
  await app.look('3-types');
  await button('납부 대상 새로 추가').click();
  await page.locator('#payee-name').fill('예시 납부');
  await page.locator('#payee-kind').selectOption('gas');
  await dialog.locator('button[type=submit]').click();
  await dialog.waitFor({ state: 'detached' });
  await page.locator('#amount').pressSequentially('45000');
  assert.equal(await page.locator('#amount').inputValue(), '45,000');
  await page.locator('#dueDate').fill('2026-12-31');
  // 저장하지 못하면 알리고 입력을 남긴다.
  await page.evaluate(() => {
    window.realSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new Error('가득 참'); };
  });
  await app.submit();
  await app.has('저장하지 못했습니다');
  assert.equal(await page.locator('#amount').inputValue(), '45,000');
  await app.look('4-failed');
  await page.evaluate(() => { Storage.prototype.setItem = window.realSetItem; });
  await app.submit();
  await app.toasted('등록했습니다');
  assert.equal((await app.stored()).items.at(-1).amount, 45000);
}
