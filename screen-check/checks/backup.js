// 백업 파일 저장, 잘못된 파일, 복원과 되돌리기, 전체 삭제, 손상된 데이터 복구.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sampleData } from '../data.js';

export default async function check(open) {
  const app = await open({ data: sampleData() });
  const { page, dialog, button } = app;
  const file = page.locator('input[type=file]');
  const upload = (text) => file.setInputFiles({ name: 'life-board-backup-2026-12-20-0900.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  const before = await app.stored();
  await app.menu('전체');
  await button(/^백업과 복원/).first().click();

  await button(/^백업 파일 저장/).click();
  await app.look('1-save');
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: /^파일 저장/ }).click()]);
  assert.match(download.suggestedFilename(), /^life-board-backup-2026-12-27-\d{4}\.json$/);
  const saved = await readFile(await download.path(), 'utf8');
  assert.deepEqual(JSON.parse(saved), before);

  await upload('{}');
  await page.getByText('기존 일정은 그대로입니다').first().waitFor();
  await app.has('기존 일정은 그대로입니다');
  assert.deepEqual(await app.stored(), before);

  const small = sampleData((data) => { data.items.length = 2; });
  await upload(JSON.stringify(small));
  await dialog.waitFor();
  await app.look('2-restore');
  await dialog.getByRole('button', { name: '모두 바꾸기' }).click();
  await app.toasted('백업 파일의 내용으로 바꿨습니다');
  assert.equal((await app.stored()).items.length, 2);
  await app.undo();
  await app.toast.filter({ hasNotText: '바꿨습니다' }).waitFor();
  assert.deepEqual(await app.stored(), before);

  // 삭제라고 적어야만 지울 수 있다.
  await button(/^전체 삭제/).click();
  assert.ok(await dialog.getByRole('button', { name: '모두 삭제' }).isDisabled());
  await app.look('3-clear');
  await page.locator('#confirm-word').fill('삭제');
  await dialog.getByRole('button', { name: '모두 삭제' }).click();
  await app.toasted('모든 일정을 삭제했습니다');
  assert.equal(await page.evaluate(() => localStorage.getItem('lifeboard:data')), null);
  await upload(saved);
  await dialog.getByRole('button', { name: '모두 바꾸기' }).click();
  await app.toasted('백업 파일의 내용으로 바꿨습니다');
  assert.deepEqual(await app.stored(), before);

  // 잠금: 틀린 입력, 켜기, 잠긴 파일 저장, 복원할 때 비밀번호, 바꾸기, 끄기.
  const lockRow = button(/^백업 파일 잠금/);
  const password = page.locator('#backup-password');
  const again = page.locator('#backup-password-again');
  // 비밀번호를 견주는 데 시간이 걸려 글이 나올 때까지 기다린다.
  const says = (text) => dialog.getByText(text).first().waitFor();
  const press = (name) => dialog.getByRole('button', { name, exact: true }).click();
  await app.settle();
  await lockRow.scrollIntoViewIfNeeded();
  await app.has('꺼짐 · 누구나 열 수 있습니다');
  await lockRow.click();
  await password.fill('짧은 말');
  await press('잠금 켜기');
  await says('확인: 10자 이상 적어 주세요');
  await password.fill('봄날 산책길 예시 27');
  await again.fill('봄날 산책길 예시 72');
  await press('잠금 켜기');
  await says('위에 적은 비밀번호와 다릅니다');
  await again.fill('봄날 산책길 예시 27');
  await press('잠금 켜기');
  await says('종이에 적은 뒤 표시해 주세요');
  await app.look('5-password');
  await press('비밀번호 가리기');
  assert.equal(await page.locator('.concealed').count(), 2);
  await dialog.getByText('종이에 적어 두었어요').click();
  await press('잠금 켜기');
  await app.toasted('백업 파일 잠금을 켰습니다');
  await app.has('켜짐 · 비밀번호로 잠급니다');
  assert.ok(!(await page.evaluate(() => JSON.stringify({ ...localStorage }))).includes('산책길'));

  // 앱을 새로 열어도 비밀번호를 묻지 않고 잠가서 저장한다.
  await page.reload();
  await app.menu('전체');
  await button(/^백업과 복원/).first().click();
  await button(/^백업 파일 저장/).click();
  await app.has('정해 둔 비밀번호로 잠가서 저장합니다', dialog);
  await app.look('6-save-locked');
  const [lockedFile] = await Promise.all([page.waitForEvent('download'), press('파일 저장')]);
  assert.match(lockedFile.suggestedFilename(), /^life-board-backup-2026-12-27-\d{4}-잠금\.json$/);
  const lockedText = await readFile(await lockedFile.path(), 'utf8');
  assert.equal(JSON.parse(lockedText).format, 'life-board-locked');
  for (const word of ['예시', 'schemaVersion', 'items']) assert.ok(!lockedText.includes(word), word);

  // 이 휴대폰에서 잠근 파일도 비밀번호를 물으며, 틀리거나 그만두면 그대로이다.
  await upload(lockedText);
  await says('잠긴 백업 파일입니다');
  await password.fill('봄날 산책길 예시 72');
  await press('파일 열기');
  await says('비밀번호가 맞지 않습니다');
  await app.look('7-unlock');
  await press('취소');
  assert.deepEqual(await app.stored(), before);
  await page.evaluate((text) => localStorage.setItem('lifeboard:data', text), JSON.stringify(small));
  await upload(lockedText);
  await password.fill('봄날 산책길 예시 27');
  await press('파일 열기');
  await dialog.getByRole('button', { name: '모두 바꾸기' }).click();
  await app.toasted('백업 파일의 내용으로 바꿨습니다');
  assert.deepEqual(await app.stored(), before);
  await upload(JSON.stringify({ ...JSON.parse(lockedText), iv: '' }));
  await page.getByText('잠긴 백업 파일이 손상되었습니다').first().waitFor();

  await lockRow.click();
  assert.equal(await app.title(), '백업 파일 잠금');
  await app.look('8-manage');
  await button(/^비밀번호 맞는지 보기/).click();
  await password.fill('틀린 비밀번호 예시');
  await press('확인하기');
  await says('지금 쓰는 비밀번호와 다릅니다');
  await password.fill('봄날 산책길 예시 27');
  await press('확인하기');
  await app.toasted('비밀번호가 맞습니다');
  await button(/^비밀번호 바꾸기/).click();
  await password.fill('가을 들판 예시 2026');
  await again.fill('가을 들판 예시 2026');
  await dialog.getByText('종이에 적어 두었어요').click();
  await press('비밀번호 바꾸기');
  await app.toasted('비밀번호를 바꿨습니다');

  // 열쇠를 잃으면 잠그지 않은 파일을 만들지 않고 알린다.
  await page.evaluate(() => new Promise((resolve) => {
    const opening = indexedDB.open('lifeboard:folder', 1);
    opening.onsuccess = () => {
      const work = opening.result.transaction('folder', 'readwrite');
      work.objectStore('folder').delete('lock');
      work.oncomplete = () => { opening.result.close(); resolve(); };
    };
  }));
  await page.reload();
  await app.menu('전체');
  await button(/^백업과 복원/).first().click();
  await app.has('확인 필요 · 비밀번호를 다시 정해 주세요');
  await button(/^백업 파일 저장/).click();
  await app.toasted('백업을 잠그는 열쇠를 찾지 못해 저장하지 않았습니다');
  await lockRow.click();
  await app.look('9-no-key');
  await button(/^잠금 끄기/).click();
  await press('잠금 끄기');
  await app.toasted('백업 파일 잠금을 껐습니다');
  await app.has('지금은 꺼져 있습니다');

  const broken = await open({ data: sampleData() });
  await broken.page.evaluate((text) => {
    localStorage.setItem('lifeboard:backup', text);
    localStorage.setItem('lifeboard:data', '{');
  }, saved);
  await broken.page.reload();
  await broken.has('저장된 일정을 읽지 못했습니다');
  await broken.look('4-broken');
  await broken.button('직전 저장본으로 복구').click();
  await broken.toasted('복구했습니다');
  assert.deepEqual(await broken.stored(), before);
}
