// 나들이 사진의 파일 이름, 묶은 파일, 백업하지 않은 사진, 쓰지 않는 사진의 정리와 저장소가 막혔을 때.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isJpeg, parsePhotos, photoFileName, photoStatus, photosFileName, readPhotoFileName, serializePhotos, sweepPhotos } from '../js/rules/photos.js';
import { createPhotoStore } from '../js/storage/store.js';
import { lockText, makeBackupKey, openLocked } from '../js/ui/backup-lock.js';
import { isInFolder, saveToFolder } from '../js/ui/backup-folder.js';

const ID = '11111111-2222-4333-8444-555555555555';
const outing = (photoId, date) => ({ id: `n-${photoId}`, kind: 'outing', date, text: '', place: '예시 산', photoId });
const info = (id, patch) => ({ id, size: 1, savedAt: null, unusedSince: null, ...patch });

test('파일 이름에서 어느 사진인지 다시 읽는다', () => {
  const photo = { id: ID, date: '2026-12-26' };
  assert.deepEqual([photoFileName(photo), photoFileName(photo, true)], [`life-board-photo-2026-12-26-${ID}.jpg`, `life-board-photo-2026-12-26-${ID}-잠금.json`]);
  for (const name of [photoFileName(photo), `life-board-photo-2026-12-26-${ID} (1).jpg`, `life-board-photo-2026-12-26-${ID}.JPEG`]) assert.deepEqual(readPhotoFileName(name), photo, name);
  for (const name of ['IMG_0001.jpg', `life-board-photo-2026-13-26-${ID}.jpg`, `life-board-photo-2026-12-26-../x.jpg`, photoFileName(photo, true)]) assert.equal(readPhotoFileName(name), null, name);
  assert.equal(photosFileName('2026-12-26', '09:05', true), 'life-board-photos-2026-12-26-0905-잠금.json');
});

test('묶은 파일을 읽고, 다른 파일과 손상된 파일은 까닭을 알린다', () => {
  const photos = [{ id: ID, date: '2026-12-26', photo: '/9j/' }];
  assert.deepEqual(parsePhotos(serializePhotos(photos)), { ok: true, photos });
  const problem = (file) => parsePhotos(typeof file === 'string' ? file : JSON.stringify(file)).error.message;
  const format = 'life-board-photos';
  for (const [file, text] of [['{', '읽을 수 없습니다'], [{ schemaVersion: 29 }, '기록을 담은 백업 파일'], [{}, '사진 파일이 아닙니다'], [null, '사진 파일이 아닙니다'], [{ format, version: 2, photos }, '더 새로운 버전'], [{ format, version: 1, photos: [{ ...photos[0], id: '../x' }] }, '손상'], [{ format, version: 1 }, '손상']]) assert.match(problem(file), new RegExp(text));
  assert.deepEqual([isJpeg(Uint8Array.of(0xff, 0xd8, 0xff, 0xe0)), isJpeg(Uint8Array.of(0x89, 0x50, 0x4e, 0x47)), isJpeg(new Uint8Array())], [true, false, false]);
});

test('백업하지 않은 사진과 없는 사진을 세고, 쓰지 않는 사진은 이레 뒤에 지운다', () => {
  const notes = [outing('a', '2026-12-01'), outing('b', '2026-12-20'), outing('c', '2026-11-01'), outing(null, '2026-12-25')];
  const status = photoStatus(notes, [info('a', { savedAt: '2026-12-02' }), info('b'), info('x')]);
  assert.deepEqual([status.here.map(({ id }) => id), status.missing, status.unsaved], [['b', 'a'], 1, 1]);
  const infos = [info('a', { unusedSince: '2026-12-01' }), info('x'), info('y', { unusedSince: '2026-12-20' }), info('z', { unusedSince: '2026-12-21' }), info('w', { unusedSince: '2027-05-01' })];
  // 시계가 뒤로 간 것(w)은 오늘부터 다시 센다.
  assert.deepEqual(sweepPhotos(notes, infos, '2026-12-27'), { restored: ['a'], unused: ['x', 'w'], remove: ['y'] });
});

test('사진 저장소가 막혀도 멈추지 않고, 못 읽은 것과 없는 것을 구분한다', async () => {
  const blocked = createPhotoStore(() => { throw new Error('SecurityError'); });
  assert.deepEqual([await blocked.loadFull('a'), await blocked.infos(), (await blocked.add('a', { full: new ArrayBuffer(1), thumb: new ArrayBuffer(1) })).ok, (await blocked.clear()).ok], [null, null, false, false]);
  const full = createPhotoStore(() => { throw new DOMException('꽉 참', 'QuotaExceededError'); });
  assert.match((await full.add('a', { full: new ArrayBuffer(1), thumb: new ArrayBuffer(1) })).error.message, /자리가 모자랍니다/);
});

test('같은 비밀번호로 잠근 파일 여럿을 한 번에 연다', async () => {
  const key = await makeBackupKey('봄날 산책길 예시 27');
  const [one, two] = (await Promise.all(['가', '나'].map((text) => lockText(text, key)))).map((text) => JSON.parse(text));
  assert.equal(await openLocked(one, '틀린 비밀번호 하나'), null);
  const open = await openLocked(one, '봄날 산책길 예시 27');
  assert.deepEqual([await open(one), await open(two), await open({ ...two, data: one.data })], ['가', '나', null]);
});

test('폴더에 쓴 사진은 다시 읽어 견주고, 다르면 지운다', async () => {
  const folder = (spoil) => {
    const files = new Map();
    const handle = (name) => ({ createWritable: async () => ({ write: async (content) => { files.set(name, spoil ? new ArrayBuffer(2) : content); }, close: async () => {} }), getFile: async () => ({ size: files.get(name).byteLength, arrayBuffer: async () => files.get(name) }) });
    return { files, queryPermission: async () => 'granted', removeEntry: async (name) => { files.delete(name); }, getFileHandle: async (name, { create } = {}) => { if (!create && !files.has(name)) throw new Error('없음'); return handle(name); } };
  };
  const photo = Uint8Array.of(1, 2, 3).buffer;
  const [good, bad] = [folder(false), folder(true)];
  assert.deepEqual([await saveToFolder(good, 'a.jpg', photo), await isInFolder(good, 'a.jpg'), await isInFolder(good, 'b.jpg')], [true, true, false]);
  assert.deepEqual([await saveToFolder(bad, 'a.jpg', photo), bad.files.size], [false, 0]);
});
