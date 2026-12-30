// 진료 때 물어볼 것과 들은 말. 물어볼 것은 방문이 아니라 병원에 붙어, 묻지 못한 것이 다음 방문까지 남는다.

import { visitDate } from './clinics.js';
import { newId } from './items.js';

const failure = (code, message) => ({ ok: false, error: { code, message } });
const notFound = () => failure('not-found', '물어볼 것을 찾을 수 없습니다.');

export const clinicQuestions = (data, clinicId) => data.questions.filter((question) => question.clinicId === clinicId);

export function addQuestion(data, clinicId, text, id = newId()) {
  const trimmed = text.trim();
  if (!trimmed) return failure('empty', '물어볼 것을 적어 주세요.');
  return { ok: true, data: { ...data, questions: [...data.questions, { id, clinicId, text: trimmed, asked: false }] } };
}

export function setAsked(data, id, asked) {
  if (!data.questions.some((question) => question.id === id)) return notFound();
  return { ok: true, data: { ...data, questions: data.questions.map((question) => (question.id === id ? { ...question, asked } : question)) } };
}

export function removeQuestion(data, id) {
  const index = data.questions.findIndex((question) => question.id === id);
  if (index < 0) return notFound();
  return { ok: true, data: { ...data, questions: data.questions.toSpliced(index, 1) }, removed: data.questions[index], index };
}

/** 지운 것을 돌려놓는다. 이미 있거나 그 사이에 병원이 없어졌으면 넣지 않는다. */
export function restoreQuestion(data, { removed, index }) {
  if (data.questions.some(({ id }) => id === removed.id) || !data.clinics.some(({ id }) => id === removed.clinicId)) return { ok: true, changed: false, data };
  return { ok: true, data: { ...data, questions: data.questions.toSpliced(index, 0, removed) } };
}

/** 방문을 기록하면 그 병원의 물어본 것을 뺀다. taken은 되돌릴 때 restoreQuestion에 앞에서부터 넘길 것이다. */
export function takeAsked(data, clinicId) {
  const taken = data.questions.flatMap((question, index) => (question.clinicId === clinicId && question.asked ? [{ removed: question, index }] : []));
  return { data: { ...data, questions: data.questions.filter((question) => !taken.some(({ removed }) => removed === question)) }, taken };
}

/** 그 병원에서 들은 말을 적은 방문. 가장 최근 것이 앞이다. */
export function pastAdvice(data, clinicId) {
  return data.items
    .filter((item) => item.type === 'visit' && item.clinicId === clinicId && item.completedAt !== null && item.advice.trim() !== '')
    .map((item) => ({ id: item.id, date: visitDate(item), advice: item.advice }))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

/** 그 병원의 끝나지 않은 방문 가운데 가장 이른 것. 없으면 null이다. */
export function nextVisit(data, clinicId) {
  return data.items.filter((item) => item.type === 'visit' && item.clinicId === clinicId && item.completedAt === null)
    .toSorted((a, b) => (a.dueDate < b.dueDate ? -1 : 1))[0] ?? null;
}
