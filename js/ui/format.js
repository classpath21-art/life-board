// 화면에 보일 글자.

import { daysBetween, weekday } from '../rules/dates.js';

export const TYPE_LABEL = { payment: '납부', visit: '병원', medicine: '약', life: '생활' };
export const DUE_LABEL = { payment: '납부기한', visit: '방문일', medicine: '소진일', life: '날짜' };
export const REPEAT_LABEL = { none: '없음', weekly: '매주', monthly: '매월', yearly: '매년', everyNMonths: 'N개월마다' };
/** 납부에서는 반복을 내는 주기라고 부른다. 금액과 기한은 달라질 수 있기 때문이다. */
export const CYCLE_LABEL = { ...REPEAT_LABEL, none: '한 번만' };
export const CYCLE_HINT = '금액과 기한은 매번 달라도 됩니다. 다음 납부를 미리 만들어 두니 고지서를 받으면 고치세요.';

export const MEDICINE_COST_HINT = '약국에 낸 금액입니다. 약이 여러 가지여도 영수증의 합계를 한 번만 적으세요.';

/** 완료 버튼과 완료한 뒤의 상태에 함께 쓴다. */
const DONE_LABEL = { payment: '납부 완료', visit: '방문 완료', medicine: '복용 완료', life: '완료' };
const STATUS_LABEL = {
  payment: { planned: '납부 예정', today: '오늘 납부', check: '납부 확인 필요' },
  visit: { planned: '방문 예정', today: '오늘 방문', check: '방문 확인 필요' },
  life: { planned: '예정', today: '오늘', check: '확인 필요' },
  medicine: { planned: '복용 시작 전', taking: '복용 중', check: '복용 확인 필요' },
};

export const CATEGORY_LABEL = {
  housing: '주거·공과금', insurance: '보험', telecom: '통신', tax: '세금', finance: '금융', other: '구독·기타', medical: '의료비',
};
/** 병원비를 낸 방법. 고르는 버튼에는 짧게 쓴다. */
export const COST_METHOD_LABEL = { card: '카드', cash: '현금', transfer: '계좌이체' };
export const COST_METHOD_CHOICES = [['', '안 적음'], ['card', '카드'], ['cash', '현금'], ['transfer', '이체']];
export const METHOD_LABEL = { auto: '자동이체', card: '카드 납부', manual: '직접 납부' };

export const PENSION_KIND_LABEL = {
  savings: '연금저축', insurance: '연금보험', retirement: '퇴직연금 (IRP 포함)', national: '국민연금', public: '그 밖의 공적연금', other: '그 밖의 연금',
};
/** 연금 종류를 묶어 고르는 순서. */
export const PENSION_GROUPS = [['개인연금', ['savings', 'insurance']], ['퇴직연금', ['retirement']], ['공적연금', ['national', 'public']], ['기타', ['other']]];
/** guaranteePeriod의 결과. "2031년 3월 17일까지 (4년 2개월 남음)" */
export function formatGuarantee({ end, months }) {
  const [year, month, day] = end.split('-').map(Number);
  let left = '끝남';
  if (months === 0) left = '1개월 안에 끝남';
  else if (months !== null) left = `${[Math.floor(months / 12) && `${Math.floor(months / 12)}년`, months % 12 && `${months % 12}개월`].filter(Boolean).join(' ')} 남음`;
  return `${year}년 ${month}월 ${day}일까지 (${left})`;
}

export const HOLIDAY_RULE_LABEL = { before: '전 영업일', after: '다음 영업일', same: '그대로' };
export const formatPensionCycle = (cycle) => ({ 1: '매월', 12: '매년' }[cycle] ?? `${cycle}개월마다`);

export const SLOT_LABEL = { morning: '아침', noon: '점심', evening: '저녁', bedtime: '자기 전' };

/** 약 구분. 처방받은 약인지. */
export const PRESCRIBED_LABEL = { true: '처방약', false: '영양제·그 밖의 약' };

export const SHAPE_LABEL = { tablet: '둥근 알약', capsule: '캡슐', oval: '긴 알약', liquid: '물약', drops: '안약' };
export const COLOR_LABEL = { white: '하양', yellow: '노랑', orange: '주황', red: '빨강', pink: '분홍', green: '초록', blue: '파랑', brown: '갈색' };

export const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** 요일을 고르거나 나열하는 순서. 월요일부터. */
export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
export const SCHEDULE_LABEL = { daily: '매일', everyNDays: '며칠마다', weekdays: '요일마다' };

export function formatSchedule({ kind, days, weekdays }) {
  if (kind === 'everyNDays') return `${days}일마다`;
  if (kind === 'weekdays') return `매주 ${WEEKDAY_ORDER.filter((day) => weekdays.includes(day)).map((day) => WEEKDAYS[day]).join('·')}`;
  return SCHEDULE_LABEL.daily;
}

