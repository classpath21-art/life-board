// 생활 일정의 화면: 모두, 병원·약·납부, 생활 가운데 골라 보기, 등록할 때 종류 고르기, 생활 종류 관리.

import { aliasText } from '../rules/aliases.js';
import { findEntry } from '../rules/catalog.js';
import { LIFE_GROUPS } from '../rules/items.js';
import { parseLifeKind } from '../rules/life.js';
import { createAliasField } from './alias-field.js';
import { createCatalogList } from './catalog.js';
import { button, h } from './dom.js';
import { createEntryForm } from './entry-form.js';
import { createField, textInput } from './field.js';
import { kindBadge } from './kind.js';
import { rowAction } from './row.js';

const GROUP_LABEL = { family: '가족·모임', home: '집', car: '자동차', other: '그 밖' };
export const SCOPE_LABEL = { all: '모두', care: '병원·약·납부', life: '생활' };

/** 현황판, 일정 목록, 흐름이 함께 쓰는 고르는 버튼. 생활 일정이 있을 때만 둔다. onPick(scope)이 화면을 다시 그린다. */
export const scopeChoices = (scope, onPick) => h('div', { class: 'choices scope', role: 'group', 'aria-label': '볼 일정' },
  Object.entries(SCOPE_LABEL).map(([value, label]) => button(label, () => {
    onPick(value);
    document.querySelector('.scope [aria-pressed="true"]')?.focus();
  }, { 'aria-pressed': String(value === scope) })));

const groupsOf = (kinds) => LIFE_GROUPS.map((group) => [GROUP_LABEL[group], kinds.filter((kind) => kind.group === group)]).filter(([, members]) => members.length > 0);

/** 등록 화면의 고르는 목록을 채운다. */
export function fillLifeKinds(select, kinds) {
  const picked = select.value;
  select.replaceChildren(h('option', { value: '' }, '골라 주세요'),
    ...groupsOf(kinds).map(([label, members]) => h('optgroup', { label }, members.map(({ id, name }) => h('option', { value: id }, name)))));
  select.value = findEntry(kinds, picked) ? picked : '';
}

/** 아직 고르지 않았을 때 한눈에 보고 누르는 종류의 버튼들. 화면이 길어지지 않게 묶음의 제목 없이 묶음 차례로 놓는다. 고르면 목록 칸으로 접힌다. */
export const kindButtons = (kinds, onPick) => h('div', { class: 'recent-items', role: 'group', 'aria-label': '생활의 종류' },
  groupsOf(kinds).flatMap(([, members]) => members.map(({ id, name }) => button(name, () => onPick(id)))));

/** loadKinds()는 지금의 종류들이다. 뜻이 비슷한 종류가 있으면 한 번 알리고, 같은 이름으로 다시 누르면 만든다. */
export function createLifeKindForm({ loadKinds, ...options }) {
  let confirmed = null;
  const fields = {
    group: createField('life-kind-group', '묶음', h('select', {}, h('option', { value: '' }, '묶음을 골라 주세요'),
      LIFE_GROUPS.map((group) => h('option', { value: group }, GROUP_LABEL[group]))), 'list'),
    name: createField('life-kind-name', '종류 이름', textInput(), 'calendar'),
    aliases: createAliasField('life-kind-aliases', '책 돌려주기, 도서 반납'),
  };
  fields.name.element.append(h('p', { class: 'hint' }, '예: 여행, 화분 물 주기. 누구의 일인지는 등록할 때 따로 적습니다.'));
  return createEntryForm({
    ...options, previous: options.previous && { ...options.previous, aliases: aliasText(options.previous) }, fields, addLabel: '종류 추가',
    parse(values) {
      const parsed = parseLifeKind(values, loadKinds(), options.previous?.id ?? null, confirmed);
      confirmed = parsed.isSimilar ? values.name.trim() : confirmed;
      return parsed;
    },
  });
}

export function createLifeKindList(context) {
  const { actions } = context;
  return createCatalogList({
    ...context, list: 'lifeKinds', label: '생활 종류', onAdd: actions.addLifeKind,
    top: () => h('p', { class: 'hint life-note' }, '이름을 고치면 등록해 둔 일정에도 모두 바뀝니다.'),
    render: (data) => groupsOf(data.lifeKinds).map(([label, members]) => h('section', { class: 'group' }, h('h2', { class: 'section-title' }, label),
      h('div', { class: 'sheet' }, members.map((kind) => {
        const count = data.items.filter(({ lifeKindId }) => lifeKindId === kind.id).length;
        return button([kindBadge('life'), h('span', { class: 'row-text' }, h('strong', {}, kind.name), h('span', { class: 'row-note' }, count > 0 ? `일정 ${count}건` : '쓰지 않음')), rowAction('수정')],
          () => actions.editLifeKind(kind.id), { class: 'row' });
      })))),
  });
}
