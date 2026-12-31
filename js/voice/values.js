// 말한 글자에서 날짜, 시간, 금액, 숫자, 반복을 읽는다. 한 문장을 나누는 sentence.js, 여러 칸을 채우는 form.js, 칸 하나를 채우는 field.js가 함께 쓴다.
// 숫자는 "2시"와 "두 시"처럼 두 가지로 온다. 정해진 말만 알아듣고 찾지 못한 것은 null로 둔다.

import { addDays, addMonths, daysBetween, endOfMonth, isValidDate, weekday } from '../rules/dates.js';
import { AROUND_NUMBER, FILLERS, NUMBER_UNITS, SEARCHING } from './words.js';

/** 말이 끊긴 뒤 이어 말하기를 기다리는 시간(초). 0이면 브라우저가 멈출 때 바로 끝낸다. */
export const VOICE_WAITS = [0, 3, 6];
export const DEFAULT_VOICE_WAIT = 3;
/** 한 번에 듣는 가장 긴 시간(초). 마이크를 켠 채로 두지 않는다. */
export const MAX_LISTENING = 60;

/** 띄어쓰기를 하나로 맞추고 뜻 없이 끼운 말을 지운다. 말한 글자는 늘 이것을 거친 뒤에 읽는다. */
export function tidy(text) {
  const said = text.normalize('NFKC').replace(/\s+/g, ' ').trim();
  return said.replace(new RegExp(`(?<=^|[\\s,.])(?:${FILLERS.join('|')})(?=[\\s,.]|$)[\\s,.]*`, 'g'), '').trim();
}

const NATIVE = { 한: 1, 하나: 1, 두: 2, 세: 3, 석: 3, 네: 4, 넉: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10, 열한: 11, 열두: 12 };
const DIGITS = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 륙: 6, 유: 6, 칠: 7, 팔: 8, 구: 9 };
const UNITS = { 십: 10, 시: 10, 백: 100, 천: 1000 };
const longestFirst = (words) => words.toSorted((a, b) => b.length - a.length).join('|');
const SINO = '[일이삼사오육륙칠팔구십]{1,4}';
const NUMBER = `(\\d{1,3}|${longestFirst(Object.keys(NATIVE))}|${SINO})`;
const HOUR = `(\\d{1,2}|${longestFirst(Object.keys(NATIVE).filter((word) => word !== '하나'))})`;
export const START = '(?<![가-힣\\d.,])';
const DAY = '(\\d{1,2}|[일이삼사오육륙칠팔구십]{1,4})\\s*일(?![만천백십원의병\\d])';
const YEAR = `(?:(\\d{4})\\s*년\\s*|(내년|올해|작년)\\s*|${START})`;
const MONTH = '(\\d{1,2}|십일|십이|[일이삼사오육유칠팔구십시])\\s*월';
// "말"은 뒤에 다른 글자가 이어지면 다른 낱말이다.
const LAST_DAY = '(?:말일|마지막\\s*날|말(?=까지|에|쯤|[\\s,.]|$))';
const DAYS = { 하루: 1, 이틀: 2, 사흘: 3, 나흘: 4, 닷새: 5, 엿새: 6, 이레: 7, 여드레: 8, 아흐레: 9, 열흘: 10, 보름: 15 };
const LATER = '\\s*(?:뒤|후|있다가)';
// "상담 화요일"의 담은 다음이 아니다.
const WEEK = '(?:(?<![가-힣])(다다음|다음\\s*다음|다음|담|이번|지난|저번)\\s*(주)?\\s*)?([일월화수목금토])요일';

/** "4500", "사천오백", "4천 5백"을 수로. 읽을 수 없으면 NaN. */
function readBelowMan(text) {
  let total = 0;
  let current = '';
  for (const letter of text) {
    if (/\d/.test(letter)) current += letter;
    else if (DIGITS[letter] && current === '') current = String(DIGITS[letter]);
    else if (UNITS[letter]) {
      total += Number(current || 1) * UNITS[letter];
      current = '';
    } else return NaN;
  }
  return total + Number(current);
}

export function readNumber(text) {
  const compact = text.replace(/[,\s]/g, '');
  if (Object.hasOwn(NATIVE, compact)) return NATIVE[compact];
  const [head, tail, ...rest] = compact.split('만');
  if (rest.length > 0) return NaN;
  return tail === undefined ? readBelowMan(head) : (head === '' ? 1 : readBelowMan(head)) * 10000 + readBelowMan(tail);
}

