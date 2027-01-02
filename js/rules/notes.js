// 일기·아이디어·나들이: 짧은 메모의 입력 검사와 추가·수정·삭제, 구분과 낱말로 고르기. 내용을 풀이하거나 점수를 매기지 않는다.

import { isValidDate } from './dates.js';
import { monthOf } from './payments.js';
import { MAX_NOTE_LENGTH, MAX_PLACE_LENGTH, NOTE_KINDS, newId } from './items.js';

const failure = (code, message) => ({ ok: false, error: { code, message } });
const notFound = () => failure('not-found', '적은 것을 찾을 수 없습니다.');
const withNotes = (data, notes) => ({ ok: true, data: { ...data, notes } });

/** 보이는 글자의 수. 그림글자도 하나로 센다. */
export const noteLength = (text) => [...text.trim()].length;

/** 간 곳(place)과 사진(photoId)은 나들이에만 쓰고, 나들이는 글을 비울 수 있다. */
export function parseNote({ kind, date, text, place = '', photoId = null }, today) {
  const errors = {};
  const isOuting = kind === 'outing';
  const length = noteLength(text);
  if (!NOTE_KINDS.includes(kind)) errors.kind = '일기, 아이디어, 나들이 가운데 골라 주세요.';
  if (isOuting && place.trim() === '') errors.place = '간 곳을 적어 주세요.';
  else if (isOuting && noteLength(place) > MAX_PLACE_LENGTH) errors.place = `${MAX_PLACE_LENGTH}자까지 적을 수 있습니다.`;
  if (length === 0 && !isOuting) errors.text = '내용을 적어 주세요.';
  else if (length > MAX_NOTE_LENGTH) errors.text = `${MAX_NOTE_LENGTH}자까지 적을 수 있습니다. ${length - MAX_NOTE_LENGTH}자를 줄여 주세요.`;
  if (!isValidDate(date)) errors.date = '날짜를 골라 주세요.';
  else if (date > today) errors.date = '앞으로 올 날은 적을 수 없습니다. 할 일은 생활 일정에 등록하세요.';
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, fields: { kind, date, text: text.trim(), place: isOuting ? place.trim() : null, photoId: isOuting ? photoId : null } };
}

export const addNote = (data, fields, id = newId()) => withNotes(data, [...data.notes, { id, ...fields }]);

export function updateNote(data, id, fields) {
  if (!data.notes.some((note) => note.id === id)) return notFound();
  return withNotes(data, data.notes.map((note) => (note.id === id ? { ...note, ...fields } : note)));
}

export const removeNote = (data, id) => (data.notes.some((note) => note.id === id) ? withNotes(data, data.notes.filter((note) => note.id !== id)) : notFound());

/** before는 바꾸기 전, after는 바꾼 뒤의 메모 모두이다. */
export function restoreNotes(data, before, after) {
  if (JSON.stringify(data.notes) !== JSON.stringify(after)) return failure('changed', '그 사이에 적은 것이 바뀌어 되돌리지 않았습니다.');
  return withNotes(data, before);
}

/** kind는 구분이나 'all'이다. 최근 날짜가 앞이고, 같은 날이면 나중에 적은 것이 앞이다. 띄어 쓴 낱말이 모두 든 것만 찾는다. period는 'YYYY-MM'이나 'YYYY'이고 null이면 모두이다. 나들이는 간 곳에서도 찾는다. */
export function findNotes(notes, { kind, query, period = null }) {
  const words = query.normalize('NFC').toLowerCase().split(/\s+/).filter(Boolean);
  return notes.filter((note) => (kind === 'all' || note.kind === kind) && (period === null || note.date.startsWith(period)))
    .filter(({ text, place }) => words.every((word) => `${place ?? ''} ${text}`.normalize('NFC').toLowerCase().includes(word)))
    .toReversed().sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
}

/** 넘겨 볼 수 있는 달의 처음과 끝. 끝은 이번 달이고, 적은 것이 없으면 처음도 이번 달이다. latest는 적은 것이 있는 마지막 달이다. */
export function noteMonths(notes, today) {
  const months = notes.map(({ date }) => monthOf(date)).sort();
  return { first: months[0] ?? monthOf(today), last: monthOf(today), latest: months.at(-1) ?? monthOf(today) };
}
