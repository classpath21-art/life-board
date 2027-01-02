// 저장소. 저장 방식(기록은 localStorage, 나들이 사진과 백업 폴더와 백업을 잠그는 열쇠는 IndexedDB)을 아는 유일한 파일이다.
// 다른 방식으로 바꿀 때는 아래 함수들의 약속을 지키며 이 파일만 바꾼다.

import { isValidDate } from '../rules/dates.js';
import { SCHEMA_VERSION, emptyData, upgradeData, validateData } from '../rules/items.js';
import { DEFAULT_FOLDS, foldsProblem } from '../rules/folds.js';
import { DEFAULT_LETTERS, lettersProblem } from '../rules/letters.js';
import { BACKUP_CYCLES, DEFAULT_BACKUP_CYCLE } from '../rules/backup.js';
import { DEFAULT_VOICE_WAIT, VOICE_WAITS } from '../voice/values.js';
import { DEFAULT_FAVORITES, favoritesProblem } from '../rules/favorites.js';
import { INSTALL_MARKS } from '../rules/install.js';
import { AVERAGE_PLACES, MEASURE_VIEWS } from '../rules/measures.js';
import { SUN_STYLES } from '../rules/rays.js';
import { isLock } from '../rules/lock.js';
import { DEFAULT_THEME, themeProblem } from '../rules/theme.js';

export const DATA_KEY = 'lifeboard:data';
export const BACKUP_KEY = 'lifeboard:backup';
export const LAST_BACKUP_KEY = 'lifeboard:last-backup';
export const THEME_KEY = 'lifeboard:theme';
export const LETTERS_KEY = 'lifeboard:letters';
export const FOLDS_KEY = 'lifeboard:folds';
export const SUN_KEY = 'lifeboard:sun';
export const FAVORITES_KEY = 'lifeboard:favorites';
export const INSTALL_KEY = 'lifeboard:install';
export const MEASURE_CLINIC_KEY = 'lifeboard:measure-clinic';
const MEASURE_VIEW_KEY = 'lifeboard:measure-view';
export const MEASURE_PLACE_KEY = 'lifeboard:measure-place';
export const BACKUP_CYCLE_KEY = 'lifeboard:backup-cycle';
export const VOICE_WAIT_KEY = 'lifeboard:voice-wait';
const REMINDED_KEY = 'lifeboard:backup-reminded';
export const DIRECT_VOICE_KEY = 'lifeboard:direct-voice';
export const READ_ALOUD_KEY = 'lifeboard:read-aloud';
export const LOCK_KEY = 'lifeboard:lock';
export const BACKUP_LOCK_KEY = 'lifeboard:backup-lock';

// localStorage는 접근만 해도 오류가 날 수 있어 실제로 쓸 때 접근한다.
const browserBackend = {
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
  removeItem: (key) => localStorage.removeItem(key),
};

function failure(code, message, extra = {}) {
  return { ok: false, error: { code, message }, ...extra };
}

function parse(raw) {
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return failure('corrupt', '저장된 데이터가 손상되었습니다.');
  }
  if (Number.isInteger(data?.schemaVersion) && data.schemaVersion > SCHEMA_VERSION) {
    return failure('newer-version', '더 새로운 버전에서 저장한 데이터입니다. 화면을 새로 고쳐 주세요.');
  }
  data = upgradeData(data);
  if (validateData(data)) return failure('corrupt', '저장된 데이터가 손상되었습니다.');
  return { ok: true, data };
}

/**
 * 모든 함수는 예외를 던지지 않고 { ok: true, ... } 또는
 * { ok: false, error: { code, message } }를 돌려준다.
 */
