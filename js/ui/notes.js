// 일기·아이디어·나들이 화면: 짧게 적기, 달마다(나들이만 볼 때는 해마다) 넘겨 보기, 구분과 낱말로 골라 보기, 고치고 지우는 창.

import { addMonths, todayLocal } from '../rules/dates.js';
import { MAX_NOTE_LENGTH, MAX_PLACE_LENGTH } from '../rules/items.js';
import { findNotes, noteLength, noteMonths, parseNote } from '../rules/notes.js';
import { button, h } from './dom.js';
import { createChoiceField, createField, dateInput, textInput } from './field.js';
import { foldDetails } from './fold.js';
import { formatDate, formatMonth } from './format.js';
import { backTo, pageHead } from './heading.js';
import { icon } from './icon.js';
import { askForm } from './measure-form.js';
import { createOutingPhoto, outingThumb } from './outing.js';
import { storageProblem } from './problem.js';
import { rowAction } from './row.js';

const KIND_LABEL = { diary: '일기', idea: '아이디어', outing: '나들이' };
const isOuting = (kind) => kind === 'outing';
const SHOWN = 7; // 쌓이기만 하므로 최근 것만 먼저 보여준다. 나머지는 접고, 찾은 것은 모두 보여준다.
const FEW = 5; // 이보다 많아야 찾기 칸을 둔다.

// 하나만 고르는 버튼 묶음. get()으로 지금 고른 것을 읽는다.
function choices(label, options, get, onPick) {
  const buttons = options.map(([value, text]) => button(text, () => { onPick(value); mark(); }));
  const mark = () => buttons.forEach((element, index) => element.setAttribute('aria-pressed', String(options[index][0] === get())));
  mark();
  return h('div', { class: 'choices', role: 'group', 'aria-label': label }, buttons);
}

/** 글자 수를 세어 보여주는 글 칸. before()는 글자 수의 앞에 둘 글이다. */
function createTextField(id, label, before = () => '') {
  const field = createField(id, label, h('textarea', { rows: '2', class: 'short', placeholder: '짧게 적어 두세요' }), 'note');
  const count = h('p', { class: 'hint' });
  const update = () => { count.textContent = `${before()}${noteLength(field.control.value)}/${MAX_NOTE_LENGTH}자`; };
  field.control.addEventListener('input', update);
  field.element.append(count);
  update();
  return { ...field, update };
}

/** 나들이에만 쓰는 칸들. prefix는 칸의 id 앞에 붙인다. */
function outingFields(prefix, photos) {
  return {
    place: createField(`${prefix}-place`, '간 곳', textInput({ maxlength: String(MAX_PLACE_LENGTH) }), 'pin'),
    date: createField(`${prefix}-date`, '날짜', dateInput(), 'calendar'),
    photoId: createOutingPhoto(photos),
  };
}