/** 찾은 말은 지워서 다른 값으로 다시 읽지 않게 한다. "28일 3만원"의 28이 금액에 섞이면 안 된다. */
export function createReader(text) {
  let rest = text;
  return {
    take(pattern) {
      const match = rest.match(new RegExp(pattern));
      if (match) rest = `${rest.slice(0, match.index)} · ${rest.slice(match.index + match[0].length)}`;
      return match;
    },
    /** 아직 읽지 않은 말. */
    rest: () => rest,
  };
}

export function readRepeat(reader) {
  const once = '에\\s*(?:한|1)\\s*번(?:씩)?';
  const months = reader.take(`${START}${NUMBER}\\s*(?:개월|달)\\s*(?:${once}|마다|간격)`);
  if (months) {
    const count = readNumber(months[1]);
    return count === 1 ? { kind: 'monthly' } : { kind: 'everyNMonths', months: count };
  }
  const weeks = reader.take(`${START}${NUMBER}\\s*주일?\\s*(?:${once}|마다|간격)`);
  if (weeks) return readNumber(weeks[1]) === 1 ? { kind: 'weekly' } : { kind: 'unsupported' };
  if (reader.take(`${START}(?:분기)\\s*(?:${once}|마다)`)) return { kind: 'everyNMonths', months: 3 };
  if (reader.take(`${START}격월`)) return { kind: 'everyNMonths', months: 2 };
  if (reader.take(`${START}(?:반년)\\s*(?:${once}|마다)`)) return { kind: 'everyNMonths', months: 6 };
  if (reader.take(`매년|해마다|${START}(?:일|1)\\s*년\\s*(?:${once}|마다)`)) return { kind: 'yearly' };
  if (reader.take('매월|매달|달마다|다달이')) return { kind: 'monthly' };
  if (reader.take('매주|(?<=요일)\\s*마다')) return { kind: 'weekly' };
  return null;
}

