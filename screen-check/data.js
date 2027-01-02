// 화면 시험에 쓰는 가짜 데이터. 저장소가 공개되어 있으므로 실제 이름과 금액을 넣지 않는다.
// 앱이 여는 날은 TODAY로 고정한다.

import { emptyData, validateData } from '../js/rules/items.js';

export const TODAY = '2026-12-27';
export const NOW = `${TODAY}T11:30:00+09:00`;

const base = { title: '', memo: '', sensitive: false, completedAt: null, nextId: null };
const monthly = (anchorDate) => ({ kind: 'monthly', anchorDate });

const clinic = (id, name, extra = {}) => ({ id, name, phone: '02-000-0000', address: '예시시 예시로 1', aliases: [], memo: '', sensitive: false, ...extra });
const medicine = (id, name, slots) => ({
  id, name, condition: '예시 병명', directions: '하루 한 번', manufacturer: null, effects: null, dosage: null, memo: '',
  slots, schedule: { kind: 'daily' }, look: null, photo: null, ray: null, must: false, prescribed: true,
});
const payee = (id, name, kindId, extra = {}) => ({
  id, name, kindId, organization: null, method: null, varies: false, endDate: null, aliases: [], memo: '', sensitive: false, ...extra,
});
const payment = (id, payeeId, dueDate, amount, extra = {}) => ({
  ...base, id, type: 'payment', payeeId, dueDate, amount, repeat: null, skipped: false, completedAt: dueDate, ...extra,
});
export const pension = (id, name, extra = {}) => ({
  id, name, kind: 'insurance', company: '가짜보험', phone: null, startDate: '2025-11-25', payDay: 25, holidayRule: 'after', startMonth: '2027-01', cycle: 1, endMonth: null,
  guaranteeYears: null, coverage: '', amount: 111000, bank: '예시은행', memo: '', sensitive: false, ...extra,
});
const visit = (id, clinicId, dueDate, extra = {}) => ({
  ...base, id, type: 'visit', clinicId, dueDate, time: null, repeat: null, treatmentCost: null, medicineCost: null, treatmentMethod: null, medicineMethod: null, advice: '', ...extra,
});

/** 일 년쯤 쓴 모습. 기록이 쌓여도 화면이 길어지지 않는지 볼 때 쓴다. */
export const yearData = () => sampleData((data) => {
  const find = (id) => data.items.find((item) => item.id === id);
  const month = (number) => `2026-${String(number).padStart(2, '0')}`;
  for (let index = 1; index <= 2; index += 1) data.clinics.push(clinic(`clinic-${index}`, `예시 병원 ${index}`));
  for (let index = 1; index <= 6; index += 1) {
    data.medicines.push(medicine(`medicine-${index}`, `예시약 ${index}`, [index % 2 ? 'morning' : 'evening']));
    data.items.push({ ...find('medicine-now'), id: `taking-${index}`, medicineId: `medicine-${index}` });
    data.payees.push(payee(`payee-${index}`, `예시 납부 ${index}`, ['mobile', 'gas', 'car-tax'][index % 3], { organization: '예시관리사무소' }));
    for (let number = 1; number <= 12; number += 1) {
      const isLeft = number === 12 && index < 3;
      data.items.push(payment(`paid-${index}-${number}`, `payee-${index}`, `${month(number)}-${isLeft ? 30 : 15}`, 20000 * index, isLeft ? { completedAt: null } : {}));
    }
  }
  for (let number = 1; number <= 11; number += 1) {
    for (const [id, day] of [['a', '03'], ['b', '07']]) {
      const date = `${month(number)}-${day}`;
      data.items.push(visit(`visit-${id}-${number}`, id, date, { completedAt: date, treatmentCost: 8000 + number * 100, medicineCost: number % 2 ? 6000 : null }));
    }
  }
  for (let index = 0; index < 40; index += 1) {
    data.measures.push({ id: `measure-${index}`, kind: 'pressure', date: `${month(index < 20 ? 11 : 12)}-${String(1 + index % 20).padStart(2, '0')}`, time: index % 2 ? '07:40' : '21:00', place: 'home', high: 125 + index % 9, low: 80, pulse: null, memo: '' });
  }
  data.labTests = [['hba1c', '당화혈색소', '%'], ['ldl', 'LDL 콜레스테롤', 'mg/dL'], ['triglyceride', '중성지방', 'mg/dL'], ['creatinine', '크레아티닌', 'mg/dL'], ['ast', 'AST', 'U/L']]
    .map(([id, name, unit]) => ({ id, name, unit, range: null, isShown: true }));
  data.labs = [2, 4, 6, 8, 9, 10, 11].map((number) => ({ id: `lab-${number}`, date: `${month(number)}-05`, clinicId: 'a', values: { hba1c: 6 + number / 10, ldl: 90 + number, triglyceride: 140, creatinine: 0.9, ast: 20 + number } }));
  data.meterReadings = Array.from({ length: 24 }, (_, index) => ({ id: `reading-${index}`, kindId: 'gas', date: `${index < 12 ? 2025 : 2026}-${String(1 + index % 12).padStart(2, '0')}-26`, value: 4000 + index * 40, isStart: false }));
  data.notes = Array.from({ length: 60 }, (_, index) => ({ id: `note-${index}`, kind: index % 3 ? 'diary' : 'idea', date: `2026-${String(7 + Math.floor(index / 12)).padStart(2, '0')}-${String(1 + index % 12).padStart(2, '0')}`, text: `예시 메모 ${index + 1}. 오늘 있었던 일을 짧게 적은 글입니다.`, place: null, photoId: null, itemId: null }));
  data.questions.push({ id: 'question', clinicId: 'a', text: '예시 질문', asked: false });
});

