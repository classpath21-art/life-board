// 일정의 형식: 만들기와 검사.

import { particle } from './words.js';
import { daysForMonths, isOccurrence, isValidDate, medicineEndDate } from './dates.js';

export const SCHEMA_VERSION = 30;

const DATA_KEYS = ['schemaVersion', 'clinics', 'medicines', 'allergies', 'payees', 'payKinds', 'pensions', 'deposits', 'items', 'doseTimes', 'doses', 'questions', 'measures', 'measureRanges', 'claims', 'labTests', 'labs', 'meterReadings', 'lifeKinds', 'notes'];
const COMMON_KEYS = ['id', 'type', 'title', 'dueDate', 'sensitive', 'memo', 'completedAt', 'nextId'];
const TYPE_KEYS = {
  payment: ['payeeId', 'amount', 'repeat', 'skipped'],
  visit: ['clinicId', 'time', 'repeat', 'treatmentCost', 'medicineCost', 'treatmentMethod', 'medicineMethod', 'advice'],
  medicine: ['startDate', 'days', 'months', 'clinicId', 'medicineId'],
  life: ['lifeKindId', 'time', 'repeat'],
};
const REPEAT_KEYS = {
  weekly: ['kind', 'anchorDate'],
  monthly: ['kind', 'anchorDate'],
  yearly: ['kind', 'anchorDate'],
  everyNMonths: ['kind', 'anchorDate', 'months'],
};

const CLINIC_KEYS = ['id', 'name', 'aliases', 'phone', 'address', 'memo', 'sensitive'];
// 비어 있으면 null인 약의 글자 항목: 병명, 복용 방법, 제조사, 효능·효과, 용법·용량.
const MEDICINE_TEXTS = ['condition', 'directions', 'manufacturer', 'effects', 'dosage'];
const MEDICINE_KEYS = ['id', 'name', ...MEDICINE_TEXTS, 'memo', 'slots', 'schedule', 'look', 'photo', 'ray', 'must', 'prescribed'];
const ALLERGY_KEYS = ['id', 'name', 'symptom'];
const CLAIM_KEYS = ['id', 'visits', 'claimedDate', 'receivedDate', 'amount'];
const QUESTION_KEYS = ['id', 'clinicId', 'text', 'asked'];
const MEASURE_KEYS = {
  pressure: ['id', 'kind', 'date', 'time', 'place', 'high', 'low', 'pulse', 'memo'],
  sugar: ['id', 'kind', 'date', 'time', 'place', 'value', 'timing', 'memo'],
};
const RANGE_LIMITS = { high: 'high', low: 'low', before: 'value', after: 'value' };
/** 혈압(위, 아래, mmHg), 맥박, 혈당(mg/dL)으로 적을 수 있는 숫자. 잘못 누른 것을 거르려는 것이다. */
/** 검사 수치의 한도. 잘못 누른 것을 거르려는 것이고 뜻이 없다. */
export const MAX_LAB_VALUE = 100000;
export const MEASURE_LIMITS = { high: [50, 300], low: [20, 200], pulse: [20, 250], value: [20, 600] };
export const isMeasureNumber = (value, limit) => Number.isInteger(value) && value >= MEASURE_LIMITS[limit][0] && value <= MEASURE_LIMITS[limit][1];

const PAYEE_KEYS = ['id', 'name', 'aliases', 'kindId', 'organization', 'method', 'varies', 'endDate', 'memo', 'sensitive'];
const PAY_KIND_KEYS = ['id', 'category', 'name'];

const PENSION_KEYS = [
  'id', 'name', 'kind', 'company', 'phone', 'startDate', 'payDay', 'holidayRule', 'startMonth', 'cycle', 'endMonth', 'guaranteeYears', 'coverage', 'amount', 'bank', 'memo', 'sensitive',
];
const DEPOSIT_KEYS = ['id', 'pensionId', 'month', 'dueDate', 'receivedDate', 'amount', 'bank', 'memo', 'skipped'];

/** 연금의 종류. 화면에 보이는 순서다. */
export const PENSION_KINDS = ['savings', 'insurance', 'retirement', 'national', 'public', 'other'];
/** 몇 개월마다 받는지. */
export const PENSION_CYCLES = [1, 3, 6, 12];
/** 기본 지급일이 쉬는 날일 때 들어오는 날: 전 영업일, 다음 영업일, 그대로. */
export const HOLIDAY_RULES = ['before', 'after', 'same'];

/** 납부의 분류. 화면에 보이는 순서다. 분류는 정해져 있고 그 안의 종류는 사용자가 바꿀 수 있다. */
export const PAY_CATEGORIES = ['housing', 'insurance', 'telecom', 'tax', 'finance', 'other'];
const PAY_KINDS = [
  ['maintenance', 'housing', '관리비'], ['gas', 'housing', '가스비'], ['electricity', 'housing', '전기요금'], ['water', 'housing', '수도요금'],
  ['medical', 'insurance', '실손보험'], ['car-insurance', 'insurance', '자동차보험'], ['health', 'insurance', '건강보험료'],
  ['mobile', 'telecom', '휴대폰'], ['internet', 'telecom', '인터넷'],
  ['property-tax', 'tax', '재산세'], ['car-tax', 'tax', '자동차세'],
  ['loan', 'finance', '대출'], ['credit-card', 'finance', '카드'],
  ['subscription', 'other', '구독'], ['fee', 'other', '회비'], ['education', 'other', '교육'],
];
/** 계량기가 있는 납부 종류의 id와 쓴 양의 단위. */
export const METER_KINDS = { gas: 'm³', electricity: 'kWh', water: 'm³' };
export const MAX_READING = 9999999;

/** 병원비를 낸 방법. 화면에 보이는 순서다. 적지 않았으면 null이다. */
export const COST_METHODS = ['card', 'cash', 'transfer'];

/** 짧은 메모의 구분과 글자 수의 한도. */
export const NOTE_KINDS = ['diary', 'idea', 'outing'];
export const MAX_NOTE_LENGTH = 200;
export const MAX_PLACE_LENGTH = 40;

/** 말로 찾을 때 함께 볼 다른 말의 수와 글자 수의 한도. */
export const MAX_ALIASES = 5;
export const MAX_ALIAS_LENGTH = 20;

/** 생활 종류의 묶음. 화면에 보이는 순서다. */
export const LIFE_GROUPS = ['family', 'home', 'car', 'other'];
// 처음부터 있는 생활 종류. id는 저장하는 값이라 바꾸지 않는다.
const LIFE_KINDS = [
  ['birthday', 'family', '생일'], ['anniversary', 'family', '기념일'], ['memorial', 'family', '제사'], ['meeting', 'family', '모임·약속'],
  ['cleaning', 'home', '청소·정리'], ['supplies', 'home', '필터·소모품 교체'], ['repair', 'home', '점검·수리'],
  ['car-inspection', 'car', '자동차 검사'], ['car-care', 'car', '자동차 정비'], ['papers', 'other', '서류·신고'],
];
const defaultLifeKinds = () => LIFE_KINDS.map(([id, group, name]) => ({ id, group, name, aliases: [] }));

