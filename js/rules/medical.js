// 의료비: 다녀온 방문에 적은 진료비와 약값. 약값은 약마다 나누지 않고 그 방문의 처방 전체로 적는다.

import { findEntry } from './catalog.js';
import { visitDate } from './clinics.js';
import { isHidden } from './names.js';

export const hasCost = (visit) => visit.treatmentCost !== null || visit.medicineCost !== null;
export const visitCost = (visit) => (visit.treatmentCost ?? 0) + (visit.medicineCost ?? 0);

/** 다녀온 방문을 최근 것부터 돌려준다. period는 'YYYY'나 'YYYY-MM'이고, 다녀온 날이 있는 때로 센다. */
export function visitedIn(items, period) {
  return items.filter((item) => item.type === 'visit' && item.completedAt !== null && visitDate(item).startsWith(period))
    .sort((a, b) => (visitDate(a) < visitDate(b) ? 1 : -1));
}

/** 금액을 적은 방문의 합계. */
export const medicalTotal = (visits) => visits.reduce((sum, visit) => sum + visitCost(visit), 0);

/**
 * 금액을 적은 방문만 병원별로 묶어 많이 낸 순서로 돌려준다. 없으면 null.
 * { total, treatment, medicine, clinics: [{ clinic, total, visits }] }. 이름을 숨긴 방문은 clinic이 null인 하나로 모은다.
 */
export function medicalByClinic(data, period) {
  const visits = visitedIn(data.items, period).filter(hasCost);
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