export function createStore(backend = browserBackend) {
  /** 실패하면 canRestore로 직전 저장본을 쓸 수 있는지 알린다. 저장된 내용은 바꾸지 않는다. */
  function load() {
    let raw;
    let backupRaw;
    try {
      raw = backend.getItem(DATA_KEY);
      backupRaw = backend.getItem(BACKUP_KEY);
    } catch {
      return failure('read-failed', '저장된 데이터를 읽지 못했습니다.', { canRestore: false });
    }
    if (raw === null && backupRaw === null) return { ok: true, data: emptyData() };
    // 직전 저장본만 남아 있으면 처음 쓰는 상태가 아니라 원본이 사라진 것이다.
    const result = raw === null ? failure('corrupt', '저장된 데이터가 사라졌습니다.') : parse(raw);
    if (result.ok) return result;
    const canRestore = result.error.code === 'corrupt' && backupRaw !== null && parse(backupRaw).ok;
    return { ...result, canRestore };
  }

  /** 형식을 검사하고, 지금 저장본을 직전 저장본으로 옮긴 뒤 저장한다. 실패하면 둘 다 그대로 둔다. */
  function save(data) {
    const problem = validateData(data);
    if (problem) return failure('invalid', problem);

    // 손상된 저장본을 덮어쓰거나 직전 저장본으로 옮기지 않는다.
    const current = load();
    if (!current.ok) return failure(current.error.code, current.error.message);

    let previousBackup = null;
    let backupTouched = false;
    try {
      const raw = JSON.stringify(data);
      const currentRaw = backend.getItem(DATA_KEY);
      if (raw === currentRaw) return { ok: true };
      previousBackup = backend.getItem(BACKUP_KEY);
      if (currentRaw !== null) {
        backend.setItem(BACKUP_KEY, currentRaw);
        backupTouched = true;
      }
      backend.setItem(DATA_KEY, raw);
      return { ok: true };
    } catch {
      if (backupTouched) {
        try {
          if (previousBackup === null) backend.removeItem(BACKUP_KEY);
          else backend.setItem(BACKUP_KEY, previousBackup);
        } catch {
          // 되돌리지 못해도 직전 저장본은 지금 저장본과 같은 정상 데이터다.
        }
      }
      return failure('write-failed', '저장하지 못했습니다. 기존 데이터는 그대로입니다.');
    }
  }

  /** 저장본이 손상되었을 때만 직전 저장본으로 되돌린다. */
  function restoreBackup() {
    const current = load();
    if (current.ok) return failure('not-needed', '저장된 데이터가 정상이라 복구하지 않았습니다.');
    if (current.error.code !== 'corrupt') return failure(current.error.code, current.error.message);
    if (!current.canRestore) return failure('no-backup', '복구할 수 있는 직전 저장본이 없습니다.');
    try {
      const raw = backend.getItem(BACKUP_KEY);
      backend.setItem(DATA_KEY, raw);
      return parse(raw);
    } catch {
      return failure('write-failed', '복구하지 못했습니다. 기존 데이터는 그대로입니다.');
    }
  }

  /**
   * 백업 파일의 내용으로 전체를 바꾼다. 정상이면 save와 같아서 바꾸기 직전 데이터가 직전 저장본이 된다.
   * 저장본이 손상되었을 때도 쓸 수 있으며, 이때 직전 저장본은 건드리지 않는다.
   */
  function replaceAll(data) {
    const current = load();
    if (current.ok || current.error.code !== 'corrupt') return save(data);
    const problem = validateData(data);
    if (problem) return failure('invalid', problem);
    try {
      backend.setItem(DATA_KEY, JSON.stringify(data));
      return { ok: true };
    } catch {
      return failure('write-failed', '저장하지 못했습니다. 기존 데이터는 그대로입니다.');
    }
  }

  /** 직전 저장본과 마지막 백업일까지 모두 지운다. 손상된 데이터도 지운다. 구글 음성 인식과 읽어 주기의 동의, 앱 잠금도 지우고 화면 밝기 같은 보기 설정은 남긴다. */
  function clearAll() {
    try {
      // 중간에 실패해도 지금 저장본이 남도록 뒤에 지운다. 내용이 남은 채로 잠금만 풀리지 않게 잠금은 맨 끝이다.
      for (const key of [DIRECT_VOICE_KEY, READ_ALOUD_KEY, LAST_BACKUP_KEY, REMINDED_KEY, BACKUP_KEY, DATA_KEY, BACKUP_LOCK_KEY, LOCK_KEY]) backend.removeItem(key);
      return { ok: true };
    } catch {
      return failure('write-failed', '데이터를 모두 지우지 못했습니다. 다시 시도해 주세요.');
    }
  }

  /** 마지막으로 백업 파일을 저장한 날짜. 없거나 읽을 수 없으면 null. */
  function loadLastBackup() {
    try {
      const date = backend.getItem(LAST_BACKUP_KEY);
      return isValidDate(date) ? date : null;
    } catch {
      return null;
    }
  }

  function saveLastBackup(date) {
    try {
      backend.setItem(LAST_BACKUP_KEY, date);
      return { ok: true };
    } catch {
      return failure('write-failed', '마지막 백업일을 기록하지 못했습니다.');
    }
  }

  /** 화면 밝기 설정. 없거나 잘못되었으면 기본값이다. */
  function loadTheme() {
    try {
      const theme = JSON.parse(backend.getItem(THEME_KEY));
      return themeProblem(theme) ? DEFAULT_THEME : theme;
    } catch {
      return DEFAULT_THEME;
    }
  }

  function saveTheme(theme) {
    const problem = themeProblem(theme);
    if (problem) return failure('invalid', problem);
    try {
      backend.setItem(THEME_KEY, JSON.stringify(theme));
      return { ok: true };
    } catch {
      return failure('write-failed', '화면 밝기를 저장하지 못했습니다.');
    }
  }

  /** 글자체와 글자 크기. 없거나 잘못되었으면 기본값이다. */
  function loadLetters() {
    try {
      const letters = JSON.parse(backend.getItem(LETTERS_KEY));
      return lettersProblem(letters) ? DEFAULT_LETTERS : letters;
    } catch {
      return DEFAULT_LETTERS;
    }
  }

  function saveLetters(letters) {
    const problem = lettersProblem(letters);
    if (problem) return failure('invalid', problem);
    try {
      backend.setItem(LETTERS_KEY, JSON.stringify(letters));
      return { ok: true };
    } catch {
      return failure('write-failed', '글자체와 크기를 저장하지 못했습니다.');
    }
  }

  /** 접고 펼친 모습의 기억. 없거나 잘못되었으면 기억한 것이 없는 것이다. */
  function loadFolds() {
    try {
      const folds = JSON.parse(backend.getItem(FOLDS_KEY));
      return foldsProblem(folds) ? DEFAULT_FOLDS : folds;
    } catch {
      return DEFAULT_FOLDS;
    }
  }

  function saveFolds(folds) {
    const problem = foldsProblem(folds);
    if (problem) return failure('invalid', problem);
    try {
      backend.setItem(FOLDS_KEY, JSON.stringify(folds));
      return { ok: true };
    } catch {
      return failure('write-failed', '접기와 펼치기를 저장하지 못했습니다.');
    }
  }

  /** 오늘 복용의 해 그림의 모양. 없거나 잘못되었으면 기본이다. */
  function loadSunStyle() {
    try {
      const style = backend.getItem(SUN_KEY);
      return SUN_STYLES.includes(style) ? style : SUN_STYLES[0];
    } catch {
      return SUN_STYLES[0];
    }
  }

  /** 전체 화면의 위쪽에 둘 것. 없거나 잘못되었으면 처음 모습이다. */
  function loadFavorites() {
    try {
      const names = JSON.parse(backend.getItem(FAVORITES_KEY));
      return favoritesProblem(names) ? DEFAULT_FAVORITES : names;
    } catch {
      return DEFAULT_FAVORITES;
    }
  }

  function saveFavorites(names) {
    const problem = favoritesProblem(names);
    if (problem) return failure('invalid', problem);
    try {
      backend.setItem(FAVORITES_KEY, JSON.stringify(names));
      return { ok: true };
    } catch {
      return failure('write-failed', '자주 쓰는 것을 저장하지 못했습니다.');
    }
  }

  /** 혈압과 혈당 가운데 마지막에 고른 것. 없거나 잘못되었으면 혈압이다. */
  function loadMeasureView() {
    try {
      const view = backend.getItem(MEASURE_VIEW_KEY);
      return MEASURE_VIEWS.includes(view) ? view : MEASURE_VIEWS[0];
    } catch {
      return MEASURE_VIEWS[0];
    }
  }

  /** 저장하지 못해도 화면은 그대로 쓰므로 알리지 않는다. */
  function saveMeasureView(view) {
    if (!MEASURE_VIEWS.includes(view)) return failure('invalid', '기억하지 않는 것입니다.');
    try {
      backend.setItem(MEASURE_VIEW_KEY, view);
      return { ok: true };
    } catch {
      return failure('write-failed', '마지막에 고른 것을 저장하지 못했습니다.');
    }
  }

  /** 혈압·혈당의 평균을 낼 기록. 없거나 잘못되었으면 집에서 잰 것이다. */
  function loadMeasurePlace() {
    try {
      const place = backend.getItem(MEASURE_PLACE_KEY);
      return AVERAGE_PLACES.includes(place) ? place : AVERAGE_PLACES[0];
    } catch {
      return AVERAGE_PLACES[0];
    }
  }

  function saveMeasurePlace(place) {
    if (!AVERAGE_PLACES.includes(place)) return failure('invalid', '평균 낼 기록이 올바르지 않습니다.');
    try {
      backend.setItem(MEASURE_PLACE_KEY, place);
      return { ok: true };
    } catch {
      return failure('write-failed', '평균 낼 기록을 저장하지 못했습니다.');
    }
  }

  /** 지난 방문과 비교에서 고른 병원의 id. 고르지 않았으면 null이다. 병원이 없어졌는지는 화면이 본다. */
  function loadMeasureClinic() {
    try {
      return backend.getItem(MEASURE_CLINIC_KEY);
    } catch {
      return null;
    }
  }

  function saveMeasureClinic(id) {
    try {
      backend.setItem(MEASURE_CLINIC_KEY, id);
      return { ok: true };
    } catch {
      return failure('write-failed', '기준 병원을 저장하지 못했습니다.');
    }
  }

  /** 설치 안내를 닫았는지, 설치했는지. 없으면 null이다. */
  function loadInstall() {
    try {
      const mark = backend.getItem(INSTALL_KEY);
      return INSTALL_MARKS.includes(mark) ? mark : null;
    } catch {
      return null;
    }
  }

  function saveInstall(mark) {
    if (!INSTALL_MARKS.includes(mark)) return failure('invalid', '설치 표시가 올바르지 않습니다.');
    try {
      backend.setItem(INSTALL_KEY, mark);
      return { ok: true };
    } catch {
      return failure('write-failed', '설치 안내를 닫은 것을 저장하지 못했습니다.');
    }
  }

  /** 백업 안내 주기의 일수. 없거나 잘못되었으면 2주이다. */
  function loadBackupCycle() {
    try {
      const days = Number(backend.getItem(BACKUP_CYCLE_KEY));
      return BACKUP_CYCLES.includes(days) ? days : DEFAULT_BACKUP_CYCLE;
    } catch {
      return DEFAULT_BACKUP_CYCLE;
    }
  }

  function saveBackupCycle(days) {
    if (!BACKUP_CYCLES.includes(days)) return failure('invalid', '백업 안내 주기가 올바르지 않습니다.');
    try {
      backend.setItem(BACKUP_CYCLE_KEY, String(days));
      return { ok: true };
    } catch {
      return failure('write-failed', '백업 안내 주기를 저장하지 못했습니다.');
    }
  }

  /** 기록한 뒤의 알림에 백업을 마지막으로 권한 날. 저장하지 못해도 하루에 한 번보다 더 나올 뿐이다. */
  function loadReminded() {
    try {
      return backend.getItem(REMINDED_KEY);
    } catch {
      return null;
    }
  }

  function saveReminded(date) {
    try {
      backend.setItem(REMINDED_KEY, date);
    } catch {
      // 다음에 기록할 때 다시 권한다.
    }
  }

  function saveSunStyle(style) {
    if (!SUN_STYLES.includes(style)) return failure('invalid', '해 그림의 모양이 올바르지 않습니다.');
    try {
      backend.setItem(SUN_KEY, style);
      return { ok: true };
    } catch {
      return failure('write-failed', '해 그림의 모양을 저장하지 못했습니다.');
    }
  }

  /** 말이 끊긴 뒤 기다리는 시간(초). 없거나 잘못되었으면 처음 값이다. */
  function loadVoiceWait() {
    try {
      const saved = backend.getItem(VOICE_WAIT_KEY);
      return VOICE_WAITS.find((seconds) => String(seconds) === saved) ?? DEFAULT_VOICE_WAIT;
    } catch {
      return DEFAULT_VOICE_WAIT;
    }
  }

  function saveVoiceWait(seconds) {
    if (!VOICE_WAITS.includes(seconds)) return failure('invalid', '기다리는 시간이 올바르지 않습니다.');
    try {
      backend.setItem(VOICE_WAIT_KEY, String(seconds));
      return { ok: true };
    } catch {
      return failure('write-failed', '기다리는 시간을 저장하지 못했습니다.');
    }
  }

  /** 구글 음성 인식에 동의하고 골랐는지. 없거나 읽을 수 없으면 고르지 않은 것이다. */
  function loadDirectVoice() {
    try {
      return backend.getItem(DIRECT_VOICE_KEY) === 'on';
    } catch {
      return false;
    }
  }

  function saveDirectVoice(isOn) {
    try {
      if (isOn) backend.setItem(DIRECT_VOICE_KEY, 'on');
      else backend.removeItem(DIRECT_VOICE_KEY);
      return { ok: true };
    } catch {
      return failure('write-failed', '음성 인식 방법을 저장하지 못했습니다.');
    }
  }

  /** 약 설명 읽어 주기에 동의했는지. 없거나 읽을 수 없으면 동의하지 않은 것이다. */
  function loadReadAloud() {
    try {
      return backend.getItem(READ_ALOUD_KEY) === 'on';
    } catch {
      return false;
    }
  }

  function saveReadAloud(isOn) {
    try {
      if (isOn) backend.setItem(READ_ALOUD_KEY, 'on');
      else backend.removeItem(READ_ALOUD_KEY);
      return { ok: true };
    } catch {
      return failure('write-failed', '읽어 주기 설정을 저장하지 못했습니다.');
    }
  }

  /** 앱 잠금 설정. 꺼져 있으면 null이다. 잘못된 값이면 열 방법이 없어지므로 꺼진 것으로 본다. */
  function loadLock() {
    try {
      const lock = JSON.parse(backend.getItem(LOCK_KEY));
      return isLock(lock) ? lock : null;
    } catch {
      return null;
    }
  }

  /** null이면 끈다. */
  function saveLock(lock) {
    if (lock !== null && !isLock(lock)) return failure('invalid', '앱 잠금 설정이 올바르지 않습니다.');
    try {
      if (lock === null) backend.removeItem(LOCK_KEY);
      else backend.setItem(LOCK_KEY, JSON.stringify(lock));
      return { ok: true };
    } catch {
      return failure('write-failed', '앱 잠금 설정을 저장하지 못했습니다.');
    }
  }

  /** 백업 파일을 잠그는지. 열쇠를 읽지 못해도 잠그기로 한 것을 알 수 있게 열쇠와 따로 둔다. */
  function loadBackupLock() {
    try {
      return backend.getItem(BACKUP_LOCK_KEY) === 'on';
    } catch {
      return false;
    }
  }

  function saveBackupLock(isOn) {
    try {
      if (isOn) backend.setItem(BACKUP_LOCK_KEY, 'on');
      else backend.removeItem(BACKUP_LOCK_KEY);
      return { ok: true };
    } catch {
      return failure('write-failed', '백업 파일 잠금 설정을 저장하지 못했습니다.');
    }
  }

  return { load, save, restoreBackup, replaceAll, clearAll, loadLastBackup, saveLastBackup, loadTheme, saveTheme, loadLetters, saveLetters, loadFolds, saveFolds, loadSunStyle, saveSunStyle, loadFavorites, saveFavorites, loadMeasurePlace, saveMeasurePlace, loadMeasureView, saveMeasureView, loadMeasureClinic, saveMeasureClinic, loadInstall, saveInstall, loadBackupCycle, saveBackupCycle, loadReminded, saveReminded, loadDirectVoice, saveDirectVoice, loadVoiceWait, saveVoiceWait, loadReadAloud, saveReadAloud, loadLock, saveLock, loadBackupLock, saveBackupLock };
}

