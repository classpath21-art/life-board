// 일정에 보일 이름. data는 { clinics, medicines, payees }를 가진 저장 데이터다.

import { findEntry } from './catalog.js';

/** 일정이나 그 병원, 납부 대상 중 하나라도 이름 숨기기이면 true. */
export function isHidden(item, data) {
  return item.sensitive || (findEntry(data.clinics, item.clinicId)?.sensitive ?? false)
    || (findEntry(data.payees, item.payeeId)?.sensitive ?? false);
}

/** 카드의 제목. 방문은 병원 이름, 약은 약 이름, 납부는 납부 대상의 이름이다. */
export function itemTitle(item, data) {
  if (item.type === 'visit') return findEntry(data.clinics, item.clinicId)?.name ?? '';
  if (item.type === 'medicine') return findEntry(data.medicines, item.medicineId)?.name ?? '';
  return findEntry(data.payees, item.payeeId)?.name ?? '';
}
