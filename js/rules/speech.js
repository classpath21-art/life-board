// 말한 한 문장을 방문, 납부, 생활 일정의 칸으로 나눈다. 알아듣는 말은 spoken-words.js에, 날짜와 숫자 읽기는 spoken-values.js에 있다.
// 찾지 못한 것은 null로 둔다. 말한 글자는 저장하지 않는다.

import { spokenKind } from './life.js';
import { payKindOf } from './payees.js';
import { START, createReader, readAmount, readDate, readRepeat, readTime, tidy } from './spoken-values.js';
import {
  ASKING, ATTACHED_ENDINGS, COMMON_WORDS, ENDINGS, END_PARTICLES, FEE, LEFT_PARTICLES, MEDICINE_WORDS, MEMO, PARTICLES, PAST, PAYEE_WORDS, PAYMENT_WORDS, PLEASE, VISIT_COST, VISIT_WORDS,
} from './spoken-words.js';

const any = (words) => `(?:${words.join('|')})`;
const compact = (text) => text.replace(/\s/g, '').toLowerCase();
const sameWords = (text) => PAYEE_WORDS.reduce((result, [said, written]) => result.replace(said, written), text);
const PARTICLE = new RegExp(`${any(PARTICLES)}$`);

/**
 * 말에 들어 있는 이름을 고른다. 이름을 모두 말했으면 그중 가장 긴 것, 아니면 이름에 들어 있는 낱말을 가장 많이 말한 것이다.
 * 납부 대상은 요금, 세, 비, 료를 뗀 말로도 찾는다. 비슷한 것이 여럿이면 고르지 않고 isMany로 알린다.
 */
function findNamed(entries, text, describe, isPayee = false) {
  const said = compact(text);
  const words = text.toLowerCase().split(/[\s,.]+/).map((word) => [word, word.replace(PARTICLE, '')])
    .map((forms) => (isPayee ? [...forms, ...forms.map((form) => form.replace(FEE, ''))] : forms));
  const scores = entries.map((entry) => {
    const name = compact(entry.name);
    if (name !== '' && said.includes(name)) return { entry, score: 1000 + name.length };
    const target = compact(describe(entry));
    const score = words.reduce((sum, forms) => {
      const word = forms.find((form) => form.length >= 2 && !COMMON_WORDS.includes(form) && target.includes(form));
      return sum + (word?.length ?? 0);
    }, 0);
    return { entry, score };
  }).filter(({ score }) => score > 0).toSorted((a, b) => b.score - a.score);
  if (scores.length === 0) return { id: null, isMany: false, weight: 0 };
  const isMany = scores.length > 1 && scores[0].score === scores[1].score;
  const isFull = scores[0].score > 1000;
  return { id: isMany ? null : scores[0].entry.id, name: isFull ? scores[0].entry.name : null, isMany, weight: isFull ? 4 : 2 };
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
  new RegExp(`^${any(LEFT_PARTICLES)}(?=\\s|$)\\s*`), new RegExp(`^${any(ENDINGS)}(?=\\s|$)\\s*`), /^생활(?=\s|$)\s*/,
  new RegExp(`(?:^|\\s+)${any(ENDINGS)}$`), new RegExp(`(?<=[가-힣A-Za-z\\d]{2})${any(ATTACHED_ENDINGS)}$`), new RegExp(`(?<=[가-힣A-Za-z\\d]{2})${any(END_PARTICLES)}$`),
];
function trimEdges(text) {
  const trimmed = EDGES.reduce((result, edge) => result.replace(edge, '').trim(), text.trim());
  return trimmed === text.trim() ? trimmed : trimEdges(trimmed);
}

/** 종류와 날짜, 시간, 반복을 빼고 남은 말. 생활 일정의 누구·무엇이 된다. */
function readTitle(said, kindWords, today, isPast) {
  const reader = createReader(withoutAsking(said));
  for (const words of kindWords) reader.take(spaced(words));
  readRepeat(reader);
  readDate(reader, today, isPast);
  readTime(reader);
  readAmount(reader);
  return trimEdges(reader.rest().split(' · ').map(trimEdges).filter(Boolean).join(' '));
}