/** 표 여럿을 한 번에 다루는 IndexedDB. act는 표의 이름마다의 표를 받아 요청을 만들고, 그 결과를 돌려준다. */
function openTables(getDatabase, name, tables) {
  return (mode, act) => new Promise((resolve, reject) => {
    const opening = getDatabase().open(name, 1);
    opening.onupgradeneeded = () => tables.forEach((table) => opening.result.createObjectStore(table));
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const database = opening.result;
      const transaction = database.transaction(tables, mode);
      const request = act(Object.fromEntries(tables.map((table) => [table, transaction.objectStore(table)])));
      transaction.oncomplete = () => { database.close(); resolve(request?.result); };
      transaction.onabort = () => { database.close(); reject(transaction.error); };
    };
  });
}

/**
 * 나들이 사진. 글자 저장소(localStorage)는 좁아서 사진이 쌓이면 기록까지 저장하지 못하게 되므로 사진만 IndexedDB에 둔다.
 * 한 장은 큰 사진(full)과 목록에 쓸 작은 사진(thumb)의 ArrayBuffer이고, info는 { id, size, savedAt: 백업한 날이나 null, unusedSince: 기록에서 빠진 날이나 null }이다.
 */
export function createPhotoStore(getDatabase = () => indexedDB) {
  const run = openTables(getDatabase, 'lifeboard:photos', ['full', 'thumb', 'info']);
  const read = async (table, id) => {
    try {
      return await run('readonly', (tables) => tables[table].get(id)) ?? null;
    } catch {
      return null;
    }
  };
  const write = async (act, message) => {
    try {
      await run('readwrite', act);
      return { ok: true };
    } catch (error) {
      return failure(error?.name === 'QuotaExceededError' ? 'full' : 'write-failed', error?.name === 'QuotaExceededError' ? '사진을 저장할 자리가 모자랍니다. 적은 기록은 그대로입니다.' : message);
    }
  };
  return {
    add: (id, { full, thumb }, savedAt = null) => write((tables) => {
      tables.full.put(full, id);
      tables.thumb.put(thumb, id);
      tables.info.put({ id, size: full.byteLength, savedAt, unusedSince: null }, id);
    }, '사진을 저장하지 못했습니다. 다시 시도해 주세요.'),
    /** 없거나 읽지 못하면 null. */
    loadFull: (id) => read('full', id),
    loadThumb: (id) => read('thumb', id),
    /** 읽지 못하면 null. 사진이 없는 것과 다르다. */
    async infos() {
      try {
        return await run('readonly', (tables) => tables.info.getAll());
      } catch {
        return null;
      }
    },
    /** infos는 바꾼 info들이다. */
    saveInfos: (infos) => write((tables) => infos.forEach((info) => tables.info.put(info, info.id)), '사진의 상태를 저장하지 못했습니다.'),
    remove: (ids) => write((tables) => ids.forEach((id) => Object.values(tables).forEach((table) => table.delete(id))), '사진을 지우지 못했습니다.'),
    clear: () => write((tables) => Object.values(tables).forEach((table) => table.clear()), '나들이 사진을 지우지 못했습니다. 다시 시도해 주세요.'),
  };
}

