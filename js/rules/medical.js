// 의료비: 다녀온 방문에 적은 진료비와 약값. 약값은 약마다 나누지 않고 그 방문의 처방 전체로 적는다.

import { findEntry } from './catalog.js';
import { receivedIn } from './claims.js';
import { visitDate } from './clinics.js';
import { COST_METHODS } from './items.js';
import { isHidden, itemTitle } from './names.js';

export const hasCost = (visit) => visit.treatmentCost !== null || visit.medicineCost !== null;
export const visitCost = (visit) => (visit.treatmentCost ?? 0) + (visit.medicineCost ?? 0);

/** 다녀온 방문을 최근 것부터 돌려준다. period는 'YYYY'나 'YYYY-MM'이고, 다녀온 날이 있는 때로 센다. */
export function visitedIn(items, period) {
  return items.filter((item) => item.type === 'visit' && item.completedAt !== null && visitDate(item).startsWith(period))
    .sort((a, b) => (visitDate(a) < visitDate(b) ? 1 : -1));
}

/**
 * 병원 하나에 다녀온 내역. from과 to는 'YYYY-MM'이고 둘 다 그 달을 포함하며, 비우면 끝이 없다. 금액을 적지 않은 방문도 넣는다.
 * { visits: 최근 것부터, total, treatment, medicine, missing: 금액을 적지 않은 수 }를 돌려준다.
 */
export function clinicLog(data, clinicId, { from = '', to = '' } = {}) {
  const visits = visitedIn(data.items, '').filter((visit) => {
    const month = visitDate(visit).slice(0, 7);
    return visit.clinicId === clinicId && (from === '' || month >= from) && (to === '' || month <= to);
  });
  return { ...byCost(visits), missing: visits.filter((visit) => !hasCost(visit)).length };
}

/** 금액을 적은 방문의 합계. */
export const medicalTotal = (visits) => visits.reduce((sum, visit) => sum + visitCost(visit), 0);

/**
 * 다녀온 방문 가운데 금액을 적은 것만 병원별로 묶어 많이 낸 순서로 돌려준다. 없으면 null.
 * { total, treatment, medicine, clinics: [{ clinic, total, visits }] }. 이름을 숨긴 방문은 clinic이 null인 하나로 모은다.
 */
export function medicalByClinic(data, visited) {
  const visits = visited.filter(hasCost);
  if (visits.length === 0) return null;
  const groups = new Map();
  for (const visit of visits) {
    const key = isHidden(visit, data) ? null : visit.clinicId;
    groups.set(key, [...(groups.get(key) ?? []), visit]);
  }
  const sum = (key) => visits.reduce((total, visit) => total + (visit[key] ?? 0), 0);
  return {
    total: medicalTotal(visits),
    treatment: sum('treatmentCost'),
    medicine: sum('medicineCost'),
    clinics: [...groups].map(([id, own]) => ({ clinic: id === null ? null : findEntry(data.clinics, id), total: medicalTotal(own), visits: own }))
      .sort((a, b) => b.total - a.total),
  };
}

const byCost = (visits) => ({
  total: medicalTotal(visits),
  treatment: visits.reduce((sum, { treatmentCost }) => sum + (treatmentCost ?? 0), 0),
  medicine: visits.reduce((sum, { medicineCost }) => sum + (medicineCost ?? 0), 0),
  visits,
});

/**
 * 낸 방법별 합계. [{ method, total }]이고 method는 COST_METHODS의 순서이며 적지 않은 것(null)은 맨 뒤다. 0원인 것은 뺀다.
 * 낸 방법을 하나도 적지 않았으면 빈 배열이다.
 */
function byMethod(visits) {
  const entries = visits.flatMap((visit) => [[visit.treatmentMethod, visit.treatmentCost], [visit.medicineMethod, visit.medicineCost]]);
  if (entries.every(([method]) => method === null)) return [];
  return [...COST_METHODS, null].map((method) => ({ method, total: entries.reduce((sum, [own, cost]) => sum + (own === method ? cost ?? 0 : 0), 0) }))
    .filter(({ total }) => total > 0);
}

/**
 * 한 해의 의료비 정리. 다녀온 날이 그 해에 있는 방문만 센다.
 * { total, treatment, medicine, visits, clinics, months, methods, missing, received }. methods는 낸 방법별 합계, clinics는 medicalByClinic의 순서이고, months는 낸 달만 1월부터이다.
 * missing은 금액을 적지 않은 방문, received는 그 해에 들어온 보험금(없으면 null)이다. received는 다른 값에서 빼지 않는다.
 */
export function medicalYear(data, year) {
  const visited = visitedIn(data.items, year);
  const visits = visited.filter(hasCost);
  const months = [...new Set(visits.map((visit) => visitDate(visit).slice(0, 7)))].sort();
  return {
    ...byCost(visits),
    clinics: (medicalByClinic(data, visited)?.clinics ?? []).map(({ clinic, visits: own }) => ({ clinic, ...byCost(own) })),
    months: months.map((month) => ({ month, ...byCost(visits.filter((visit) => visitDate(visit).startsWith(month))) })),
    methods: byMethod(visits),
    missing: visited.filter((visit) => !hasCost(visit)),
    received: receivedIn(data, year),
  };
}

// 표 프로그램이 글자를 계산식으로 읽지 않게 한다. 쉼표와 따옴표가 든 이름도 한 칸에 들어간다.
const cell = (value) => (typeof value === 'number' ? String(value) : `"${(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value).replaceAll('"', '""')}"`);

/** 한 해의 의료비를 표 프로그램이 읽는 글자(CSV)로 만든다. 다녀온 날의 순서이고, 이름을 숨긴 방문은 이름을 쓰지 않는다. methodNames는 낸 방법의 이름이다. */
export function medicalCsv(data, { visits, treatment, medicine, total }, methodNames) {
  const rows = visits.toReversed().map((visit) => [visitDate(visit), isHidden(visit, data) ? '병원 (이름 숨김)' : itemTitle(visit, data), visit.treatmentCost ?? '', visit.medicineCost ?? '', visitCost(visit), methodNames[visit.treatmentMethod] ?? '', methodNames[visit.medicineMethod] ?? '']);
  // 앞의 표시가 있어야 엑셀이 한글을 바르게 읽는다.
  return `\ufeff${[['다녀온 날', '병원', '진료비', '약값', '합계', '진료비 낸 방법', '약값 낸 방법'], ...rows, ['합계', '', treatment, medicine, total, '', '']].map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;
}