const dateText = (year, month, day) => `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

/** 연도를 말하지 않으면 다가오는 날, 다녀왔다고 했으면 가장 가까운 지난날이다. 오늘은 두 쪽에 모두 든다. */
function nearest(dates, today, isPast) {
  const valid = dates.filter((date) => isValidDate(date) && (isPast ? date <= today : date >= today));
  return valid.toSorted((a, b) => Math.abs(daysBetween(today, a)) - Math.abs(daysBetween(today, b)))[0] ?? null;
}

function readMonthDay(reader, today, isPast) {
  const last = reader.take(`${YEAR}${MONTH}\\s*${LAST_DAY}`);
  const match = last ?? reader.take(`${YEAR}${MONTH}\\s*${DAY}`);
  if (!match) return null;
  const month = readNumber(match[3]);
  const year = Number(today.slice(0, 4));
  const make = (one) => {
    if (!last) return dateText(one, month, readNumber(match[4]));
    const first = dateText(one, month, 1);
    return isValidDate(first) ? endOfMonth(first) : first;
  };
  if (match[1]) return make(match[1]);
  if (match[2]) return make(year + { 내년: 1, 올해: 0, 작년: -1 }[match[2]]);
  // 2월 29일은 4년까지 떨어져 있다.
  return nearest([-4, -3, -2, -1, 0, 1, 2, 3, 4].map((step) => make(year + step)), today, isPast);
}

function readDayOfMonth(reader, today, isPast) {
  const named = { 다음: 1, 내: 1, 이번: 0, 이: 0, 지난: -1, 저번: -1 };
  const last = reader.take(`${START}(다음|이번|지난|저번|내|이)\\s*달\\s*${LAST_DAY}`) ?? reader.take(`말일|월말|${START}말(?=까지|에)`);
  if (last) return endOfMonth(addMonths(today, named[last[1]] ?? 0));
  const inMonth = reader.take(`${START}(다음|이번|지난|저번|내|이)\\s*달\\s*${DAY}`);
  if (inMonth) return `${addMonths(today, named[inMonth[1]]).slice(0, 8)}${String(readNumber(inMonth[2])).padStart(2, '0')}`;
  return null;
}

function readRelative(reader, today) {
  const words = [['그저께|그제', -2], ['어제', -1], ['오늘', 0], ['내일모레|모레', 2], ['내일', 1], ['글피', 3]];
  const found = words.find(([word]) => reader.take(word));
  if (found) return addDays(today, found[1]);
  const days = reader.take(`${START}(${longestFirst(Object.keys(DAYS))})${LATER}`);
  if (days) return addDays(today, DAYS[days[1]]);
  if (reader.take(`${START}반년${LATER}`)) return addMonths(today, 6);
  const match = reader.take(`${START}${NUMBER}\\s*(일|주일|주|개월|달|년)${LATER}`);
  if (!match) return null;
  const count = readNumber(match[1]);
  if (match[2] === '일') return addDays(today, count);
  if (match[2] === '년') return addMonths(today, count * 12);
  return match[2].startsWith('주') ? addDays(today, count * 7) : addMonths(today, count);
}

// 한 주는 월요일부터 센다.
function readWeekday(match, today, isPast) {
  const target = '월화수목금토일'.indexOf(match[3]);
  const now = (weekday(today) + 6) % 7;
  const week = match[1]?.replace(/\s/g, '');
  if (!week || (week === '이번' && !match[2])) {
    return addDays(today, isPast ? -((now - target + 7) % 7) : (target - now + 7) % 7);
  }
  return addDays(today, target - now + { 다다음: 14, 다음다음: 14, 다음: 7, 담: 7, 이번: 0, 지난: -7, 저번: -7 }[week]);
}

export function readDate(reader, today, isPast) {
  let date = readMonthDay(reader, today, isPast) ?? readDayOfMonth(reader, today, isPast) ?? readRelative(reader, today);
  const day = reader.take(WEEK);
  const bare = date === null ? reader.take(`${START}${DAY}`) : null;
  if (bare) {
    const number = String(readNumber(bare[1])).padStart(2, '0');
    const first = `${today.slice(0, 8)}01`;
    date = nearest([-2, -1, 0, 1, 2].map((step) => `${addMonths(first, step)?.slice(0, 8)}${number}`), today, isPast);
  } else if (date === null && day) {
    date = readWeekday(day, today, isPast);
  }
  if (!isValidDate(date)) return { date: null, weekdayDiffers: false };
  return { date, weekdayDiffers: day !== null && '일월화수목금토'[weekday(date)] !== day[3] };
}

const MORNING = ['오전', '아침', '새벽'];

/** 오전과 오후를 말하지 않은 1~6시는 오후로 보고 guessed로 알린다. */
export function readTime(reader) {
  const none = { time: null, guessed: false };
  if (reader.take('정오')) return { time: '12:00', guessed: false };
  const half = '(오전|아침|새벽|오후|낮|점심|저녁|밤)';
  const match = reader.take(`(?:${half}\\s*|${START})${HOUR}\\s*시(?!\\s*간)(?:\\s*(반)|\\s*(\\d{1,2}|[일이삼사오육칠팔구십]{1,3})\\s*분)?`)
    ?? reader.take(`(?:${half}\\s*|${START})(\\d{1,2}):()(\\d{2})(?!\\d)`);
  if (!match) return none;
  let hour = readNumber(match[2]);
  let minute = 0;
  if (match[3]) minute = 30;
  else if (match[4]) minute = readNumber(match[4]);
  if (!(hour <= 24 && minute <= 59)) return none;
  const guessed = !match[1] && hour >= 1 && hour <= 6;
  if (MORNING.includes(match[1]) || (match[1] === '밤' && hour === 12)) hour %= 12;
  else if ((match[1] || guessed) && hour < 12) hour += 12;
  if (hour === 24) hour = 0;
  return { time: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`, guessed };
}

