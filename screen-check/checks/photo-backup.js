// 나들이 사진의 백업과 되살리기: 한 파일, 폴더, 잠금, 없는 사진, 쓰지 않는 사진 정리, 전체 삭제.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { TODAY, sampleData } from '../data.js';
import { paint, putPhotos, stored } from '../photos.js';

export default async function check(open) {
  const outing = (id, place, date) => ({ id, kind: 'outing', date, text: '', place, photoId: `photo-${id}`, itemId: null });
  const app = await open({ data: sampleData((data) => { data.notes = [outing('a', '예시 미술관', '2026-12-26'), outing('b', '가짜 바닷가', '2026-08-15'), outing('c', '예시 산', '2025-05-03')]; }) });
  const { page, button, dialog, main } = app;
  const says = (text) => main.getByText(text).first().waitFor();
  const group = (name) => main.getByRole('group', { name, exact: true });
  const openNotes = async () => { await app.openAll(); await button(/^일기·아이디어·나들이/).click(); };
  const photo = (await paint(page, ['#e9e4dc', '#2d5d8a'], 300, 200)).buffer.toString('base64');
  await putPhotos(page, ['photo-a', 'photo-b', 'photo-c'].map((id) => ({ info: { id }, photo })));
  await page.reload();

  // 사진 백업. 폴더를 정하지 않았으면 한 파일로 묶는다.
  const openBackup = async () => { await app.openAll(); await button(/^백업과 복원/).first().click(); await button(/^사진 백업/).click(); };
  await openBackup();
  await says('사진 3장 가운데 3장은 아직 백업하지 않았습니다');
  await app.look('5-backup');
  const [bundle] = await Promise.all([page.waitForEvent('download'), button(/^사진 저장/).click()]);
  assert.match(bundle.suggestedFilename(), /^life-board-photos-2026-12-27-\d{4}\.json$/);
  await app.toasted('사진 3장을 한 파일로');
  await says('사진 3장을 모두 백업했습니다');
  const saved = await readFile(await bundle.path());
  assert.equal(JSON.parse(saved).photos.length, 3);
  const picker = page.locator('input[type=file][multiple]');
  const file = (name, buffer, mimeType = 'application/json') => ({ name, mimeType, buffer: Buffer.from(buffer) });

  // 다른 휴대폰처럼 사진만 없으면 자리에 그렇게 쓰고, 되살리면 다시 보인다.
  const before = await app.stored();
  const wipe = async () => { await putPhotos(page, [], true); await page.reload(); };
  await wipe();
  await openNotes();
  await group('볼 것').getByRole('button', { name: '나들이' }).click();
  await main.locator('.outing-row').filter({ hasText: '예시 미술관' }).click();
  await says('사진이 이 휴대폰에 없습니다');
  await app.look('6-missing');
  await openBackup();
  await says('이 휴대폰에 없는 사진이 3장 있습니다');
  assert.ok(await button(/^사진 저장/).isDisabled());
  await picker.setInputFiles([file('a.json', JSON.stringify(before))]);
  await says('기록을 담은 백업 파일입니다');
  await picker.setInputFiles([file('a.jpg', saved, 'image/jpeg')]);
  await says('이름이 바뀐 사진입니다');
  await picker.setInputFiles([file('b.json', saved)]);
  await app.toasted('사진 3장을 되살렸습니다');
  await says('사진 3장을 모두 백업했습니다');
  await picker.setInputFiles([file('b.json', saved)]);
  await app.toasted('3장은 이미 있습니다');

  // 폴더를 정했으면 사진마다 파일 하나로, 없는 것만 저장한다. 폴더 고르기는 브라우저의 숨은 폴더로 대신한다.
  await page.evaluate(() => {
    FileSystemDirectoryHandle.prototype.queryPermission = async () => 'granted';
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('LifeBoard-Backup', { create: true });
  });
  /** 폴더에 있는 파일들. 이름의 차례이다. */
  const inFolder = async () => (await page.evaluate(async () => {
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle('LifeBoard-Backup');
    const files = [];
    for await (const handle of folder.values()) files.push([handle.name, [...new Uint8Array(await (await handle.getFile()).arrayBuffer())]]);
    return files.sort();
  })).map(([name, bytes]) => file(name, bytes, name.endsWith('.jpg') ? 'image/jpeg' : undefined));
  await page.locator('.back-to').click();
  await button(/^백업 폴더/).click();
  await dialog.getByRole('button', { name: /고르기/ }).first().click();
  await app.toasted('LifeBoard-Backup 폴더');
  await button(/^사진 백업/).click();
  await says('3장은 아직 백업하지 않았습니다');
  await button(/^사진 저장/).click();
  await app.toasted('사진 3장을 LifeBoard-Backup 폴더에 저장하고 내용을 확인했습니다');
  const copies = await inFolder();
  const names = copies.map(({ name }) => name);
  assert.ok(names.length === 3 && names.every((name) => /^life-board-photo-202\d-\d\d-\d\d-[\w-]+\.jpg$/.test(name)), names.join());
  await button(/^사진 저장/).click();
  await app.toasted('사진 3장이 이미 LifeBoard-Backup 폴더에 있습니다');
  await wipe();
  await openBackup();
  await picker.setInputFiles(copies);
  await app.toasted('사진 3장을 되살렸습니다');

  // 잠금을 켜면 사진도 잠근다. 되살릴 때 비밀번호를 묻는다.
  await page.locator('.back-to').click();
  await button(/^백업 파일 잠금/).click();
  await page.locator('#backup-password').fill('봄날 산책길 예시 27');
  await page.locator('#backup-password-again').fill('봄날 산책길 예시 27');
  await dialog.getByText('종이에 적어 두었어요').click();
  await dialog.locator('button[type=submit]').click();
  await app.toast.filter({ hasText: '백업 파일 잠금을 켰습니다' }).waitFor({ timeout: 20000 });
  await dialog.waitFor({ state: 'detached' });
  await openBackup();
  await button(/^사진 저장/).click();
  await app.toast.filter({ hasText: '사진 3장을 LifeBoard-Backup 폴더에 저장하고' }).waitFor();
  const secrets = (await inFolder()).filter(({ name }) => name.endsWith('-잠금.json'));
  assert.equal(secrets.length, 3);
  assert.ok(secrets.every(({ buffer }) => !buffer.includes('/9j/')), '잠근 파일에 사진이 그대로 있다');
  await wipe();
  await openBackup();
  await picker.setInputFiles(secrets);
  await dialog.locator('input').fill('틀린 비밀번호 하나');
  await dialog.locator('button[type=submit]').click();
  await dialog.getByText('비밀번호가 맞지 않습니다').waitFor({ timeout: 20000 });
  await dialog.locator('input').fill('봄날 산책길 예시 27');
  await dialog.locator('button[type=submit]').click();
  await app.toast.filter({ hasText: '사진 3장을 되살렸습니다' }).waitFor({ timeout: 20000 });
  assert.deepEqual(await app.stored(), before);

  // 기록에서 빠진 사진은 바로 지우지 않고 이레 뒤에 지운다.
  await putPhotos(page, [{ info: { id: 'old', unusedSince: '2026-12-20' }, photo }, { info: { id: 'new' }, photo }]);
  await page.reload();
  await page.waitForFunction(() => new Promise((resolve) => { const opening = indexedDB.open('lifeboard:photos'); opening.onsuccess = () => { const request = opening.result.transaction('info').objectStore('info').get('old'); request.onsuccess = () => { opening.result.close(); resolve(request.result === undefined); }; }; }));
  const left = await stored(page);
  assert.deepEqual([left.length, left.find(({ id }) => id === 'new').unusedSince], [4, TODAY]);

  // 모두 지우면 사진도 지운다.
  await app.openAll();
  await button(/^백업과 복원/).first().click();
  await button(/^전체 삭제/).click();
  await page.locator('#confirm-word').fill('삭제');
  await dialog.getByRole('button', { name: '모두 삭제' }).click();
  await app.toasted('모두 삭제했습니다');
  assert.deepEqual(await stored(page), []);
}