const defaultPayKinds = () => PAY_KINDS.map(([id, category, name]) => ({ id, category, name }));

// 사진은 JPEG를 base64 글자로 바꾼 것이다. 브라우저가 저장할 수 있는 양(약 500만 자)을 저장본과 직전 저장본이
// 나누어 쓰므로, 사진이 많아도 복용 기록을 저장할 자리가 남도록 전체의 크기도 정한다.
export const MAX_PHOTO_LENGTH = 80000;
export const MAX_PHOTOS_LENGTH = 1600000;

/** 약의 모양과 색. 화면에 보이는 순서다. */
export const MEDICINE_SHAPES = ['tablet', 'capsule', 'oval', 'liquid', 'drops'];
export const MEDICINE_COLORS = ['white', 'yellow', 'orange', 'red', 'pink', 'green', 'blue', 'brown'];

/** 약을 먹는 때. 하루의 순서다. */
export const SLOTS = ['morning', 'noon', 'evening', 'bedtime'];
const DOSE_TIMES = { morning: '08:00', noon: '12:30', evening: '19:00', bedtime: '22:00' };
const SCHEDULE_KEYS = { daily: ['kind'], everyNDays: ['kind', 'days', 'anchorDate'], weekdays: ['kind', 'weekdays'] };
export const MAX_INTERVAL_DAYS = 90;
const DOSE_KEYS = ['medicineId', 'date', 'slot', 'status', 'time'];

export function emptyData() {
  return {
    schemaVersion: SCHEMA_VERSION, clinics: [], medicines: [], allergies: [], payees: [], payKinds: defaultPayKinds(), pensions: [], deposits: [], items: [],
    doseTimes: { ...DOSE_TIMES }, doses: [], questions: [], measures: [], measureRanges: { high: null, low: null, before: null, after: null }, claims: [], labTests: [], labs: [], meterReadings: [], lifeKinds: defaultLifeKinds(), notes: [],
  };
}

// 1 → 2: 약에 처방 개월 수(months)와 처방 병원 이름(clinic)을 더한다.
function upgradeTo2(data) {
  return {
    ...data,
    schemaVersion: 2,
    items: data.items.map((item) => (isObject(item) && item.type === 'medicine'
      ? { months: null, clinic: null, ...item }
      : item)),
  };
}

// 일정에 적힌 이름을 모아 목록을 만든다. 저장하기 전에는 읽을 때마다 다시 바꾸므로,
// 항상 같은 id가 나오도록 순서로 정한다.
function collectNames(prefix, details) {
  const entries = [];
  return {
    entries,
    idFor(text) {
      const name = text.trim().normalize('NFC');
      let entry = entries.find((candidate) => candidate.name === name);
      if (!entry) {
        entry = { id: `${prefix}-${entries.length + 1}`, name, ...details };
        entries.push(entry);
      }
      return entry.id;
    },
  };
}

// 2 → 3: 방문의 이름과 약의 처방 병원 이름으로 병원 목록을 만들고 일정에는 clinicId를 둔다.
function upgradeTo3(data) {
  const { entries, idFor } = collectNames('clinic', { phone: null, address: null, memo: '', sensitive: false });
  const items = data.items.map((item) => {
    if (!isObject(item)) return item;
    if (item.type === 'visit' && isNonEmptyText(item.title)) return { ...item, title: '', clinicId: idFor(item.title) };
    if (item.type === 'medicine' && (item.clinic === null || isNonEmptyText(item.clinic))) {
      const { clinic, ...rest } = item;
      return { ...rest, clinicId: clinic === null ? null : idFor(clinic) };
    }
    return item; // 잘못된 일정은 그대로 두어 형식 검사에서 걸리게 한다.
  });
  return { ...data, schemaVersion: 3, clinics: entries, items };
}

// 3 → 4: 약 일정의 이름으로 약 목록을 만들고 일정에는 medicineId를 둔다.
function upgradeTo4(data) {
  const { entries, idFor } = collectNames('medicine', { condition: null, description: null, memo: '' });
  const items = data.items.map((item) => (isObject(item) && item.type === 'medicine' && isNonEmptyText(item.title)
    ? { ...item, title: '', medicineId: idFor(item.title) }
    : item));
  return { ...data, schemaVersion: 4, medicines: entries, items };
}

// 4 → 5: 약의 설명(description)을 효능·효과(effects)로 옮기고 복용 방법, 제조사, 용법·용량을 더한다.
function upgradeTo5(data) {
  if (!Array.isArray(data.medicines)) return { ...data, schemaVersion: 5 };
  const medicines = data.medicines.map((medicine) => {
    if (!isObject(medicine) || !Object.hasOwn(medicine, 'description')) return medicine;
    const { description, ...rest } = medicine;
    return { directions: null, manufacturer: null, dosage: null, ...rest, effects: description };
  });
  return { ...data, schemaVersion: 5, medicines };
}

// 5 → 6: 약에 먹는 때(slots)를, 데이터에 때마다의 시간(doseTimes)과 복용 기록(doses)을 더한다.
function upgradeTo6(data) {
  const medicines = Array.isArray(data.medicines)
    ? data.medicines.map((medicine) => (isObject(medicine) ? { slots: [], ...medicine } : medicine))
    : data.medicines;
  return { ...data, schemaVersion: 6, medicines, doseTimes: { ...DOSE_TIMES }, doses: [] };
}

// 6 → 7: 약에 먹는 간격(schedule)을 더한다. 지금까지는 모두 매일이었다.
function upgradeTo7(data) {
  const medicines = Array.isArray(data.medicines)
    ? data.medicines.map((medicine) => (isObject(medicine) ? { schedule: { kind: 'daily' }, ...medicine } : medicine))
    : data.medicines;
  return { ...data, schemaVersion: 7, medicines };
}

// 7 → 8: 약에 모양과 색(look)을 더한다. 고르지 않은 것으로 둔다.
function upgradeTo8(data) {
  const medicines = Array.isArray(data.medicines)
    ? data.medicines.map((medicine) => (isObject(medicine) ? { look: null, ...medicine } : medicine))
    : data.medicines;
  return { ...data, schemaVersion: 8, medicines };
}

// 8 → 9: 약에 사진(photo)을 더한다. 없는 것으로 둔다.
function upgradeTo9(data) {
  const medicines = Array.isArray(data.medicines)
    ? data.medicines.map((medicine) => (isObject(medicine) ? { photo: null, ...medicine } : medicine))
    : data.medicines;
  return { ...data, schemaVersion: 9, medicines };
}

