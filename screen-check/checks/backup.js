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
  await button(/^백업과 복원/).click();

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
