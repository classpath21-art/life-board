// 백업 파일의 이름, 내용, 검사와 백업 안내 기준.

import { daysBetween, isValidDate } from './dates.js';
import { SCHEMA_VERSION, upgradeData, validateData, validateItem } from './items.js';

// localStorage에 들어가는 양보다 넉넉하다. 이보다 크면 이 앱의 백업이 아니다.
export const MAX_BACKUP_BYTES = 10 * 1024 * 1024;
/** 백업한 지 며칠이 지나면 안내할지. 고르지 않았으면 2주이다. */
export const BACKUP_CYCLES = [7, 14, 30];
export const DEFAULT_BACKUP_CYCLE = 14;
export const LOCKED_FORMAT = 'life-board-locked';
export const MIN_PASSWORD = 10; // 파일을 가진 사람은 몇 번이고 맞혀 볼 수 있어 앱 잠금보다 길게 한다.

const invalid = (message) => ({ ok: false, error: { code: 'invalid-file', message } });

/** 같은 날의 파일도 구분되게 시각을 넣는다. time은 HH:MM이고, 파일 이름에 쓸 수 없는 쌍점은 뺀다. 잠근 파일에만 끝에 표시한다. */
export function backupFileName(today, time, isLocked = false) {
  return `life-board-backup-${today}-${time.replace(':', '')}${isLocked ? '-잠금' : ''}.json`;
}

/** 앞뒤의 빈칸은 빼고, 기기마다 다를 수 있는 한글의 저장 방식을 하나로 맞춘다. */
export const cleanPassword = (text) => text.normalize('NFC').trim();

/** 새 비밀번호의 문제. 없으면 null. */
export function passwordProblem(text) {
  const letters = [...cleanPassword(text)];
  if (letters.length < MIN_PASSWORD) return `${MIN_PASSWORD}자 이상 적어 주세요.`;
  if (new Set(letters).size < 4) return '같은 글자가 많아 맞히기 쉽습니다. 다르게 정해 주세요.';
  if ('01234567890123456789'.includes(letters.join('')) || '98765432109876543210'.includes(letters.join(''))) return '이어지는 숫자는 맞히기 쉽습니다. 다르게 정해 주세요.';
  return null;
}

const isBase64 = (text, length = null) => typeof text === 'string' && /^[A-Za-z0-9+/]+={0,2}$/.test(text) && text.length % 4 === 0 && (length === null || text.length === length);

/** 잠긴 파일이면 { ok: true, file }, 잠긴 파일인데 잘못되었으면 오류, 잠긴 파일이 아니면 null. 이름이 아니라 내용으로 안다. */
export function readLocked(text) {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    return null;
  }
  if (file?.format !== LOCKED_FORMAT) return null;
  if (Number.isInteger(file.version) && file.version > 1) return invalid('더 새로운 버전에서 만든 백업입니다. 앱을 새로 고친 뒤 다시 해 주세요.');
  // 횟수가 지나치게 크면 앱이 멈추므로 범위를 정한다.
  const isRight = file.version === 1 && Number.isInteger(file.rounds) && file.rounds >= 100000 && file.rounds <= 5000000
    && isBase64(file.salt, 24) && isBase64(file.iv, 16) && isBase64(file.data);
  return isRight ? { ok: true, file } : invalid('잠긴 백업 파일이 손상되었습니다.');
}

/** 백업 파일 이름에 든 날짜. 시각이 없는 예전 이름도 읽는다. 이름이 바뀌어 알 수 없으면 null. */
export function backupFileDate(name) {
  const date = /life-board-backup-(\d{4}-\d{2}-\d{2})/.exec(name)?.[1] ?? null;
  return isValidDate(date) ? date : null;
}

const COUNTED = ['items', 'clinics', 'medicines', 'allergies', 'payees', 'pensions', 'deposits', 'doses', 'questions', 'measures', 'claims', 'labs', 'meterReadings', 'notes'];

/** 삭제와 복원 전에 보여줄 수. */
export function countData(data) {
  return Object.fromEntries(COUNTED.map((name) => [name, data[name].length]));
}

/** 파일로 바꾸면 줄어드는 것과 그 수. */
export function countLost(current, file) {
  return Object.fromEntries(COUNTED.map((name) => [name, current[name].length - file[name].length]).filter(([, lost]) => lost > 0));
}

/** 저장 데이터를 그대로 담는다. 잠글 내용은 사람이 읽지 않으므로 줄을 나누지 않아 크기를 줄인다. */
export function serializeBackup(data, isLocked = false) {
  return JSON.stringify(data, null, isLocked ? 0 : 2);
}

/** 읽기 전에 크기부터 본다. 문제가 없으면 null. */
export function checkBackupSize(bytes) {
  if (bytes === 0) return invalid('빈 파일입니다.');
  if (bytes > MAX_BACKUP_BYTES) return invalid('파일이 너무 큽니다. 이 앱에서 저장한 백업 파일인지 확인해 주세요.');
  return null;
}

/** 예전 버전의 파일은 지금 형식으로 바꾼다. 성공: { ok: true, data }. 하나라도 잘못되면 파일 전체를 거부한다. */
export function parseBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return invalid('백업 파일로 읽을 수 없습니다. 파일이 손상되었거나 다른 파일입니다.');
  }
  if (!Number.isInteger(data?.schemaVersion) || !Array.isArray(data.items)) {
    return invalid('이 앱의 백업 파일이 아닙니다.');
  }
  if (data.schemaVersion > SCHEMA_VERSION) {
    return invalid('더 새로운 버전에서 만든 백업입니다. 앱을 새로 고친 뒤 다시 해 주세요.');
  }
  data = upgradeData(data);
  if (data.schemaVersion !== SCHEMA_VERSION) return invalid('지원하지 않는 버전의 백업입니다.');
  for (const [index, item] of data.items.entries()) {
    const problem = validateItem(item);
    if (problem) return invalid(`파일의 ${index + 1}번째 일정이 잘못되었습니다. ${problem}`);
  }
  const problem = validateData(data);
  return problem ? invalid(problem) : { ok: true, data };
}

/** 일정이나 연금이 있는데 백업한 적이 없거나 마지막 백업이 안내 주기(일)를 넘었으면 true. */
export function needsBackup(entries, lastBackup, today, cycle = DEFAULT_BACKUP_CYCLE) {
  if (entries.length === 0) return false;
  return lastBackup === null || daysBetween(lastBackup, today) > cycle;
}
