// 병원, 약, 납부 대상처럼 한 번 적어 두고 일정에서 골라 쓰는 목록의 추가, 수정, 삭제.

import { newId } from './items.js';
import { particle } from './words.js';

const failure = (code, message) => ({ ok: false, error: { code, message } });
const sameName = (a, b) => a.normalize('NFC') === b.normalize('NFC');

export function findEntry(entries, id) {
  return entries.find((entry) => entry.id === id) ?? null;
}

/**
 * list는 저장 데이터의 목록 이름, ref는 일정이 가리키는 항목 이름, label은 화면에 쓰는 이름이다.
 * users는 그 항목을 쓰는 목록이고, describeUsage(쓰는 것들)는 "방문 1건"처럼 설명한다.
 */
export function createCatalog({ list, ref, label, users = 'items', describeUsage }) {
  const notFound = () => failure('not-found', `${particle(label, '을', '를')} 찾을 수 없습니다.`);
  const duplicate = (data, name, exceptId = null) => (
    data[list].some((entry) => entry.id !== exceptId && sameName(entry.name, name))
      ? failure('duplicate-name', `같은 이름의 ${particle(label, '이', '가')} 이미 있습니다.`)
      : null);

  return {
    add(data, fields, id = newId()) {
      const entry = { id, ...fields };
      return duplicate(data, fields.name) ?? { ok: true, entry, data: { ...data, [list]: [...data[list], entry] } };
    },
    update(data, id, fields) {
      if (!findEntry(data[list], id)) return notFound();
      return duplicate(data, fields.name, id) ?? {
        ok: true,
        data: { ...data, [list]: data[list].map((entry) => (entry.id === id ? { id, ...fields } : entry)) },
      };
    },
    /** 쓰는 일정이 있으면 지우지 않는다. 완료 이력도 센다. */
    remove(data, id) {
      const index = data[list].findIndex((entry) => entry.id === id);
      if (index < 0) return notFound();
      const used = data[users].filter((user) => user[ref] === id);
      if (used.length > 0) {
        return failure('in-use', `이 ${particle(label, '을', '를')} 쓰는 ${particle(describeUsage(used), '이', '가')} 있어 삭제할 수 없습니다.${users === 'items' ? ' 완료 이력도 포함합니다.' : ''}`);
      }
      return { ok: true, data: { ...data, [list]: data[list].toSpliced(index, 1) }, removed: data[list][index], index };
    },
    /** removal은 remove가 돌려준 결과다. */
    restore(data, { removed, index }) {
      return duplicate(data, removed.name) ?? { ok: true, data: { ...data, [list]: data[list].toSpliced(index, 0, removed) } };
    },
  };
}
