// 생활 일정: 종류(생일, 자동차 검사처럼)의 목록과 입력 검사, 뜻이 같은 종류 찾기, 지난 날짜로 적은 매년 일정의 다음 날.

import { createCatalog, findEntry } from './catalog.js';
import { nextDueDate } from './dates.js';
import { LIFE_GROUPS } from './items.js';
import { PARTICLES, SAME_KINDS, TELLING_WORDS } from './spoken-words.js';
import { particle } from './words.js';

export const lifeKindCatalog = createCatalog({ list: 'lifeKinds', ref: 'lifeKindId', label: '생활 종류', describeUsage: (items) => `일정 ${items.length}건` });

export const lifeKindOf = (data, item) => findEntry(data.lifeKinds, item.lifeKindId);

const compact = (text) => text.normalize('NFC').replace(/[\s·.,]/g, '').toLowerCase();
const wordsLike = (name) => SAME_KINDS.map((words) => words.map(compact)).find((words) => words.includes(compact(name))) ?? [compact(name)];

/**
 * 말한 글에 든 종류를 고른다. { id, words }를 돌려준다. words는 누구·무엇에서 뺄 말의 목록이다.
 * 이름이 여럿 들었으면 가장 긴 것이다. "여행·캠핑"처럼 나눠 쓴 이름은 하나만 말해도 찾고, "책 반납"은 "책을 일요일에 반납"처럼 떨어져 있어도 찾는다.
 */
export function spokenKind(kinds, text) {
  const said = compact(text);
  const longest = (words) => words.filter((word) => word.length >= 2 && said.includes(word)).toSorted((a, b) => b.length - a.length)[0] ?? null;
  const spoken = text.split(/[\s,.]+/);
  const found = kinds.map(({ id, name }) => {
    const words = [...wordsLike(name), ...name.split('·').map(compact)];
    const best = longest(words);
    if (best) return { id, score: best.length, words: [longest(words.filter((word) => !TELLING_WORDS.includes(word)))].filter(Boolean) };
    // 한 글자는 낱말의 첫머리에 조사만 붙은 것이어야 한다.
    const parts = name.split(/\s+/).filter(Boolean);
    const isSpoken = (part) => spoken.some((word) => (part.length === 1 ? word === part || (word[0] === part && PARTICLES.includes(word.slice(1))) : word.startsWith(part)));
    return parts.length > 1 && !name.includes('·') && parts.every(isSpoken) ? { id, score: compact(name).length - 0.5, words: parts } : null;
  }).filter(Boolean).toSorted((a, b) => b.score - a.score);
  return found.length > 0 ? { id: found[0].id, words: found[0].words } : null;
}

/** 뜻이 같은 종류가 이미 있으면 그것을, 없으면 null을 돌려준다. exceptId는 고치고 있는 종류이다. */
export function similarKind(kinds, name, exceptId = null) {
  const words = wordsLike(name);
  return kinds.find((kind) => kind.id !== exceptId && words.includes(compact(kind.name))) ?? null;
}

/** 찾기에서 함께 볼 말. "생신"으로 찾아도 생일이 나온다. */
export const kindWords = (kind) => (kind ? wordsLike(kind.name).join(' ') : '');

/** confirmed는 뜻이 비슷한 것이 있어도 따로 만들겠다고 한 번 더 누른 이름이다. */
export function parseLifeKind(values, kinds, exceptId = null, confirmed = null) {
  const errors = {};
  const name = values.name.trim();
  const similar = name && name !== confirmed ? similarKind(kinds, name, exceptId) : null;
  if (!name) errors.name = '종류 이름을 입력해 주세요.';
  // 이름까지 같으면 저장할 때 알린다.
  else if (similar && compact(similar.name) !== compact(name)) errors.name = `뜻이 비슷한 ${particle(similar.name, '이', '가')} 이미 있습니다. 그것을 쓰세요. 그래도 따로 만들려면 한 번 더 누르세요.`;
  if (!LIFE_GROUPS.includes(values.group)) errors.group = '묶음을 골라 주세요.';
  return Object.keys(errors).length > 0 ? { ok: false, errors, isSimilar: errors.name !== undefined && similar !== null } : { ok: true, fields: { name, group: values.group } };
}

/** 처음부터 매년으로 맞춰 둘 종류. */
export const isYearlyKind = (id) => ['birthday', 'anniversary', 'memorial'].includes(id);

/**
 * 태어난 해의 날짜처럼 지난 날짜로 적은 매년 일정은 오늘이나 그 뒤의 첫 날로 옮긴다. 다른 반복은 지난 것을 확인해야 하므로 그대로 둔다.
 * item의 dueDate가 바뀌어도 기준일은 처음 적은 날이다.
 */
export function upcoming(item, today) {
  if (item.repeat?.kind !== 'yearly' || item.dueDate >= today) return item;
  let { dueDate } = item;
  while (dueDate !== null && dueDate < today) dueDate = nextDueDate(item.repeat, dueDate);
  return dueDate === null ? item : { ...item, dueDate };
}

/** 종류, 누구·무엇, 날짜, 시간이 모두 같은 아직 하지 않은 일정. */
export const findSameLife = (data, item) => data.items.find((other) => other.type === 'life' && other.completedAt === null
  && ['lifeKindId', 'title', 'dueDate', 'time'].every((key) => other[key] === item[key])) ?? null;