/** seen은 앞에서 보던 { shown, month, year }이고 없으면 처음이다. */
export function createNotesPage({ load, photos, actions }, seen) {
  let { shown = 'all', month = null, year = null } = seen ?? {}; // 넘겨 보는 달과 해. null이면 적은 것이 있는 마지막 때이다.
  let kind = isOuting(shown) ? 'outing' : 'diary';
  const keep = () => actions.keepNotes({ shown, month, year });
  const text = createTextField('note-text', '새로 적기', () => (isOuting(kind) ? '' : `${formatDate(todayLocal(), todayLocal())} · `));
  const outing = outingFields('outing', photos);
  let usualDate = todayLocal();
  outing.date.control.value = usualDate;
  const before = h('div', {}, outing.place.element, outing.date.element);
  const draft = h('div', {}, before, text.element, outing.photoId.element);
  const showKind = () => {
    before.hidden = outing.photoId.element.hidden = !isOuting(kind);
    text.label.textContent = isOuting(kind) ? '느낀 점 (선택)' : '새로 적기';
    text.update();
  };
  const form = h('form', { class: 'sheet', novalidate: true, onsubmit: (event) => {
    event.preventDefault();
    const fields = isOuting(kind) ? { ...outing, text } : { text };
    const values = Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, field.control.value]));
    const parsed = parseNote({ kind, date: todayLocal(), ...values }, todayLocal());
    for (const [name, field] of Object.entries(fields)) field.setError(parsed.ok ? null : parsed.errors[name]);
    if (!parsed.ok) {
      Object.entries(fields).find(([name]) => parsed.errors[name])[1].control.focus();
      return;
    }
    // 저장하지 못하면 쓰던 글을 남긴다.
    if (!actions.addNote(parsed.fields)) return;
    month = isOuting(kind) ? parsed.fields.date.slice(0, 7) : null;
    year = null;
    if (isOuting(kind)) year = parsed.fields.date.slice(0, 4);
    text.control.value = outing.place.control.value = '';
    outing.date.control.value = usualDate = todayLocal();
    outing.photoId.clear();
    text.update();
    if (shown !== 'all') shown = kind;
    keep();
    drawFilter();
    refresh();
  } }, h('div', { class: 'sheet-body' },
    choices('적을 것', Object.entries(KIND_LABEL), () => kind, (value) => { kind = value; showKind(); }),
    draft, h('div', { class: 'form-actions' }, h('button', { type: 'submit', class: 'primary wide' }, '적기'))));

  const search = h('input', { type: 'search', id: 'note-search', autocomplete: 'off', placeholder: '적은 것에서 찾기', 'aria-label': '적은 것에서 찾기', oninput: () => refresh() });
  const filter = h('div');
  const drawFilter = () => filter.replaceChildren(choices('볼 것', [['all', '모두'], ...Object.entries(KIND_LABEL)], () => shown, (value) => { shown = value; keep(); refresh(); }));
  drawFilter();
  const title = h('h2', { class: 'section-title' });
  const finder = h('div', { class: 'find-box' }, icon('search'), search);
  const results = h('div');
  const steps = h('div', { class: 'month-steps' });
  const list = h('section', { class: 'group' }, title, filter, finder, steps, results);

  // 나들이는 한 달에 몇 번 없어 해마다 넘긴다.
  function drawSteps(now, { first, last }) {
    const isYear = isOuting(shown);
    const unit = isYear ? '해' : '달';
    const step = (direction, label, content) => button(content, () => {
      if (isYear) year = String(Number(now) + direction);
      else month = addMonths(`${now}-01`, direction).slice(0, 7);
      keep();
      refresh();
      steps.querySelector(`[aria-label="${label}"]:not(:disabled)`)?.focus();
    }, { 'aria-label': label, disabled: direction < 0 ? now <= first : now >= last });
    steps.replaceChildren(step(-1, `이전 ${unit}`, [icon('next', 'back'), '이전']), h('h3', { role: 'status' }, isYear ? `${Number(now)}년` : formatMonth(now)), step(1, `다음 ${unit}`, ['다음', icon('next')]));
  }
  const element = h('div', { class: 'narrow notes' }, backTo('전체', () => actions.settings()), pageHead(['note', 'evening'], '일기·아이디어·나들이'), form, list,
    h('p', { class: 'hint' }, '글은 백업 파일에, 사진은 사진 백업에 저장합니다. 휴대폰 안에서는 암호화하지 않으니, 남이 볼까 걱정되면 앱 잠금과 백업 파일 잠금을 켜 두세요.'));

  const outingRow = (note, today) => button([outingThumb(note, photos), h('span', { class: 'row-text' },
    h('span', {}, isOuting(shown) ? null : [h('span', { class: 'month-badge note-outing' }, KIND_LABEL.outing), ' '], h('strong', {}, note.place)),
    h('span', { class: 'row-note' }, formatDate(note.date, today)),
    note.text ? h('span', { class: 'note-text' }, note.text) : null)], () => actions.openOuting(note.id), { class: 'row outing-row' });

  const row = (note, today) => (isOuting(note.kind) ? outingRow(note, today) : button([h('span', { class: 'row-text' },
    h('span', {}, h('span', { class: `month-badge note-${note.kind}` }, KIND_LABEL[note.kind]), ' ', h('span', { class: 'row-note' }, formatDate(note.date, today))),
    h('span', { class: 'note-text' }, note.text)), rowAction('수정')], () => actions.openNote(note, (date) => { month = date.slice(0, 7); keep(); }), { class: 'row' }));

  function refresh() {
    const today = todayLocal();
    // 날이 바뀌었으면 적을 날도 바뀐다.
    if (outing.date.control.value === usualDate) outing.date.control.value = usualDate = today;
    outing.date.control.max = today;
    text.update();
    const result = load();
    form.hidden = !result.ok;
    list.hidden = result.ok && result.data.notes.length === 0;
    title.hidden = filter.hidden = !result.ok;
    finder.hidden = steps.hidden = true;
    if (!result.ok) {
      results.replaceChildren(storageProblem(result, actions));
      return;
    }
    const isFound = search.value.trim() !== '';
    finder.hidden = !isFound && result.data.notes.length <= FEW;
    const months = noteMonths(result.data.notes.filter((note) => !isOuting(shown) || isOuting(note.kind)), today);
    const range = isOuting(shown) ? Object.fromEntries(Object.entries(months).map(([name, value]) => [name, value.slice(0, 4)])) : months;
    const now = (isOuting(shown) ? year : month) ?? range.latest;
    steps.hidden = isFound; // 찾을 때는 모든 달에서 찾는다.
    drawSteps(now, range);
    const notes = findNotes(result.data.notes, { kind: shown, query: search.value, period: isFound ? null : now });
    title.textContent = isFound ? `찾은 것 ${notes.length}개` : `적은 것 ${notes.length}개`;
    const rows = notes.map((note) => row(note, today));
    results.replaceChildren(notes.length === 0 ? h('p', { class: 'none' }, isFound ? '찾는 말이 든 것이 없습니다.' : `이 ${isOuting(shown) ? '해' : '달'}에 적은 ${{ all: '것이', diary: '일기가', idea: '아이디어가', outing: '나들이가' }[shown]} 없습니다.`)
      : h('div', { class: 'sheet' }, isFound ? rows : rows.slice(0, SHOWN),
        !isFound && rows.length > SHOWN ? foldDetails(`그 앞의 ${rows.length - SHOWN}개`, ...rows.slice(SHOWN)) : null));
  }

  /** draft는 나갈 때 쓰던 내용이 있는지 볼 칸이다. 찾는 말과 고른 구분은 쓰던 내용이 아니다. */
  showKind();
  return { element, refresh, draft };
}

