// 나들이 사진의 백업 파일과 정리: 파일의 이름, 여러 장을 묶은 파일, 아직 백업하지 않은 사진, 쓰지 않는 사진.
// 사진은 기록과 따로 저장하고, 기록에는 사진의 이름(photoId)만 있다.

import { daysBetween, isValidDate } from './dates.js';

export const PHOTOS_FORMAT = 'life-board-photos';
export const MAX_PHOTO_BYTES = 3 * 1024 * 1024; // 앱이 줄인 사진은 이보다 훨씬 작다.
export const MAX_PHOTO_FILE_BYTES = 200 * 1024 * 1024;
export const KEEP_UNUSED_DAYS = 7; // 지우거나 바꾼 사진은 되돌릴 수 있게 이만큼 더 둔다.

const ID = '[A-Za-z0-9-]{1,64}';
const invalid = (message) => ({ ok: false, error: { code: 'invalid-file', message } });
const isId = (id) => typeof id === 'string' && new RegExp(`^${ID}$`).test(id);

/** 사진 하나를 담은 파일의 이름. 장소는 쓰지 않는다. 잠근 파일은 사진이 아니라 글자 파일이다. */
export const photoFileName = ({ id, date }, isLocked = false) => `life-board-photo-${date}-${id}${isLocked ? '-잠금.json' : '.jpg'}`;

/** 여러 장을 묶은 파일의 이름. time은 HH:MM이다. */
export const photosFileName = (today, time, isLocked = false) => `life-board-photos-${today}-${time.replace(':', '')}${isLocked ? '-잠금' : ''}.json`;

/** 사진 파일의 이름에 든 { id, date }. 이 앱의 이름이 아니면 null. 같은 파일을 또 받으면 붙는 " (1)"은 뺀다. */
export function readPhotoFileName(name) {
  const [, date, id] = new RegExp(`^life-board-photo-(\\d{4}-\\d{2}-\\d{2})-(${ID})(?: \\(\\d+\\))?\\.jpe?g$`, 'i').exec(name) ?? [];
  return isValidDate(date) ? { id, date } : null;
}

/** JPEG인지 앞의 글자로 본다. */
export const isJpeg = (bytes) => bytes.length > 3 && bytes.length <= MAX_PHOTO_BYTES && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

/** photos는 [{ id, date, photo: base64 }]이다. */
export const serializePhotos = (photos) => JSON.stringify({ format: PHOTOS_FORMAT, version: 1, photos });

/** 성공: { ok: true, photos }. 사진의 내용은 isJpeg로 따로 본다. */
export function parsePhotos(text) {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    return invalid('사진 파일로 읽을 수 없습니다. 파일이 손상되었거나 다른 파일입니다.');
  }
  if (Number.isInteger(file?.schemaVersion)) return invalid('기록을 담은 백업 파일입니다. 백업과 복원의 백업 파일에서 복원으로 여세요.');
  if (file?.format !== PHOTOS_FORMAT) return invalid('이 앱에서 저장한 사진 파일이 아닙니다.');
  if (Number.isInteger(file.version) && file.version > 1) return invalid('더 새로운 버전에서 만든 사진 파일입니다. 앱을 새로 고친 뒤 다시 해 주세요.');
  const isRight = file.version === 1 && Array.isArray(file.photos) && file.photos.every((entry) => isId(entry?.id) && isValidDate(entry.date) && typeof entry.photo === 'string');
  return isRight ? { ok: true, photos: file.photos } : invalid('사진 파일이 손상되었습니다.');
}

/** 기록에 넣은 사진들. 최근 날짜가 앞이다. */
export const usedPhotos = (notes) => notes.filter(({ photoId }) => photoId !== null).map(({ photoId, date }) => ({ id: photoId, date })).sort((a, b) => (a.date < b.date ? 1 : -1));

/** infos는 이 휴대폰에 있는 사진의 { id, savedAt }이다. here는 있는 사진, missing은 기록에만 있는 수, unsaved는 아직 백업하지 않은 수이다. */
export function photoStatus(notes, infos) {
  const known = new Map(infos.map((info) => [info.id, info]));
  const used = usedPhotos(notes);
  const here = used.filter(({ id }) => known.has(id));
  return { here, missing: used.length - here.length, unsaved: here.filter(({ id }) => known.get(id).savedAt === null).length };
}

/** 기록에 없는 사진을 정리한다. 바로 지우지 않고 쓰지 않게 된 날을 적어 두었다가 KEEP_UNUSED_DAYS가 지나면 지운다. */
export function sweepPhotos(notes, infos, today) {
  const used = new Set(usedPhotos(notes).map(({ id }) => id));
  const unused = infos.filter(({ id }) => !used.has(id));
  return {
    restored: infos.filter(({ id, unusedSince }) => used.has(id) && unusedSince !== null).map(({ id }) => id),
    unused: unused.filter(({ unusedSince }) => unusedSince === null || unusedSince > today).map(({ id }) => id),
    remove: unused.filter(({ unusedSince }) => unusedSince !== null && unusedSince <= today && daysBetween(unusedSince, today) >= KEEP_UNUSED_DAYS).map(({ id }) => id),
  };
}