export function readAmount(reader) {
  const run = '([\\d일이삼사오육륙칠팔구십백천만](?:[\\d,일이삼사오육륙칠팔구십백천만\\s]*[\\d일이삼사오육륙칠팔구십백천만])?)';
  // "원"이 없으면 만 단위로 말한 것만 금액으로 본다.
  const match = reader.take(`${START}${run}\\s*원`) ?? reader.take(`${START}(?=[\\d,\\s일이삼사오육륙칠팔구십백천]*[\\d일이삼사오육륙칠팔구십백천]\\s*만)${run}(?![가-힣])`);
  if (!match || /\d\s+\d/.test(match[1])) return null;
  const amount = readNumber(match[1]);
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

const ENDING = /(?:이에요|예요|입니다|이요|요)?[.!?\s]*$/;
const EACH_DIGIT = { ...DIGITS, 영: 0, 공: 0 };
const UNIT = `(?:${NUMBER_UNITS.join('|')})`;
const BEFORE_NUMBER = new RegExp(`^(?:${AROUND_NUMBER.join('|')})\\s+`);
const AFTER_NUMBER = new RegExp(`\\s*(?:${AROUND_NUMBER.join('|')})$`);

/** 하나씩 읽은 숫자("사 구 이 공")를 이어 붙인다. 아니면 null. */
function readEachDigit(text) {
  const letters = text.replace(/ /g, '');
  if (/^\d(?: \d)+$/.test(text)) return letters;
  return letters.length > 1 && [...letters].every((letter) => letter in EACH_DIGIT) ? [...letters].map((letter) => EACH_DIGIT[letter]).join('') : null;
}

/**
 * 숫자 칸에 넣을 글자. "백이십팔", "만 이천 원", "칠 점 일"을 읽는다. 숫자 하나가 아니면 null이다.
 * isDecimal이면 소수점을 받고, isDays이면 "삼십일"을 30일로 본다.
 */
function readNumberIn(text, { isDecimal = false, isDays = false } = {}) {
  let said = tidy(text).replace(BEFORE_NUMBER, '');
  // "육십이요"는 62인지 60인지 알 수 없다.
  if (/[십백천만]\s*이(?:요|에요)[.!?\s]*$/.test(said)) return null;
  said = said.replace(ENDING, '').replace(AFTER_NUMBER, '').replace(/(?<=\d),(?=\d{3})/g, '').replace(/(?<=\d)\s*일$/, '');
  if (isDays) said = said.replace(/(?<=[십백])\s*일$/, '');
  // "팔십일"의 일은 단위가 아니라 숫자이므로 단위 없이 먼저 읽는다.
  return readSaidNumber(said, isDecimal) ?? readSaidNumber(said.replace(new RegExp(`\\s*${UNIT}$`), ''), isDecimal);
}

function readSaidNumber(said, isDecimal) {
  const [, whole, part] = said.match(/^([^.점]+?)(?:\s*(?:\.|점)\s*([\d영공일이삼사오육륙칠팔구 ]+))?$/) ?? [];
  if (whole === undefined || (part !== undefined && !isDecimal)) return null;
  const digits = readEachDigit(whole);
  const head = digits ?? (/^[영공]$/.test(whole) ? 0 : readNumber(whole));
  if (/\d\s+\d/.test(whole) && digits === null) return null;
  if (digits === null && !Number.isSafeInteger(head)) return null;
  return part === undefined ? String(head) : `${head}.${[...part.replace(/\s/g, '')].map((letter) => EACH_DIGIT[letter] ?? letter).join('')}`;
}

/** 전화번호 칸에 넣을 글자. 숫자가 아닌 말이 섞이면 null이다. */
function readPhoneIn(text) {
  const digits = [...tidy(text).replace(ENDING, '').replace(/[\s\-.에]/g, '')].map((letter) => EACH_DIGIT[letter] ?? letter).join('');
  return /^\d{4,}$/.test(digits) ? digits : null;
}

/**
 * 칸 하나에 말한 것을 그 칸에 넣을 값으로 바꾼다. { value, guessed }이고 찾지 못하면 null이다.
 * kind는 'number', 'decimal', 'phone', 'date', 'time', 'search', 'text'이다. 새로운 칸의 종류는 여기에 더한다.
 * isPast이면 연도나 달을 말하지 않은 날짜를 지난날로, isDays이면 "삼십일"을 30으로 본다. guessed는 오전인지 말하지 않아 오후로 본 시간이다.
 */
export function readField(kind, text, { today, isPast = false, isDays = false } = {}) {
  const found = (value, guessed = false) => (value === null || value === '' ? null : { value, guessed });
  switch (kind) {
    case 'number': return found(readNumberIn(text, { isDays }));
    case 'decimal': return found(readNumberIn(text, { isDecimal: true }));
    case 'phone': return found(readPhoneIn(text));
    case 'date': return found(readDate(createReader(tidy(text)), today, isPast).date);
    case 'time': {
      const { time, guessed } = readTime(createReader(tidy(text)));
      return found(time, guessed);
    }
    case 'search': return found(tidy(text).replace(new RegExp(`[\\s,.]*(?:${SEARCHING.join('|')})[.!?\\s]*$`), '').replace(/[.!?]+$/, '').trim());
    default: return found(text.trim()); // 글을 적는 칸은 들은 그대로 둔다.
  }
}
