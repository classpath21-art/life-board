// 말한 한 문장을 앱이 넘긴 칸 목록에 맞춰 나눈다. 어느 앱의 칸인지는 모른다. 찾지 못한 것은 null로 두고 말한 글자는 저장하지 않는다.
//
// 칸 목록은 { kinds, refuse, common }이다. 보기는 README.md에 있다.
// - kinds: 종류마다 { key, fields, hints, ignore, isRest, drop }.
//   hints는 그 종류임을 알려 주는 말의 식, ignore는 hints를 볼 때 뺄 말의 식, drop은 남은 말의 앞에서 지울 말이다.
//   isRest는 다른 종류로 볼 말이 없을 때의 종류이고 하나만 둔다. 종류가 하나뿐이면 늘 그 종류로 본다.
// - fields: 칸마다 { name, type, isRequired }. type은 'choice', 'date', 'time', 'money', 'repeat', 'memo', 'rest'이다. 'rest'에는 다른 칸에 넣고 남은 말이 들어간다.
//   'choice'는 options에 고를 것 { id, name, aliases, also }를 넣는다. aliases는 이름 대신 부르는 말의 목록, also는 이름과 함께 볼 말이다.
//   이름에 든 낱말로 찾고, alike에 [말하는 말, 적어 둔 말]을, suffix에 떼고도 찾을 말끝을 적는다.
//   match가 'words'이면 뜻이 같은 말의 목록 similar로도 찾고, keep에 적은 말은 남은 말에 남긴다.
// - refuse: 말로 넣지 않을 것을 알아보는 말의 식. common: 이름의 일부로 보지 않을 흔한 말.

import { START, createReader, readAmount, readDate, readRepeat, readTime, tidy } from './values.js';
import { ASKING, ATTACHED_ENDINGS, COMMON_WORDS, ENDINGS, END_PARTICLES, LEFT_PARTICLES, MEMO, PARTICLES, PAST, PLEASE } from './words.js';

const FULL = 4; // 이름을 모두 말했을 때의 무게. 일부만 말하면 PART, 종류를 알려 주는 말과 금액은 1이다.
const PART = 2;
const NOTHING = { id: null, isMany: false, weight: 0, said: [] };
const any = (words) => `(?:${words.join('|')})`;
const compact = (text) => text.replace(/\s/g, '').toLowerCase();
const bare = (text) => text.normalize('NFC').replace(/[\s·.,]/g, '').toLowerCase();
const PARTICLE = new RegExp(`${any(PARTICLES)}$`);

/**
 * 말에 들어 있는 이름을 고른다. 이름을 모두 말했으면 그중 가장 긴 것, 아니면 이름에 들어 있는 낱말을 가장 많이 말한 것이다.
 * 비슷한 것이 여럿이면 고르지 않고 isMany로 알린다. said는 말한 이름이다.
 */
function chooseByName({ options, alike = [], suffix = null }, text, common) {
  const written = (words) => alike.reduce((result, [spoken, name]) => result.replace(spoken, name), words);
  const sentence = written(text);
  const said = compact(sentence);
  const words = sentence.toLowerCase().split(/[\s,.]+/).map((word) => [word, word.replace(PARTICLE, '')])
    .map((forms) => (suffix ? [...forms, ...forms.map((form) => form.replace(suffix, ''))] : forms));
  const scores = options.map((option) => {
    const names = [option.name, ...option.aliases ?? []];
    const full = names.filter((name) => compact(name) !== '' && said.includes(compact(name))).toSorted((a, b) => compact(b).length - compact(a).length)[0];
    if (full) return { option, full, score: 1000 + compact(full).length };
    const target = compact(written([...names, option.also ?? ''].join(' ')));
    const score = words.reduce((sum, forms) => {
      const word = forms.find((form) => form.length >= 2 && !common.includes(form) && target.includes(form));
      return sum + (word?.length ?? 0);
    }, 0);
    return { option, score };
  }).filter(({ score }) => score > 0).toSorted((a, b) => b.score - a.score);
  if (scores.length === 0) return NOTHING;
  const isMany = scores.length > 1 && scores[0].score === scores[1].score;
  const isFull = scores[0].score > 1000;
  return { id: isMany ? null : scores[0].option.id, isMany, weight: isFull ? FULL : PART, said: isFull ? [scores[0].full] : [] };
}

/**
 * 뜻이 같은 말로도 고른다. 여럿 들었으면 가장 긴 것이다. "여행·캠핑"처럼 나눠 쓴 이름은 하나만 말해도 찾고, "책 반납"은 "책을 일요일에 반납"처럼 떨어져 있어도 찾는다.
 * said는 남은 말에서 뺄 말이다.
 */
