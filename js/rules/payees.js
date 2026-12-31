// 납부 대상과 납부 종류: 입력 검사, 추가·수정·삭제와 다음 납부.
// 금액, 납부기한, 내는 주기는 일정에만 둔다. 납부 대상을 고치면 그 대상의 다음 납부 하나만 바뀌고 지난 기록은 그대로다.

import { parseAliases, withAliases } from './aliases.js';
import { createCatalog, findEntry } from './catalog.js';
import { addItem, updateItem } from './changes.js';
import { isValidDate } from './dates.js';
import { parseForm } from './form.js';
import { createItem } from './items.js';

const catalog = withAliases(createCatalog({
  list: 'payees', ref: 'payeeId', label: '납부 대상', describeUsage: (items) => `납부 ${items.length}건`,
}));

const kindCatalog = createCatalog({
  list: 'payKinds', ref: 'kindId', label: '납부 종류', users: 'payees', describeUsage: (payees) => `납부 대상 ${payees.length}개`,
});
export const payKindCatalog = {
  ...kindCatalog,
  /** 계량기 지침을 적어 둔 종류도 지우지 않는다. */
  remove(data, id) {
    const count = data.meterReadings.filter(({ kindId }) => kindId === id).length;
    if (count > 0) return { ok: false, error: { code: 'in-use', message: `이 납부 종류에 적은 계량기 지침 ${count}건이 있어 삭제할 수 없습니다.` } };
    return kindCatalog.remove(data, id);
  },
};

/** 이 대상의 다음 납부. 반복하는 미완료 납부를 먼저 보고, 그중 납부기한이 가장 이른 것이다. 없으면 null. */
export function nextPayment(items, payeeId) {
  const pending = items.filter((item) => item.payeeId === payeeId && item.completedAt === null);
  const repeating = pending.filter((item) => item.repeat !== null);
  return (repeating.length > 0 ? repeating : pending)
    .reduce((first, item) => (first === null || item.dueDate < first.dueDate ? item : first), null);
}

// payment가 null이면 일정은 건드리지 않는다. 있으면 다음 납부를 고치거나 새로 만든다.
function savePayment(result, payeeId, payment) {
  if (!result.ok || !payment) return result;
  const fields = { type: 'payment', ...payment, payeeId };
  const next = nextPayment(result.data.items, payeeId);
  const saved = next
    ? updateItem(result.data, next.id, { ...fields, memo: next.memo, sensitive: next.sensitive })
    : addItem(result.data, createItem(fields));
  return saved.ok ? { ...result, data: saved.data } : saved;
}

/** fields의 payment는 { dueDate, amount, repeat } 또는 null이며, 납부 대상이 아니라 일정에 저장한다. */
export const payeeCatalog = {
  ...catalog,
  add(data, { payment = null, ...fields }, id) {
    const result = catalog.add(data, fields, id);
    return savePayment(result, result.entry?.id, payment);
  },
  update(data, id, { payment = null, ...fields }) {
    return savePayment(catalog.update(data, id, fields), id, payment);
  },
};

/**
 * 성공: { ok: true, fields }, 실패: { ok: false, errors: { 칸 이름: 쉬운 설명 } }
 * hasNext는 이미 다음 납부가 있는지이다. 다음 납부 칸이 없는 창에서는 dueDate가 undefined이다.
 */
export function parsePayeeForm(values, hasNext = false) {
  const errors = {};
  const name = values.name.trim();
  const aliases = parseAliases(values.aliases, name);
  if (!name) errors.name = '납부 이름을 입력해 주세요.';
  if (aliases.error) errors.aliases = aliases.error;
  if (!values.kindId) errors.kindId = '납부 종류를 골라 주세요. 목록에 없으면 새 종류를 추가해 주세요.';
  if (values.endDate && !isValidDate(values.endDate)) errors.endDate = '날짜를 확인해 주세요.';

  let payment = null;
  if (values.dueDate) {
    const parsed = parseForm({ ...values, type: 'payment', payeeId: '-', memo: '', sensitive: false });
    if (parsed.ok) {
      const { dueDate, amount, repeat } = parsed.fields;
      payment = { dueDate, amount, repeat };
      if (values.endDate && !errors.endDate && values.endDate < dueDate) errors.endDate = '납입 만기가 다음 납부기한보다 빠릅니다.';
    } else {
      Object.assign(errors, parsed.errors);
    }
  } else if (hasNext) {
    errors.dueDate = '다음 납부기한을 골라 주세요. 더 내지 않으면 일정에서 그 납부를 삭제해 주세요.';
  } else if (values.amount?.trim()) {
    errors.dueDate = '금액을 넣으려면 다음 납부기한도 골라 주세요.';
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    fields: {
      name, aliases: aliases.value, kindId: values.kindId, organization: values.organization.trim() || null, method: values.method || null,
      varies: values.varies === 'yes', endDate: values.endDate || null, memo: values.memo, sensitive: values.sensitive, payment,
    },
  };
}

export function parsePayKindForm(values) {
  const errors = {};
  const name = values.name.trim();
  if (!name) errors.name = '종류 이름을 입력해 주세요.';
  if (!values.category) errors.category = '분류를 골라 주세요.';
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, fields: { name, category: values.category } };
}

/** 납부 대상의 종류. 아직 고르지 않았으면 null. */
export function payKindOf(data, payee) {
  return findEntry(data.payKinds, payee?.kindId);
}