export const formatWeekday = (date) => WEEKDAYS[weekday(date)];

/** 방문에 적은 병원비. 둘 다 적었으면 나누어 보여준다. */
export function formatVisitCost({ treatmentCost, medicineCost, treatmentMethod, medicineMethod }, { withMethod = false } = {}) {
  if (treatmentCost === null && medicineCost === null) return '병원비 미입력';
  const how = (method) => (withMethod && method ? ` (${COST_METHOD_LABEL[method]})` : '');
  return [treatmentCost === null ? null : `진료비 ${formatMoney(treatmentCost)}${how(treatmentMethod)}`, medicineCost === null ? null : `약값 ${formatMoney(medicineCost)}${how(medicineMethod)}`].filter(Boolean).join(' · ');
}

/** 'YYYY-MM' */
export function formatMonth(month) {
  const [year, number] = month.split('-').map(Number);
  return `${year}년 ${number}월`;
}

export function formatFullDate(date) {
  const [year, month, day] = date.split('-').map(Number);
  return `${year}년 ${month}월 ${day}일 (${formatWeekday(date)})`;
}

/** 올해 날짜는 연도를 뺀다. */
export function formatDate(date, today) {
  const full = formatFullDate(date);
  return date.slice(0, 4) === today.slice(0, 4) ? full.slice(full.indexOf(' ') + 1) : full;
}

/** 짧은 날짜. 연도가 헷갈릴 만큼 멀 때만 연도를 붙인다. */
export function formatShortDate(date, today) {
  const [year, month, day] = date.split('-').map(Number);
  const text = `${month}월 ${day}일`;
  return Math.abs(daysBetween(today, date)) > 300 ? `${year}년 ${text}` : text;
}

export function formatRelative(date, today) {
  const days = daysBetween(today, date);
  if (days === 0) return '오늘';
  return days < 0 ? `${-days}일 지남` : `${days}일 남음`;
}

/** 이번 달보다 뒤인 날짜의 달. 다음 달이면 '다음 달(1월)', 그 뒤면 '2월'이고, 이번 달이거나 지났으면 null이다. */
export function formatLaterMonth(date, today) {
  const [year, month] = date.split('-').map(Number);
  const [thisYear, thisMonth] = today.split('-').map(Number);
  const months = (year - thisYear) * 12 + month - thisMonth;
  if (months <= 0) return null;
  if (months === 1) return `다음 달(${month}월)`;
  return daysBetween(today, date) > 300 ? `${year}년 ${month}월` : `${month}월`;
}

/** isAuto는 자동이체인 납부인지이다. 앱이 통장을 볼 수 없어 직접 확인해야 한다고 알린다. */
export function formatStatus(type, status, isAuto = false) {
  if (status === 'skipped') return '건너뜀';
  if (isAuto && status === 'today') return '오늘 이체';
  if (isAuto && status === 'check') return '이체 확인 필요';
  return status === 'done' ? DONE_LABEL[type] : STATUS_LABEL[type][status];
}

/** 금액 칸에 보일 글자. 천 단위마다 쉼표를 넣고, 숫자가 아닌 글자가 있으면 그대로 둔다. */
export function groupDigits(text) {
  const digits = String(text).replace(/,/g, '');
  return /^\d+$/.test(digits) ? digits.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+$)/g, ',') : String(text);
}

export function formatMoney(amount) {
  return `${amount.toLocaleString('ko-KR')}원`;
}

/** 납부의 금액. 매번 다른 대상의 아직 내지 않은 금액은 달라질 수 있어 약이라고 쓴다. */
export function formatAmount(item, payee) {
  if (item.amount === null) return '금액 미입력';
  return `${payee?.varies && item.completedAt === null ? '약 ' : ''}${formatMoney(item.amount)}`;
}

export function formatTime(time) {
  const [hour, minute] = time.split(':').map(Number);
  return `${hour < 12 ? '오전' : '오후'} ${hour % 12 || 12}:${String(minute).padStart(2, '0')}`;
}

export function formatRepeat(repeat) {
  return repeat.kind === 'everyNMonths' ? `${repeat.months}개월마다` : REPEAT_LABEL[repeat.kind];
}

/** "12월 30일". 요일과 해가 필요 없는 버전 기록에 쓴다. */
export function formatDay(date) {
  const [, month, day] = date.split('-').map(Number);
  return `${month}월 ${day}일`;
}

/** "2026년 12월 30일" */
export const formatLongDay = (date) => `${Number(date.slice(0, 4))}년 ${formatDay(date)}`;
