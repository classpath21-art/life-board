// 나들이 사진의 백업과 복원, 그 화면. 폴더를 정했으면 사진마다 파일 하나로 없는 것만 저장하고, 정하지 않았으면 한 파일로 묶어 내려받는다.

import { readLocked } from '../rules/backup.js';
import { todayLocal, timeLocal } from '../rules/dates.js';
import { MAX_PHOTO_FILE_BYTES, isJpeg, parsePhotos, photoFileName, photoStatus, photosFileName, readPhotoFileName, serializePhotos, sweepPhotos, usedPhotos } from '../rules/photos.js';
import { canUseFolder, isInFolder, saveToFolder } from './backup-folder.js';
import { askFilePassword } from './backup-lock-setting.js';
import { lockText, openLocked } from './backup-lock.js';
import { h } from './dom.js';
import { downloadText } from './download.js';
import { backTo, pageHead } from './heading.js';
import { withThumb } from './outing.js';
import { row } from './row.js';
import { canHash, toBytes, toText } from './secret.js';

const failure = (code, message) => ({ ok: false, error: { code, message } });

/** store는 사진 저장소, onChange()는 사진의 수나 백업한 것이 바뀌면 부른다. */
export function createPhotos({ store, onChange }) {
  let infos = []; // 이 휴대폰에 있는 사진들. 읽지 못했으면 null이다.
  async function reread() {
    infos = await store.infos();
    onChange();
  }
  async function saveInfos(ids, patch) {
    const changed = (infos ?? []).filter(({ id }) => ids.includes(id)).map((info) => ({ ...info, ...patch }));
    if (changed.length > 0) await store.saveInfos(changed);
  }

  /** 앱을 열 때 한 번. notes는 읽을 수 있을 때만 넘긴다. 읽지 못했는데 정리하면 쓰는 사진까지 지우게 된다. */
  async function start(notes) {
    infos = await store.infos();
    if (notes && infos) {
      const { restored, unused, remove } = sweepPhotos(notes, infos, todayLocal());
      await saveInfos(restored, { unusedSince: null });
      await saveInfos(unused, { unusedSince: todayLocal() });
      if (remove.length > 0) await store.remove(remove);
    }
    await reread();
  }

  /** 하나씩 저장한다. tell(글)은 얼마나 했는지 알린다. { ok, message }를 돌려준다. */
  async function save(notes, { folder, isLocked, key }, tell) {
    const { here } = photoStatus(notes, infos ?? []);
    const done = [];
    if (folder && await canUseFolder(folder)) {
      let added = 0;
      for (const [index, photo] of here.entries()) {
        tell(`${here.length}장 가운데 ${index + 1}장째 확인하고 있습니다.`);
        const name = photoFileName(photo, isLocked);
        if (await isInFolder(folder, name)) {
          done.push(photo.id);
          continue;
        }
        const bytes = await store.loadFull(photo.id);
        if (!bytes) continue;
        const content = isLocked ? await lockText(serializePhotos([{ ...photo, photo: toText(bytes) }]), key).catch(() => null) : bytes;
        if (content === null || !await saveToFolder(folder, name, content)) break;
        done.push(photo.id);
        added += 1;
      }
      await saveInfos(done, { savedAt: todayLocal() });
      await reread();
      if (done.length < here.length) return failure('folder-failed', `사진 ${here.length}장 가운데 ${done.length}장만 ${folder.name} 폴더에 있습니다. 공간과 폴더를 확인한 뒤 다시 저장해 주세요.`);
      return { ok: true, message: added > 0 ? `사진 ${added}장을 ${folder.name} 폴더에 저장하고 내용을 확인했습니다.` : `사진 ${here.length}장이 이미 ${folder.name} 폴더에 있습니다.` };
    }
    const photos = [];
    for (const photo of here) {
      tell(`${here.length}장 가운데 ${photos.length + 1}장째 담고 있습니다.`);
      const bytes = await store.loadFull(photo.id);
      if (bytes) photos.push({ ...photo, photo: toText(bytes) });
    }
    if (photos.length < here.length) return failure('read-failed', '읽지 못한 사진이 있어 저장하지 않았습니다. 다시 시도해 주세요.');
    let text = serializePhotos(photos);
    if (isLocked) text = await lockText(text, key).catch(() => null);
    if (text === null) return failure('lock-failed', '사진 파일을 잠그지 못해 저장하지 않았습니다. 다시 시도해 주세요.');
    downloadText(photosFileName(todayLocal(), timeLocal(new Date()), isLocked), text);
    await saveInfos(photos.map(({ id }) => id), { savedAt: todayLocal() });
    await reread();
    return { ok: true, message: `사진 ${photos.length}장을 한 파일로 다운로드 폴더에 내려받습니다.${folder ? ` ${folder.name} 폴더에 저장할 수 없었습니다.` : ''}` };
  }

  /** 고른 파일들에서 사진을 되살린다. 그만두면 null. 이미 있는 사진은 그대로 둔다. */
  async function restore(files, notes, tell) {
    const counts = { added: 0, same: 0, wrong: 0 };
    let firstError = null;
    const fail = (message) => { counts.wrong += 1; firstError ??= message; };
    const openers = new Map(); // 같은 비밀번호로 잠근 파일은 한 번만 묻는다.
    async function add({ id }, bytes) {
      if ((infos ?? []).some((info) => info.id === id)) {
        counts.same += 1;
        return true;
      }
      const images = isJpeg(bytes) ? await withThumb(bytes) : null;
      if (!images) {
        fail('사진이 아니거나 손상된 파일입니다.');
        return true;
      }
      const saved = await store.add(id, images, todayLocal());
      if (!saved.ok) {
        fail(saved.error.message);
        return false;
      }
      infos = [...(infos ?? []), { id, size: images.full.byteLength, savedAt: todayLocal(), unusedSince: null }];
      counts.added += 1;
      return true;
    }
    async function readFile(file) {
      if (file.size > MAX_PHOTO_FILE_BYTES) return fail('파일이 너무 큽니다.') ?? true;
      const named = readPhotoFileName(file.name);
      if (named) return add(named, new Uint8Array(await file.arrayBuffer()));
      if (/\.jpe?g$/i.test(file.name)) return fail('이름이 바뀐 사진입니다. 저장할 때의 이름 그대로여야 어느 나들이의 사진인지 압니다.') ?? true;
      let text = await file.text();
      const locked = readLocked(text);
      if (locked) {
        if (!locked.ok) return fail(locked.error.message) ?? true;
        if (!canHash()) return fail('이 브라우저에서는 잠긴 파일을 열 수 없습니다.') ?? true;
        const { salt, rounds } = locked.file;
        const lock = `${salt} ${rounds}`;
        if (!openers.has(lock)) {
          const opener = await askFilePassword(null, (password) => openLocked(locked.file, password));
          if (!opener) return null;
          openers.set(lock, opener);
        }
        text = await openers.get(lock)(locked.file);
        if (text === null) return fail('잠긴 파일이 손상되었습니다.') ?? true;
      }
      const parsed = parsePhotos(text);
      if (!parsed.ok) return fail(parsed.error.message) ?? true;
      for (const photo of parsed.photos) {
        let bytes = new Uint8Array();
        try {
          bytes = toBytes(photo.photo);
        } catch {
          // 아래에서 사진이 아니라고 본다.
        }
        if (!await add(photo, bytes)) return false;
      }
      return true;
    }
    let isStopped = false;
    for (const [index, file] of files.entries()) {
      tell(`파일 ${files.length}개 가운데 ${index + 1}개째 읽고 있습니다.`);
      const goesOn = await readFile(file).catch(() => fail('파일을 읽지 못했습니다.') ?? true);
      if (goesOn === null) isStopped = true;
      if (!goesOn) break;
    }
    await reread();
    if (isStopped && counts.added + counts.same + counts.wrong === 0) return null;
    const message = [
      counts.added > 0 ? `사진 ${counts.added}장을 되살렸습니다.` : '새로 되살린 사진이 없습니다.',
      counts.same > 0 ? `${counts.same}장은 이미 있습니다.` : null,
      counts.added > 0 && usedPhotos(notes).length === 0 ? '아직 나들이 기록이 없습니다. 백업 파일에서 복원으로 기록도 되살리세요.' : null,
      counts.wrong > 0 ? `읽지 못한 것이 ${counts.wrong}개 있습니다. ${firstError}` : null,
    ].filter(Boolean).join(' ');
    return counts.added + counts.same > 0 ? { ok: true, message } : failure('invalid-file', message);
  }

  return {
    start, save, restore,
    loadFull: store.loadFull, loadThumb: store.loadThumb,
    async add(id, images) {
      const saved = await store.add(id, images);
      if (saved.ok) await reread();
      return saved;
    },
    /** 읽지 못했으면 null. */
    status: (notes) => infos && photoStatus(notes, infos),
    /** 폴더를 바꾸면 그 폴더에는 아직 없으므로 백업하지 않은 것으로 본다. */
    async forgetSaved() {
      await saveInfos((infos ?? []).map(({ id }) => id), { savedAt: null });
      await reread();
    },
    async clear() {
      const cleared = await store.clear();
      await reread();
      return cleared;
    },
  };
}

