// 병원 정보: 입력 검사, 추가·수정·삭제와 방문일.

import { parseAliases, withAliases } from './aliases.js';
import { createCatalog } from './catalog.js';

/** 방문과 약의 수. */
export function countUsage(items) {
  const visits = items.filter((item) => item.type === 'visit').length;
  return { visits, medicines: items.length - visits };
}

const catalog = withAliases(createCatalog({
  list: 'clinics', ref: 'clinicId', label: '병원',
  describeUsage(items) {
    const { visits, medicines } = countUsage(items);
    return `방문 ${visits}건, 약 ${medicines}건`;
  },
}));

/** 병원을 지우면 그 병원에서 물어볼 것도 지우고, 되돌리면 함께 되돌린다. */
export const clinicCatalog = {
  ...catalog,
  remove(data, id) {
    const result = catalog.remove(data, id);
    if (!result.ok) return result;
    return {
      ...result,
      data: { ...result.data, questions: data.questions.filter((question) => question.clinicId !== id) },
      questions: data.questions.filter((question) => question.clinicId === id),
    };
  },
  restore(data, removal) {
    const result = catalog.restore(data, removal);
    return result.ok ? { ...result, data: { ...result.data, questions: [...data.questions, ...removal.questions] } } : result;
  },
};

/** 숫자만 쓴 국내 번호에 하이픈을 넣는다. 다른 모양이면 쓴 그대로 둔다. */
export function formatPhone(text) {
  if (!/^\d+$/.test(text)) return text;
  const shapes = [
    [/^(1\d{3})(\d{4})$/, '$1-$2'],
    [/^(02)(\d{3,4})(\d{4})$/, '$1-$2-$3'],
    [/^(050\d)(\d{3,4})(\d{4})$/, '$1-$2-$3'],
    [/^(0\d{2})(\d{3,4})(\d{4})$/, '$1-$2-$3'],
  ];
  const shape = shapes.find(([pattern]) => pattern.test(text));
  return shape ? text.replace(...shape) : text;
}

/** 숫자와 하이픈 같은 전화번호의 글자로만 되어 있으면 true. */
export const isPhone = (text) => /^\+?[\d\s()-]+$/.test(text) && /\d/.test(text);

/** 성공: { ok: true, fields }, 실패: { ok: false, errors: { 칸 이름: 쉬운 설명 } } */
export function parseClinicForm(values) {
  const errors = {};
  const name = values.name.trim();
  const phone = values.phone.trim();
  const aliases = parseAliases(values.aliases, name);
  if (!name) errors.name = '병원 이름을 입력해 주세요.';
  if (aliases.error) errors.aliases = aliases.error;
  if (phone && !isPhone(phone)) {
    errors.phone = '전화번호는 숫자와 하이픈(-)으로 입력해 주세요.';
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    fields: {
      name, aliases: aliases.value, phone: phone ? formatPhone(phone) : null, address: values.address.trim() || null,
      memo: values.memo, sensitive: values.sensitive,
    },
  };
}

// 예정일보다 먼저 완료했으면 그날 다녀온 것으로 본다.
export function visitDate(visit) {
  return visit.completedAt !== null && visit.completedAt < visit.dueDate ? visit.completedAt : visit.dueDate;
}

/** 오늘까지의 가장 최근 방문일. 앞으로의 예정은 세지 않는다. 없으면 null. */
export function latestVisitDate(items, clinicId, today) {
  const dates = items
    .filter((item) => item.type === 'visit' && item.clinicId === clinicId)
    .map(visitDate)
    .filter((date) => date <= today);
  return dates.length > 0 ? dates.reduce((a, b) => (a > b ? a : b)) : null;
}
