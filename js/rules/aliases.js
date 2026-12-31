// 부르는 다른 말: 병원, 납부 대상, 생활 종류를 말로 찾을 때 함께 볼 말. 적은 글을 나누고, 어느 것인지 정할 수 없게 겹치지 않는지 본다.

import { MAX_ALIASES, MAX_ALIAS_LENGTH } from './items.js';
import { particle } from './words.js';

const LISTS = [['clinics', '병원'], ['payees', '납부 대상'], ['lifeKinds', '생활 종류']];
const compact = (text) => text.normalize('NFC').replace(/[\s·.]/g, '').toLowerCase();

/** 쉼표로 나눠 적은 말. 원래 이름과 같거나 되풀이한 것은 뺀다. 성공: { value }, 실패: { error } */
export function parseAliases(text = '', name = '') {
  const seen = new Set([compact(name)]);
  const value = text.split(/[,，\n]/).map((word) => word.replace(/\s+/g, ' ').trim()).filter((word) => {
    const key = compact(word);
    if (key === '' || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  // 한 글자는 다른 낱말에도 들어 있어 잘못 찾는다.
  if (value.some((word) => compact(word).length < 2)) return { error: '부르는 말은 두 글자 이상으로 적어 주세요.' };
  if (value.some((word) => word.length > MAX_ALIAS_LENGTH)) return { error: `부르는 말 하나는 ${MAX_ALIAS_LENGTH}자까지 적을 수 있습니다. 여러 개면 쉼표로 나눠 주세요.` };
  if (value.length > MAX_ALIASES) return { error: `부르는 말은 ${MAX_ALIASES}개까지 적을 수 있습니다.` };
  return { value };
}

/** 저장한 말을 칸에 보일 글자로. */
export const aliasText = (entry) => entry?.aliases.join(', ') ?? '';

/** 다른 것의 이름이나 부르는 말과 겹치면 알릴 말과 칸의 이름을 돌려준다. */
function findConflict(data, { name, aliases }, exceptId) {
  const mine = new Map([[compact(name), 'name'], ...aliases.map((word) => [compact(word), 'aliases'])]);
  for (const [list, label] of LISTS) {
    for (const other of data[list]) {
      if (other.id === exceptId) continue;
      // 이름끼리 같은 것은 목록마다 따로 막는다. 병원과 납부 대상의 이름은 같아도 된다.
      const words = [[other.name, true], ...other.aliases.map((word) => [word, false])];
      const taken = words.find(([word, isName]) => mine.has(compact(word)) && !(isName && mine.get(compact(word)) === 'name'));
      if (taken) return { field: mine.get(compact(taken[0])), message: `${particle(taken[0], '은', '는')} ${label} ${other.name}${taken[1] ? '의 이름입니다' : '에 적어 둔 말입니다'}. 어느 것인지 알 수 없으니 다른 말로 적어 주세요.` };
    }
  }
  return null;
}

/** 추가하고 고치고 되돌릴 때 부르는 말이 겹치지 않는지 보는 목록. */
export function withAliases(catalog) {
  const check = (data, entry, exceptId, save) => {
    const conflict = findConflict(data, entry, exceptId);
    return conflict ? { ok: false, error: { code: 'duplicate-alias', ...conflict } } : save();
  };
  return {
    ...catalog,
    add: (data, fields, id) => check(data, fields, null, () => catalog.add(data, fields, id)),
    update: (data, id, fields) => check(data, fields, id, () => catalog.update(data, id, fields)),
    restore: (data, removal) => check(data, removal.removed, null, () => catalog.restore(data, removal)),
  };
}