/** 적은 것을 고친다. note에 id가 없으면 새로 적는 나들이이다. 답은 'saved', 'delete', 그만두면 null이다. */
export function askNote(note, photos, onSave) {
  const isOut = isOuting(note.kind);
  // 나들이는 사진과 간 곳이 있어 일기나 아이디어로 바꾸지 않는다.
  const fields = isOut ? { ...outingFields('note', photos), text: createTextField('note-edit', '느낀 점 (선택)') } : {
    kind: createChoiceField('note-kind', '구분', Object.entries(KIND_LABEL).filter(([kind]) => !isOuting(kind)), 'list'),
    text: createTextField('note-edit', '내용'),
    date: createField('note-date', '날짜', dateInput(), 'calendar'),
  };
  for (const [name, field] of Object.entries(fields)) field.control.value = note[name];
  fields.text.update();
  return askForm(note.id === undefined ? '나들이 적기' : isOut ? '나들이 수정' : '적은 것 수정', note.id === undefined ? '적기' : '수정 저장', {
    fields, onSave, parse: () => parseNote({ kind: note.kind, itemId: note.itemId, ...Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, field.control.value])) }, todayLocal()),
    extra: (close) => (note.id === undefined ? null : button('삭제', () => close('delete'), { class: 'danger' })),
  }, ...(isOut ? [fields.place, fields.date, fields.text, fields.photoId] : [fields.kind, fields.text, fields.date]).map(({ element }) => element));
}