/** 여러 상태의 일정이 고루 있는 데이터. change로 일부를 바꾼다. */
export function sampleData(change = () => {}) {
  const items = [
    payment('care-last-year', 'care', '2025-12-28', 175000),
    payment('secret-1', 'secret', '2026-06-30', 10000),
    payment('car-1', 'car', '2026-03-31', 640000),
    visit('visit-done', 'a', '2026-11-14', { completedAt: '2026-11-14', treatmentCost: 9000 }),
    visit('visit-today', 'b', TODAY, { title: '예시 상담' }),
    visit('visit-late', 'a', '2026-12-26', { repeat: monthly('2026-12-26') }),
    visit('visit-secret', 'hidden', '2027-01-08'),
    {
      ...base, id: 'medicine-now', type: 'medicine', medicineId: 'x', clinicId: 'a', startDate: '2026-12-20', days: 30, months: null, dueDate: '2027-01-18',
    },
  ];
  for (let month = 1; month <= 12; month += 1) {
    const name = `2026-${String(month).padStart(2, '0')}`;
    const isLast = month === 12;
    items.push(payment(`care-${month}`, 'care', `${name}-28`, 180000 + month * 7000, isLast ? { completedAt: null, repeat: monthly('2026-12-28') } : {}));
    items.push(payment(`mobile-${month}`, 'mobile', `${name}-25`, 47000));
    if (!isLast) items.push(payment(`gas-${month}`, 'gas', `${name}-10`, 90000 - month * 5500));
  }
  const data = {
    ...emptyData(),
    clinics: [clinic('a', '예시 의원'), clinic('b', '둘째 예시 의원'), clinic('hidden', '비밀 의원', { sensitive: true })],
    medicines: [medicine('x', '예시약 가', ['morning', 'bedtime'])],
    payees: [
      payee('care', '예시 관리비', 'maintenance', { varies: true, organization: '예시관리사무소' }),
      payee('mobile', '예시 휴대폰', 'mobile', { method: 'auto' }),
      payee('gas', '예시 가스비', 'gas', { varies: true }),
      payee('car', '예시 자동차세', 'car-tax'),
      payee('secret', '비밀 납부', 'gas', { sensitive: true }),
    ],
    pensions: [pension('pension-a', '예시 연금보험')],
    items,
  };
  change(data);
  const problem = validateData(data);
  if (problem) throw new Error(`가짜 데이터의 형식이 맞지 않습니다: ${JSON.stringify(problem)}`);
  return data;
}