/**
 * "메모는 가족 책"이나 "메모해 줘 가족 책"처럼 메모라고 말한 뒤의 말은 모두 메모다. 앞에 다른 말이 없으면 메모로 보지 않는다.
 * "가족이라고 메모해 줘"처럼 뒤에 말하면 어디부터 메모인지 알 수 없어 바로 앞의 낱말 하나만 메모로 보고 isGuessed로 알린다.
 */
const PLEASED = `(?:\\s*${any(PLEASE)})+`;
const MEMO_BEFORE = new RegExp(`^(.*\\S)[\\s,.]+${any(MEMO)}(?:에는|는|은|에|로|${PLEASED})?[\\s,:]+(?!${any(PLEASE)}(?:[\\s.!?]|$))(\\S.*)$`);
const MEMO_AFTER = new RegExp(`^(.*\\S)\\s+([^\\s]+?)\\s*(?:(?:이?라고|으?로)\\s*${any(MEMO)}(?:${PLEASED})?|\\s${any(MEMO)}${PLEASED})[.!?\\s]*$`);
function splitMemo(said) {
  // 음성 인식은 "가족 으로"처럼 조사를 띄어 쓰기도 한다.
  const after = said.replace(new RegExp(`\\s+(?=(?:이?라고|으로)\\s*${any(MEMO)})`), '').match(MEMO_AFTER);
  if (after) return { said: after[1], memo: after[2], isGuessed: true };
  const before = said.match(MEMO_BEFORE);
  return before ? { said: before[1], memo: withoutAsking(before[2]) || null, isGuessed: false } : { said, memo: null, isGuessed: false };
}

/**
 * type은 'visit', 'payment', 'life'이고 알 수 없으면 null이다. 다른 값도 찾지 못하면 null이다.
 * 병원이나 납부라고 볼 말이 없으면 생활로 본다. lifeKindId는 등록해 둔 종류이고 title은 생활의 누구·무엇, memo는 메모이고 memoGuessed는 앞의 낱말 하나만 넣은 것이다.
 * clinic과 payee는 { id, isMany }. repeat.kind가 'unsupported'이면 앱에 없는 반복이다.
 */
export function readSpeech(text, data, today) {
  const { said, memo, isGuessed } = splitMemo(tidy(text));
  const clinic = findNamed(data.clinics, said, (entry) => entry.name);
  const payee = findNamed(data.payees, sameWords(said), (entry) => sameWords(`${entry.name} ${payKindOf(data, entry)?.name ?? ''}`), true);
  const reader = createReader(said);
  // 이름에 든 숫자를 날짜나 금액으로 읽지 않는다.
  for (const { name } of [clinic, payee]) {
    if (name) reader.take(spaced(name));
  }
  const kind = spokenKind(data.lifeKinds, said);
  const isPast = PAST.test(said);
  const repeat = readRepeat(reader);
  const { date, weekdayDiffers } = readDate(reader, today, isPast);
  const { time, guessed } = readTime(reader);
  const amount = readAmount(reader);

  const costless = said.replace(VISIT_COST, '');
  const visit = clinic.weight + (VISIT_WORDS.test(costless) ? 1 : 0);
  const payment = payee.weight + (PAYMENT_WORDS.test(costless) ? 1 : 0) + (amount === null ? 0 : 1);
  const isMedicine = clinic.weight + payee.weight === 0 && kind === null && MEDICINE_WORDS.test(said);
  const title = readTitle(said, kind?.words ?? [], today, isPast);
  let type = null;
  if (visit > payment) type = 'visit';
  if (payment > visit) type = 'payment';
  // 종류의 이름을 말했으면 병원이나 납부 대상의 이름을 모두 말한 때만 그쪽으로 본다.
  if (kind ? Math.max(visit, payment) < 4 : visit + payment === 0 && title !== '' && !isMedicine) type = 'life';
  return {
    type, isMedicine, lifeKindId: kind?.id ?? null, title, memo, memoGuessed: isGuessed,
    clinic: { id: clinic.id, isMany: clinic.isMany }, payee: { id: payee.id, isMany: payee.isMany },
    date, weekdayDiffers, time, timeGuessed: guessed, amount, repeat,
  };
}
