// 납부 대상 관리와 납부 종류 관리 화면. 둘 다 분류로 묶어 보여준다.

import { nextPayment, payKindOf } from '../rules/payees.js';
import { PAY_CATEGORIES } from '../rules/items.js';
import { aliasLine } from './alias-field.js';
import { createCatalogList } from './catalog.js';
import { button, h, labeled } from './dom.js';
import { CATEGORY_LABEL, METHOD_LABEL, formatAmount, formatDate, formatRepeat, formatShortDate } from './format.js';
import { iconBadge } from './icon.js';
import { kindBadge } from './kind.js';
import { rowAction } from './row.js';

const byName = (a, b) => a.name.localeCompare(b.name, 'ko');

/** 납부 대상이 무엇인지 보여주는 글. 등록 화면에서도 쓴다. */
export function payeeInfo(payee, data, today) {
  const kind = payKindOf(data, payee);
  const next = nextPayment(data.items, payee.id);
  return [
    h('p', {}, labeled('종류', kind ? `${CATEGORY_LABEL[kind.category]} › ${kind.name}` : '고르지 않음')),
    payee.organization ? h('p', {}, labeled('납부 기관', payee.organization)) : null,
    payee.method ? h('p', {}, labeled('내는 방법', METHOD_LABEL[payee.method])) : null,
    h('p', {}, labeled('다음 납부', next
      ? [formatDate(next.dueDate, today), next.repeat ? formatRepeat(next.repeat) : null].filter(Boolean).join(' · ') : '없음')),
    next ? h('p', {}, labeled('금액', formatAmount(next, payee))) : null,
    payee.endDate ? h('p', {}, labeled('납입 만기', formatDate(payee.endDate, today))) : null,
  ];
}

function payeeCard(payee, data, today, actions) {
  const next = nextPayment(data.items, payee.id);
  const line = next ? labeled('다음 납부', formatShortDate(next.dueDate, today)) : '다음 납부 없음';
  return { badge: kindBadge('payment'), line, body: [
    payee.sensitive ? h('p', {}, '현황판에서 이름 숨김') : null,
    payeeInfo(payee, data, today),
    aliasLine(payee),
    payee.memo ? h('p', { class: 'card-memo' }, payee.memo) : null,
    h('div', { class: 'entry-actions' },
      button('수정', () => actions.editPayee(payee.id), { 'aria-label': `${payee.name} 수정` }),
      button('지난 납부 넣기', () => actions.pastPayments(payee.id), { 'aria-label': `${payee.name} 지난 납부 넣기` })),
  ].flat() };
}

function group(title, note, list) {
  return h('section', { class: 'group' }, h('h2', { class: 'section-title' }, title), note ? h('p', { class: 'hint group-note' }, note) : null, list);
}

export function createPayeeList(context) {
  const { actions } = context;
  return createCatalogList({
    ...context, list: 'payees', label: '납부 대상', card: payeeCard, onAdd: actions.addPayee,
    links: [['지출 보기', actions.payments], ['종류 관리', actions.payKinds]],
    render(data, today, sheet) {
      return [null, ...PAY_CATEGORIES].map((category) => {
        const payees = data.payees.filter((payee) => (payKindOf(data, payee)?.category ?? null) === category);
        if (payees.length === 0) return null;
        return group(`${category ? CATEGORY_LABEL[category] : '종류를 고르지 않은 납부'} ${payees.length}개`,
          category ? null : '수정을 눌러 종류를 골라 주세요. 종류별 합계를 낼 때 씁니다.',
          sheet(payees, 'h3'));
      });
    },
  });
}

export function createPayKindList(context) {
  const { actions } = context;
  return createCatalogList({
    ...context, list: 'payKinds', label: '납부 종류', onAdd: actions.addPayKind,
    back: ['납부 대상 관리', actions.payees],
    render(data) {
      return PAY_CATEGORIES.map((category) => {
        const kinds = data.payKinds.filter((kind) => kind.category === category).sort(byName);
        if (kinds.length === 0) return null;
        return group(CATEGORY_LABEL[category], null, h('div', { class: 'sheet' }, kinds.map((kind) => {
          const count = data.payees.filter((payee) => payee.kindId === kind.id).length;
          return button([iconBadge('card', 'payment'),
            h('span', { class: 'row-text' }, h('strong', {}, kind.name), h('span', { class: 'row-note' }, count > 0 ? `납부 대상 ${count}개` : '쓰지 않음')),
            rowAction('수정')], () => actions.editPayKind(kind.id), { class: 'row' });
        })));
      });
    },
  });
}
