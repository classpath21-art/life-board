// 진료 때 물어볼 것 화면과, 방문 카드와 병원 관리에서 그 화면을 여는 버튼. 앱은 질문을 권하거나 들은 말을 풀이하지 않는다.

import { findEntry } from '../rules/catalog.js';
import { todayLocal } from '../rules/dates.js';
import { clinicQuestions, nextVisit, pastAdvice } from '../rules/questions.js';
import { button, h } from './dom.js';
import { createField, textInput } from './field.js';
import { foldDetails } from './fold.js';
import { formatFullDate, formatRelative, formatTime } from './format.js';
import { backTo, pageHead } from './heading.js';
import { icon } from './icon.js';
import { storageProblem } from './problem.js';
import { goTo } from './row.js';

function questionsLabel(questions) {
  const left = questions.filter(({ asked }) => !asked).length;
  if (left > 0) return `물어볼 것 ${left}개`;
  return questions.length > 0 ? '물어볼 것 모두 물어봤어요' : '물어볼 것 적기';
}

/** name은 읽어 주는 이름에 쓸 병원 이름이다. 숨긴 병원이면 "병원 방문 (이름 숨김)"처럼 넘긴다. */
export function questionsButton(data, clinicId, name, actions) {
  const label = questionsLabel(clinicQuestions(data, clinicId));
  const element = goTo(label, () => actions.questions(clinicId));
  element.classList.add('card-more');
  element.setAttribute('aria-label', `${name} ${label}`);
  return element;
}

const PLACES = { board: '현황판', clinics: '병원 관리' };

export function createQuestionsPage({ load, actions }, { clinicId, from }) {
  const clinic = load().data?.clinics && findEntry(load().data.clinics, clinicId);
  if (!clinic) return null;
  const about = h('p', { class: 'hint' });
  const results = h('div');
  const past = h('div');
  const field = createField('question-text', '새로 적기', textInput({ maxlength: '200' }), 'note');
  const form = h('form', { novalidate: true, onsubmit: (event) => {
    event.preventDefault();
    const result = actions.addQuestion(clinicId, field.control.value);
    field.setError(result.ok ? null : result.error.message);
    if (result.ok) field.control.value = '';
    refresh();
    field.control.focus();
  } }, field.element, h('div', { class: 'form-actions' }, h('button', { type: 'submit', class: 'primary wide' }, '추가')));
  const element = h('div', { class: 'narrow questions' },
    backTo(PLACES[from], actions[from]),
    pageHead(['hospital', 'visit'], '진료 때 물어볼 것', about),
    results, form,
    h('p', { class: 'hint' }, '묻지 못한 것은 이 병원의 다음 방문에 다시 나옵니다. 방문을 기록하면 물어본 것은 목록에서 빠집니다.'),
    past);

  function questionRow({ id, text, asked }) {
    return h('li', {},
      h('button', { type: 'button', class: 'question', role: 'checkbox', 'aria-checked': String(asked), id: `question-${id}`, onclick: () => {
        actions.setAsked(id, !asked);
        refresh();
        document.getElementById(`question-${id}`)?.focus();
      } },
      h('span', { class: 'question-box' }, asked ? icon('check') : null),
      h('span', { class: 'question-text' }, h('span', {}, text), asked ? h('span', { class: 'question-done' }, '물어봤어요') : null)),
      button('지우기', () => actions.removeQuestion(id), { 'aria-label': `${text} 지우기` }));
  }

  const adviceText = ({ date, advice }) => [h('p', { class: 'group-label' }, formatFullDate(date)), h('p', { class: 'advice' }, advice)];

  function refresh() {
    const result = load();
    form.hidden = !result.ok;
    if (!result.ok) {
      results.replaceChildren(storageProblem(result, actions));
      past.replaceChildren();
      return;
    }
    const today = todayLocal();
    const visit = nextVisit(result.data, clinicId);
    about.textContent = [clinic.name, visit ? `${formatFullDate(visit.dueDate)}${visit.time ? ` ${formatTime(visit.time)}` : ''} · ${formatRelative(visit.dueDate, today)}` : '다음 방문 없음'].join(' · ');
    const questions = clinicQuestions(result.data, clinicId);
    results.replaceChildren(questions.length > 0
      ? h('ul', { class: 'sheet question-list' }, questions.map(questionRow))
      : h('p', { class: 'none' }, '적어 둔 것이 없습니다. 생각날 때 하나씩 적어 두세요.'));
    const [latest, ...older] = pastAdvice(result.data, clinicId);
    past.replaceChildren(...(latest ? [h('section', { class: 'group' },
      h('h2', { class: 'section-title' }, '지난번에 들은 말'),
      h('div', { class: 'sheet' }, h('div', { class: 'sheet-body' }, adviceText(latest),
        older.length > 0 ? foldDetails(`그 앞에 들은 말 ${older.length}개`, older.map(adviceText)) : null)))] : []));
  }

  return { element, refresh };
}
