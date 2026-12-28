// 백업 파일의 이름, 내용, 검사와 백업 안내 기준.

import { daysBetween, isValidDate } from './dates.js';
import { SCHEMA_VERSION, upgradeData, validateData, validateItem } from './items.js';

// localStorage에 들어가는 양보다 넉넉하다. 이보다 크면 이 앱의 백업이 아니다.
export const MAX_BACKUP_BYTES = 10 * 1024 * 1024;
export const BACKUP_REMIND_DAYS = 14;

const invalid = (message) => ({ ok: false, error: { code: 'invalid-file', message } });

/** 같은 날의 파일도 구분되게 시각을 넣는다. time은 HH:MM이고, 파일 이름에 쓸 수 없는 쌍점은 뺀다. */
export function backupFileName(today, time) {
  return `life-board-backup-${today}-${time.replace(':', '')}.json`;
}

/** 백업 파일 이름에 든 날짜. 시각이 없는 예전 이름도 읽는다. 이름이 바뀌어 알 수 없으면 null. */
export function backupFileDate(name) {
  const date = /life-board-backup-(\d{4}-\d{2}-\d{2})/.exec(name)?.[1] ?? null;
  return isValidDate(date) ? date : null;
}

const COUNTED = ['items', 'clinics', 'medicines', 'payees', 'pensions', 'deposits', 'doses'];

/** 삭제와 복원 전에 보여줄 수. */
export function countData(data) {
  return Object.fromEntries(COUNTED.map((name) => [name, data[name].length]));
}

/** 파일로 바꾸면 줄어드는 것과 그 수. */
export function countLost(current, file) {
  return Object.fromEntries(COUNTED.map((name) => [name, current[name].length - file[name].length]).filter(([, lost]) => lost > 0));
}

/** 저장 데이터를 그대로 담는다. */
export function serializeBackup(data) {
  return JSON.stringify(data, null, 2);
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

/** 일정이나 연금이 있는데 백업한 적이 없거나 마지막 백업이 14일을 넘었으면 true. */
export function needsBackup(entries, lastBackup, today) {
  if (entries.length === 0) return false;
  return lastBackup === null || daysBetween(lastBackup, today) > BACKUP_REMIND_DAYS;
}