function chooseByWords({ options, similar = [], keep = [] }, text) {
  const sentence = bare(text);
  const longest = (words) => words.filter((word) => word.length >= 2 && sentence.includes(word)).toSorted((a, b) => b.length - a.length)[0] ?? null;
  const spoken = text.split(/[\s,.]+/);
  const found = options.map(({ id, name, aliases = [] }) => {
    const likes = similar.map((words) => words.map(bare)).find((words) => words.includes(bare(name))) ?? [bare(name)];
    const words = [...likes, ...name.split('·').map(bare), ...aliases.map(bare)];
    const best = longest(words);
    if (best) return { id, score: best.length, said: [longest(words.filter((word) => !keep.includes(word)))].filter(Boolean) };
    // 한 글자는 낱말의 첫머리에 조사만 붙은 것이어야 한다.
    const isSpoken = (part) => spoken.some((word) => (part.length === 1 ? word === part || (word[0] === part && PARTICLES.includes(word.slice(1))) : word.startsWith(part)));
    const apart = [name, ...aliases].filter((phrase) => !phrase.includes('·')).map((phrase) => phrase.split(/\s+/).filter(Boolean))
      .find((parts) => parts.length > 1 && parts.every(isSpoken));
    return apart ? { id, score: apart.join('').length - 0.5, said: apart } : null;
  }).filter(Boolean).toSorted((a, b) => b.score - a.score);
  return found.length > 0 ? { id: found[0].id, isMany: false, weight: FULL, said: found[0].said } : NOTHING;
}

