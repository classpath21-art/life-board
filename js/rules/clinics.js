// 병원 정보: 입력 검사, 추가, 수정, 삭제와 일정에서 쓰는 이름과 방문일.

import { newId } from './items.js';

const failure = (code, message) => ({ ok: false, error: { code, message } });
const sameName = (a, b) => a.normalize('NFC') === b.normalize('NFC');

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

/** 성공: { ok: true, fields }, 실패: { ok: false, errors: { 칸 이름: 쉬운 설명 } } */
export function parseClinicForm(values) {
  const errors = {};
  const name = values.name.trim();
  const phone = values.phone.trim();
  if (!name) errors.name = '병원 이름을 입력해 주세요.';
  if (phone && !(/^\+?[\d\s()-]+$/.test(phone) && /\d/.test(phone))) {
    errors.phone = '전화번호는 숫자와 하이픈(-)으로 입력해 주세요.';
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    fields: {
      name, phone: phone ? formatPhone(phone) : null, address: values.address.trim() || null,
      memo: values.memo, sensitive: values.sensitive,
    },
  };
}

export function findClinic(clinics, id) {
  return clinics.find((clinic) => clinic.id === id) ?? null;
}

function duplicate(data, name, exceptId = null) {
  return data.clinics.some((clinic) => clinic.id !== exceptId && sameName(clinic.name, name))
    ? failure('duplicate-clinic', '같은 이름의 병원이 이미 있습니다.')
    : null;
}

export function addClinic(data, fields, id = newId()) {
  const clinic = { id, ...fields };
  return duplicate(data, fields.name) ?? { ok: true, clinic, data: { ...data, clinics: [...data.clinics, clinic] } };
}

export function updateClinic(data, id, fields) {
  if (!findClinic(data.clinics, id)) return failure('not-found', '병원을 찾을 수 없습니다.');
  return duplicate(data, fields.name, id) ?? {
    ok: true,
    data: { ...data, clinics: data.clinics.map((clinic) => (clinic.id === id ? { id, ...fields } : clinic)) },
  };
}

/** 이 병원을 쓰는 방문과 약의 수. 완료 이력도 센다. */
export function clinicUsage(items, id) {
  const used = items.filter((item) => item.clinicId === id);
  const visits = used.filter((item) => item.type === 'visit').length;
  return { visits, medicines: used.length - visits };
}

/** 쓰는 일정이 있으면 지우지 않는다. */
export function removeClinic(data, id) {
  const index = data.clinics.findIndex((clinic) => clinic.id === id);
  if (index < 0) return failure('not-found', '병원을 찾을 수 없습니다.');
  const { visits, medicines } = clinicUsage(data.items, id);
  if (visits + medicines > 0) {
    return failure('clinic-in-use', `이 병원을 쓰는 방문 ${visits}건, 약 ${medicines}건이 있어 삭제할 수 없습니다. 완료 이력도 포함합니다.`);
  }
  return { ok: true, data: { ...data, clinics: data.clinics.toSpliced(index, 1) }, removed: data.clinics[index], index };
}

export function restoreClinic(data, clinic, index) {
  return duplicate(data, clinic.name) ?? { ok: true, data: { ...data, clinics: data.clinics.toSpliced(index, 0, clinic) } };
}

/** 일정이나 그 병원 중 하나라도 이름 숨기기이면 true. */
export function isHidden(item, clinics) {
  return item.sensitive || (findClinic(clinics, item.clinicId)?.sensitive ?? false);
}

/** 카드의 제목. 방문은 병원 이름이다. */
export function itemTitle(item, clinics) {
  return item.type === 'visit' ? findClinic(clinics, item.clinicId)?.name ?? '' : item.title;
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