// 9 → 10: 납부 일정의 이름으로 납부 대상을 만들고 일정에는 payeeId를 둔다. 종류와 내는 방법은 고르지 않은 것으로 둔다.
function upgradeTo10(data) {
  const { entries, idFor } = collectNames('payee', {
    kindId: null, organization: null, method: null, varies: false, endDate: null, memo: '', sensitive: false,
  });
  const items = data.items.map((item) => (isObject(item) && item.type === 'payment' && isNonEmptyText(item.title)
    ? { ...item, title: '', payeeId: idFor(item.title) }
    : item));
  return { ...data, schemaVersion: 10, payees: entries, payKinds: defaultPayKinds(), items };
}

// 10 → 11: 납부에 건너뜀(skipped)을 더한다.
function upgradeTo11(data) {
  const items = data.items.map((item) => (isObject(item) && item.type === 'payment' ? { skipped: false, ...item } : item));
  return { ...data, schemaVersion: 11, items };
}

// 11 → 12: 방문에 진료비(treatmentCost)와 약값(medicineCost)을 더한다.
function upgradeTo12(data) {
  const items = data.items.map((item) => (isObject(item) && item.type === 'visit' ? { treatmentCost: null, medicineCost: null, ...item } : item));
  return { ...data, schemaVersion: 12, items };
}

// 12 → 13: 연금(pensions)과 입금 기록(deposits)을 더한다.
function upgradeTo13(data) {
  return { ...data, schemaVersion: 13, pensions: [], deposits: [] };
}

// 13 → 14: 연금에 개시일(startDate)과 보증 기간의 연수(guaranteeYears)를 더한다. 끝나는 달만 적었던 보증 기간은 메모로 옮긴다.
function upgradeTo14(data) {
  if (!Array.isArray(data.pensions)) return data;
  const pensions = data.pensions.map((pension) => {
    if (!isObject(pension) || !('guaranteeMonth' in pension)) return pension;
    const { guaranteeMonth, ...rest } = pension;
    const memo = isMonth(guaranteeMonth)
      ? [rest.memo, `보증 기간: ${Number(guaranteeMonth.slice(0, 4))}년 ${Number(guaranteeMonth.slice(5))}월까지`].filter(Boolean).join('\n') : rest.memo;
    return { ...rest, startDate: null, guaranteeYears: null, memo };
  });
  return { ...data, schemaVersion: 14, pensions };
}

// 14 → 15: 연금에 보장 내용(coverage)을 더한다.
function upgradeTo15(data) {
  if (!Array.isArray(data.pensions)) return data;
  return { ...data, schemaVersion: 15, pensions: data.pensions.map((pension) => (isObject(pension) ? { ...pension, coverage: '' } : pension)) };
}

// 15 → 16: 약에 직접 고른 햇살 색(ray)과 꼭 챙길 약인지(must)를 더한다. 햇살 색은 추천을 쓰고 표시는 끈 것으로 둔다.
function upgradeTo16(data) {
  if (!Array.isArray(data.medicines)) return data;
  return { ...data, schemaVersion: 16, medicines: data.medicines.map((medicine) => (isObject(medicine) ? { ray: null, must: false, ...medicine } : medicine)) };
}

// 16 → 17: 약에 처방약인지(prescribed)를, 데이터에 알레르기와 부작용(allergies)을 더한다. 이미 있는 약은 모두 처방약으로 둔다.
function upgradeTo17(data) {
  if (!Array.isArray(data.medicines)) return data;
  return { allergies: [], ...data, schemaVersion: 17, medicines: data.medicines.map((medicine) => (isObject(medicine) ? { prescribed: true, ...medicine } : medicine)) };
}

// 17 → 18: 방문에 들은 말(advice)을, 데이터에 진료 때 물어볼 것(questions)을 더한다.
function upgradeTo18(data) {
  const items = data.items.map((item) => (isObject(item) && item.type === 'visit' ? { advice: '', ...item } : item));
  return { questions: [], ...data, schemaVersion: 18, items };
}

// 18 → 19: 혈압과 혈당의 기록(measures)과 의사가 알려 준 참고 범위(measureRanges)를 더한다.
const upgradeTo19 = (data) => ({ measures: [], measureRanges: { high: null, low: null, before: null, after: null }, ...data, schemaVersion: 19 });

// 19 → 20: 실손보험 청구 표시(claims)를 더한다.
const upgradeTo20 = (data) => ({ claims: [], ...data, schemaVersion: 20 });

// 20 → 21: 청구한 방문마다 진료비와 약값 가운데 무엇을 청구했는지(parts) 적는다. 전에는 나누지 않았으므로 둘 다이다.
const upgradeTo21 = ({ claims, ...data }) => ({
  ...data,
  claims: Array.isArray(claims) ? claims.map((claim) => {
    if (!Array.isArray(claim?.visitIds)) return claim;
    const { visitIds, ...rest } = claim;
    return { ...rest, visits: visitIds.map((id) => ({ id, parts: ['treatment', 'medicine'] })) };
  }) : claims,
  schemaVersion: 21,
});

// 21 → 22: 병원 검사에서 살펴볼 항목(labTests)과 결과지(labs)를 더한다.
const upgradeTo22 = (data) => ({ labTests: [], labs: [], ...data, schemaVersion: 22 });

// 22 → 23: 가스, 전기, 수도 계량기의 지침(meterReadings)을 더한다.
const upgradeTo23 = (data) => ({ meterReadings: [], ...data, schemaVersion: 23 });

// 23 → 24: 생활 일정과 그 종류(lifeKinds)를 더한다.
const upgradeTo24 = (data) => ({ lifeKinds: defaultLifeKinds(), ...data, schemaVersion: 24 });

// 24 → 25: 일기·아이디어(notes)를 더한다.
const upgradeTo25 = (data) => ({ notes: [], ...data, schemaVersion: 25 });

// 25 → 26: 병원, 납부 대상, 생활 종류에 부르는 다른 말(aliases)을 더한다.
function upgradeTo26(data) {
  const withAliases = (list) => (Array.isArray(list) ? list.map((entry) => (isObject(entry) ? { aliases: [], ...entry } : entry)) : list);
  return { ...data, schemaVersion: 26, clinics: withAliases(data.clinics), payees: withAliases(data.payees), lifeKinds: withAliases(data.lifeKinds) };
}

// 27 → 28: 방문에 진료비와 약값을 낸 방법을 더한다. 지금까지는 적지 않았다.
function upgradeTo28(data) {
  const items = Array.isArray(data.items)
    ? data.items.map((item) => (isObject(item) && item.type === 'visit' ? { treatmentMethod: null, medicineMethod: null, ...item } : item)) : data.items;
  return { ...data, schemaVersion: 28, items };
}