/** 백업과 복원의 줄에 쓸 글. */
export function photoBackupNote(status) {
  if (!status) return '사진을 읽지 못했습니다';
  const { here, missing, unsaved } = status;
  if (here.length + missing === 0) return '나들이에 넣은 사진이 없습니다';
  if (missing > 0) return `이 휴대폰에 없는 사진이 ${missing}장 있습니다`;
  return unsaved > 0 ? `사진 ${here.length}장 가운데 ${unsaved}장은 아직 백업하지 않았습니다` : `사진 ${here.length}장을 모두 백업했습니다`;
}

export function createPhotoBackupPage({ load, photos, getBackupFolder, getBackupLock, actions }) {
  const state = h('p', { class: 'hint' });
  const place = h('span');
  const progress = h('p', { role: 'status', hidden: true });
  const error = h('p', { class: 'field-error', role: 'alert', hidden: true });
  const picker = h('input', { type: 'file', multiple: true, accept: '.jpg,.jpeg,.json,image/jpeg,application/json', hidden: true, 'aria-label': '사진 파일 고르기' });
  const tell = (message) => {
    progress.textContent = message ?? '';
    progress.hidden = !message;
  };
  async function run(act) {
    saveRow.disabled = restoreRow.disabled = true;
    error.hidden = true;
    const result = await act(tell);
    tell(null);
    restoreRow.disabled = false;
    refresh();
    if (result && !result.ok) {
      error.textContent = `확인: ${result.error.message}`;
      error.hidden = false;
    }
  }
  const saveRow = row('save', 'medicine', '사진 저장', place, () => run(actions.savePhotos));
  const restoreRow = row('restore', 'visit', '사진 되살리기', '저장해 둔 사진 파일을 모두 고르세요. 지금 있는 사진은 그대로입니다', () => picker.click());
  picker.addEventListener('change', () => {
    const files = [...picker.files];
    picker.value = '';
    if (files.length > 0) run((say) => actions.restorePhotos(files, say));
  });

  function refresh() {
    const result = load();
    const status = result.ok ? photos.status(result.data.notes) : null;
    const folder = getBackupFolder();
    state.textContent = `${photoBackupNote(status)}.`;
    place.textContent = `${folder ? `${folder.name} 폴더에 없는 사진만` : '한 파일로 묶어 다운로드 폴더에'} ${getBackupLock().isOn ? '잠가서 ' : ''}저장합니다`;
    saveRow.disabled = !status || status.here.length === 0;
  }

  return {
    element: h('div', { class: 'narrow' }, backTo('백업과 복원', actions.backup), pageHead(['camera', 'medicine'], '사진 백업'),
      h('div', { class: 'settings' }, state, h('div', { class: 'sheet' }, saveRow, restoreRow, picker), progress, error,
        h('div', { class: 'backup-tips' },
          h('p', {}, '간 곳과 날짜, 느낀 점은 백업 파일에 들어가고, 사진만 여기에서 따로 저장합니다. 휴대폰을 바꾸면 백업 파일을 먼저 복원하고 사진을 되살리세요.'),
          h('p', {}, '백업 폴더를 정해 두면 새로 넣은 사진만 저장해 빠릅니다. 사진 파일의 이름은 바꾸지 마세요.'),
          h('p', {}, '백업 파일 잠금을 켜면 사진도 그 비밀번호로 잠급니다. 켜지 않으면 파일을 가진 사람이 볼 수 있습니다.')))),
    refresh,
  };
}
