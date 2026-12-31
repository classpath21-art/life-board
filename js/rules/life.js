// 생활 일정: 종류(생일, 자동차 검사처럼)의 목록과 입력 검사, 뜻이 같은 종류 찾기, 지난 날짜로 적은 매년 일정의 다음 날.

import { createCatalog, findEntry } from './catalog.js';
import { nextDueDate } from './dates.js';
import { LIFE_GROUPS } from './items.js';
import { particle } from './words.js';

export const lifeKindCatalog = createCatalog({ list: 'lifeKinds', ref: 'lifeKindId', label: '생활 종류', describeUsage: (items) => `일정 ${items.length}건` });

export const lifeKindOf = (data, item) => findEntry(data.lifeKinds, item.lifeKindId);

/** 뜻이 같아 같은 종류로 볼 말들. 앱이 아는 자주 쓰는 말만이다. */
const SAME = [
  ['생일', '생신', '생일날', '생신날', '귀빠진날'], ['기념일', '결혼기념일'], ['제사', '기일', '추모일', '차례'],
  ['모임·약속', '모임', '약속', '만남', '회식', '동창회'], ['청소·정리', '청소', '정리', '대청소', '집정리'],
  ['필터·소모품 교체', '필터', '필터교체', '소모품', '소모품교체', '정수기', '정수기필터'], ['점검·수리', '점검', '수리', '고치기'],
  ['자동차 검사', '차검사', '차량검사', '자동차정기검사'], ['자동차 정비', '차정비', '차량정비', '엔진오일', '타이어'], ['서류·신고', '서류', '신고', '민원', '등본'],
];
const compact = (text) => text.normalize('NFC').replace(/[\s·.,]/g, '').toLowerCase();
const wordsLike = (name) => SAME.map((words) => words.map(compact)).find((words) => words.includes(compact(name))) ?? [compact(name)];

/** 종류를 알려 주지만 그 자체로도 뜻이 있어 누구·무엇에 남겨 둘 말. "엔진오일 교체"는 자동차 정비이고 엔진오일도 적어 둔다. */
const TELLING = new Set(['결혼기념일', '회식', '동창회', '대청소', '집정리', '정수기', '정수기필터', '엔진오일', '타이어', '민원', '등본']);

/**
 * 말한 글에 든 종류를 고른다. { id, words }를 돌려준다. words는 누구·무엇에서 뺄 말이고 없으면 null이다.
 * 이름이 여럿 들었으면 가장 긴 것이다. "여행·캠핑"처럼 나눠 쓴 이름은 하나만 말해도 찾는다.
 */
export function spokenKind(kinds, text) {
  const said = compact(text);
  const longest = (words) => words.filter((word) => word.length >= 2 && said.includes(word)).toSorted((a, b) => b.length - a.length)[0] ?? null;
  const found = kinds.map(({ id, name }) => {
    const words = [...wordsLike(name), ...name.split('·').map(compact)];
    return { id, best: longest(words), words: longest(words.filter((word) => !TELLING.has(word))) };
  }).filter(({ best }) => best !== null).toSorted((a, b) => b.best.length - a.best.length);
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