// 28 → 29: 일기·아이디어에 나들이의 간 곳(place)과 사진의 이름(photoId)을 더한다.
function upgradeTo29(data) {
  const notes = Array.isArray(data.notes) ? data.notes.map((note) => (isObject(note) ? { ...note, place: note.place ?? null, photoId: note.photoId ?? null } : note)) : data.notes;
  return { ...data, schemaVersion: 29, notes };
}

// 29 → 30: 나들이에 이어 적은 생활 일정(itemId)을 더한다.
function upgradeTo30(data) {
  const notes = Array.isArray(data.notes) ? data.notes.map((note) => (isObject(note) ? { ...note, itemId: note.itemId ?? null } : note)) : data.notes;
  return { ...data, schemaVersion: 30, notes };
}

/** 예전 버전의 데이터를 지금 형식으로 바꾼다. 형식 검사는 하지 않는다. */
export function upgradeData(data) {
  if (!isObject(data) || !Array.isArray(data.items)) return data;
  let upgraded = data;
  if (upgraded.schemaVersion === 1) upgraded = upgradeTo2(upgraded);
  if (upgraded.schemaVersion === 2) upgraded = upgradeTo3(upgraded);
  if (upgraded.schemaVersion === 3) upgraded = upgradeTo4(upgraded);
  if (upgraded.schemaVersion === 4) upgraded = upgradeTo5(upgraded);
  if (upgraded.schemaVersion === 5) upgraded = upgradeTo6(upgraded);
  if (upgraded.schemaVersion === 6) upgraded = upgradeTo7(upgraded);
  if (upgraded.schemaVersion === 7) upgraded = upgradeTo8(upgraded);
  if (upgraded.schemaVersion === 8) upgraded = upgradeTo9(upgraded);
  if (upgraded.schemaVersion === 9) upgraded = upgradeTo10(upgraded);
  if (upgraded.schemaVersion === 10) upgraded = upgradeTo11(upgraded);
  if (upgraded.schemaVersion === 11) upgraded = upgradeTo12(upgraded);
  if (upgraded.schemaVersion === 12) upgraded = upgradeTo13(upgraded);
  if (upgraded.schemaVersion === 13) upgraded = upgradeTo14(upgraded);
  if (upgraded.schemaVersion === 14) upgraded = upgradeTo15(upgraded);
  if (upgraded.schemaVersion === 15) upgraded = upgradeTo16(upgraded);
  if (upgraded.schemaVersion === 16) upgraded = upgradeTo17(upgraded);
  if (upgraded.schemaVersion === 17) upgraded = upgradeTo18(upgraded);
  if (upgraded.schemaVersion === 18) upgraded = upgradeTo19(upgraded);
  if (upgraded.schemaVersion === 19) upgraded = upgradeTo20(upgraded);
  if (upgraded.schemaVersion === 20) upgraded = upgradeTo21(upgraded);
  if (upgraded.schemaVersion === 21) upgraded = upgradeTo22(upgraded);
  if (upgraded.schemaVersion === 22) upgraded = upgradeTo23(upgraded);
  if (upgraded.schemaVersion === 23) upgraded = upgradeTo24(upgraded);
  if (upgraded.schemaVersion === 24) upgraded = upgradeTo25(upgraded);
  if (upgraded.schemaVersion === 25) upgraded = upgradeTo26(upgraded);
  if (upgraded.schemaVersion === 26) upgraded = { ...upgraded, schemaVersion: 27 }; // 내는 방법에 카드 납부(card)가 생겼다. 있던 값은 그대로다.
  if (upgraded.schemaVersion === 27) upgraded = upgradeTo28(upgraded);
  if (upgraded.schemaVersion === 28) upgraded = upgradeTo29(upgraded);
  if (upgraded.schemaVersion === 29) upgraded = upgradeTo30(upgraded);
  return upgraded;
}

export function newId() {
  return crypto.randomUUID();
}

/**
 * 빠진 값을 기본값으로 채워 새 일정을 만든다. 형식 검사는 하지 않는다(validateItem 사용).
 * 약은 개월 수가 있으면 실제 일수로 바꾸고 소진일을 계산한다.
 * 반복 일정에 기준일이 없으면 기한을 기준일로 삼는다.
 */
export function createItem(fields, id = newId()) {
  const item = { title: '', sensitive: false, memo: '', ...fields, id, completedAt: null, nextId: null };
  if (item.type === 'medicine') {
    item.months ??= null;
    item.clinicId ??= null;
    item.medicineId ??= null;
    const validStart = isValidDate(item.startDate);
    if (item.months !== null) item.days = validStart ? daysForMonths(item.startDate, item.months) : null;
    item.dueDate = validStart ? medicineEndDate(item.startDate, item.days) : null;
    return item;
  }
  if (item.type === 'payment') {
    item.payeeId ??= null;
    item.amount ??= null;
    item.skipped ??= false;
  }
  if (item.type === 'visit') {
    item.clinicId ??= null;
    item.time ??= null;
    item.treatmentCost ??= null;
    item.medicineCost ??= null;
    item.treatmentMethod ??= null;
    item.medicineMethod ??= null;
    item.advice ??= '';
  }
  if (item.type === 'life') {
    item.lifeKindId ??= null;
    item.time ??= null;
  }
  item.repeat = item.repeat ? { anchorDate: item.dueDate, ...item.repeat } : null;
  return item;
}

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(object, keys) {
  return Object.keys(object).length === keys.length && keys.every((key) => Object.hasOwn(object, key));
}