/** 띄어쓰기와 관계없이 그 말을 찾는 식. 한 글자는 다른 낱말의 일부가 아닐 때만이다. */
const spaced = (words) => {
  const letters = [...words.replace(/\s/g, '')].map((letter) => letter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return letters.length === 1 ? `${START}${letters[0]}(?=${any(PARTICLES)}?(?:\\s|$))` : letters.join('[\\s·]*');
};
const ASKED = new RegExp(`\\s*(?:이?라고)?\\s*${any(ASKING)}(?:\\s*${any(PLEASE)})*$`);
const withoutAsking = (text) => text.replace(/[.!?\s]+$/, '').replace(ASKED, '').trim();

// 앞뒤에서 지울 말. 지울 것이 없을 때까지 되풀이한다.
const EDGES = [
  new RegExp(`^${any(LEFT_PARTICLES)}(?=\\s|$)\\s*`), new RegExp(`^${any(ENDINGS)}(?=\\s|$)\\s*`),
  new RegExp(`(?:^|\\s+)${any(ENDINGS)}$`), new RegExp(`(?<=[가-힣A-Za-z\\d]{2})${any(ATTACHED_ENDINGS)}$`), new RegExp(`(?<=[가-힣A-Za-z\\d]{2})${any(END_PARTICLES)}$`),
];
function trimEdges(text) {
  const trimmed = EDGES.reduce((result, edge) => result.replace(edge, '').trim(), text.trim());
  return trimmed === text.trim() ? trimmed : trimEdges(trimmed);
}

/** 고른 이름과 날짜, 시간, 반복, 금액을 빼고 남은 말. */
function readRest(said, names, { drop = [] }, today, isPast) {
  const reader = createReader(withoutAsking(said));
  for (const name of names) reader.take(spaced(name));
  readRepeat(reader);
  readDate(reader, today, isPast);
  readTime(reader);
  readAmount(reader);
  const dropped = drop.length > 0 ? new RegExp(`^${any(drop)}(?=\\s|$)\\s*`) : null;
  const trim = (part) => trimEdges(dropped ? trimEdges(part).replace(dropped, '') : part);
  return trim(reader.rest().split(' · ').map(trim).filter(Boolean).join(' '));
}

/**
 * "메모는 가족 책"이나 "메모해 줘 가족 책"처럼 메모라고 말한 뒤의 말은 모두 메모다. 앞에 다른 말이 없으면 메모로 보지 않는다.
 * "가족이라고 메모해 줘"처럼 뒤에 말하면 어디부터 메모인지 알 수 없어 바로 앞의 낱말 하나만 메모로 보고 isGuessed로 알린다.
 */
const PLEASED = `(?:\\s*${any(PLEASE)})+`;
const MEMO_BEFORE = new RegExp(`^(.*\\S)[\\s,.]+${any(MEMO)}(?:에는|는|은|에|로|${PLEASED})?[\\s,:]+(?!${any(PLEASE)}(?:[\\s.!?]|$))(\\S.*)$`);
const MEMO_AFTER = new RegExp(`^(.*\\S)\\s+([^\\s]+?)\\s*(?:(?:이?라고|으?로)\\s*${any(MEMO)}(?:${PLEASED})?|\\s${any(MEMO)}${PLEASED})[.!?\\s]*$`);
export function splitMemo(said) {
  // 음성 인식은 "가족 으로"처럼 조사를 띄어 쓰기도 한다.
  const after = said.replace(new RegExp(`\\s+(?=(?:이?라고|으로)\\s*${any(MEMO)})`), '').match(MEMO_AFTER);
  if (after) return { said: after[1], memo: after[2], isGuessed: true };
  const before = said.match(MEMO_BEFORE);
  return before ? { said: before[1], memo: withoutAsking(before[2]) || null, isGuessed: false } : { said, memo: null, isGuessed: false };
}

const fieldsOf = ({ fields }, type) => fields.filter((field) => field.type === type);

/**
 * 문장을 읽는다. kind는 종류의 key이고 정할 수 없으면 null이다. isRefused는 말로 넣지 않을 것을 말한 것이다.
 * choices[종류][칸]은 { id, isMany }, rests[종류]는 남은 말이다. memoGuessed는 앞의 낱말 하나만 메모로 본 것, timeGuessed는 오후로 짐작한 것이다.
 * repeat.kind가 'unsupported'이면 다룰 수 없는 반복이다.
 */
export function readSentence(text, { kinds, refuse = null, common = [] }, today) {
  const { said, memo, isGuessed } = splitMemo(tidy(text));
  const isPast = PAST.test(said);
  const usual = [...COMMON_WORDS, ...common];
  const chosen = kinds.map((kind) => fieldsOf(kind, 'choice').map((field) => ({ field, ...(field.match === 'words' ? chooseByWords(field, said) : chooseByName(field, said, usual)) })));
  const reader = createReader(said);
  // 이름에 든 숫자를 날짜나 금액으로 읽지 않는다.
  for (const { field, said: names } of chosen.flat()) if (field.match !== 'words') names.forEach((name) => reader.take(spaced(name)));
  const repeat = readRepeat(reader);
  const { date, weekdayDiffers } = readDate(reader, today, isPast);
  const { time, guessed } = readTime(reader);
  const money = readAmount(reader);
  const rests = kinds.map((kind, index) => (fieldsOf(kind, 'rest').length > 0 ? readRest(said, chosen[index].flatMap(({ said: names }) => names), kind, today, isPast) : ''));

  const isRefused = refuse !== null && chosen.flat().every(({ weight }) => weight === 0) && refuse.test(said);
  const scores = kinds.map(({ hints, ignore, ...kind }, index) => Math.max(0, ...chosen[index].map(({ weight }) => weight))
    + (hints?.test(ignore ? said.replace(ignore, '') : said) ? 1 : 0) + (money !== null && fieldsOf(kind, 'money').length > 0 ? 1 : 0));
  return {
    kind: pickKind(kinds, scores, chosen, rests, isRefused), isRefused,
    choices: Object.fromEntries(kinds.map(({ key }, index) => [key, Object.fromEntries(chosen[index].map(({ field, id, isMany }) => [field.name, { id, isMany }]))])),
    rests: Object.fromEntries(kinds.map(({ key }, index) => [key, rests[index]])),
    memo, memoGuessed: isGuessed, date, weekdayDiffers, time, timeGuessed: guessed, money, repeat,
  };
}

function pickKind(kinds, scores, chosen, rests, isRefused) {
  if (kinds.length === 1) return isRefused ? null : kinds[0].key;
  const last = kinds.findIndex(({ isRest }) => isRest);
  const others = scores.filter((score, index) => index !== last);
  const best = Math.max(0, ...others);
  // 남은 종류의 이름을 말했으면, 다른 종류의 이름을 모두 말한 때만 그쪽으로 본다.
  if (last >= 0 && (chosen[last].some(({ id }) => id !== null) ? best < FULL : best === 0 && rests[last] !== '' && !isRefused)) return kinds[last].key;
  if (best === 0 || others.filter((score) => score === best).length > 1) return null;
  return kinds[scores.findIndex((score, index) => index !== last && score === best)].key;
}

/**
 * 읽은 것을 한 종류의 칸에 넣을 값으로 나눈다. values는 칸의 이름마다의 값이고,
 * missing은 꼭 필요한데 비어 있는 칸이다. 비슷한 것이 여럿이면 'many', 찾지 못했으면 'none'이다.
 */
export function fillKind(read, { key, fields }) {
  const values = {};
  const missing = {};
  const found = { date: read.date, time: read.time, money: read.money, memo: read.memo, rest: read.rests[key] || null, repeat: read.repeat?.kind === 'unsupported' ? null : read.repeat };
  for (const { name, type, isRequired } of fields) {
    const value = type === 'choice' ? read.choices[key][name].id : found[type];
    if (value !== null) values[name] = value;
    else if (isRequired) missing[name] = type === 'choice' && read.choices[key][name].isMany ? 'many' : 'none';
  }
  return { values, missing };
}