/**
 * 고른 백업 폴더와 백업을 잠그는 열쇠. 글자가 아니라서 localStorage에 넣을 수 없어 이것만 IndexedDB에 둔다.
 * 일정은 여기에 넣지 않는다. 읽지 못하면 고르지 않은 것으로 본다.
 */
export function createFolderStore(getDatabase = () => indexedDB) {
  const runTables = openTables(getDatabase, 'lifeboard:folder', ['folder']);
  const run = (mode, act) => runTables(mode, ({ folder }) => act(folder));

  return {
    async load() {
      try {
        return await run('readonly', (table) => table.get('backup')) ?? null;
      } catch {
        return null;
      }
    },
    /** null이면 고른 폴더를 잊는다. 폴더와 그 안의 파일은 그대로 둔다. */
    async save(folder) {
      try {
        await run('readwrite', (table) => (folder ? table.put(folder, 'backup') : table.delete('backup')));
        return { ok: true };
      } catch {
        return failure('write-failed', '백업 폴더 설정을 저장하지 못했습니다. 다시 시도해 주세요.');
      }
    },
    /** 백업을 잠그는 열쇠. 없거나 읽지 못하면 null. */
    async loadKey() {
      try {
        return await run('readonly', (table) => table.get('lock')) ?? null;
      } catch {
        return null;
      }
    },
    /** null이면 열쇠를 지운다. */
    async saveKey(key) {
      try {
        await run('readwrite', (table) => (key ? table.put(key, 'lock') : table.delete('lock')));
        return { ok: true };
      } catch {
        return failure('write-failed', '백업 파일 잠금 설정을 저장하지 못했습니다. 다시 시도해 주세요.');
      }
    },
  };
}

/**
 * 저장 보호. 기기의 공간이 모자랄 때 브라우저가 이 앱의 데이터를 저절로 지우지 않게 해 달라고 요청한다.
 * 들어줄지는 브라우저가 정한다. 사용자가 직접 지우는 것은 막지 못한다. 밖으로 보내는 것은 없다.
 * 둘 다 'on', 'off', 브라우저에 이 기능이 없거나 알 수 없으면 'unknown'을 돌려준다.
 */
export function createKeeper(getStorage = () => navigator.storage) {
  const read = async (ask) => {
    try {
      const storage = getStorage();
      if (await storage.persisted()) return 'on';
      return ask && await storage.persist() ? 'on' : 'off';
    } catch {
      return 'unknown';
    }
  };
  return { state: () => read(false), request: () => read(true) };
}