function isNonEmptyText(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function isTime(value) {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/** 'YYYY-MM' */
export const isMonth = (value) => typeof value === 'string' && value.length === 7 && isValidDate(`${value}-01`);

const isAmount = (value) => Number.isSafeInteger(value) && value >= 0;

function validateRepeat(repeat, dueDate) {
  if (repeat === null) return null;
  if (!isObject(repeat) || !Object.hasOwn(REPEAT_KEYS, repeat.kind)) return '반복 종류가 올바르지 않습니다.';
  if (!hasExactKeys(repeat, REPEAT_KEYS[repeat.kind])) return '반복 항목이 올바르지 않습니다.';
  if (repeat.kind === 'everyNMonths' && !(Number.isSafeInteger(repeat.months) && repeat.months >= 1)) {
    return '반복 개월 수는 1 이상의 정수여야 합니다.';
  }
  if (!isValidDate(repeat.anchorDate)) return '반복 기준일이 올바르지 않습니다.';
  if (!isOccurrence(repeat, dueDate)) return '기한이 반복 기준일과 맞지 않습니다.';
  return null;
}

/** 문제가 없으면 null, 있으면 설명 문자열. 입력값을 설명에 넣지 않는다. */
export function validateItem(item) {
  if (!isObject(item) || !Object.hasOwn(TYPE_KEYS, item.type)) return '일정 종류가 올바르지 않습니다.';
  if (!hasExactKeys(item, [...COMMON_KEYS, ...TYPE_KEYS[item.type]])) return '일정 항목이 빠졌거나 더 있습니다.';
  if (!isNonEmptyText(item.id)) return 'id가 올바르지 않습니다.';
  // 방문의 title은 방문 목적이라 비울 수 있고, 약과 납부의 이름은 각 목록에만 둔다.
  if (typeof item.title !== 'string') return '제목이 올바르지 않습니다.';
  if (item.type === 'medicine' && item.title !== '') return '약 이름은 약 목록에 있어야 합니다.';
  if (item.type === 'payment' && item.title !== '') return '납부 이름은 납부 대상 목록에 있어야 합니다.';
  if (!isValidDate(item.dueDate)) return '기한이 올바르지 않습니다.';
  if (typeof item.sensitive !== 'boolean') return '민감 여부가 올바르지 않습니다.';
  if (typeof item.memo !== 'string') return '메모가 올바르지 않습니다.';
  if (item.type === 'visit' && typeof item.advice !== 'string') return '방문에서 들은 말이 올바르지 않습니다.';
  if (item.completedAt !== null && !isValidDate(item.completedAt)) return '완료일이 올바르지 않습니다.';
  if (item.nextId !== null && !isNonEmptyText(item.nextId)) return '다음 회차 id가 올바르지 않습니다.';

  if (item.type === 'medicine') {
    if (!isValidDate(item.startDate)) return '시작일이 올바르지 않습니다.';
    if (!Number.isSafeInteger(item.days) || item.days < 1) return '일수는 1 이상의 정수여야 합니다.';
    if (item.months !== null) {
      if (!Number.isSafeInteger(item.months) || item.months < 1) return '처방 개월 수는 1 이상의 정수여야 합니다.';
      if (item.days !== daysForMonths(item.startDate, item.months)) return '일수가 처방 개월 수와 맞지 않습니다.';
    }
    if (item.clinicId !== null && !isNonEmptyText(item.clinicId)) return '처방 병원이 올바르지 않습니다.';
    if (!isNonEmptyText(item.medicineId)) return '일정의 약이 올바르지 않습니다.';
    if (item.dueDate !== medicineEndDate(item.startDate, item.days)) return '소진일이 시작일과 일수에 맞지 않습니다.';
    return null;
  }
  if (item.type === 'payment' && !isNonEmptyText(item.payeeId)) return '납부 대상이 올바르지 않습니다.';
  if (item.type === 'payment' && item.amount !== null && !isAmount(item.amount)) {
    return '금액은 0 이상의 정수여야 합니다.';
  }
  if (item.type === 'payment' && (typeof item.skipped !== 'boolean' || (item.skipped && item.completedAt === null))) return '건너뜀이 올바르지 않습니다.';
  if (item.type === 'visit' && !isNonEmptyText(item.clinicId)) return '방문의 병원이 올바르지 않습니다.';
  if (item.type === 'life' && !isNonEmptyText(item.lifeKindId)) return '생활 일정의 종류가 올바르지 않습니다.';
  if (['visit', 'life'].includes(item.type) && item.time !== null && !isTime(item.time)) return '시간은 HH:MM 형식이어야 합니다.';
  if (item.type === 'visit' && [item.treatmentCost, item.medicineCost].some((cost) => cost !== null && !isAmount(cost))) {
    return '진료비와 약값은 0 이상의 정수여야 합니다.';
  }
  if (item.type === 'visit' && [[item.treatmentMethod, item.treatmentCost], [item.medicineMethod, item.medicineCost]].some(([method, cost]) => method !== null && (cost === null || !COST_METHODS.includes(method)))) {
    return '병원비를 낸 방법이 올바르지 않습니다.';
  }
  return validateRepeat(item.repeat, item.dueDate);
}

const areAliases = (words) => Array.isArray(words) && words.length <= MAX_ALIASES
  && words.every((word) => isNonEmptyText(word) && word.length <= MAX_ALIAS_LENGTH) && new Set(words).size === words.length;

function validateClinic(clinic) {
  if (!isObject(clinic) || !hasExactKeys(clinic, CLINIC_KEYS)) return '병원 항목이 빠졌거나 더 있습니다.';
  if (!isNonEmptyText(clinic.id)) return '병원 id가 올바르지 않습니다.';
  if (!isNonEmptyText(clinic.name)) return '병원 이름이 비어 있습니다.';
  if (!areAliases(clinic.aliases)) return '병원을 부르는 다른 말이 올바르지 않습니다.';
  if (clinic.phone !== null && !isNonEmptyText(clinic.phone)) return '병원 전화번호가 올바르지 않습니다.';
  if (clinic.address !== null && !isNonEmptyText(clinic.address)) return '병원 주소가 올바르지 않습니다.';
  if (typeof clinic.memo !== 'string') return '병원 메모가 올바르지 않습니다.';
  if (typeof clinic.sensitive !== 'boolean') return '병원의 민감 여부가 올바르지 않습니다.';
  return null;
}

function isSchedule(schedule) {
  if (!isObject(schedule) || !Object.hasOwn(SCHEDULE_KEYS, schedule.kind) || !hasExactKeys(schedule, SCHEDULE_KEYS[schedule.kind])) return false;
  if (schedule.kind === 'everyNDays') {
    return Number.isSafeInteger(schedule.days) && schedule.days >= 2 && schedule.days <= MAX_INTERVAL_DAYS
      && (schedule.anchorDate === null || isValidDate(schedule.anchorDate));
  }
  if (schedule.kind === 'weekdays') {
    const { weekdays } = schedule;
    return Array.isArray(weekdays) && weekdays.length > 0
      && weekdays.every((day, index) => Number.isInteger(day) && day >= 0 && day <= 6 && (index === 0 || weekdays[index - 1] < day));
  }
  return true;
}

// JPEG는 항상 FF D8 FF로 시작하고, base64로는 /9j/이다.
function isPhoto(photo) {
  return typeof photo === 'string' && photo.length <= MAX_PHOTO_LENGTH && photo.length % 4 === 0
    && /^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(photo);
}

function isLook(look) {
  return isObject(look) && hasExactKeys(look, ['shape', 'color'])
    && MEDICINE_SHAPES.includes(look.shape) && MEDICINE_COLORS.includes(look.color);
}

function validateMedicine(medicine) {
  if (!isObject(medicine) || !hasExactKeys(medicine, MEDICINE_KEYS)) return '약 항목이 빠졌거나 더 있습니다.';
  if (!isNonEmptyText(medicine.id)) return '약 id가 올바르지 않습니다.';
  if (!isNonEmptyText(medicine.name)) return '약 이름이 비어 있습니다.';
  if (MEDICINE_TEXTS.some((key) => medicine[key] !== null && !isNonEmptyText(medicine[key]))) return '약 정보가 올바르지 않습니다.';
  if (typeof medicine.memo !== 'string') return '약 메모가 올바르지 않습니다.';
  // 겹치지 않고 하루의 순서대로 있어야 한다.
  if (!Array.isArray(medicine.slots) || medicine.slots.join() !== SLOTS.filter((slot) => medicine.slots.includes(slot)).join()) {
    return '약을 먹는 때가 올바르지 않습니다.';
  }
  if (!isSchedule(medicine.schedule)) return '약을 먹는 간격이 올바르지 않습니다.';
  if (medicine.look !== null && !isLook(medicine.look)) return '약의 모양이나 색이 올바르지 않습니다.';
  if (medicine.photo !== null && !isPhoto(medicine.photo)) return '약 사진이 올바르지 않습니다.';
  if (medicine.ray !== null && !MEDICINE_COLORS.includes(medicine.ray)) return '약의 햇살 색이 올바르지 않습니다.';
  if (typeof medicine.must !== 'boolean') return '꼭 챙길 약인지가 올바르지 않습니다.';
  if (typeof medicine.prescribed !== 'boolean') return '약 구분이 올바르지 않습니다.';
  return null;
}

function validateAllergy(allergy) {
  if (!isObject(allergy) || !hasExactKeys(allergy, ALLERGY_KEYS)) return '알레르기·부작용의 항목이 빠졌거나 더 있습니다.';
  if (!isNonEmptyText(allergy.id) || !isNonEmptyText(allergy.name)) return '알레르기·부작용의 이름이나 id가 올바르지 않습니다.';
  if (allergy.symptom !== null && !isNonEmptyText(allergy.symptom)) return '알레르기·부작용의 증상이 올바르지 않습니다.';
  return null;
}

function validateQuestion(question) {
  if (!isObject(question) || !hasExactKeys(question, QUESTION_KEYS)) return '물어볼 것의 항목이 빠졌거나 더 있습니다.';
  if (![question.id, question.clinicId, question.text].every(isNonEmptyText) || typeof question.asked !== 'boolean') return '물어볼 것의 내용이 올바르지 않습니다.';
  return null;
}

/** 청구한 날이 null이면 목록에서 뺀 방문이다. 방문을 지워도 청구한 기록은 남으므로 방문이 있는지는 보지 않는다. */
function validateClaim(claim) {
  if (!isObject(claim) || !hasExactKeys(claim, CLAIM_KEYS)) return '실손보험 청구 표시의 항목이 빠졌거나 더 있습니다.';
  const isVisit = (visit) => isObject(visit) && hasExactKeys(visit, ['id', 'parts']) && isNonEmptyText(visit.id) && Array.isArray(visit.parts) && visit.parts.length > 0
    && visit.parts.every((part) => ['treatment', 'medicine'].includes(part));
  if (!isNonEmptyText(claim.id) || !Array.isArray(claim.visits) || claim.visits.length === 0 || !claim.visits.every(isVisit)) return '실손보험 청구 표시의 방문이 올바르지 않습니다.';
  const { claimedDate, receivedDate, amount } = claim;
  if ((claimedDate !== null && !isValidDate(claimedDate)) || (receivedDate !== null && (claimedDate === null || !isValidDate(receivedDate) || receivedDate < claimedDate))) return '실손보험 청구 표시의 날짜가 올바르지 않습니다.';
  if (amount !== null && (receivedDate === null || !Number.isSafeInteger(amount) || amount < 0)) return '받은 보험금이 올바르지 않습니다.';
  return null;
}

function validateMeasure(measure) {
  if (!isObject(measure) || !Object.hasOwn(MEASURE_KEYS, measure.kind) || !hasExactKeys(measure, MEASURE_KEYS[measure.kind])) return '혈압·혈당 기록의 항목이 빠졌거나 더 있습니다.';
  if (!isNonEmptyText(measure.id) || typeof measure.memo !== 'string') return '혈압·혈당 기록의 id나 메모가 올바르지 않습니다.';
  if (!isValidDate(measure.date) || (measure.time !== null && !isTime(measure.time))) return '혈압·혈당 기록의 날짜나 시간이 올바르지 않습니다.';
  if (!['home', 'clinic'].includes(measure.place)) return '혈압·혈당을 잰 곳이 올바르지 않습니다.';
  const isRight = measure.kind === 'pressure'
    ? isMeasureNumber(measure.high, 'high') && isMeasureNumber(measure.low, 'low') && measure.low < measure.high && (measure.pulse === null || isMeasureNumber(measure.pulse, 'pulse'))
    : isMeasureNumber(measure.value, 'value') && ['before', 'after'].includes(measure.timing);
  return isRight ? null : '혈압·혈당 기록의 숫자가 올바르지 않습니다.';
}

const isLabNumber = (value) => typeof value === 'number' && value >= 0 && value <= MAX_LAB_VALUE;

function validateLabTest(test) {
  if (!isObject(test) || !hasExactKeys(test, ['id', 'name', 'unit', 'range', 'isShown'])) return '검사 항목의 내용이 빠졌거나 더 있습니다.';
  if (!isNonEmptyText(test.id) || !isNonEmptyText(test.name) || typeof test.unit !== 'string' || typeof test.isShown !== 'boolean') return '검사 항목의 이름이나 단위가 올바르지 않습니다.';
  const { range } = test;
  if (range === null) return null;
  const isRight = isObject(range) && hasExactKeys(range, ['min', 'max']) && [range.min, range.max].every((value) => value === null || isLabNumber(value))
    && (range.min !== null || range.max !== null) && (range.min === null || range.max === null || range.min < range.max);
  return isRight ? null : '검사 항목의 범위가 올바르지 않습니다.';
}

/** 병원을 지워도 결과지는 남으므로 병원이 있는지는 보지 않는다. */
function validateLab(lab) {
  if (!isObject(lab) || !hasExactKeys(lab, ['id', 'date', 'clinicId', 'values'])) return '검사 결과의 항목이 빠졌거나 더 있습니다.';
  if (!isNonEmptyText(lab.id) || !isValidDate(lab.date) || (lab.clinicId !== null && !isNonEmptyText(lab.clinicId))) return '검사 결과의 날짜나 병원이 올바르지 않습니다.';
  if (!isObject(lab.values) || Object.keys(lab.values).length === 0 || !Object.values(lab.values).every(isLabNumber)) return '검사 결과의 숫자가 올바르지 않습니다.';
  return null;
}

function validateReading(reading) {
  const isRight = isObject(reading) && hasExactKeys(reading, ['id', 'kindId', 'date', 'value', 'isStart']) && isNonEmptyText(reading.id) && Object.hasOwn(METER_KINDS, reading.kindId)
    && isValidDate(reading.date) && typeof reading.value === 'number' && reading.value >= 0 && reading.value <= MAX_READING && typeof reading.isStart === 'boolean';
  return isRight ? null : '계량기 지침이 올바르지 않습니다.';
}

function validateMeasureRanges(ranges) {
  const isRange = (range, limit) => range === null || (isObject(range) && hasExactKeys(range, ['min', 'max'])
    && isMeasureNumber(range.max, limit) && (range.min === null || (isMeasureNumber(range.min, limit) && range.min < range.max)));
  return isObject(ranges) && hasExactKeys(ranges, Object.keys(RANGE_LIMITS)) && Object.entries(RANGE_LIMITS).every(([name, limit]) => isRange(ranges[name], limit))
    ? null : '혈압·혈당의 참고 범위가 올바르지 않습니다.';
}

function validateNote(note) {
  const isRight = isObject(note) && hasExactKeys(note, ['id', 'kind', 'date', 'text', 'place', 'photoId', 'itemId']) && isNonEmptyText(note.id) && NOTE_KINDS.includes(note.kind) && isValidDate(note.date)
    && typeof note.text === 'string' && [...note.text].length <= MAX_NOTE_LENGTH
    // 간 곳과 사진, 이어 적은 일정은 나들이에만 있고, 나들이는 글을 비울 수 있다.
    && (note.kind === 'outing' ? isNonEmptyText(note.place) && [...note.place].length <= MAX_PLACE_LENGTH && (note.photoId === null || isNonEmptyText(note.photoId)) && (note.itemId === null || isNonEmptyText(note.itemId))
      : isNonEmptyText(note.text) && note.place === null && note.photoId === null && note.itemId === null);
  return isRight ? null : '일기·아이디어·나들이가 올바르지 않습니다.';
}

function validateLifeKind(kind) {
  const isRight = isObject(kind) && hasExactKeys(kind, ['id', 'group', 'name', 'aliases']) && areAliases(kind.aliases) && isNonEmptyText(kind.id) && isNonEmptyText(kind.name) && LIFE_GROUPS.includes(kind.group);
  return isRight ? null : '생활 종류가 올바르지 않습니다.';
}

function validatePayKind(kind) {
  if (!isObject(kind) || !hasExactKeys(kind, PAY_KIND_KEYS)) return '납부 종류의 항목이 빠졌거나 더 있습니다.';
  if (!isNonEmptyText(kind.id)) return '납부 종류의 id가 올바르지 않습니다.';
  if (!isNonEmptyText(kind.name)) return '납부 종류의 이름이 비어 있습니다.';
  if (!PAY_CATEGORIES.includes(kind.category)) return '납부 분류가 올바르지 않습니다.';
  return null;
}

function validatePayee(payee) {
  if (!isObject(payee) || !hasExactKeys(payee, PAYEE_KEYS)) return '납부 대상의 항목이 빠졌거나 더 있습니다.';
  if (!isNonEmptyText(payee.id)) return '납부 대상의 id가 올바르지 않습니다.';
  if (!isNonEmptyText(payee.name)) return '납부 대상의 이름이 비어 있습니다.';
  if (!areAliases(payee.aliases)) return '납부 대상을 부르는 다른 말이 올바르지 않습니다.';
  if (payee.kindId !== null && !isNonEmptyText(payee.kindId)) return '납부 대상의 종류가 올바르지 않습니다.';
  if (payee.organization !== null && !isNonEmptyText(payee.organization)) return '납부 기관이 올바르지 않습니다.';
  if (![null, 'auto', 'card', 'manual'].includes(payee.method)) return '내는 방법이 올바르지 않습니다.';
  if (typeof payee.varies !== 'boolean') return '금액이 매번 다른지가 올바르지 않습니다.';
  if (payee.endDate !== null && !isValidDate(payee.endDate)) return '납입 만기가 올바르지 않습니다.';
  if (typeof payee.memo !== 'string') return '납부 대상의 메모가 올바르지 않습니다.';
  if (typeof payee.sensitive !== 'boolean') return '납부 대상의 민감 여부가 올바르지 않습니다.';
  return null;
}

const isOptionalText = (value) => value === null || isNonEmptyText(value);

/** 보증 기간의 연수. */
export const isGuaranteeYears = (years) => Number.isInteger(years) && years >= 1 && years <= 100;

function validatePension(pension) {
  if (!isObject(pension) || !hasExactKeys(pension, PENSION_KEYS)) return '연금의 항목이 빠졌거나 더 있습니다.';
  if (!isNonEmptyText(pension.id)) return '연금의 id가 올바르지 않습니다.';
  if (!isNonEmptyText(pension.name)) return '연금의 이름이 비어 있습니다.';
  if (!PENSION_KINDS.includes(pension.kind)) return '연금의 종류가 올바르지 않습니다.';
  if (![pension.company, pension.phone, pension.bank].every(isOptionalText)) return '연금의 회사, 전화번호나 은행이 올바르지 않습니다.';
  if (!Number.isInteger(pension.payDay) || pension.payDay < 1 || pension.payDay > 31) return '연금의 기본 지급일이 올바르지 않습니다.';
  if (!HOLIDAY_RULES.includes(pension.holidayRule)) return '연금의 쉬는 날 규칙이 올바르지 않습니다.';
  if (!isMonth(pension.startMonth) || !PENSION_CYCLES.includes(pension.cycle)) return '연금을 받기 시작한 달이나 주기가 올바르지 않습니다.';
  if (pension.startDate !== null && !isValidDate(pension.startDate)) return '연금의 개시일이 올바르지 않습니다.';
  if (pension.endMonth !== null && !isMonth(pension.endMonth)) return '연금의 받는 기간이 올바르지 않습니다.';
  if (pension.guaranteeYears !== null && !isGuaranteeYears(pension.guaranteeYears)) return '연금의 보증 기간이 올바르지 않습니다.';
  if (pension.amount !== null && !isAmount(pension.amount)) return '연금의 예정 입금액이 올바르지 않습니다.';
  if (typeof pension.coverage !== 'string' || typeof pension.memo !== 'string') return '연금의 보장 내용이나 메모가 올바르지 않습니다.';
  if (typeof pension.sensitive !== 'boolean') return '연금의 민감 여부가 올바르지 않습니다.';
  return null;
}

function validateDeposit(deposit) {
  if (!isObject(deposit) || !hasExactKeys(deposit, DEPOSIT_KEYS)) return '입금 기록의 항목이 빠졌거나 더 있습니다.';
  if (!isNonEmptyText(deposit.id) || !isNonEmptyText(deposit.pensionId)) return '입금 기록의 id가 올바르지 않습니다.';
  if (!isMonth(deposit.month) || !isValidDate(deposit.dueDate)) return '입금 기록의 달이나 예정일이 올바르지 않습니다.';
  if (typeof deposit.skipped !== 'boolean') return '입금 기록의 건너뜀이 올바르지 않습니다.';
  // 건너뛴 입금에는 받은 날과 금액이 없고, 받은 입금에는 받은 날이 있다.
  if (deposit.skipped ? deposit.receivedDate !== null || deposit.amount !== null : !isValidDate(deposit.receivedDate)) return '입금 기록의 입금일이 올바르지 않습니다.';
  if (deposit.amount !== null && !isAmount(deposit.amount)) return '입금 기록의 금액이 올바르지 않습니다.';
  if (!isOptionalText(deposit.bank) || typeof deposit.memo !== 'string') return '입금 기록의 은행이나 메모가 올바르지 않습니다.';
  return null;
}

function validateDoseTimes(times) {
  return isObject(times) && hasExactKeys(times, SLOTS) && SLOTS.every((slot) => isTime(times[slot]))
    && SLOTS.every((slot, index) => index === 0 || times[SLOTS[index - 1]] < times[slot])
    ? null : '복용 시간이 올바르지 않습니다.';
}

function validateDoses(doses, medicineIds) {
  if (!Array.isArray(doses)) return '복용 기록이 올바르지 않습니다.';
  const seen = new Set();
  for (const dose of doses) {
    if (!isObject(dose) || !hasExactKeys(dose, DOSE_KEYS)) return '복용 기록의 항목이 빠졌거나 더 있습니다.';
    if (!medicineIds.has(dose.medicineId)) return '복용 기록에 적힌 약이 목록에 없습니다.';
    if (!isValidDate(dose.date) || !SLOTS.includes(dose.slot) || !['taken', 'skipped'].includes(dose.status)
      || (dose.time !== null && !isTime(dose.time))) return '복용 기록의 내용이 올바르지 않습니다.';
    const key = JSON.stringify([dose.medicineId, dose.date, dose.slot]);
    if (seen.has(key)) return '같은 복용 기록이 두 개 이상 있습니다.';
    seen.add(key);
  }
  return null;
}

// 문제가 없으면 id를 ids에 모으고 null을 돌려준다.
function validateList(entries, validate, label, ids) {
  if (!Array.isArray(entries)) return `${label} 목록이 올바르지 않습니다.`;
  for (const entry of entries) {
    const problem = validate(entry);
    if (problem) return problem;
    if (ids.has(entry.id)) return `같은 id의 ${particle(label, '이', '가')} 두 개 이상 있습니다.`;
    ids.add(entry.id);
  }
  return null;
}

/** 저장 데이터 전체를 검사한다. 문제가 없으면 null, 있으면 설명 문자열. */
export function validateData(data) {
  if (!isObject(data) || !hasExactKeys(data, DATA_KEYS)) return '저장 데이터의 구조가 올바르지 않습니다.';
  if (data.schemaVersion !== SCHEMA_VERSION) return '지원하지 않는 데이터 버전입니다.';
  const clinicIds = new Set();
  const medicineIds = new Set();
  const payeeIds = new Set();
  const payKindIds = new Set();
  const pensionIds = new Set();
  const labTestIds = new Set();
  const lifeKindIds = new Set();
  const problem = validateList(data.clinics, validateClinic, '병원', clinicIds)
    ?? validateList(data.medicines, validateMedicine, '약', medicineIds)
    ?? validateList(data.allergies, validateAllergy, '알레르기·부작용', new Set())
    ?? validateList(data.payKinds, validatePayKind, '납부 종류', payKindIds)
    ?? validateList(data.payees, validatePayee, '납부 대상', payeeIds)
    ?? validateList(data.pensions, validatePension, '연금', pensionIds)
    ?? validateList(data.deposits, validateDeposit, '입금 기록', new Set())
    ?? validateList(data.items, validateItem, '일정', new Set())
    ?? validateList(data.questions, validateQuestion, '물어볼 것', new Set())
    ?? validateList(data.measures, validateMeasure, '혈압·혈당 기록', new Set())
    ?? validateMeasureRanges(data.measureRanges)
    ?? validateList(data.labTests, validateLabTest, '검사 항목', labTestIds)
    ?? validateList(data.labs, validateLab, '검사 결과', new Set())
    ?? validateList(data.notes, validateNote, '일기·아이디어·나들이', new Set())
    ?? validateList(data.lifeKinds, validateLifeKind, '생활 종류', lifeKindIds)
    ?? validateList(data.meterReadings, validateReading, '지침', new Set())
    ?? validateList(data.claims, validateClaim, '실손보험 청구 표시', new Set())
    ?? validateDoseTimes(data.doseTimes)
    ?? validateDoses(data.doses, medicineIds);
  if (problem) return problem;
  if (data.medicines.reduce((total, { photo }) => total + (photo?.length ?? 0), 0) > MAX_PHOTOS_LENGTH) {
    return '약 사진이 너무 많습니다. 쓰지 않는 약의 사진을 빼 주세요.';
  }
  if (data.labs.some(({ values }) => Object.keys(values).some((id) => !labTestIds.has(id)))) return '검사 결과에 적힌 항목이 목록에 없습니다.';
  if (data.meterReadings.some(({ kindId }) => !payKindIds.has(kindId))) return '지침에 적힌 납부 종류가 목록에 없습니다.';
  const claimed = data.claims.flatMap(({ visits }) => visits.flatMap(({ id, parts }) => parts.map((part) => JSON.stringify([id, part]))));
  if (new Set(claimed).size !== claimed.length) return '같은 병원비를 두 번 넘게 청구한 것으로 적었습니다.';
  if (data.questions.some(({ clinicId }) => !clinicIds.has(clinicId))) return '물어볼 것에 적힌 병원이 목록에 없습니다.';
  if (data.payees.some(({ kindId }) => kindId !== null && !payKindIds.has(kindId))) return '납부 대상에 적힌 종류가 목록에 없습니다.';
  const months = new Set();
  for (const { pensionId, month } of data.deposits) {
    if (!pensionIds.has(pensionId)) return '입금 기록에 적힌 연금이 목록에 없습니다.';
    const key = JSON.stringify([pensionId, month]);
    if (months.has(key)) return '같은 달의 입금 기록이 두 개 이상 있습니다.';
    months.add(key);
  }
  for (const item of data.items) {
    if ((item.clinicId ?? null) !== null && !clinicIds.has(item.clinicId)) return '일정에 적힌 병원이 목록에 없습니다.';
    if (item.type === 'medicine' && !medicineIds.has(item.medicineId)) return '일정에 적힌 약이 목록에 없습니다.';
    if (item.type === 'life' && !lifeKindIds.has(item.lifeKindId)) return '일정에 적힌 생활 종류가 목록에 없습니다.';
    if (item.type === 'payment' && !payeeIds.has(item.payeeId)) return '일정에 적힌 납부 대상이 목록에 없습니다.';
  }
  return null;
}
