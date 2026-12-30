// 백업 파일 잠금: 비밀번호 검사, 잠그고 열기, 잘못된 파일, 저장.
import test from 'node:test';
import assert from 'node:assert/strict';
import { backupFileDate, backupFileName, parseBackup, passwordProblem, readLocked } from '../js/rules/backup.js';
import { BACKUP_LOCK_KEY, createFolderStore, createStore } from '../js/storage/store.js';
import { isBackupPassword, lockText, makeBackupKey, unlockText } from '../js/ui/backup-lock.js';

const PASSWORD = '봄날 산책길 예시 27';

test('짧거나 맞히기 쉬운 비밀번호는 받지 않는다', () => {
  for (const text of ['', '짧은 말', ' 123456789 ', 'aaaaaaaaaa', 'abababababab', '1234567890', '9876543210', '012345678901']) assert.ok(passwordProblem(text), text);
  for (const text of [PASSWORD, 'sunny-walk-27', '8402759163']) assert.equal(passwordProblem(text), null, text);
});

test('잠근 파일에만 이름 끝에 표시한다', () => {
  assert.equal(backupFileName('2027-02-01', '09:05'), 'life-board-backup-2027-02-01-0905.json');
  assert.equal(backupFileName('2027-02-01', '09:05', true), 'life-board-backup-2027-02-01-0905-잠금.json');
  assert.equal(backupFileDate('life-board-backup-2027-02-01-0905-잠금.json'), '2027-02-01');
});

test('같은 비밀번호로만 열리고, 내용과 비밀번호는 파일에 보이지 않는다', async () => {
  const key = await makeBackupKey(PASSWORD);
  const text = JSON.stringify({ memo: '가짜 메모 '.repeat(20000) });
  const locked = await lockText(text, key);
  assert.ok(!locked.includes('가짜') && !locked.includes('산책길') && !JSON.stringify(key).includes('산책길'));
  assert.notEqual(await lockText(text, key), locked);
  const { file } = readLocked(locked);
  assert.equal(await unlockText(file, PASSWORD), text);
  // 앞뒤 빈칸과 한글 저장 방식이 달라도 열린다.
  assert.equal(await unlockText(file, ` ${PASSWORD.normalize('NFD')} `), text);
  assert.equal(await unlockText(file, '봄날 산책길 예시 72'), null);
  // 한 글자라도 바뀐 파일은 열리지 않는다.
  assert.equal(await unlockText({ ...file, data: `${file.data[0] === 'A' ? 'B' : 'A'}${file.data.slice(1)}` }, PASSWORD), null);
  assert.equal(await isBackupPassword(PASSWORD, key), true);
  assert.equal(await isBackupPassword('다른 비밀번호 예시', key), false);
  assert.equal(key.key.extractable, false);
});

test('잠긴 파일인지 내용으로 알고, 잘못된 값은 거부한다', async () => {
  for (const text of ['', '{', 'null', '[]', '{}', '{"schemaVersion":17,"items":[]}']) assert.equal(readLocked(text), null, text);
  const good = JSON.parse(await lockText('{}', await makeBackupKey(PASSWORD)));
  assert.equal(readLocked(JSON.stringify(good)).ok, true);
  for (const patch of [{ rounds: 1 }, { rounds: 1e12 }, { salt: '' }, { iv: 'x' }, { data: '한글' }, { data: null }, { version: 0 }]) {
    assert.equal(readLocked(JSON.stringify({ ...good, ...patch })).error.code, 'invalid-file', JSON.stringify(patch));
  }
  assert.match(readLocked(JSON.stringify({ ...good, version: 2 })).error.message, /새로운 버전/);
  assert.equal(parseBackup(JSON.stringify(good)).ok, false);
});

test('잠금은 처음에 꺼져 있고, 전체 삭제하면 꺼진다', () => {
  const saved = new Map();
  const store = createStore({ getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: (key) => saved.delete(key) });
  assert.equal(store.loadBackupLock(), false);
  assert.equal(store.saveBackupLock(true).ok, true);
  assert.equal(store.loadBackupLock(), true);
  store.clearAll();
  assert.equal(saved.has(BACKUP_LOCK_KEY), false);
  const failing = createStore({ getItem() { throw new Error('막힘'); }, setItem() { throw new Error('막힘'); }, removeItem() { throw new Error('막힘'); } });
  assert.equal(failing.loadBackupLock(), false);
  assert.equal(failing.saveBackupLock(true).ok, false);
});

test('열쇠를 읽거나 저장하지 못하면 알린다', async () => {
  const blocked = createFolderStore(() => { throw new Error('막힘'); });
  assert.equal(await blocked.loadKey(), null);
  assert.equal((await blocked.saveKey({})).ok, false);
});
