// 한마디로 여러 칸을 채우는 창의 말을 나눈다. 이름을 붙여 말한 숫자("진료비 만 이천 원 약값 팔천 원")와 차례로 말한 숫자("128에 82")를 읽는다.
// 어느 앱의 칸인지는 모른다. 앱이 넘기는 form은 이런 모양이고 모두 없어도 된다.
// - numbers: [{ labels, names, isDefault, isMoney, isDecimal }]. labels는 숫자 앞에 말할 이름, names는 말한 차례대로 넣을 칸이다.
//   isDefault는 이름을 말하지 않은 숫자를 넣을 묶음이고 하나만 둔다.
// - picks: [{ name, options: [[값, 말의 식]] }]. 그 말이 있으면 그 값으로 고른다.
// - texts: [{ name, labels }]. 이름을 말한 뒤의 말은 모두 그 칸에 넣는다. 그래서 맨 뒤에 말한다.
// - date, time, memo: 칸의 이름. 날짜는 이미 지난 일로 본다.

import { splitMemo } from './sentence.js';
import { createReader, readDate, readNumber, readTime, tidy } from './values.js';
import { NUMBER_UNITS, PARTICLES } from './words.js';

const any = (words) => `(?:${words.toSorted((a, b) => b.length - a.length).join('|')})`;
const HANGUL = '일이삼사오육륙칠팔구십백천만';
const START = '(?<![가-힣\\d.,])';
const AFTER_LABEL = `(?:${any(PARTICLES)})?(?=[\\s,:·\\d${HANGUL}]|$)`;
const MONEY = new RegExp(`${START}[\\d${HANGUL}](?:[\\d,${HANGUL}\\s]*[\\d${HANGUL}])?(?=\\s*(?:원|[^가-힣\\d]|${any(PARTICLES)}|$))`, 'g');
// 소수점 앞에서 끊지 않는다. "2시간"의 2나 "오전"의 오는 숫자로 보지 않는다. 뒤에 단위나 조사, 띄어쓰기가 와야 한다.
const VALUE = new RegExp(`${START}(?:\\d+(?:,\\d{3})*|[${HANGUL}]{2,}|[${HANGUL}](?=\\s*점\\s*[\\d영공${HANGUL}]))(?:\\s*(?:\\.|점)\\s*[\\d영공${HANGUL}]+)?(?!\\s*(?:\\.|점)\\s*[\\d영공${HANGUL}])(?=\\s*(?:${any(NUMBER_UNITS)})?(?:[\\s,/·.]|대|이고|고|이요|이에요|예요|입니다|${any(PARTICLES)}|$))`, 'g');
// "육십이요"는 62인지 60인지 알 수 없다.
const UNSURE = /[십백천만]\s*이(?:요|에요)/;

/** 글에 든 숫자들. 하나라도 읽을 수 없으면 null이다. */
function numbersIn(text, { isMoney = false, isDecimal = false }) {
  if (UNSURE.test(text)) return null;
  const values = [...text.matchAll(isMoney ? MONEY : VALUE)].map(([said]) => {
    const [whole, part] = said.split(/\s*(?:\.|점)\s*/);
    if (/\d\s+\d/.test(whole) || (part !== undefined && !isDecimal)) return null;
    const head = readNumber(whole);
    const tail = part === undefined ? '' : `.${[...part].map((letter) => (/\d/.test(letter) ? letter : '영일이삼사오육칠팔구'.indexOf(letter === '공' ? '영' : letter === '륙' ? '육' : letter))).join('')}`;
    return Number.isSafeInteger(head) && !tail.includes('-') ? `${head}${tail}` : null;
  });
  return values.includes(null) ? null : values;
}

/**
 * values는 칸의 이름마다 넣을 글자, unclear는 이름을 말했지만 숫자를 정할 수 없는 묶음의 이름이다.
 * 말하지 않은 칸은 values에 없다. timeGuessed는 오전인지 말하지 않아 오후로 본 것이다.
 */
export function readForm(text, { numbers = [], picks = [], texts = [], date = null, time = null, memo = null }, today) {
  const values = {};
  const unclear = [];
  let said = tidy(text);
  for (const { name, labels } of texts) {
    const match = said.match(new RegExp(`^(.*?)(?<![가-힣])${any(labels)}(?:은|는|으로는|:)?\\s+(\\S.*)$`));
    if (match) [said, values[name]] = [match[1], match[2]];
  }
  if (memo) {
    // 메모만 말한 것도 받으려고 앞에 자리를 하나 둔다.
    const split = splitMemo(`· ${said}`);
    if (split.memo) [said, values[memo]] = [split.said, split.memo];
  }
  const reader = createReader(said);
  for (const { name, options } of picks) {
    const picked = options.find(([, words]) => reader.take(words.source));
    if (picked) [values[name]] = picked;
  }
  const spoken = { date: date && readDate(reader, today, true).date, ...readTime(reader) };
  if (spoken.date) values[date] = spoken.date;
  if (time && spoken.time) values[time] = spoken.time;

  // 이름마다 그다음 이름까지를 그 묶음의 말로 본다.
  const rest = reader.rest();
  const all = numbers.flatMap((group) => group.labels.map((label) => ({ group, label })));
  const marks = all.length === 0 ? [] : [...rest.matchAll(new RegExp(`(?<![가-힣])${any(all.map(({ label }) => label))}${AFTER_LABEL}`, 'g'))];
  const usual = numbers.find(({ isDefault }) => isDefault);
  const parts = [{ group: usual, text: rest.slice(0, marks[0]?.index) },
    ...marks.map((mark, index) => ({ group: all.find(({ label }) => mark[0].startsWith(label) && mark[0].slice(label.length).match(new RegExp(`^(?:${any(PARTICLES)})?$`)))?.group, text: rest.slice(mark.index + mark[0].length, marks[index + 1]?.index), isLabelled: true }))];
  const put = (group, found) => group.names.forEach((name, index) => { values[name] = found[index]; });
  for (const { group, text: part, isLabelled = false } of parts) {
    if (!group) continue;
    const found = numbersIn(part, group);
    if (found?.length === group.names.length) put(group, found);
    // "맥박 70 128에 82"처럼 이름을 붙인 숫자 뒤에 이름 없는 숫자가 이어진 것이다.
    else if (usual && group !== usual && found?.length === group.names.length + usual.names.length && values[usual.names[0]] === undefined) {
      put(group, found);
      put(usual, found.slice(group.names.length));
    } else if (found === null || found.length > 0 || isLabelled) unclear.push(group.labels[0]);
  }
  // 묶음의 이름을 말하고 안의 숫자마다 이름을 또 붙였으면("혈압 위 128 아래 82") 비어 있던 것이 아니다.
  const isFilled = (label) => numbers.find(({ labels }) => labels[0] === label).names.every((name) => values[name] !== undefined);
  return { values, unclear: [...new Set(unclear)].filter((label) => !isFilled(label)), timeGuessed: Boolean(time && spoken.guessed) };
}
