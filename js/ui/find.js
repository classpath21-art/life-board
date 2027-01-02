// 전체 화면 맨 위의 기능 찾기. 적으면 전체의 묶음 대신 찾은 기능과 사용 방법의 답을 보여준다.

import { todayLocal } from '../rules/dates.js';
import { findFeatures } from '../rules/find.js';
import { h } from './dom.js';
import { helpQuestions } from './help.js';
import { appBadge } from './heading.js';
import { icon } from './icon.js';
import { goTo, row } from './row.js';

/** 기능마다 [그림, 색, 여는 방법]. 이름과 있는 곳은 js/rules/find.js에 있다. */
export const FEATURE_VIEWS = {
  addVisit: ['add', 'visit', (actions) => actions.start('visit')],
  addMedicine: ['add', 'medicine', (actions) => actions.start('medicine')],
  addPayment: ['add', 'payment', (actions) => actions.start('payment')],
  addLife: ['add', 'life', (actions) => actions.start('life')],
  speak: ['mic', 'evening', (actions) => actions.add()],
  bill: ['note', 'payment', (actions) => actions.start('payment')],
  board: ['board', 'medicine', (actions) => actions.board()],
  list: ['calendar', 'visit', (actions) => actions.list()],
  flow: ['flow', 'visit', (actions) => actions.openFlow()],
  payments: ['wallet', 'payment', (actions) => actions.payments()],
  paymentsYear: ['wallet', 'payment', (actions) => actions.openTotals('payments', { isYear: true })],
  pensions: ['bank', 'pension', (actions) => actions.pensions()],
  meter: ['card', 'payment', (actions) => actions.meter('gas')],
  notes: ['note', 'evening', (actions) => actions.notes()],
  outings: ['camera', 'evening', (actions) => actions.outings()],
  claims: ['card', 'payment', (actions) => actions.claims()],
  medicalYear: ['hospital', 'visit', (actions) => actions.medicalYear(todayLocal().slice(0, 4))],
  clinics: ['hospital', 'visit', (actions) => actions.clinics()],
  medicines: ['pill', 'medicine', (actions) => actions.medicines()],
  hospital: ['hospital', 'visit', (actions) => actions.hospital()],
  measures: ['heart', 'visit', (actions) => actions.measures('pressure')],
  labs: ['heart', 'visit', (actions) => actions.measures('lab')],
  doseTimes: ['clock', 'noon', (actions) => actions.doseTimes()],
  doses: ['calendar', 'bedtime', (actions) => actions.doses()],
  payees: ['card', 'payment', (actions) => actions.payees()],
  lifeKinds: ['calendar', 'life', (actions) => actions.lifeKinds()],
  payKinds: ['card', 'payment', (actions) => actions.payKinds()],
  pensionList: ['bank', 'pension', (actions) => actions.pensionList()],
  calories: ['food', 'noon', (actions) => actions.calories()],
  backup: ['save', 'medicine', (actions) => actions.backup()],
  backupLock: ['lock', 'medicine', (actions) => actions.backupLock()],
  backupCycle: ['repeat', 'medicine', (actions) => actions.backupCycle()],
  theme: ['noon', 'morning', (actions) => actions.theme()],
  letters: ['letters', 'evening', (actions) => actions.letters()],
  sun: ['morning', 'noon', (actions) => actions.sun()],
  favorites: ['star', 'medicine', (actions) => actions.favorites()],
  folds: ['folds', 'visit', (actions) => actions.folds()],
  voice: ['mic', 'evening', (actions) => actions.voice()],
  reading: ['speaker', 'noon', (actions) => actions.reading()],
  lock: ['lock', 'medicine', (actions) => actions.lock()],
  install: ['install', 'medicine', (actions) => actions.install()],
  help: ['help', 'morning', (actions) => actions.help()],
  guide: ['touch', 'visit', (actions) => actions.guide()],
  about: ['info', 'visit', (actions) => actions.about()],
  story: [null, null, (actions) => actions.story()],
  version: ['info', 'visit', (actions) => actions.version()],
};

/** onSearch(찾는 중인지)는 전체의 나머지를 감추거나 다시 보일 때 부른다. isShown(key)이 거짓인 기능은 넣지 않는다. */
export function createFind({ actions, onSearch, isShown }) {
  const questions = helpQuestions(actions);
  const input = h('input', { type: 'search', id: 'find', autocomplete: 'off', enterkeyhint: 'search', placeholder: '기능 찾기 (예: 글씨, 실비)', 'aria-label': '기능 찾기',
    oninput: refresh, onkeydown: (event) => { if (event.key === 'Enter') input.blur(); } }); // 키보드를 내려 결과가 보이게 한다.
  const results = h('div', { class: 'find-results', hidden: true });
  const status = h('p', { class: 'hint', role: 'status' });

  function refresh() {
    const query = input.value.trim();
    const found = findFeatures(query, questions);
    const isSearching = found !== null;
    onSearch(isSearching);
    results.hidden = !isSearching;
    if (!isSearching) {
      results.replaceChildren();
      return;
    }
    const features = found.features.filter(({ key }) => isShown(key));
    const group = (title, rows) => (rows.length > 0 ? h('section', { class: 'group' }, h('h2', { class: 'section-title' }, `${title} ${rows.length}개`), h('div', { class: 'sheet' }, rows)) : null);
    status.textContent = features.length + found.questions.length > 0 ? '' : '찾는 기능이 없습니다. 다른 말로 적어 보세요.';
    status.hidden = status.textContent === '';
    results.replaceChildren(...[status,
      group('기능', features.map(({ key, name, path }) => {
        const [picture, tone, open] = FEATURE_VIEWS[key];
        return row(picture ?? appBadge(), tone, name, path, () => open(actions));
      })),
      group('사용 방법', found.questions.map(({ question }) => row('help', 'morning', question, '답 보기', () => actions.openHelp(question)))),
      goTo(`일정에서 "${query}" 찾기`, () => actions.findItems(query)),
    ].filter(Boolean));
  }

  return {
    element: h('div', { class: 'find' }, h('div', { class: 'find-box' }, icon('search'), input), results),
    refresh,
    clear() {
      input.value = '';
      refresh();
    },
  };
}
